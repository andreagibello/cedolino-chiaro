using CedolinoChiaro.Application;
using CedolinoChiaro.Infrastructure;
using CedolinoChiaro.Core;
using UglyToad.PdfPig.Content;
using UglyToad.PdfPig.Core;
using UglyToad.PdfPig.Fonts.Standard14Fonts;
using UglyToad.PdfPig.Writer;
using Xunit;

namespace CedolinoChiaro.Tests;

public sealed class LegacyToolsTests
{
    [Fact]
    public void GlossaryFindsItalianAndTranslatedTermsInAllSupportedLanguages()
    {
        foreach (var language in InterfaceText.Languages)
        {
            var glossary = LegacyTools.SearchGlossary(null, language);
            var gross = Assert.Single(glossary, row => row.Term == "Lordo");
            Assert.Contains(gross, LegacyTools.SearchGlossary($"Lordo?", language));
            Assert.Contains(gross, LegacyTools.SearchGlossary(gross.LocalName, language));
        }
    }

    [Fact]
    public void DraftUsesTheChosenRecipientAndDoesNotIncludeOtherPersonalData()
    {
        var draft = LegacyTools.ComposeClarification("  Ore\n straordinarie ", ClarificationReason.Changed, 1);
        Assert.StartsWith("Gentile ufficio del personale,", draft);
        Assert.Contains("«Ore straordinarie» è cambiata", draft);
        Assert.Throws<ArgumentOutOfRangeException>(() => LegacyTools.ComposeClarification(" ", ClarificationReason.Meaning, 0));
    }

    [Fact]
    public void MessageCheckReportsSignalsWithoutReturningTheInput()
    {
        var signals = LegacyTools.MessageSignals("INPS: apri https://example.invalid e inserisci la password entro 24 ore");
        Assert.Contains("ShieldSignalLink", signals);
        Assert.Contains("ShieldSignalCredentials", signals);
        Assert.Contains("ShieldSignalPressure", signals);
        Assert.Empty(LegacyTools.MessageSignals("Buona giornata."));
    }

    [Fact]
    public void ReminderDatesClampMonthEndsAndKeepThisMonthsSeniorityDate()
    {
        Assert.Equal(new DateOnly(2028, 2, 29), LegacyTools.NextPayDate(31, new DateOnly(2028, 2, 1)));
        Assert.Equal(new DateOnly(2026, 4, 30), LegacyTools.NextPayDate(31, new DateOnly(2026, 4, 26)));
        Assert.Equal(new DateOnly(2026, 9, 1), LegacyTools.NextSeniorityMonth(
            new DateOnly(2023, 9, 15), 36, new DateOnly(2026, 9, 28)));
        Assert.Null(LegacyTools.NextSeniorityMonth(DateOnly.MaxValue, 36, DateOnly.MaxValue));
        Assert.Contains("DTSTART;VALUE=DATE:20280430\r\n", LegacyTools.ExportReminder(
            new DateOnly(2028, 4, 30), false, DateTimeOffset.UnixEpoch));
    }

    [Fact]
    public void ArchiveExportKeepsDetailsAndMakesDocumentTextInertInSpreadsheets()
    {
        var document = new ArchivedPayroll(new DateOnly(2026, 2, 1), "Busta paga", 1500m, [], [])
        {
            LineItems = [new("  =1+1", "Lordo", 1900.20m), new("Indennità; pasto", "Altro", 25m)]
        };

        var csv = ArchiveSpreadsheet.Export([document]);
        Assert.Contains("2026-02", csv);
        Assert.Contains("\"'  =1+1\"", csv);
        Assert.Contains("\"Indennità; pasto\"", csv);
        Assert.Contains("1900,20", csv);
    }

    [Fact]
    public void ScenariosUseTwelveMonthsOfOvertimeAndTheChosenSalaryPaymentsForRaises()
    {
        Assert.Equal(32400m, PayrollScenarios.Overtime(30000m, 10m, 16m, 25m));
        Assert.Equal(31300m, PayrollScenarios.Raise(30000m, 100m, 13));
        Assert.Equal(22500m, PayrollScenarios.PartTime(30000m, 75m));
    }

    [Fact]
    public async Task ReadsASyntheticCertificateAndComparesOnlySupportedArchiveValues()
    {
        var pdf = new PdfDocumentBuilder();
        var font = pdf.AddStandard14Font(Standard14Font.Helvetica);
        var page = pdf.AddPage(PageSize.A4);
        page.AddText("Certificazione Unica 2026", 12, new PdfPoint(50, 780), font);
        page.AddText("Redditi di lavoro dipendente", 10, new PdfPoint(50, 730), font);
        page.AddText("12000,00", 10, new PdfPoint(50, 712), font);
        page.AddText("Ritenute IRPEF", 10, new PdfPoint(50, 670), font);
        page.AddText("1350,00", 10, new PdfPoint(50, 652), font);
        using var data = new MemoryStream(pdf.Build());
        var result = await new PdfPayrollReader().ReadCertificateAsync(data, default);
        Assert.Equal(2025, result.IncomeYear);
        Assert.Equal(12000m, result.Income);
        Assert.Equal(1350m, result.IncomeTax);

        var incompleteArchive = new ArchivedPayroll(new DateOnly(2025, 11, 1), "Busta paga", 1000m, [], [])
        { FiscalYear = new(11000m, 1200m) };
        var december = incompleteArchive with { Period = new DateOnly(2025, 12, 1), FiscalYear = new(12000m, 1350m) };
        Assert.All(TaxCertificateComparison.Compare(result, [incompleteArchive]), row => Assert.Null(row.ArchiveAmount));
        Assert.All(TaxCertificateComparison.Compare(result, [incompleteArchive, december]),
            row => Assert.Equal(row.CertificateAmount, row.ArchiveAmount));
    }
}
