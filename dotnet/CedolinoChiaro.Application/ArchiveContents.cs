using System.Globalization;
using System.Security.Cryptography;
using System.Text.Json;

namespace CedolinoChiaro.Application;

public sealed record ArchivedPayroll(DateOnly? Period, string Type, decimal? DeclaredNet,
    IReadOnlyList<PayrollDetail> Details, IReadOnlyList<string> Warnings)
{
    public IReadOnlyList<ArchivedPayrollLine> LineItems { get; init; } = [];
    public PayrollFiscalYear? FiscalYear { get; init; }
}

public sealed record ArchivedPayrollLine(string Description, string Category, decimal Amount);
public sealed record PayrollFiscalYear(decimal? Income, decimal? IncomeTax);

public sealed record ArchivedDiaryDay(DateOnly Date, string? Kind, TimeOnly? Start, TimeOnly? End,
    int? BreakMinutes, decimal? LeaveHours, string? Note)
{
    public DiaryAttendance Attendance => new(Kind ?? "", Start, End, BreakMinutes, LeaveHours);
}

public sealed record ArchiveContents(IReadOnlyList<ArchivedPayroll> Documents, IReadOnlyList<ArchivedDiaryDay> Diary);

public sealed record DiaryImportResult(int Added, int Preserved);

public enum DiaryClockStatus { Recorded, EntryAlreadyExists, EntryRequired, ShiftAlreadyClosed, SameMinute }

public sealed record DiaryClockResult(DiaryClockStatus Status, DateOnly Date);

public interface IArchiveDiary
{
    const int MaximumNoteLength = 1000;

    Task<DiaryClockResult> RecordClockAsync(Guid id, DateTime localTime, bool entering, CancellationToken cancellationToken);
    Task SetNoteAsync(Guid id, DateOnly date, string? note, CancellationToken cancellationToken);
    Task SetAttendanceAsync(Guid id, DateOnly date, DiaryAttendance attendance, CancellationToken cancellationToken);
    Task<DiaryImportResult> ImportAttendanceAsync(Guid id, IReadOnlyDictionary<DateOnly, DiaryAttendance> attendance,
        CancellationToken cancellationToken);
}

public sealed class ArchiveContentsReader(IArchiveStore archive)
{
    public async Task<ArchiveContents> ReadAsync(Guid id, CancellationToken cancellationToken = default)
    {
        var payload = await archive.ReadAsync(id, cancellationToken).ConfigureAwait(false);
        try
        {
            using var snapshot = JsonDocument.Parse(payload);
            var root = snapshot.RootElement;
            var documents = new List<ArchivedPayroll>();
            foreach (var item in root.GetProperty("cedolini").EnumerateObject())
            {
                cancellationToken.ThrowIfCancellationRequested();
                var entry = item.Value;
                if (entry.ValueKind != JsonValueKind.Object)
                    continue;

                var warnings = entry.TryGetProperty("avvisi", out var array) && array.ValueKind == JsonValueKind.Array
                    ? array.EnumerateArray().Where(value => value.ValueKind == JsonValueKind.String)
                        .Select(value => value.GetString()!).Where(value => !string.IsNullOrWhiteSpace(value)).ToArray()
                    : [];
                documents.Add(new ArchivedPayroll(ArchiveReports.GetPeriod(entry),
                    ArchiveReports.GetDocumentType(item.Name, entry),
                    ArchiveReports.TryDeclaredNet(entry, out var net) ? net : null,
                    PayrollDetails.Read(entry), warnings)
                {
                    LineItems = ReadLines(entry),
                    FiscalYear = ReadFiscalYear(entry)
                });
            }

            var diary = new List<ArchivedDiaryDay>();
            if (root.TryGetProperty("diario", out var days) && days.ValueKind == JsonValueKind.Object)
            {
                foreach (var day in days.EnumerateObject())
                {
                    cancellationToken.ThrowIfCancellationRequested();
                    if (DateOnly.TryParseExact(day.Name, "yyyy-MM-dd", CultureInfo.InvariantCulture,
                        DateTimeStyles.None, out var date) && ReadDay(date, day.Value) is { } entry)
                        diary.Add(entry);
                }
            }

            return new ArchiveContents(documents.OrderByDescending(row => row.Period).ToArray(),
                diary.OrderByDescending(row => row.Date).ToArray());
        }
        finally
        {
            CryptographicOperations.ZeroMemory(payload);
        }
    }

    private static ArchivedPayrollLine[] ReadLines(JsonElement document)
    {
        if (!document.TryGetProperty("voci", out var lines) || lines.ValueKind != JsonValueKind.Array)
            return [];

        var entries = new List<ArchivedPayrollLine>();
        foreach (var line in lines.EnumerateArray())
        {
            if (line.ValueKind != JsonValueKind.Object || Number(line, "importo") is not { } cents)
                continue;
            var category = Text(line, "cat") ?? "";
            var description = Text(line, "descrizione") ?? Text(line, "nome") ?? category;
            entries.Add(new(description, category, cents / 100m));
        }
        return entries.ToArray();
    }

    private static PayrollFiscalYear? ReadFiscalYear(JsonElement document)
    {
        if (!document.TryGetProperty("extra", out var extra) || extra.ValueKind != JsonValueKind.Object ||
            !extra.TryGetProperty("irpefAnno", out var annual) || annual.ValueKind != JsonValueKind.Object)
            return null;
        return new(Number(annual, "imponibile") / 100m, Number(annual, "netta") / 100m);
    }

    private static ArchivedDiaryDay? ReadDay(DateOnly date, JsonElement entry)
    {
        if (entry.ValueKind == JsonValueKind.String)
            return new(date, null, null, null, null, null, entry.GetString());
        if (entry.ValueKind != JsonValueKind.Object)
            return null;

        var minutes = Number(entry, "p");
        var pause = minutes is >= 0 and <= 1440 && decimal.Truncate(minutes.Value) == minutes.Value
            ? (int?)minutes.Value : null;
        return new(date, Text(entry, "t"), ReadTime(entry, "e"), ReadTime(entry, "u"),
            pause, Number(entry, "po") is >= 0 and <= 24 and var leave ? leave : null, Text(entry, "nota"));
    }

    private static TimeOnly? ReadTime(JsonElement entry, string name) =>
        TimeOnly.TryParseExact(Text(entry, name), ["HH:mm", "H:mm"], CultureInfo.InvariantCulture, DateTimeStyles.None, out var time)
            ? time : null;

    private static string? Text(JsonElement entry, string name) =>
        entry.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() : null;

    private static decimal? Number(JsonElement entry, string name)
    {
        if (!entry.TryGetProperty(name, out var value))
            return null;
        return value.ValueKind switch
        {
            JsonValueKind.Number when value.TryGetDecimal(out var number) => number,
            JsonValueKind.String when decimal.TryParse(value.GetString(), NumberStyles.AllowDecimalPoint,
                CultureInfo.InvariantCulture, out var parsed) => parsed,
            _ => null
        };
    }
}
