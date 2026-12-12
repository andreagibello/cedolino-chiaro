using System.Globalization;
using System.Text.RegularExpressions;

namespace CedolinoInps.Core;

/// <summary>Numeri, importi e mesi all'italiana, senza dipendere dalla cultura del sistema.</summary>
public static class Formato
{
    private static readonly NumberFormatInfo Italiano = new()
    {
        NumberDecimalSeparator = ",",
        NumberGroupSeparator = ".",
        NumberGroupSizes = new[] { 3 },
        NegativeSign = "-"
    };

    private static readonly string[] Mesi =
    {
        "gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno",
        "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"
    };

    // Importo in fondo alla riga: "1.234,56", "-12,30", "12,30-", "€ 12,30".
    private static readonly Regex ImportoFinale = new(
        @"(?<meno>-)?\s*(?:€|EUR)?\s*(?<num>\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2})\s*(?<menoDopo>-)?\s*(?:€|EUR)?\s*$",
        RegexOptions.Compiled | RegexOptions.CultureInvariant);

    private static readonly Regex MeseAnno = new(
        @"\b(?<mese>gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\s+(?<anno>(?:19|20)\d{2})\b",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    public static string Euro(decimal importo) => importo.ToString("N2", Italiano) + " €";

    /// <summary>Con il segno davanti: "+18,40 €" / "-245,80 €".</summary>
    public static string EuroConSegno(decimal importo) =>
        (importo >= 0 ? "+" : "-") + Euro(Math.Abs(importo));

    public static string NomeMese(int mese) => Mesi[mese - 1];

    /// <summary>
    /// Separa una riga in descrizione e importo finale.
    /// Restituisce false se la riga non termina con un importo.
    /// </summary>
    public static bool ProvaSeparaRiga(string riga, out string descrizione, out decimal importo, out bool negativo)
    {
        descrizione = "";
        importo = 0;
        negativo = false;

        var m = ImportoFinale.Match(riga);
        if (!m.Success) return false;

        descrizione = riga[..m.Index].Trim().TrimEnd(':', '.', '€', ' ', '\t');
        if (descrizione.Length == 0 || !descrizione.Any(char.IsLetter)) return false;

        importo = decimal.Parse(m.Groups["num"].Value, NumberStyles.Number, Italiano);
        negativo = m.Groups["meno"].Success || m.Groups["menoDopo"].Success;
        return true;
    }

    public static (int? Mese, int? Anno) TrovaPeriodo(IEnumerable<string> righe)
    {
        foreach (var riga in righe)
        {
            var m = MeseAnno.Match(riga);
            if (m.Success)
            {
                var mese = Array.IndexOf(Mesi, m.Groups["mese"].Value.ToLowerInvariant()) + 1;
                return (mese, int.Parse(m.Groups["anno"].Value, CultureInfo.InvariantCulture));
            }
        }
        return (null, null);
    }
}
