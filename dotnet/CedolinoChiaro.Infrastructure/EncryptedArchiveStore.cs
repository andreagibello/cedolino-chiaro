using CedolinoChiaro.Application;
using CedolinoChiaro.Core;
using Microsoft.Data.Sqlite;
using System.Security.Cryptography;
using System.Text.Json;

namespace CedolinoChiaro.Infrastructure;

public sealed partial class EncryptedArchiveStore(string path, IArchiveKeyProvider keys) : IArchiveStore
{
    private const int NonceSize = 12;
    private const int TagSize = 16;
    private readonly string connectionString = new SqliteConnectionStringBuilder
    {
        DataSource = path,
        Pooling = false
    }.ToString();

    public async Task<ArchiveImportStatus> ImportAsync(byte[] payload, CancellationToken cancellationToken)
    {
        var key = await keys.GetKeyAsync(cancellationToken).ConfigureAwait(false);
        try
        {
            return await Task.Run(() =>
            {
                Describe(Guid.Empty, payload);
                var id = Guid.NewGuid();
                var fingerprintKey = HMACSHA256.HashData(key, "cedolino-archive-fingerprint-v1"u8);
                var fingerprint = HMACSHA256.HashData(fingerprintKey, payload);
                CryptographicOperations.ZeroMemory(fingerprintKey);
                var envelope = Encrypt(id, payload, key);

                using var connection = Open();
                using var statement = connection.CreateCommand();
                statement.CommandText =
                    "INSERT INTO backups (id, fingerprint, payload) VALUES ($id, $fingerprint, $payload) " +
                    "ON CONFLICT(fingerprint) DO NOTHING;";
                statement.Parameters.AddWithValue("$id", id.ToString("N"));
                statement.Parameters.AddWithValue("$fingerprint", fingerprint);
                statement.Parameters.AddWithValue("$payload", envelope);
                cancellationToken.ThrowIfCancellationRequested();
                return statement.ExecuteNonQuery() == 1
                    ? ArchiveImportStatus.Imported : ArchiveImportStatus.AlreadyPresent;
            }, cancellationToken).ConfigureAwait(false);
        }
        finally
        {
            CryptographicOperations.ZeroMemory(key);
        }
    }

    public async Task<IReadOnlyList<ArchiveSummary>> ListAsync(CancellationToken cancellationToken)
    {
        var key = await keys.GetKeyAsync(cancellationToken).ConfigureAwait(false);
        try
        {
            return await Task.Run<IReadOnlyList<ArchiveSummary>>(() =>
            {
                using var connection = Open();
                using var statement = connection.CreateCommand();
                statement.CommandText = "SELECT id, payload FROM backups ORDER BY rowid DESC;";
                using var rows = statement.ExecuteReader();
                var result = new List<ArchiveSummary>();
                while (rows.Read())
                {
                    cancellationToken.ThrowIfCancellationRequested();
                    var id = Guid.ParseExact(rows.GetString(0), "N");
                    var payload = Decrypt(id, rows.GetFieldValue<byte[]>(1), key);
                    try { result.Add(Describe(id, payload)); }
                    finally { CryptographicOperations.ZeroMemory(payload); }
                }

                return result;
            }, cancellationToken).ConfigureAwait(false);
        }
        finally
        {
            CryptographicOperations.ZeroMemory(key);
        }
    }

    public async Task<byte[]> ReadAsync(Guid id, CancellationToken cancellationToken)
    {
        var key = await keys.GetKeyAsync(cancellationToken).ConfigureAwait(false);
        try
        {
            return await Task.Run(() =>
            {
                using var connection = Open();
                using var statement = connection.CreateCommand();
                statement.CommandText = "SELECT payload FROM backups WHERE id = $id;";
                statement.Parameters.AddWithValue("$id", id.ToString("N"));
                var envelope = statement.ExecuteScalar() as byte[]
                    ?? throw new KeyNotFoundException("Archive not found.");
                cancellationToken.ThrowIfCancellationRequested();
                return Decrypt(id, envelope, key);
            }, cancellationToken).ConfigureAwait(false);
        }
        finally
        {
            CryptographicOperations.ZeroMemory(key);
        }
    }

    private SqliteConnection Open()
    {
        var connection = new SqliteConnection(connectionString);
        try
        {
            connection.Open();
            using var command = connection.CreateCommand();
            command.CommandText = """
                CREATE TABLE IF NOT EXISTS backups (
                    id TEXT NOT NULL PRIMARY KEY,
                    fingerprint BLOB NOT NULL UNIQUE,
                    payload BLOB NOT NULL
                );
                """;
            command.ExecuteNonQuery();
            return connection;
        }
        catch
        {
            connection.Dispose();
            throw;
        }
    }

    private static ArchiveSummary Describe(Guid id, byte[] payload)
    {
        using var json = JsonDocument.Parse(payload);
        var root = json.RootElement;
        if (root.ValueKind != JsonValueKind.Object ||
            !root.TryGetProperty("app", out var app) || app.ValueKind != JsonValueKind.String ||
            app.GetString() != "il-mio-cedolino" ||
            !root.TryGetProperty("versione", out var version) || version.ValueKind != JsonValueKind.Number ||
            !version.TryGetInt32(out var number) || number != 1 ||
            !root.TryGetProperty("cedolini", out var documents) || documents.ValueKind != JsonValueKind.Object)
            throw new InvalidDataException("Unsupported backup content.");

        var diaryCount = root.TryGetProperty("diario", out var diary) && diary.ValueKind == JsonValueKind.Object
            ? diary.EnumerateObject().Count() : 0;
        return new ArchiveSummary(id, documents.EnumerateObject().Count(), diaryCount);
    }

    private static byte[] Encrypt(Guid id, ReadOnlySpan<byte> payload, byte[] key)
    {
        var envelope = new byte[1 + NonceSize + TagSize + payload.Length];
        envelope[0] = 1;
        var nonce = envelope.AsSpan(1, NonceSize);
        RandomNumberGenerator.Fill(nonce);
        using var aes = new AesGcm(key, TagSize);
        aes.Encrypt(nonce, payload, envelope.AsSpan(1 + NonceSize + TagSize),
            envelope.AsSpan(1 + NonceSize, TagSize), id.ToByteArray());
        return envelope;
    }

    private static byte[] Decrypt(Guid id, byte[] envelope, byte[] key)
    {
        if (envelope.Length <= 1 + NonceSize + TagSize || envelope[0] != 1)
            throw new InvalidDataException("Unsupported encrypted archive.");

        var payload = new byte[envelope.Length - 1 - NonceSize - TagSize];
        try
        {
            using var aes = new AesGcm(key, TagSize);
            aes.Decrypt(envelope.AsSpan(1, NonceSize), envelope.AsSpan(1 + NonceSize + TagSize),
                envelope.AsSpan(1 + NonceSize, TagSize), payload, id.ToByteArray());
            return payload;
        }
        catch
        {
            CryptographicOperations.ZeroMemory(payload);
            throw;
        }
    }
}
