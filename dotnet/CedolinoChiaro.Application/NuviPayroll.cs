using System.Globalization;

namespace CedolinoChiaro.Application;

public sealed record NuviTopic(string Title, string Explanation, IReadOnlyList<string> DetailNames);

public static class NuviPayroll
{
    private static readonly CultureInfo Italian = CultureInfo.GetCultureInfo("it-IT");

    public static IReadOnlyList<NuviTopic> Topics { get; } = Array.AsReadOnly<NuviTopic>(
    [
        new("Netto", "Il netto è l’importo indicato per il pagamento, dopo le trattenute.", []),
        new("Competenze e trattenute", "Le competenze sono le somme riconosciute. Le trattenute sono gli importi sottratti.", ["Competenze", "Trattenute"]),
        new("IRPEF e contributi", "L’IRPEF è l’imposta sul reddito. I contributi previdenziali finanziano tutele come la pensione.", ["IRPEF", "Contributi INPS"]),
        new("Ferie e permessi", "Il cedolino può indicare il saldo di ferie, ROL e permessi per ex festività. Un saldo negativo può indicare ore già usate in anticipo.", ["Ferie residue", "Permessi ROL residui", "Permessi ex festività residui"]),
        new("Straordinari", "Lo straordinario è lavoro oltre l’orario ordinario. La maggiorazione dipende dal contratto.", ["Straordinari"]),
        new("TFR", "Il trattamento di fine rapporto matura nel corso del lavoro. Se il cedolino riporta un progressivo, la cifra si riferisce al periodo indicato nel documento.", ["Retribuzione utile al TFR", "TFR progressivo indicato"]),
        new("Tredicesima e quattordicesima", "Sono mensilità aggiuntive. Maturazione, pagamento e diritto alla quattordicesima dipendono dal contratto.", ["Tredicesima", "Quattordicesima"])
    ]);

    public static string Explain(NuviTopic topic, ArchivedPayroll document)
    {
        var lines = topic.DetailNames.Count == 0
            ? document.DeclaredNet is { } net ? [$"Netto dichiarato {net.ToString("C", Italian)}"] : Array.Empty<string>()
            : document.Details.Where(detail => topic.DetailNames.Contains(detail.Name, StringComparer.Ordinal))
                .Select(detail => $"{detail.Name} {Format(detail)}").ToArray();

        var period = document.Period?.ToString("MMMM yyyy", Italian);
        var heading = period is null ? "Nel documento selezionato" : $"Nel documento selezionato di {period}";
        var result = lines.Length == 0 ? heading + " questa informazione non è disponibile."
            : heading + "\n" + string.Join("\n", lines);
        if (document.Warnings.Count > 0)
            result += "\nControlla gli avvisi del documento prima di usare gli importi.";
        return topic.Explanation + "\n\n" + result;
    }

    private static string Format(PayrollDetail detail) => detail.IsHours
        ? detail.Amount.ToString("N2", Italian) + " ore"
        : detail.Amount.ToString("C", Italian);
}
