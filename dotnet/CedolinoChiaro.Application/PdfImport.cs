using System.Globalization;
using System.Text.Json;

namespace CedolinoChiaro.Application;

public interface IPdfPayrollReader
{
    Task<PdfReview> ReadAsync(Stream source, CancellationToken cancellationToken);
}

public sealed record PdfReview(JsonElement Documents, int PagesWithoutText, int TotalPages, int OcrPages = 0)
{
    public int RecognizedCount => Documents.GetArrayLength();

    public bool CanArchive => PagesWithoutText == 0 && RecognizedCount > 0 &&
        Documents.EnumerateArray().All(CanSaveDocument);

    public DateOnly? GetPeriod(int documentIndex) => ArchiveReports.GetPeriod(Documents[documentIndex]);

    public PdfReview WithPeriod(int documentIndex, DateOnly period)
    {
        ArgumentOutOfRangeException.ThrowIfNegative(documentIndex);
        ArgumentOutOfRangeException.ThrowIfGreaterThanOrEqual(documentIndex, RecognizedCount);
        ArgumentOutOfRangeException.ThrowIfLessThan(period.Year, 1900);

        using var buffer = new MemoryStream();
        using (var writer = new Utf8JsonWriter(buffer))
        {
            writer.WriteStartArray();
            for (var index = 0; index < RecognizedCount; index++)
            {
                var document = Documents[index];
                if (index != documentIndex)
                {
                    document.WriteTo(writer);
                    continue;
                }

                writer.WriteStartObject();
                foreach (var field in document.EnumerateObject())
                    if (field.Name is not ("anno" or "mese" or "chiave" or "periodo"))
                        field.WriteTo(writer);

                writer.WriteNumber("anno", period.Year);
                writer.WriteNumber("mese", period.Month);
                writer.WriteNumber("chiave", period.Year * 100 + period.Month);
                writer.WriteString("periodo", period.ToString("MMMM yyyy", CultureInfo.GetCultureInfo("it-IT")));
                writer.WriteEndObject();
            }
            writer.WriteEndArray();
        }

        using var updated = JsonDocument.Parse(buffer.GetBuffer().AsMemory(0, (int)buffer.Length));
        return this with { Documents = updated.RootElement.Clone() };
    }

    private static bool CanSaveDocument(JsonElement document) =>
        ArchiveReports.GetPeriod(document) is { } period &&
        document.GetProperty("chiave").ValueKind == JsonValueKind.Number &&
        document.GetProperty("chiave").TryGetInt32(out var key) && key == period.Year * 100 + period.Month &&
        document.GetProperty("tipoDoc").GetString() is "busta" or "pensione" &&
        ArchiveReports.TryDeclaredNet(document, out _);

    public byte[] CreateArchivePayload()
    {
        if (!CanArchive)
            throw new InvalidDataException("A saved PDF needs complete text, valid periods and declared net amounts.");

        var saved = new Dictionary<string, JsonElement>();
        foreach (var document in Documents.EnumerateArray())
        {
            var period = document.GetProperty("chiave").GetInt32();
            var type = document.GetProperty("tipoDoc").GetString();

            var baseId = FormattableString.Invariant($"{type}-{period}");
            var id = baseId;
            for (var index = 2; saved.ContainsKey(id); index++)
                id = FormattableString.Invariant($"{baseId}-{index}");
            saved.Add(id, document);
        }

        using var buffer = new MemoryStream();
        using (var writer = new Utf8JsonWriter(buffer))
        {
            writer.WriteStartObject();
            writer.WriteString("app", "il-mio-cedolino");
            writer.WriteNumber("versione", 1);
            writer.WriteStartObject("cedolini");
            foreach (var (id, document) in saved)
            {
                writer.WritePropertyName(id);
                document.WriteTo(writer);
            }
            writer.WriteEndObject();
            writer.WriteEndObject();
        }
        return buffer.ToArray();
    }
}
