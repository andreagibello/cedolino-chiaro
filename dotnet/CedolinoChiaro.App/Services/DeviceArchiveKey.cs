using CedolinoChiaro.Application;
using System.Security.Cryptography;

namespace CedolinoChiaro.App.Services;

public sealed class DeviceArchiveKey(string archivePath) : IArchiveKeyProvider
{
    private const string KeyName = "archive-key-v1";
    private readonly SemaphoreSlim mutex = new(1, 1);

    public async ValueTask<byte[]> GetKeyAsync(CancellationToken cancellationToken)
    {
        await mutex.WaitAsync(cancellationToken).ConfigureAwait(false);
        try
        {
            var stored = await SecureStorage.Default.GetAsync(KeyName).ConfigureAwait(false);
            if (stored is not null)
                return Convert.FromBase64String(stored);

            if (File.Exists(archivePath))
                throw new CryptographicException("The encryption key for this archive is unavailable.");

            var key = RandomNumberGenerator.GetBytes(32);
            try
            {
                await SecureStorage.Default.SetAsync(KeyName, Convert.ToBase64String(key)).ConfigureAwait(false);
                return key;
            }
            catch
            {
                CryptographicOperations.ZeroMemory(key);
                throw;
            }
        }
        finally
        {
            mutex.Release();
        }
    }
}
