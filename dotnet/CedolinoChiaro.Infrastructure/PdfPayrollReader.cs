using CedolinoChiaro.Application;
using Jint;
using System.Globalization;
using System.Text.Json;
using UglyToad.PdfPig;

namespace CedolinoChiaro.Infrastructure;

public sealed class PdfPayrollReader(IPayrollImageReader? imageReader = null) : IPdfPayrollReader
{
    private const int MaximumBytes = 24 * 1024 * 1024;
    private const int MaximumPages = 48;
    private const int MaximumLettersPerPage = 25_000;
    private static readonly Lazy<string> Motor = new(() => ReadResource("cedolino.motore.js"));
    private static readonly Lazy<string> Knowledge = new(() => ReadResource("cedolino.conoscenze.json"));

    public async Task<PdfReview> ReadAsync(Stream source, CancellationToken cancellationToken)
    {
        using var buffer = new MemoryStream();
        var chunk = new byte[81920];
        while (true)
        {
            var count = await source.ReadAsync(chunk, cancellationToken).ConfigureAwait(false);
            if (count == 0)
                break;
            if (buffer.Length + count > MaximumBytes)
                throw new InvalidDataException("PDF size exceeds the import limit.");
            buffer.Write(chunk, 0, count);
        }

        if (!buffer.GetBuffer().AsSpan(0, (int)buffer.Length).StartsWith("%PDF-"u8))
            throw new InvalidDataException("Unsupported PDF header.");

        return await Task.Run(() => Read(buffer.ToArray(), cancellationToken),
            cancellationToken).ConfigureAwait(false);
    }

    private async Task<PdfReview> Read(byte[] data, CancellationToken cancellationToken)
    {
        using var pdf = PdfDocument.Open(data);
        if (pdf.NumberOfPages > MaximumPages)
            throw new InvalidDataException("PDF page count exceeds the import limit.");

        var textPages = new List<List<TextPiece>>();
        var pagesWithoutText = 0;
        var ocrPages = 0;
        foreach (var page in pdf.GetPages())
        {
            cancellationToken.ThrowIfCancellationRequested();
            if (page.Letters.Count > MaximumLettersPerPage)
                throw new InvalidDataException("PDF text exceeds the import limit.");

            var pieces = GroupWords(page.GetWords().Select(word => new TextPiece(word.Text.Trim(),
                word.BoundingBox.Left, word.Letters[0].StartBaseLine.Y, word.BoundingBox.Width)));
            if (pieces.Count == 0 && imageReader is not null && GetScan(page) is { } encoded)
            {
                var text = await imageReader.RecognizeAsync(encoded, cancellationToken).ConfigureAwait(false);
                if (text is { Width: > 0, Height: > 0 } && text.Words.Count <= MaximumLettersPerPage)
                {
                    var scale = page.Width / text.Width;
                    pieces = GroupWords(text.Words.Select(word =>
                        new TextPiece(word.Text, word.Left * scale, page.Height - word.Bottom * scale,
                            (word.Right - word.Left) * scale)));
                    if (pieces.Count > 0)
                        ocrPages++;
                }
            }

            if (pieces.Count == 0)
                pagesWithoutText++;
            else
                textPages.Add(pieces);
        }

        // Only existing bundled code executes. Text and knowledge enter as JSON strings.
        var engine = new Engine(options => options.TimeoutInterval(TimeSpan.FromSeconds(8))
            .LimitMemory(96_000_000).CancellationToken(cancellationToken));
        engine.Execute(Motor.Value);
        engine.SetValue("payrollPagesJson", SerializePieces(textPages));
        engine.SetValue("payrollKnowledgeJson", Knowledge.Value);
        engine.SetValue("includesOcr", ocrPages > 0);
        var result = engine.Evaluate("""
            Motore.usaConoscenze(JSON.parse(payrollKnowledgeJson));
            const pages = JSON.parse(payrollPagesJson);
            const payroll = [], attendance = [];
            for (const page of pages) {
                const lines = Motore.righeDaPezzi(page);
                if (Motore.eCartellino(lines))
                    attendance.push(Motore.leggiTimbrature(lines, 2000, 1));
                else
                    payroll.push(page);
            }
            const documents = Motore.leggiPacchetto(payroll, { daFoto: includesOcr })
                .filter(d => d.nettoDichiarato != null ||
                    d.voci.some(v => v.tipo === "Competenza" || v.tipo === "Trattenuta"));
            JSON.stringify({ documents, attendance });
            """).AsString();
        using var json = JsonDocument.Parse(result);
        var root = json.RootElement;
        return new PdfReview(root.GetProperty("documents").Clone(), pagesWithoutText, pdf.NumberOfPages, ocrPages)
        {
            AttendanceSheets = root.GetProperty("attendance").EnumerateArray().Select(ReadAttendance).ToArray()
        };
    }

