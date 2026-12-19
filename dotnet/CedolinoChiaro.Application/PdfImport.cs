using System.Globalization;
using System.Text.Json;

namespace CedolinoChiaro.Application;

public interface IPdfPayrollReader
{
    bool SupportsPhotos { get; }
    Task<PdfReview> ReadAsync(Stream source, CancellationToken cancellationToken);
    Task<PdfReview> ReadPhotoAsync(Stream source, CancellationToken cancellationToken);
}

public sealed record PdfAttendanceDay(int Day, DiaryAttendance Attendance);
public sealed record PdfAttendanceSheet(DateOnly? Period, IReadOnlyList<PdfAttendanceDay> Days, int SkippedRows);

public sealed record PdfReview(JsonElement Documents, int PagesWithoutText, int TotalPages, int OcrPages = 0)
{
    public int RecognizedCount => Documents.GetArrayLength();
    public IReadOnlyList<PdfAttendanceSheet> AttendanceSheets { get; init; } = [];
    public bool FromPhoto { get; init; }
    public string? PayrollReadIssue => Documents.EnumerateArray()
        .Select(document => document.ValueKind == JsonValueKind.Object && document.TryGetProperty("problemaLettura", out var issue) &&
            issue.ValueKind == JsonValueKind.String ? issue.GetString() : null)
        .FirstOrDefault(issue => issue is not null);
    public bool NeedsNewPhoto => (FromPhoto || OcrPages > 0) &&
        (PayrollReadIssue is not null || PagesWithoutText > 0 || RecognizedCount == 0 && AttendanceSheets.Count == 0);

    public bool CanArchive => !NeedsNewPhoto && PagesWithoutText == 0 && (RecognizedCount > 0 || AttendanceSheets.Count > 0) &&
        Documents.EnumerateArray().All(CanSaveDocument) && TryCollectAttendance(out _);

    public PdfReview WithAttendancePeriod(int index, DateOnly period)
    {
        ArgumentOutOfRangeException.ThrowIfNegative(index);
        ArgumentOutOfRangeException.ThrowIfGreaterThanOrEqual(index, AttendanceSheets.Count);
        ArgumentOutOfRangeException.ThrowIfLessThan(period.Year, 1900);
        var sheets = AttendanceSheets.ToArray();
        sheets[index] = sheets[index] with { Period = new DateOnly(period.Year, period.Month, 1) };
        return this with { AttendanceSheets = sheets };
    }

    public IReadOnlyDictionary<DateOnly, DiaryAttendance> GetAttendance()
    {
        if (PagesWithoutText != 0 || !TryCollectAttendance(out var attendance))
            throw new InvalidDataException("A saved attendance sheet needs valid, unambiguous records.");
        return attendance;
    }

    public bool CanArchiveAttendance => PagesWithoutText == 0 &&
        TryCollectAttendance(out var attendance) && attendance.Count > 0;

    private bool TryCollectAttendance(out SortedDictionary<DateOnly, DiaryAttendance> attendance)
    {
        attendance = [];
        foreach (var sheet in AttendanceSheets)
        {
            if (sheet.Period is not { } period || sheet.Days.Count == 0)
                return false;

            var daysInMonth = DateTime.DaysInMonth(period.Year, period.Month);
            foreach (var row in sheet.Days)
            {
                if (row.Day < 1 || row.Day > daysInMonth || row.Attendance.GetValidationError() is not null)
                    return false;

                var date = new DateOnly(period.Year, period.Month, row.Day);
                if (!attendance.TryAdd(date, row.Attendance) && attendance[date] != row.Attendance)
                    return false;
            }
        }

        return true;
    }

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
        document.ValueKind == JsonValueKind.Object &&
        ArchiveReports.GetPeriod(document) is { } period &&
        document.TryGetProperty("chiave", out var keyValue) && keyValue.ValueKind == JsonValueKind.Number &&
        keyValue.TryGetInt32(out var key) && key == period.Year * 100 + period.Month &&
        document.TryGetProperty("tipoDoc", out var type) && type.ValueKind == JsonValueKind.String &&
        type.GetString() is "busta" or "pensione" &&
        ArchiveReports.TryDeclaredNet(document, out _);

    public byte[] CreateArchivePayload()
    {
        if (NeedsNewPhoto || PagesWithoutText != 0 || (RecognizedCount == 0 && AttendanceSheets.Count == 0) ||
            !Documents.EnumerateArray().All(CanSaveDocument) || !TryCollectAttendance(out var attendance))
            throw new InvalidDataException("A saved PDF needs complete text and valid, unambiguous records.");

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

            if (attendance.Count > 0)
            {
                writer.WriteStartObject("diario");
                foreach (var (date, day) in attendance)
                {
                    writer.WriteStartObject(date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture));
                    if (day.Kind.Length != 0)
                        writer.WriteString("t", day.Kind);
                    if (day.Start is { } start)
                        writer.WriteString("e", start.ToString("HH:mm", CultureInfo.InvariantCulture));
                    if (day.End is { } end)
                        writer.WriteString("u", end.ToString("HH:mm", CultureInfo.InvariantCulture));
                    if (day.BreakMinutes is { } pause)
                        writer.WriteNumber("p", pause);
                    if (day.LeaveHours is { } leave)
                        writer.WriteNumber("po", leave);
                    writer.WriteEndObject();
                }
                writer.WriteEndObject();
            }
            writer.WriteEndObject();
        }
        return buffer.ToArray();
    }
}
