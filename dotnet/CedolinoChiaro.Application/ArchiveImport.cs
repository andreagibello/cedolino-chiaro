using CedolinoChiaro.Core;
using System.Security.Cryptography;

namespace CedolinoChiaro.Application;

public interface ILegacyBackupReader
{
    byte[] Decrypt(ReadOnlySpan<byte> backup, string password);
}

public interface IArchiveKeyProvider
{
    ValueTask<byte[]> GetKeyAsync(CancellationToken cancellationToken);
}

public interface IArchiveStore
{
    Task<ArchiveImportStatus> ImportAsync(byte[] payload, CancellationToken cancellationToken);
    Task<IReadOnlyList<ArchiveSummary>> ListAsync(CancellationToken cancellationToken);
    Task<byte[]> ReadAsync(Guid id, CancellationToken cancellationToken);
}

public sealed class ArchiveImport(ILegacyBackupReader backupReader, IArchiveStore archive)
{
    public const int MaximumBytes = 32 * 1024 * 1024;

    public static byte[] CreateEmptyDiaryPayload()
    {
        using var buffer = new MemoryStream();
        using (var writer = new System.Text.Json.Utf8JsonWriter(buffer))
        {
            writer.WriteStartObject();
            writer.WriteString("app", "il-mio-cedolino");
            writer.WriteNumber("versione", 1);
            writer.WriteString("idDiario", Guid.NewGuid());
            writer.WriteStartObject("cedolini");
            writer.WriteEndObject();
            writer.WriteEndObject();
        }
        return buffer.ToArray();
    }

    public async Task<ArchiveImportStatus> ImportAsync(
        Stream source, string password, CancellationToken cancellationToken = default)
    {
        using var buffer = new MemoryStream();
        var chunk = new byte[81920];

        while (true)
        {
            var count = await source.ReadAsync(chunk, cancellationToken).ConfigureAwait(false);
            if (count == 0)
                break;
            if (buffer.Length + count > MaximumBytes)
                throw new InvalidDataException("Backup size exceeds the import limit.");

            buffer.Write(chunk, 0, count);
        }

        // PBKDF2 is CPU-bound. A file picker can supply a synchronous stream on the UI thread.
        var payload = await Task.Run(
            () => backupReader.Decrypt(buffer.GetBuffer().AsSpan(0, (int)buffer.Length), password),
            cancellationToken).ConfigureAwait(false);
        try
        {
            return await archive.ImportAsync(payload, cancellationToken).ConfigureAwait(false);
        }
        finally
        {
            CryptographicOperations.ZeroMemory(payload);
        }
    }
}
