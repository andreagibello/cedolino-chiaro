using System.Text.Json;

namespace CedolinoChiaro.Application;

public interface IPdfPayrollReader
{
    Task<PdfReview> ReadAsync(Stream source, CancellationToken cancellationToken);
}

public sealed record PdfReview(JsonElement Documents, int PagesWithoutText, int TotalPages, int OcrPages = 0)
{
    public int RecognizedCount => Documents.GetArrayLength();

    public byte[] CreateArchivePayload()
    {
        if (RecognizedCount == 0)
            throw new InvalidOperationException("There are no reviewed documents to save.");

        var saved = new Dictionary<string, JsonElement>();
        foreach (var document in Documents.EnumerateArray())
        {
            var key = document.GetProperty("chiave");
            var type = document.GetProperty("tipoDoc").GetString();
            if (key.ValueKind != JsonValueKind.Number || !key.TryGetInt32(out var period) ||
                period / 100 is < 1900 or > 9999 || period % 100 is < 1 or > 12 ||
                type is not ("busta" or "pensione") ||
                document.GetProperty("nettoDichiarato").ValueKind != JsonValueKind.Number)
                throw new InvalidDataException("A saved document needs a valid period and a declared net amount.");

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
