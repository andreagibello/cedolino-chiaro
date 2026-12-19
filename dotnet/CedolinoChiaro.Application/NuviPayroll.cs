using System.Globalization;

namespace CedolinoChiaro.Application;

public sealed record NuviTopic(string Title, string Explanation, IReadOnlyList<string> DetailNames);

public static class NuviPayroll
{
    private static readonly (string Title, string Explanation, string[] Details)[] TopicKeys =
    [
        ("NuviNet", "NuviNetHelp", []),
        ("NuviEarnings", "NuviEarningsHelp", ["Competenze", "Trattenute"]),
        ("NuviTax", "NuviTaxHelp", ["IRPEF", "Contributi INPS"]),
        ("NuviLeave", "NuviLeaveHelp", ["Ferie residue", "Permessi ROL residui", "Permessi ex festività residui"]),
        ("DetailOvertime", "NuviOvertimeHelp", ["Straordinari"]),
        ("NuviTfr", "NuviTfrHelp", ["Retribuzione utile al TFR", "TFR progressivo indicato"]),
        ("NuviExtraPay", "NuviExtraPayHelp", ["Tredicesima", "Quattordicesima"])
    ];

    public static IReadOnlyList<NuviTopic> Topics { get; } = GetTopics(InterfaceText.FindLanguage("it"));

    public static IReadOnlyList<NuviTopic> GetTopics(InterfaceLanguage language) => TopicKeys
        .Select(topic => new NuviTopic(InterfaceText.Get(language, topic.Title), InterfaceText.Get(language, topic.Explanation),
            Array.AsReadOnly(topic.Details)))
        .ToArray();

    public static string Explain(NuviTopic topic, ArchivedPayroll document, InterfaceLanguage? language = null)
    {
        language ??= InterfaceText.FindLanguage("it");
        var lines = topic.DetailNames.Count == 0
            ? document.DeclaredNet is { } net
                ? [$"{InterfaceText.Get(language, "NuviDeclaredNet")} {PayrollDetails.FormatEuros(net)}"]
                : Array.Empty<string>()
            : document.Details.Where(detail => topic.DetailNames.Contains(detail.Name, StringComparer.Ordinal))
                .Select(detail => $"{PayrollDetails.DisplayName(detail, language)} {PayrollDetails.DisplayAmount(detail, language)}").ToArray();

        var culture = language.DateCulture;
        var heading = document.Period is { } period
            ? string.Format(culture, InterfaceText.Get(language, "NuviPeriod"), period.ToString("MMMM yyyy", culture))
            : InterfaceText.Get(language, "NuviSelected");
        var result = heading + "\n" + (lines.Length == 0 ? InterfaceText.Get(language, "NuviUnavailable") : string.Join("\n", lines));
        if (document.Warnings.Count > 0)
            result += "\n" + InterfaceText.Get(language, "NuviReviewWarnings");
        return topic.Explanation + "\n\n" + result;
    }
}
