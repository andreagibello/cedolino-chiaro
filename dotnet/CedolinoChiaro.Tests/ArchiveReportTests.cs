using CedolinoChiaro.Application;
using Xunit;

namespace CedolinoChiaro.Tests;

public sealed class ArchiveReportTests
{
    [Fact]
    public void MonthComparisonUsesTheActualPreviousMonthAndSameDocumentType()
    {
        var december = new MonthlyNet(2025, 12, "Busta paga", 2, 2200m);
        var january = new MonthlyNet(2026, 1, "Busta paga", 1, 1500m);
        var februaryPension = new MonthlyNet(2026, 2, "Pensione", 1, 1100m);
        var march = new MonthlyNet(2026, 3, "Busta paga", 1, 1550m);
        var report = new ArchiveReport([march, februaryPension, january, december], [], 0);

        Assert.Equal(-700m, report.ComparePreviousMonth(january));
        Assert.Null(report.ComparePreviousMonth(march));
        Assert.Null(report.ComparePreviousMonth(februaryPension));
    }

    [Fact]
    public void BuildAggregatesVerifiedPeriodsAndSeparatesDocumentTypes()
    {
        var payload = System.Text.Encoding.UTF8.GetBytes("""
            {"cedolini":{
              "busta-1":{"anno":2026,"mese":1,"voci":[{"cat":"Netto","importo":150050}]},
              "busta-2":{"anno":2026,"mese":1,"voci":[{"cat":"Netto","importo":-5000}]},
              "busta-3":{"anno":2026,"mese":2,"voci":[{"cat":"Netto","importo":0}]},
              "pensione-1":{"anno":2026,"mese":1,"voci":[{"cat":"Netto","importo":90000}]},
              "busta-4":{"anno":2026,"mese":13,"voci":[{"cat":"Netto","importo":100}]},
              "busta-5":{"anno":2026,"mese":2,"voci":[{"cat":"Netto","importo":"100"}]}
            }}
            """);

        var report = ArchiveReports.Build(payload);
        Assert.Equal(2, report.DocumentsWithoutVerifiedPeriodOrNet);
        Assert.Equal(3, report.Months.Count);
        var salary = Assert.Single(report.Years.Where(row => row.DocumentType == "Busta paga"));
        Assert.Equal(2, salary.Months);
        Assert.Equal(3, salary.Documents);
        Assert.Equal(1450.50m, salary.DeclaredNet);
        var pension = Assert.Single(report.Years.Where(row => row.DocumentType == "Pensione"));
        Assert.Equal(900m, pension.DeclaredNet);
        Assert.Contains("2026;01;Busta paga;2;1450,50", report.ToCsv());
    }

    [Fact]
    public void ComparisonAtMinimumSupportedYearReturnsNull()
    {
        var first = new MonthlyNet(1900, 1, "Busta paga", 1, 100m);
        var report = new ArchiveReport([first], [], 0);
        Assert.Null(report.ComparePreviousMonth(first));
    }
}
