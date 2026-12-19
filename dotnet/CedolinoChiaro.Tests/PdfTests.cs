using CedolinoChiaro.Application;
using CedolinoChiaro.Infrastructure;
using Xunit;

namespace CedolinoChiaro.Tests;

public sealed class PdfTests
{
    [Theory]
    [InlineData("busta-nov2025.pdf", 2025, 11, 144700)]
    [InlineData("coop-mar2026-ok.pdf", 2026, 3, 179200)]
    public async Task RecognizesSyntheticPayrollFormats(string fixture, int year, int month, int netCents)
    {
        await using var stream = File.OpenRead(Path.Combine(AppContext.BaseDirectory, "Fixtures", fixture));
        var review = await new PdfPayrollReader().ReadAsync(stream, default);
        Assert.Equal(0, review.PagesWithoutText);
        var document = Assert.Single(review.Documents.EnumerateArray());
        Assert.Equal("busta", document.GetProperty("tipoDoc").GetString());
        Assert.Equal(year, document.GetProperty("anno").GetInt32());
        Assert.Equal(month, document.GetProperty("mese").GetInt32());
        Assert.Equal(netCents, document.GetProperty("nettoDichiarato").GetInt64());

        var report = ArchiveReports.Build(review.CreateArchivePayload());
        Assert.Equal(year, Assert.Single(report.Years).Year);
        Assert.Equal(month, Assert.Single(report.Months).Month);
        Assert.Contains("Busta paga", report.ToCsv());
    }

    [Theory]
    [InlineData("cartellino2.pdf", 0, 2025, 9)]
    [InlineData("misto2.pdf", 1, 2026, 8)]
    public async Task RecognizesAttendanceAndPayrollInTheSamePdf(string fixture, int payslips, int year, int loggedHours)
    {
        await using var stream = File.OpenRead(Path.Combine(AppContext.BaseDirectory, "Fixtures", fixture));
        var review = await new PdfPayrollReader().ReadAsync(stream, default);
        Assert.Equal(payslips, review.RecognizedCount);
        var sheet = Assert.Single(review.AttendanceSheets);
        Assert.Equal(new DateOnly(year, 11, 1), sheet.Period);
        var workDay = Assert.Single(sheet.Days, day => day.Day == 12);
        Assert.Equal(TimeSpan.FromHours(loggedHours), workDay.Attendance.WorkedTime);

        Assert.True(review.CanArchive);
        using var snapshot = System.Text.Json.JsonDocument.Parse(review.CreateArchivePayload());
        var savedDay = snapshot.RootElement.GetProperty("diario").GetProperty($"{year}-11-12");
        Assert.Equal(0 == payslips ? "21:00" : "08:00", savedDay.GetProperty("e").GetString());
        Assert.Equal(payslips, snapshot.RootElement.GetProperty("cedolini").EnumerateObject().Count());

        var newPeriod = review.WithAttendancePeriod(0, new DateOnly(2026, 12, 12));
        using var corrected = System.Text.Json.JsonDocument.Parse(newPeriod.CreateArchivePayload());
        Assert.True(corrected.RootElement.GetProperty("diario").TryGetProperty("2026-12-05", out _));
    }

    [Fact]
    public void InvalidMonthAndConflictingAttendanceCannotBeArchived()
    {
        using var documents = System.Text.Json.JsonDocument.Parse("[]");
        var entry = new PdfAttendanceDay(31, new DiaryAttendance("F", null, null, null, null));
        var review = new PdfReview(documents.RootElement, 0, 1)
        {
            AttendanceSheets = [new PdfAttendanceSheet(null, [entry], 0)]
        };
        Assert.False(review.CanArchive);
        Assert.False(review.WithAttendancePeriod(0, new DateOnly(2026, 2, 1)).CanArchive);
        Assert.True(review.WithAttendancePeriod(0, new DateOnly(2026, 3, 1)).CanArchive);

        var sheet = new PdfAttendanceSheet(new DateOnly(2026, 3, 1), [entry], 0);
        var conflicting = sheet with { Days = [entry with { Attendance = entry.Attendance with { Kind = "M" } }] };
        Assert.False((review with { AttendanceSheets = [sheet, conflicting] }).CanArchive);
    }

    [Fact]
    public void CorrectedPeriodUpdatesOnlyTheSelectedDocumentAndKeepsSameMonthEntries()
    {
        using var original = System.Text.Json.JsonDocument.Parse("""
            [{"tipoDoc":"busta","anno":null,"mese":null,"chiave":null,"periodo":"non rilevato",
              "nettoDichiarato":150000,"voci":[{"cat":"Netto","importo":150000}]},
             {"tipoDoc":"busta","anno":2026,"mese":4,"chiave":202604,"periodo":"aprile 2026",
              "nettoDichiarato":19000,"voci":[{"cat":"Netto","importo":19000}]}]
            """);
        var review = new PdfReview(original.RootElement, 0, 2);
        Assert.False(review.CanArchive);
        Assert.Null(review.GetPeriod(0));

        var corrected = review.WithPeriod(0, new DateOnly(2026, 4, 8));
        Assert.True(corrected.CanArchive);
        Assert.Null(review.GetPeriod(0));
        Assert.Equal(new DateOnly(2026, 4, 1), corrected.GetPeriod(0));
        Assert.True(System.Text.Json.JsonElement.DeepEquals(original.RootElement[1], corrected.Documents[1]));

        using var saved = System.Text.Json.JsonDocument.Parse(corrected.CreateArchivePayload());
        Assert.True(saved.RootElement.GetProperty("cedolini").TryGetProperty("busta-202604", out _));
        Assert.True(saved.RootElement.GetProperty("cedolini").TryGetProperty("busta-202604-2", out _));
        Assert.Equal(1690m, Assert.Single(ArchiveReports.Build(corrected.CreateArchivePayload()).Months).DeclaredNet);
        Assert.False((corrected with { PagesWithoutText = 1 }).CanArchive);
    }

