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

    private sealed class SyntheticOcr : IPayrollImageReader
    {
        public Task<PayrollImageText?> RecognizeAsync(byte[] encodedImage, CancellationToken cancellationToken)
        {
            Assert.NotEmpty(encodedImage);
            return Task.FromResult<PayrollImageText?>(new PayrollImageText(220, 300,
            [
                new("NOVEMBRE 2026", 10, 20, 85, 30),
                new("Pensione 1.500,00", 10, 70, 120, 80),
                new("IRPEF 200,00", 10, 100, 100, 110),
                new("Netto 1.300,00", 10, 130, 110, 140),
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
