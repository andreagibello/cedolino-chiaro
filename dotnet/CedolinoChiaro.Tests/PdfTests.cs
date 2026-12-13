using CedolinoChiaro.Application;
using CedolinoChiaro.Infrastructure;
using Xunit;

namespace CedolinoChiaro.Tests;

public sealed class PdfTests
{
    [Theory]
    [InlineData("busta-nov2025.pdf", 2025, 11)]
    [InlineData("coop-mar2026-ok.pdf", 2026, 3)]
    public async Task RecognizesSyntheticPayrollFormats(string fixture, int year, int month)
    {
        await using var stream = File.OpenRead(Path.Combine(AppContext.BaseDirectory, "Fixtures", fixture));
        var review = await new PdfPayrollReader().ReadAsync(stream, default);
        Assert.Equal(0, review.PagesWithoutText);
        var document = Assert.Single(review.Documents.EnumerateArray());
        Assert.Equal("busta", document.GetProperty("tipoDoc").GetString());
        Assert.Equal(year, document.GetProperty("anno").GetInt32());
        Assert.Equal(month, document.GetProperty("mese").GetInt32());
        Assert.True(document.GetProperty("nettoDichiarato").GetInt64() > 0);

        var report = ArchiveReports.Build(review.CreateArchivePayload());
        Assert.Equal(year, Assert.Single(report.Years).Year);
        Assert.Equal(month, Assert.Single(report.Months).Month);
        Assert.Contains("Busta paga", report.ToCsv());
    }

    [Fact]
    public async Task RefusesNonPdfInput()
    {
        using var input = new MemoryStream("documento sintetico"u8.ToArray());
        await Assert.ThrowsAsync<InvalidDataException>(() => new PdfPayrollReader().ReadAsync(input, default));
    }
}