    [Fact]
    public async Task ImageOnlyPdfUsesOfflineOcrAdapterWhenAvailable()
    {
        var fixture = Path.Combine(AppContext.BaseDirectory, "Fixtures", "simple-scan.base64");
        using var input = new MemoryStream(Convert.FromBase64String(await File.ReadAllTextAsync(fixture)));
        var review = await new PdfPayrollReader(new SyntheticOcr()).ReadAsync(input, default);
        Assert.Equal(1, review.OcrPages);
        Assert.Equal(0, review.PagesWithoutText);
        var document = Assert.Single(review.Documents.EnumerateArray());
        Assert.Equal(130000, document.GetProperty("nettoDichiarato").GetInt64());

        input.Position = 0;
        var withoutOcr = await new PdfPayrollReader().ReadAsync(input, default);
        Assert.Equal(0, withoutOcr.RecognizedCount);
        Assert.Equal(1, withoutOcr.PagesWithoutText);
    }

    [Theory]
    [InlineData("Netto 1.300,00", null)]
    [InlineData("Netto 1.030,00", "quadratura")]
    [InlineData("Fine del cedolino", "netto")]
    public async Task PhotoMustReconcileBeforeItCanBeArchived(string lastLine, string? problem)
    {
        using var photo = new MemoryStream([1]);
        var review = await new PdfPayrollReader(new SyntheticOcr(lastLine)).ReadPhotoAsync(photo, default);
        Assert.True(review.FromPhoto);
        Assert.Equal(problem, review.PayrollReadIssue);
        Assert.Equal(problem is not null, review.NeedsNewPhoto);
        Assert.Equal(problem is null, review.CanArchive);
        if (problem is not null)
        {
            Assert.Throws<InvalidDataException>(() => review.CreateArchivePayload());
            Assert.True(review.WithPeriod(0, new DateOnly(2026, 12, 1)).NeedsNewPhoto);
        }
    }

    [Fact]
    public async Task UnreadablePhotoRequiresAnotherPhotoInsteadOfAnEmptyPreview()
    {
        using var photo = new MemoryStream([1]);
        var review = await new PdfPayrollReader(new BlankOcr()).ReadPhotoAsync(photo, default);
        Assert.True(review.NeedsNewPhoto);
        Assert.Equal(0, review.RecognizedCount);
        Assert.False(review.CanArchive);
    }

    [Theory]
    [InlineData("[null]")]
    [InlineData("[{\"anno\":2026,\"mese\":12,\"tipoDoc\":\"busta\"}]")]
    [InlineData("[{\"anno\":2026,\"mese\":12,\"chiave\":202612}]")]
    [InlineData("[{\"anno\":2026,\"mese\":12,\"chiave\":202612,\"tipoDoc\":123}]")]
    public void MalformedPayrollCannotBeArchived(string json)
    {
        using var documents = System.Text.Json.JsonDocument.Parse(json);
        var review = new PdfReview(documents.RootElement, 0, 1) { FromPhoto = true };
        Assert.False(review.CanArchive);
        Assert.Throws<InvalidDataException>(() => review.CreateArchivePayload());
    }

    private sealed class BlankOcr : IPayrollImageReader
    {
        public Task<PayrollImageText?> RecognizeAsync(byte[] encodedImage, CancellationToken cancellationToken) =>
            Task.FromResult<PayrollImageText?>(null);
    }

    private sealed class SyntheticOcr(string lastLine = "Netto 1.300,00") : IPayrollImageReader
    {
        public Task<PayrollImageText?> RecognizeAsync(byte[] encodedImage, CancellationToken cancellationToken)
        {
            Assert.NotEmpty(encodedImage);
            return Task.FromResult<PayrollImageText?>(new PayrollImageText(220, 300,
            [
                new("NOVEMBRE 2026", 10, 20, 85, 30),
                new("Pensione 1.500,00", 10, 70, 120, 80),
                new("IRPEF 200,00", 10, 100, 100, 110),
                new(lastLine, 10, 130, 110, 140),
            ]));
        }
    }

    [Fact]
    public async Task RefusesNonPdfInput()
    {
        using var input = new MemoryStream("documento sintetico"u8.ToArray());
        await Assert.ThrowsAsync<InvalidDataException>(() => new PdfPayrollReader().ReadAsync(input, default));
    }
}
