using CedolinoChiaro.Application;
using System.Buffers.Binary;
using System.Security.Cryptography;
using System.Text.Json;

namespace CedolinoChiaro.Infrastructure;

public sealed class LegacyBackupReader : ILegacyBackupReader, ILegacyBackupWriter
{
    private static ReadOnlySpan<byte> Magic => "CEDB1"u8;
    private static ReadOnlySpan<byte> ArchiveMagic => "CED1"u8;
    private const int SaltSize = 16;
    private const int NonceSize = 12;
    private const int TagSize = 16;
    private const int BackupWorkFactor = 310_000;
    private const int PayloadOffset = 5 + SaltSize + NonceSize;

    public byte[] Decrypt(ReadOnlySpan<byte> backup, string password)
    {
        if (backup.StartsWith(ArchiveMagic))
            return DecryptJavaArchive(backup, password);

        if (backup.Length <= PayloadOffset + TagSize || backup.Length > ArchiveImport.MaximumBytes ||
            !backup.StartsWith(Magic))
            throw new InvalidDataException("Unsupported or truncated backup.");

        var payload = new byte[backup.Length - PayloadOffset - TagSize];
        Span<byte> key = stackalloc byte[32];
        try
        {
            Rfc2898DeriveBytes.Pbkdf2(password, backup.Slice(Magic.Length, SaltSize), key,
                BackupWorkFactor, HashAlgorithmName.SHA256);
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

    public byte[] Encrypt(ReadOnlySpan<byte> payload, string password)
    {
        if (payload.IsEmpty || payload.Length > ArchiveImport.MaximumBytes - PayloadOffset - TagSize)
            throw new InvalidDataException("Archive exceeds the portable backup size limit.");
        if (password.Length < ArchiveExport.MinimumPasswordLength)
            throw new ArgumentException("Backup password is too short.", nameof(password));

        var output = new byte[PayloadOffset + payload.Length + TagSize];
        Magic.CopyTo(output);
        var salt = output.AsSpan(Magic.Length, SaltSize);
        var nonce = output.AsSpan(Magic.Length + SaltSize, NonceSize);
        RandomNumberGenerator.Fill(salt);
        RandomNumberGenerator.Fill(nonce);
        Span<byte> key = stackalloc byte[32];
        try
        {
            Rfc2898DeriveBytes.Pbkdf2(password, salt, key, BackupWorkFactor, HashAlgorithmName.SHA256);
            using var aes = new AesGcm(key, TagSize);
            aes.Encrypt(nonce, payload, output.AsSpan(PayloadOffset, payload.Length),
                output.AsSpan(PayloadOffset + payload.Length), Magic);
            return output;
        }
        finally
        {
            CryptographicOperations.ZeroMemory(key);
        }
    }

    private static byte[] DecryptJavaArchive(ReadOnlySpan<byte> archive, string pin)
    {
        const int offset = 4 + sizeof(int) + SaltSize + NonceSize;
        if (archive.Length <= offset + TagSize || archive.Length > ArchiveImport.MaximumBytes)
            throw new InvalidDataException("Unsupported or truncated archive.");
        if (pin.Length is < 4 or > 6 || !pin.All(char.IsAsciiDigit))
            throw new AuthenticationTagMismatchException();

        var iterations = BinaryPrimitives.ReadInt32BigEndian(archive[4..]);
        if (iterations is < 10_000 or > 10_000_000)
            throw new InvalidDataException("Unsupported archive work factor.");

        var payload = new byte[archive.Length - offset - TagSize];
        Span<byte> key = stackalloc byte[32];
        try
        {
            // SHA-1 is required solely for reading the original Java PBKDF2 format.
            Rfc2898DeriveBytes.Pbkdf2(pin, archive.Slice(8, SaltSize), key, iterations, HashAlgorithmName.SHA1);
            using var aes = new AesGcm(key, TagSize);
            aes.Decrypt(archive.Slice(8 + SaltSize, NonceSize), archive.Slice(offset, payload.Length),
                archive[^TagSize..], payload, ArchiveMagic);

            using var document = JsonDocument.Parse(payload);
            if (document.RootElement.ValueKind != JsonValueKind.Object)
                throw new InvalidDataException("Unsupported archive content.");
            using var buffer = new MemoryStream();
            using (var json = new Utf8JsonWriter(buffer))
            {
                json.WriteStartObject();
                json.WriteString("app", "il-mio-cedolino");
                foreach (var field in document.RootElement.EnumerateObject())
                    if (!field.NameEquals("app"))
                        field.WriteTo(json);

                json.WriteEndObject();
            }

            try { return buffer.ToArray(); }
            finally { CryptographicOperations.ZeroMemory(buffer.GetBuffer()); }
        }
        finally
        {
            CryptographicOperations.ZeroMemory(payload);
            CryptographicOperations.ZeroMemory(key);
        }
    }

}
