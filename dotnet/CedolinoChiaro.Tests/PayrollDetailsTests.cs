using System.Text.Json;
using CedolinoChiaro.Application;
using Xunit;

namespace CedolinoChiaro.Tests;

public sealed class PayrollDetailsTests
{
    [Fact]
    public void ReadsZeroBalancesAndOmittedFieldsWithoutInventingAmounts()
    {
        using var sample = JsonDocument.Parse("""
            {"voci":[{"cat":"Straordinari","importo":10050},{"cat":"Straordinari","importo":9050},
                {"cat":"ContributiInps","importo":8000},{"cat":"Tredicesima","importo":null}],
             "extra":{"ferie":{"ferie":{"residui":2550},"rol":{"residui":0},"exfest":null},
                 "tfr":{"retribuzioneUtile":225555},"irpefMese":null}}
            """);
        var details = PayrollDetails.Read(sample.RootElement);

        Assert.Contains(new PayrollDetail("Straordinari", 191m, false), details);
        Assert.Contains(new PayrollDetail("Contributi INPS", 80m, false), details);
        Assert.Contains(new PayrollDetail("Retribuzione utile al TFR", 2255.55m, false), details);
        Assert.Contains(new PayrollDetail("Ferie residue", 25.50m, true), details);
        Assert.Contains(new PayrollDetail("Permessi ROL residui", 0m, true), details);
        Assert.Equal(5, details.Count);
    }
}
