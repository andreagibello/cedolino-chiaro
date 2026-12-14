using CedolinoChiaro.Application;
using Xunit;

namespace CedolinoChiaro.Tests;

public sealed class NuviPayrollTests
{
    [Fact]
    public void ExplainsTheSelectedDocumentAndKeepsHoursSeparateFromMoney()
    {
        var document = new ArchivedPayroll(new DateOnly(2026, 11, 1), "busta", 1200m,
            [new("Ferie residue", 0m, true), new("Permessi ROL residui", -2m, true), new("IRPEF", 150m, false)], []);
        var answer = NuviPayroll.Explain(Topic("Ferie e permessi"), document);
        Assert.Contains("novembre 2026", answer);
        Assert.Contains("Ferie residue 0,00 ore", answer);
        Assert.Contains("Permessi ROL residui -2,00 ore", answer);
        Assert.DoesNotContain("IRPEF", answer);
    }

    [Fact]
    public void ReportsMissingDataAndKeepsWarningsVisible()
    {
        var document = new ArchivedPayroll(null, "pensione", null, [], ["Verifica i totali"]);
        var answer = NuviPayroll.Explain(Topic("Netto"), document);
        Assert.Contains("non è disponibile", answer);
        Assert.DoesNotContain("0,00", answer);
        Assert.Contains("Controlla gli avvisi", answer);
    }

    private static NuviTopic Topic(string title) => Assert.Single(NuviPayroll.Topics, topic => topic.Title == title);
}
