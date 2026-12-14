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

        return UpdateDiaryAsync(id, date, entry => entry["nota"] = note, cancellationToken);
    }

    public Task SetAttendanceAsync(Guid id, DateOnly date, DiaryAttendance attendance,
        CancellationToken cancellationToken)
    {
        if (attendance.GetValidationError() is { } error)
            throw new InvalidDataException(error);

        return UpdateDiaryAsync(id, date, entry =>
        {
            entry["t"] = string.IsNullOrEmpty(attendance.Kind) ? null : attendance.Kind;
            entry["e"] = attendance.Start?.ToString("HH:mm", CultureInfo.InvariantCulture);
            entry["u"] = attendance.End?.ToString("HH:mm", CultureInfo.InvariantCulture);
            entry["p"] = attendance.BreakMinutes;
            entry["po"] = attendance.LeaveHours;
        }, cancellationToken);
    }

    private async Task UpdateDiaryAsync(Guid id, DateOnly date, Action<JsonObject> update,
        CancellationToken cancellationToken)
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
                    UpdateEntry(snapshot, date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), update);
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
