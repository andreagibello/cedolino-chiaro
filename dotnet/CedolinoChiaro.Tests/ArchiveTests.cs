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
    public async Task ClockEntriesAreAtomicAndAnOvernightShiftPreservesTheNote()
    {
        var store = new EncryptedArchiveStore(Path.Combine(directory, "clock.sqlite3"), new TestKeys());
        await store.ImportAsync("""{"app":"il-mio-cedolino","versione":1,"cedolini":{},"diario":{}}"""u8.ToArray(), default);
        var id = Assert.Single(await store.ListAsync(default)).Id;
        var date = new DateOnly(2026, 6, 1);
        await store.SetNoteAsync(id, date, "Nota sintetica", default);

        var clockIn = new DateTime(2026, 6, 1, 21, 0, 0);
        var starts = await Task.WhenAll(store.RecordClockAsync(id, clockIn, true, default),
            store.RecordClockAsync(id, clockIn.AddMinutes(1), true, default));
        Assert.Single(starts, attempt => attempt.Status == DiaryClockStatus.Recorded);
        Assert.Single(starts, attempt => attempt.Status == DiaryClockStatus.EntryAlreadyExists);
        var open = Assert.Single((await new ArchiveContentsReader(store).ReadAsync(id)).Diary);
        Assert.Null(open.End);

        var result = await store.RecordClockAsync(id, new DateTime(2026, 6, 2, 5, 0, 0), false, default);
        Assert.Equal(DiaryClockStatus.Recorded, result.Status);
        Assert.Equal(date, result.Date);
        var closed = Assert.Single((await new ArchiveContentsReader(store).ReadAsync(id)).Diary);
        Assert.Equal(open.Start, closed.Start);
        Assert.Equal(new TimeOnly(5, 0), closed.End);
        Assert.Equal("Nota sintetica", closed.Note);
    }

    [Fact]
    public async Task ReopensStoredPayrollAndLegacyAttendanceDiary()
    {
        var path = Path.Combine(directory, "contents.sqlite3");
        var store = new EncryptedArchiveStore(path, new TestKeys());
        var payload = """
            {"app":"il-mio-cedolino","versione":1,"cedolini":{
                "busta-202604":{"anno":2026,"mese":4,"voci":[{"cat":"Netto","importo":178920},
                    {"cat":"ContributiInps","importo":12500}],"avvisi":["Controlla il periodo"]},
                "pensione":{"voci":[{"cat":"Netto","importo":0}]},"riga-non-valida":null},
              "diario":{
                "2026-04-04":"Nota sintetica",
                "2026-04-03":{"t":"P","e":"08:15","u":"13:15","p":"30","po":"2.5"},
                "2026-02-31":{"e":"09:00"},
                "2026-04-02":{"e":"24:55","p":-5,"po":50}}}
            """u8.ToArray();
        await store.ImportAsync(payload, default);
        var summary = Assert.Single(await store.ListAsync(default));

        var reopened = await new ArchiveContentsReader(new EncryptedArchiveStore(path, new TestKeys()))
            .ReadAsync(summary.Id);

        var current = reopened.Documents[0];
        Assert.Equal(2, reopened.Documents.Count);
        Assert.Equal(new DateOnly(2026, 4, 1), current.Period);
        Assert.Equal("Busta paga", current.Type);
        Assert.Equal(1789.20m, current.DeclaredNet);
        Assert.Equal(125m, Assert.Single(current.Details).Amount);
        Assert.Equal("Controlla il periodo", Assert.Single(current.Warnings));
        Assert.Null(reopened.Documents[1].Period);
        Assert.Equal(0m, reopened.Documents[1].DeclaredNet);

        Assert.Equal(3, reopened.Diary.Count);
        Assert.Equal("Nota sintetica", reopened.Diary[0].Note);
        Assert.Equal(new TimeOnly(8, 15), reopened.Diary[1].Start);
        Assert.Equal(new TimeOnly(13, 15), reopened.Diary[1].End);
        Assert.Equal(30, reopened.Diary[1].BreakMinutes);
        Assert.Equal(2.5m, reopened.Diary[1].LeaveHours);
        Assert.Null(reopened.Diary[2].Start);
        Assert.Null(reopened.Diary[2].BreakMinutes);
        Assert.Null(reopened.Diary[2].LeaveHours);
        Assert.DoesNotContain("Nota sintetica", Encoding.UTF8.GetString(File.ReadAllBytes(path)));
    }

    [Fact]
    public async Task DiaryEditsAreEncryptedAndConcurrentUpdatesPreserveAttendanceAndOriginalImport()
    {
        var path = Path.Combine(directory, "diary.sqlite3");
        var store = new EncryptedArchiveStore(path, new TestKeys());
        var payload = """
            {"app":"il-mio-cedolino","versione":1,"cedolini":{},
             "diario":{"2026-04-04":{"t":"P","e":"08:15","po":"2"},"2026-04-03":"Nota precedente"}}
            """u8.ToArray();
        await store.ImportAsync(payload, default);
        var archive = Assert.Single(await store.ListAsync(default));
        var existing = new DateOnly(2026, 4, 4);
        var legacyNote = new DateOnly(2026, 4, 3);
        var newDay = new DateOnly(2026, 4, 5);
        var otherConnection = new EncryptedArchiveStore(path, new TestKeys());

        await Task.WhenAll(store.SetNoteAsync(archive.Id, existing, "  Prima nota nuova  ", default),
            otherConnection.SetNoteAsync(archive.Id, newDay, "Seconda nota nuova", default));
        await store.SetNoteAsync(archive.Id, legacyNote, null, default);
        Assert.Equal(ArchiveImportStatus.AlreadyPresent, await store.ImportAsync(payload, default));
        var restored = await new ArchiveContentsReader(otherConnection).ReadAsync(archive.Id);
        Assert.Equal(2, restored.Diary.Count);
        Assert.Equal("Seconda nota nuova", restored.Diary[0].Note);
        Assert.Equal("Prima nota nuova", restored.Diary[1].Note);
        Assert.Equal(new TimeOnly(8, 15), restored.Diary[1].Start);
        Assert.Equal(2m, restored.Diary[1].LeaveHours);
        Assert.DoesNotContain("Prima nota nuova", Encoding.UTF8.GetString(File.ReadAllBytes(path)));

        await store.SetNoteAsync(archive.Id, existing, "  ", default);
        var cleared = await new ArchiveContentsReader(otherConnection).ReadAsync(archive.Id);
        Assert.Null(cleared.Diary[1].Note);
        Assert.Equal(new TimeOnly(8, 15), cleared.Diary[1].Start);
    }

    [Fact]
    public async Task PortableExportRestoresEditedNotesAndUsesFreshSaltAndNonce()
    {
        const string password = "Backup sintetico è";
        var firstPath = Path.Combine(directory, "source.sqlite3");
        var secondPath = Path.Combine(directory, "destination.sqlite3");
        var source = new EncryptedArchiveStore(firstPath, new TestKeys());
        var destination = new EncryptedArchiveStore(secondPath, new TestKeys(42));
        var codec = new LegacyBackupReader();
        var importer = new ArchiveImport(codec, source);
        using var original = new MemoryStream(Fixture());
        await importer.ImportAsync(original, Password);
        var selected = Assert.Single(await source.ListAsync(default)).Id;
        await source.SetNoteAsync(selected, new DateOnly(2026, 1, 21), "Nuova nota sintetica", default);

        var exporter = new ArchiveExport(source, codec);
        await Assert.ThrowsAsync<ArgumentException>(() => exporter.ExportAsync(selected, "piccola"));
        var exported = await exporter.ExportAsync(selected, password);
        var duplicate = await exporter.ExportAsync(selected, password);
        Assert.True(exported.AsSpan().StartsWith("CEDB1"u8));
        Assert.False(exported.AsSpan(5, 28).SequenceEqual(duplicate.AsSpan(5, 28)));
        Assert.DoesNotContain("Nuova nota sintetica", Encoding.UTF8.GetString(exported));
        Assert.Throws<AuthenticationTagMismatchException>(() => codec.Decrypt(exported, "Password diversa"));

        using var backup = new MemoryStream(exported);
        Assert.Equal(ArchiveImportStatus.Imported, await new ArchiveImport(codec, destination).ImportAsync(backup, password));
        var imported = Assert.Single(await destination.ListAsync(default));
        Assert.Equal(2, imported.Documents);
        var contents = await new ArchiveContentsReader(destination).ReadAsync(imported.Id);
        Assert.Contains(contents.Diary, day => day.Note == "Nuova nota sintetica");
    }

    [Fact]
    public async Task AttendanceEditsPreserveLegacyNotesAndRejectAnInvalidShift()
    {
        var path = Path.Combine(directory, "attendance.sqlite3");
        var store = new EncryptedArchiveStore(path, new TestKeys());
        var payload = """
            {"app":"il-mio-cedolino","versione":1,"cedolini":{},
             "diario":{"2026-04-04":"Nota sintetica del cartellino"}}
            """u8.ToArray();
        await store.ImportAsync(payload, default);
        var archive = Assert.Single(await store.ListAsync(default));
        var date = new DateOnly(2026, 4, 4);
        var attendance = new DiaryAttendance("P", new TimeOnly(22, 30), new TimeOnly(5, 15), 30, 2.5m);
        await store.SetAttendanceAsync(archive.Id, date, attendance, default);

        await Assert.ThrowsAsync<InvalidDataException>(() =>
            store.SetAttendanceAsync(archive.Id, date, attendance with { BreakMinutes = 500 }, default));
        await Assert.ThrowsAsync<InvalidDataException>(() =>
            store.SetAttendanceAsync(archive.Id, date, attendance with { End = null }, default));

        var reader = new ArchiveContentsReader(new EncryptedArchiveStore(path, new TestKeys()));
        var entry = Assert.Single((await reader.ReadAsync(archive.Id)).Diary);
        Assert.Equal(attendance, entry.Attendance);
        Assert.Equal(TimeSpan.FromMinutes(375), entry.Attendance.WorkedTime);
        Assert.Equal("Nota sintetica del cartellino", entry.Note);
        Assert.DoesNotContain("Nota sintetica del cartellino", Encoding.UTF8.GetString(File.ReadAllBytes(path)));

        await store.SetAttendanceAsync(archive.Id, date, new DiaryAttendance("", null, null, null, null), default);
        var noteOnly = Assert.Single((await reader.ReadAsync(archive.Id)).Diary);
        Assert.Equal("Nota sintetica del cartellino", noteOnly.Note);
        Assert.Equal(TimeSpan.Zero, noteOnly.Attendance.WorkedTime);
    }

    [Fact]
    public async Task MergingAttendancePreservesExistingShiftsAndNotes()
    {
        var path = Path.Combine(directory, "attendance-merge.sqlite3");
        var store = new EncryptedArchiveStore(path, new TestKeys());
        await store.ImportAsync(ArchiveImport.CreateEmptyDiaryPayload(), default);
        var single = Assert.Single(await store.ListAsync(default));
        var existing = new DateOnly(2026, 12, 1);
        var withNote = existing.AddDays(1);
        var work = new DiaryAttendance("", new TimeOnly(8, 0), new TimeOnly(17, 0), 60, null);
        var holiday = new DiaryAttendance("F", null, null, null, null);
        await store.SetAttendanceAsync(single.Id, existing, holiday, default);
        await store.SetNoteAsync(single.Id, withNote, "Nota da conservare", default);

        var imported = new Dictionary<DateOnly, DiaryAttendance> { [existing] = work, [withNote] = work };
        Assert.Equal(new DiaryImportResult(1, 1), await store.ImportAttendanceAsync(single.Id, imported, default));
        Assert.Equal(new DiaryImportResult(0, 2), await store.ImportAttendanceAsync(single.Id, imported, default));
        var loaded = await new ArchiveContentsReader(store).ReadAsync(single.Id);
        Assert.Empty(loaded.Documents);
        Assert.Equal(holiday, Assert.Single(loaded.Diary, day => day.Date == existing).Attendance);
        var saved = Assert.Single(loaded.Diary, day => day.Date == withNote);
        Assert.Equal(work, saved.Attendance);
        Assert.Equal("Nota da conservare", saved.Note);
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
