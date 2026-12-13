using CedolinoChiaro.Application;
using System.Security.Cryptography;

namespace CedolinoChiaro.Infrastructure;

public sealed class LegacyBackupReader : ILegacyBackupReader
{
    private static ReadOnlySpan<byte> Magic => "CEDB1"u8;
    private const int SaltSize = 16;
    private const int NonceSize = 12;
    private const int TagSize = 16;
    private const int PayloadOffset = 5 + SaltSize + NonceSize;

    public byte[] Decrypt(ReadOnlySpan<byte> backup, string password)
    {
        if (backup.Length <= PayloadOffset + TagSize || backup.Length > ArchiveImport.MaximumBytes ||
            !backup.StartsWith(Magic))
            throw new InvalidDataException("Unsupported or truncated backup.");

        var payload = new byte[backup.Length - PayloadOffset - TagSize];
        Span<byte> key = stackalloc byte[32];
        try
        {
            Rfc2898DeriveBytes.Pbkdf2(password, backup.Slice(Magic.Length, SaltSize), key,
                310_000, HashAlgorithmName.SHA256);
            using var aes = new AesGcm(key, TagSize);
            aes.Decrypt(backup.Slice(Magic.Length + SaltSize, NonceSize),
                backup.Slice(PayloadOffset, payload.Length), backup[^TagSize..], payload, Magic);
            return payload;
        }
        catch
        {
            CryptographicOperations.ZeroMemory(payload);
            throw;
        }
        finally
        {
            CryptographicOperations.ZeroMemory(key);
        }
    }
}
