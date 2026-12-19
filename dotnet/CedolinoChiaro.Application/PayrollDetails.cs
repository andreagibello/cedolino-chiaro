using System.Globalization;
using System.Text.Json;

namespace CedolinoChiaro.Application;

public sealed record PayrollDetail(string Name, decimal Amount, bool IsHours);

public static class PayrollDetails
{
    private static readonly InterfaceLanguage Italian = InterfaceText.FindLanguage("it");
    private static readonly CultureInfo EuroCulture = CultureInfo.GetCultureInfo("it-IT");
    private static readonly IReadOnlyDictionary<string, string> TranslationKeys = InterfaceText.Keys
        .Where(key => key.StartsWith("Detail", StringComparison.Ordinal))
        .ToDictionary(key => InterfaceText.Get(Italian, key), StringComparer.Ordinal);

    public static string DisplayName(PayrollDetail detail, InterfaceLanguage language) =>
        TranslationKeys.TryGetValue(detail.Name, out var key) ? InterfaceText.Get(language, key) : detail.Name;

    public static string DisplayAmount(PayrollDetail detail, InterfaceLanguage language) => detail.IsHours
        ? string.Format(language.DateCulture, InterfaceText.Get(language, "NuviHours"), detail.Amount.ToString("N2", language.DateCulture))
        : FormatEuros(detail.Amount);

    internal static string FormatEuros(decimal amount) => amount.ToString("C", EuroCulture);

    private static readonly (string Key, string Label)[] Totals =
    [
        ("TotaleLordo", "Competenze"),
        ("TotaleTrattenute", "Trattenute"),
        ("ContributiInps", "Contributi INPS"),
        ("Irpef", "IRPEF"),
        ("Straordinari", "Straordinari"),
        ("Tredicesima", "Tredicesima"),
        ("Quattordicesima", "Quattordicesima")
    ];

    public static IReadOnlyList<PayrollDetail> Read(JsonElement document)
    {
        var result = new List<PayrollDetail>();
        if (document.TryGetProperty("voci", out var lines) && lines.ValueKind == JsonValueKind.Array)
        {
            foreach (var (key, label) in Totals)
            {
                var values = lines.EnumerateArray().Where(line =>
                        line.ValueKind == JsonValueKind.Object && line.TryGetProperty("cat", out var category) &&
                        category.ValueKind == JsonValueKind.String && category.GetString() == key)
                    .Select(line => Number(line, "importo")).Where(amount => amount.HasValue).ToArray();
                if (values.Length > 0)
                    result.Add(new PayrollDetail(label, values.Sum()!.Value, false));
            }
        }

        if (document.TryGetProperty("extra", out var extra) && extra.ValueKind == JsonValueKind.Object)
        {
            Add(extra, "tfr", "retribuzioneUtile", "Retribuzione utile al TFR", false);
            Add(extra, "tfr", "progressivo", "TFR progressivo indicato", false);
            Add(extra, "irpefMese", "imponibile", "Imponibile fiscale del mese", false);
            if (extra.TryGetProperty("ferie", out var leave) && leave.ValueKind == JsonValueKind.Object)
            {
                Add(leave, "ferie", "residui", "Ferie residue", true);
                Add(leave, "rol", "residui", "Permessi ROL residui", true);
                Add(leave, "exfest", "residui", "Permessi ex festività residui", true);
            }
        }

        return result;

        void Add(JsonElement parent, string section, string property, string label, bool isHours)
        {
            if (parent.TryGetProperty(section, out var fields) && fields.ValueKind == JsonValueKind.Object &&
                Number(fields, property) is { } amount)
                result.Add(new PayrollDetail(label, amount, isHours));
        }
    }

    private static decimal? Number(JsonElement container, string field) =>
        container.TryGetProperty(field, out var number) && number.ValueKind == JsonValueKind.Number &&
        number.TryGetInt64(out var scaled) ? scaled / 100m : null;
}
