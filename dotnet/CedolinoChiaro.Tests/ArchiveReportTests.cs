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
}
