using CedolinoChiaro.Application;
using System.Globalization;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace CedolinoChiaro.Infrastructure;

public sealed partial class EncryptedArchiveStore : IArchiveDiary
{
    public async Task SetNoteAsync(Guid id, DateOnly date, string? note, CancellationToken cancellationToken)
    {
        note = string.IsNullOrWhiteSpace(note) ? null : note.Trim();
        if (note?.Length > IArchiveDiary.MaximumNoteLength)
            throw new InvalidDataException("Diary note exceeds the length limit.");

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
                    UpdateNote(snapshot, date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture), note);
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

    private static void UpdateNote(JsonObject snapshot, string day, string? note)
    {
        if (snapshot["diario"] is not JsonObject diary)
        {
            if (snapshot["diario"] is not null)
                throw new InvalidDataException("Unsupported diary content.");
            diary = new JsonObject();
            snapshot["diario"] = diary;
        }

        if (diary[day] is JsonObject entry)
        {
            if (note is null)
                entry.Remove("nota");
            else
                entry["nota"] = note;

            if (entry.Count == 0)
                diary.Remove(day);
        }
        else if (diary[day] is null ||
            diary[day] is JsonValue value && value.TryGetValue<string>(out _))
        {
            if (note is null)
                diary.Remove(day);
            else
                diary[day] = new JsonObject { ["nota"] = note };
        }
        else
            throw new InvalidDataException("Unsupported diary entry.");
    }
}
