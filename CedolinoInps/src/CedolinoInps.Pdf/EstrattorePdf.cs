using CedolinoInps.Core;
using UglyToad.PdfPig;
using UglyToad.PdfPig.Content;

namespace CedolinoInps.Pdf;

/// <summary>
/// Legge il PDF del cedolino scaricato da MyINPS e lo ricompone in righe di testo,
/// pronte per <see cref="LettoreCedolino"/>. Tutto in locale: nessun dato esce dal telefono.
/// </summary>
public static class EstrattorePdf
{
    /// <summary>Tolleranza verticale (in punti PDF) per considerare due parole sulla stessa riga.</summary>
    public const double TolleranzaRiga = 2.5;

    public static Cedolino LeggiCedolino(string percorso)
    {
        using var stream = File.OpenRead(percorso);
        return LeggiCedolino(stream);
    }

    public static Cedolino LeggiCedolino(Stream pdf) => LettoreCedolino.Leggi(EstraiRighe(pdf));

    public static List<string> EstraiRighe(Stream pdf)
    {
        var righe = new List<string>();
        using var documento = PdfDocument.Open(pdf);

        foreach (var pagina in documento.GetPages())
            righe.AddRange(RigheDellaPagina(pagina));

        return righe;
    }

    /// <summary>
    /// Raggruppa le parole per altezza sulla pagina (dall'alto in basso) e le ordina da sinistra a destra.
    /// Così "IRPEF" a sinistra e "245,80" nella colonna degli importi finiscono sulla stessa riga.
    /// </summary>
    private static IEnumerable<string> RigheDellaPagina(Page pagina)
    {
        var parole = pagina.GetWords()
            .Where(p => !string.IsNullOrWhiteSpace(p.Text))
            .OrderByDescending(p => p.BoundingBox.Bottom)
            .ToList();

        var gruppi = new List<List<Word>>();
        foreach (var parola in parole)
        {
            var gruppo = gruppi.LastOrDefault();
            if (gruppo is not null && Math.Abs(gruppo[0].BoundingBox.Bottom - parola.BoundingBox.Bottom) <= TolleranzaRiga)
                gruppo.Add(parola);
            else
                gruppi.Add(new List<Word> { parola });
        }

        return gruppi.Select(g => string.Join(" ", g.OrderBy(p => p.BoundingBox.Left).Select(p => p.Text)));
    }
}
