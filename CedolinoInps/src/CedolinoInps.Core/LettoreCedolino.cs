namespace CedolinoInps.Core;

/// <summary>
/// Trasforma le righe di testo di un cedolino (da PDF, da OCR o incollate) in un <see cref="Cedolino"/>.
/// Non sa da dove arriva il testo: per questo funziona sia con il PDF di MyINPS
/// sia con il testo letto da una foto.
/// </summary>
public static class LettoreCedolino
{
    public static Cedolino Leggi(string testo) =>
        Leggi(testo.Split('\n').Select(r => r.TrimEnd('\r')));

    public static Cedolino Leggi(IEnumerable<string> righe)
    {
        var elenco = righe.Select(r => r.Trim()).Where(r => r.Length > 0).ToList();
        var (mese, anno) = Formato.TrovaPeriodo(elenco);
        var voci = new List<Voce>();

        foreach (var riga in elenco)
        {
            if (!Formato.ProvaSeparaRiga(riga, out var descrizione, out var importo, out var negativo))
                continue;

            var regola = CatalogoVoci.Trova(descrizione);
            voci.Add(regola is null
                // Voce sconosciuta: se ha il segno meno è quasi certamente una trattenuta e la contiamo,
                // così la quadratura resta giusta; resta comunque segnalata come non riconosciuta.
                ? new Voce(descrizione, importo, CategoriaVoce.NonRiconosciuta, negativo ? TipoVoce.Trattenuta : TipoVoce.Informativa)
                : new Voce(descrizione, importo, regola.Categoria, CatalogoVoci.TipoEffettivo(regola, descrizione, negativo)));
        }

        return new Cedolino { Mese = mese, Anno = anno, Voci = voci };
    }
}
