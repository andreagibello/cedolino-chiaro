using CedolinoChiaro.Application;
using System.Globalization;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace CedolinoChiaro.Infrastructure;

public sealed partial class EncryptedArchiveStore : IArchiveDiary
{
    public Task SetNoteAsync(Guid id, DateOnly date, string? note, CancellationToken cancellationToken)
    {
        note = string.IsNullOrWhiteSpace(note) ? null : note.Trim();
        if (note?.Length > IArchiveDiary.MaximumNoteLength)
            throw new InvalidDataException("Diary note exceeds the length limit.");

        return UpdateDiaryAsync(id, snapshot => UpdateEntry(snapshot, FormatDay(date), entry => entry["nota"] = note),
            cancellationToken);
    }

    public Task SetAttendanceAsync(Guid id, DateOnly date, DiaryAttendance attendance,
        CancellationToken cancellationToken)
    {
        ValidateAttendance(attendance);
        return UpdateDiaryAsync(id, snapshot =>
            UpdateEntry(snapshot, FormatDay(date), entry => WriteAttendance(entry, attendance)), cancellationToken);
    }

    public async Task<DiaryImportResult> ImportAttendanceAsync(Guid id,
        IReadOnlyDictionary<DateOnly, DiaryAttendance> attendance, CancellationToken cancellationToken)
    {
        var days = attendance.ToArray();
        foreach (var day in days)
            ValidateAttendance(day.Value);

        var added = 0;
        var preserved = 0;
        if (days.Length == 0)
            return new DiaryImportResult(added, preserved);

        await UpdateDiaryAsync(id, snapshot =>
        {
            foreach (var day in days)
            {
                cancellationToken.ThrowIfCancellationRequested();
                UpdateEntry(snapshot, FormatDay(day.Key), entry =>
                {
                    if (AttendanceKeys.Any(key => entry[key] is not null))
                    {
                        preserved++;
                        return;
                    }

                    WriteAttendance(entry, day.Value);
                    added++;
                });
            }
        }, cancellationToken).ConfigureAwait(false);
        return new DiaryImportResult(added, preserved);
    }

    public async Task<DiaryClockResult> RecordClockAsync(Guid id, DateTime localTime, bool entering,
        CancellationToken cancellationToken)
    {
        var date = DateOnly.FromDateTime(localTime);
        var time = new TimeOnly(localTime.Hour, localTime.Minute);
        var status = DiaryClockStatus.EntryRequired;

        await UpdateDiaryAsync(id, snapshot =>
        {
            var days = snapshot["diario"] as JsonObject;
            var today = days?[FormatDay(date)] as JsonObject;
            var todayStart = ReadClockTime(today, "e");
            if (entering)
            {
                if (today is not null && AttendanceKeys.Any(key => today[key] is not null))
                {
                    status = DiaryClockStatus.EntryAlreadyExists;
                    return;
                }
                UpdateEntry(snapshot, FormatDay(date), entry => entry["e"] = FormatTime(time));
                status = DiaryClockStatus.Recorded;
                return;
            }

            var start = todayStart;
            if (start is null && date > DateOnly.MinValue &&
                days?[FormatDay(date.AddDays(-1))] is JsonObject yesterday &&
                yesterday["u"] is null && ReadClockTime(yesterday, "e") is { } overnight &&
                overnight > time)
            {
                start = overnight;
                date = date.AddDays(-1);
                today = yesterday;
            }
            if (today?["u"] is not null)
            {
                status = DiaryClockStatus.ShiftAlreadyClosed;
                return;
            }
            if (start is null)
                return;
            if (start == time || date == DateOnly.FromDateTime(localTime) && start > time)
            {
                status = DiaryClockStatus.SameMinute;
                return;
            }
            UpdateEntry(snapshot, FormatDay(date), entry => entry["u"] = FormatTime(time));
            status = DiaryClockStatus.Recorded;
        }, cancellationToken).ConfigureAwait(false);
        return new(status, date);

        static string FormatTime(TimeOnly stamp) => stamp.ToString("HH:mm", CultureInfo.InvariantCulture);
        static TimeOnly? ReadClockTime(JsonObject? entry, string key) =>
            entry?[key] is JsonValue value && value.TryGetValue<string>(out var text) &&
            TimeOnly.TryParseExact(text, ["HH:mm", "H:mm"], CultureInfo.InvariantCulture,
                DateTimeStyles.None, out var stamp) ? stamp : null;
    }