    private static PdfAttendanceSheet ReadAttendance(JsonElement sheet)
    {
        var year = sheet.GetProperty("anno").GetInt32();
        var month = sheet.GetProperty("mese").GetInt32();
        DateOnly? period = sheet.GetProperty("daTesto").GetBoolean() &&
            year is >= 1900 and <= 9999 && month is >= 1 and <= 12
            ? new DateOnly(year, month, 1) : null;

        var skipped = sheet.GetProperty("scartate").GetInt32();
        var days = new List<PdfAttendanceDay>();
        foreach (var row in sheet.GetProperty("giorni").EnumerateObject())
        {
            var reading = row.Value;
            var day = int.Parse(row.Name, CultureInfo.InvariantCulture);
            var start = TimeOnly.TryParseExact(Text(reading, "e"), "HH:mm", CultureInfo.InvariantCulture,
                DateTimeStyles.None, out var from) ? (TimeOnly?)from : null;
            var end = TimeOnly.TryParseExact(Text(reading, "u"), "HH:mm", CultureInfo.InvariantCulture,
                DateTimeStyles.None, out var to) ? (TimeOnly?)to : null;
            var pause = int.TryParse(Text(reading, "p"), CultureInfo.InvariantCulture, out var minutes)
                ? (int?)minutes : null;
            var entry = new DiaryAttendance(Text(reading, "t") ?? "", start, end, pause, null);
            if (day is < 1 or > 31 || entry.GetValidationError() is not null)
                skipped++;
            else
                days.Add(new PdfAttendanceDay(day, entry));
        }

        return new PdfAttendanceSheet(period, days, skipped);

        static string? Text(JsonElement item, string name) =>
            item.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String
                ? value.GetString() : null;
    }

    private static string SerializePieces(List<List<TextPiece>> pages)
    {
        using var buffer = new MemoryStream();
        using (var writer = new Utf8JsonWriter(buffer))
        {
            writer.WriteStartArray();
            foreach (var page in pages)
            {
                writer.WriteStartArray();
                foreach (var piece in page)
                {
                    writer.WriteStartObject();
                    writer.WriteString("s", piece.s);
                    writer.WriteNumber("x", piece.x);
                    writer.WriteNumber("y", piece.y);
                    writer.WriteNumber("w", piece.w);
                    writer.WriteEndObject();
                }
                writer.WriteEndArray();
            }
            writer.WriteEndArray();
        }
        return System.Text.Encoding.UTF8.GetString(buffer.GetBuffer(), 0, (int)buffer.Length);
    }

    private static byte[]? GetScan(UglyToad.PdfPig.Content.Page page)
    {
        // A single large embedded scan can be read locally without writing a temporary PDF.
        var image = page.GetImages().Where(image =>
                image.BoundingBox.Width * image.BoundingBox.Height >= page.Width * page.Height * .70 &&
                (long)image.WidthInSamples * image.HeightInSamples <= 20_000_000)
            .MaxBy(image => image.BoundingBox.Width * image.BoundingBox.Height);
        if (image is null)
            return null;

        var raw = image.RawBytes;
        if (raw.Length >= 3 && raw[0] == 0xff && raw[1] == 0xd8 && raw[2] == 0xff)
            return raw.ToArray();
        return image.TryGetPng(out var png) ? png : null;
    }

    private static List<TextPiece> GroupWords(IEnumerable<TextPiece> words)
    {
        var lines = new List<List<TextPiece>>();
        foreach (var word in words.Where(w => w.s.Length > 0).OrderByDescending(w => w.y))
        {
            if (lines.Count == 0 || lines[^1][0].y - word.y > 1.25)
                lines.Add([]);
            lines[^1].Add(word);
        }

        var pieces = new List<TextPiece>();
        foreach (var line in lines)
        {
            TextPiece? current = null;
            foreach (var word in line.OrderBy(w => w.x))
            {
                if (current is not null && word.x - (current.x + current.w) is >= -0.5 and <= 3.2)
                {
                    current = current with { s = current.s + " " + word.s, w = word.x + word.w - current.x };
                    continue;
                }

                if (current is not null)
                    pieces.Add(current);
                current = word;
            }

            if (current is not null)
                pieces.Add(current);
        }
        return pieces;
    }

    private static string ReadResource(string name)
    {
        using var stream = typeof(PdfPayrollReader).Assembly.GetManifestResourceStream(name)
            ?? throw new InvalidOperationException("Required payroll resource is missing.");
        using var reader = new StreamReader(stream);
        return reader.ReadToEnd();
    }

    private sealed record TextPiece(string s, double x, double y, double w);
}
