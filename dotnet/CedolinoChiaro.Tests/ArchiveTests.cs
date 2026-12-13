using CedolinoChiaro.Application;
using CedolinoChiaro.Core;
using CedolinoChiaro.Infrastructure;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Xunit;

namespace CedolinoChiaro.Tests;

public sealed class ArchiveTests : IDisposable
{
    private const string Password = "Prova sintetica à";
    private readonly string directory = Directory.CreateTempSubdirectory("cedolino-tests-").FullName;

    [Fact]
    public async Task BrowserBackupPersistsBothDocumentsAndDiaryWithoutCleartext()
    {
        var path = Path.Combine(directory, "archive.sqlite3");
        var keys = new TestKeys();
        var store = new EncryptedArchiveStore(path, keys);
        var importer = new ArchiveImport(new LegacyBackupReader(), store);
        using var source = new MemoryStream(Fixture());
        Assert.Equal(ArchiveImportStatus.Imported, await importer.ImportAsync(source, Password));

        var reopened = new EncryptedArchiveStore(path, keys);
        var summary = Assert.Single(await reopened.ListAsync(default));
        Assert.Equal(2, summary.Documents);
        Assert.Equal(1, summary.DiaryEntries);
        using var json = JsonDocument.Parse(await reopened.ReadAsync(summary.Id, default));
        Assert.True(json.RootElement.GetProperty("cedolini").GetProperty("busta-202601")
            .GetProperty("extra").GetProperty("sintetico").GetBoolean());
        Assert.DoesNotContain("Profilo Sintetico", Encoding.UTF8.GetString(File.ReadAllBytes(path)));
        Assert.DoesNotContain("busta-202601", Encoding.UTF8.GetString(File.ReadAllBytes(path)));
        Assert.DoesNotContain("Voce sintetica", Encoding.UTF8.GetString(File.ReadAllBytes(path)));

        var wrongKey = new EncryptedArchiveStore(path, new TestKeys(42));
        await Assert.ThrowsAsync<AuthenticationTagMismatchException>(() => wrongKey.ReadAsync(summary.Id, default));
    }

    [Fact]
    public async Task InternalArchiveProducedByJavaIsReadAndReciphered()
    {
        var path = Path.Combine(directory, "archive.sqlite3");
        var store = new EncryptedArchiveStore(path, new TestKeys());
        var importer = new ArchiveImport(new LegacyBackupReader(), store);
        var fixture = Path.Combine(AppContext.BaseDirectory, "Fixtures", "java-archive.base64");
        using var source = new MemoryStream(Convert.FromBase64String(await File.ReadAllTextAsync(fixture)));

        await Assert.ThrowsAsync<AuthenticationTagMismatchException>(() => importer.ImportAsync(source, "999999"));
        source.Position = 0;
        Assert.Equal(ArchiveImportStatus.Imported, await importer.ImportAsync(source, "127849"));

        var archive = Assert.Single(await store.ListAsync(default));
        Assert.Equal(1, archive.DiaryEntries);
        var report = await new ArchiveReports(store).ReadAsync(archive.Id);
        Assert.Equal(1001m, Assert.Single(report.Years).DeclaredNet);
        Assert.Equal("Pensione", Assert.Single(report.Months).DocumentType);
        Assert.DoesNotContain("Nota sintetica", Encoding.UTF8.GetString(File.ReadAllBytes(path)));
    }

    [Fact]
    public async Task ConcurrentDuplicateImportsProduceOneArchive()
    {
        var store = new EncryptedArchiveStore(Path.Combine(directory, "archive.sqlite3"), new TestKeys());
        var importer = new ArchiveImport(new LegacyBackupReader(), store);
        using var first = new MemoryStream(Fixture());
        using var second = new MemoryStream(Fixture());
        var results = await Task.WhenAll(importer.ImportAsync(first, Password), importer.ImportAsync(second, Password));

        Assert.Contains(ArchiveImportStatus.Imported, results);
        Assert.Contains(ArchiveImportStatus.AlreadyPresent, results);
        Assert.Single(await store.ListAsync(default));
    }

    [Fact]
    public async Task InvalidBackupCannotCreateOrOverwriteAnArchive()
    {
        var path = Path.Combine(directory, "archive.sqlite3");
        var store = new EncryptedArchiveStore(path, new TestKeys());
        var importer = new ArchiveImport(new LegacyBackupReader(), store);
        using var original = new MemoryStream(Fixture());
        await Assert.ThrowsAsync<AuthenticationTagMismatchException>(() => importer.ImportAsync(original, "errata"));
        var changed = Fixture();
        changed[^17] ^= 1;
        using var altered = new MemoryStream(changed);
        await Assert.ThrowsAsync<AuthenticationTagMismatchException>(() => importer.ImportAsync(altered, Password));
        using var truncated = new MemoryStream("CEDB1"u8.ToArray());
        await Assert.ThrowsAsync<InvalidDataException>(() => importer.ImportAsync(truncated, Password));
        await Assert.ThrowsAnyAsync<JsonException>(() => store.ImportAsync("!"u8.ToArray(), default));
        Assert.False(File.Exists(path));
    }

    [Fact]
    public async Task CancelledImportDoesNotWrite()
    {
        var path = Path.Combine(directory, "archive.sqlite3");
        var importer = new ArchiveImport(new LegacyBackupReader(), new EncryptedArchiveStore(path, new TestKeys()));
        using var source = new MemoryStream(Fixture());
        await Assert.ThrowsAnyAsync<OperationCanceledException>(
            () => importer.ImportAsync(source, Password, new CancellationToken(true)));
        Assert.False(File.Exists(path));
    }

    private static byte[] Fixture() => Convert.FromBase64String(
        File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "Fixtures", "legacy-backup.base64")));

    public void Dispose() => Directory.Delete(directory, recursive: true);

    private sealed class TestKeys(byte value = 17) : IArchiveKeyProvider
    {
        public ValueTask<byte[]> GetKeyAsync(CancellationToken cancellationToken) =>
            ValueTask.FromResult(Enumerable.Repeat(value, 32).ToArray());
    }
}
