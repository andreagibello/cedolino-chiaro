using System.Security.Cryptography;

namespace CedolinoChiaro.Application;

public interface ILegacyBackupWriter
{
    byte[] Encrypt(ReadOnlySpan<byte> payload, string password);
}

public sealed class ArchiveExport(IArchiveStore archive, ILegacyBackupWriter backupWriter)
{
    public const int MinimumPasswordLength = 8;

    public async Task<byte[]> ExportAsync(Guid id, string password, CancellationToken cancellationToken = default)
    {
        if (password.Length < MinimumPasswordLength)
            throw new ArgumentException("Backup password is too short.", nameof(password));

        var payload = await archive.ReadAsync(id, cancellationToken).ConfigureAwait(false);
        try
        {
            return await Task.Run(() => backupWriter.Encrypt(payload, password), cancellationToken)
                .ConfigureAwait(false);
        }
        finally
        {
            CryptographicOperations.ZeroMemory(payload);
        }
    }
}