    private static readonly string[] AttendanceKeys = ["t", "e", "u", "p", "po"];

    private static void ValidateAttendance(DiaryAttendance attendance)
    {
        if (attendance.GetValidationError() is { } error)
            throw new InvalidDataException(error);
    }

    private static string FormatDay(DateOnly date) => date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

    private static void WriteAttendance(JsonObject entry, DiaryAttendance attendance)
    {
        entry["t"] = string.IsNullOrEmpty(attendance.Kind) ? null : attendance.Kind;
        entry["e"] = attendance.Start?.ToString("HH:mm", CultureInfo.InvariantCulture);
        entry["u"] = attendance.End?.ToString("HH:mm", CultureInfo.InvariantCulture);
        entry["p"] = attendance.BreakMinutes;
        entry["po"] = attendance.LeaveHours;
    }

    private async Task UpdateDiaryAsync(Guid id, Action<JsonObject> update, CancellationToken cancellationToken)
    {
        var key = await keys.GetKeyAsync(cancellationToken).ConfigureAwait(false);
        try
        {
            await Task.Run(() =>
            {
                using var connection = Open();
                using var transaction = connection.BeginTransaction(deferred: false);
                using var command = connection.CreateCommand();
                command.Transaction = transaction;
                command.Parameters.AddWithValue("$id", id.ToString("N"));
                command.CommandText = "SELECT payload FROM backups WHERE id = $id;";
                var envelope = command.ExecuteScalar() as byte[]
                    ?? throw new KeyNotFoundException("Archive not found.");

                var payload = Decrypt(id, envelope, key);
                using var buffer = new MemoryStream();
                try
                {
                    var snapshot = JsonNode.Parse(payload)?.AsObject()
                        ?? throw new InvalidDataException("Unsupported archive content.");
                    update(snapshot);
                    using (var writer = new Utf8JsonWriter(buffer))
                        snapshot.WriteTo(writer);

                    if (buffer.Length > ArchiveImport.MaximumBytes)
                        throw new InvalidDataException("Archive size exceeds the limit.");
                    command.Parameters.AddWithValue("$payload", Encrypt(id,
                        buffer.GetBuffer().AsSpan(0, (int)buffer.Length), key));
                    // The original import fingerprint remains stable after edits.
                    command.CommandText = "UPDATE backups SET payload = $payload WHERE id = $id;";
                    cancellationToken.ThrowIfCancellationRequested();
                    command.ExecuteNonQuery();
                    transaction.Commit();
                }
                finally
                {
                    CryptographicOperations.ZeroMemory(payload);
                    CryptographicOperations.ZeroMemory(buffer.GetBuffer());
                }
            }, cancellationToken).ConfigureAwait(false);
        }
        finally
        {
            CryptographicOperations.ZeroMemory(key);
        }
    }

    private static void UpdateEntry(JsonObject snapshot, string day, Action<JsonObject> update)
    {
        if (snapshot["diario"] is not JsonObject diary)
        {
            if (snapshot["diario"] is not null)
                throw new InvalidDataException("Unsupported diary content.");
            diary = new JsonObject();
            snapshot["diario"] = diary;
        }

        var entry = diary[day] switch
        {
            JsonObject existing => existing,
            JsonValue value when value.TryGetValue<string>(out var note) => new JsonObject { ["nota"] = note },
            null => new JsonObject(),
            _ => throw new InvalidDataException("Unsupported diary entry.")
        };

        update(entry);
        foreach (var key in new[] { "t", "e", "u", "p", "po", "nota" })
            if (entry[key] is null)
                entry.Remove(key);

        if (entry.Count == 0)
            diary.Remove(day);
        else if (!ReferenceEquals(diary[day], entry))
            diary[day] = entry;
    }
}
