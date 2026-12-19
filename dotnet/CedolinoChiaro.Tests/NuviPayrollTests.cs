using CedolinoChiaro.Application;
using Xunit;

namespace CedolinoChiaro.Tests;

public sealed class NuviPayrollTests
{
    [Fact]
    public void TranslatesTheAnswerWithoutChangingWhichPayrollFieldsAreSelected()
    {
        var language = InterfaceText.FindLanguage("en");
        var topic = Assert.Single(NuviPayroll.GetTopics(language), item => item.Title == "Holiday and leave");
        var document = new ArchivedPayroll(new DateOnly(2026, 11, 1), "busta", 1200m,
            [new("Ferie residue", 4.5m, true), new("Permessi ROL residui", -2m, true), new("IRPEF", 150m, false)],
            ["Review the totals"]);

        var answer = NuviPayroll.Explain(topic, document, language);
        Assert.Contains("November 2026", answer);
        Assert.Contains("Remaining holiday 4.50 h", answer);
        Assert.Contains("Remaining ROL leave -2.00 h", answer);
        Assert.Contains("Check the document warnings", answer);
        Assert.DoesNotContain("IRPEF", answer);
        Assert.DoesNotContain("Ferie residue", answer);
    }

    [Fact]
    public void AllSupportedLanguagesCanExplainEveryTopic()
    {
        var document = new ArchivedPayroll(new DateOnly(2026, 11, 1), "busta", 1200m,
            [new("Ferie residue", 4.5m, true)], []);
        foreach (var language in InterfaceText.Languages)
        {
            var topics = NuviPayroll.GetTopics(language);
            Assert.Equal(7, topics.Count);
            Assert.All(topics, topic => Assert.Contains(topic.Explanation, NuviPayroll.Explain(topic, document, language)));
        }
    }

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
