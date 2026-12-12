namespace CedolinoInps.Core;

public sealed record Variazione(
    CategoriaVoce Categoria,
    string Nome,
    decimal ImportoPrima,
    decimal ImportoDopo,
    /// <summary>Quanto questa variazione sposta il netto (positivo = prendi di più).</summary>
    decimal EffettoSulNetto,
    string Messaggio);

public sealed record Confronto(
    Cedolino Precedente,
    Cedolino Attuale,
    decimal DifferenzaNetto,
    string Riepilogo,
    IReadOnlyList<Variazione> Variazioni,
    /// <summary>Parte della differenza che le voci riconosciute non spiegano (0 se tutto torna).</summary>
    decimal NonSpiegato);

/// <summary>Produce le frasi semplici da mostrare (o leggere ad alta voce) all'utente.</summary>
public static class Spiegatore
{
    /// <summary>Una frase per ogni voce del cedolino.</summary>
    public static IEnumerable<string> SpiegaVoci(Cedolino c)
    {
        foreach (var v in c.Voci)
        {
            if (v.Categoria == CategoriaVoce.NonRiconosciuta)
            {
                yield return $"{v.DescrizioneOriginale}: {Formato.Euro(v.Importo)}. Questa voce non la conosco ancora: chiedi al patronato o a un familiare.";
                continue;
            }
            var regola = CatalogoVoci.Per(v.Categoria)!;
            if (v.Categoria == CategoriaVoce.ConguaglioFiscale && v.Tipo == TipoVoce.Competenza)
            {
                yield return $"{regola.Nome}: {Formato.Euro(v.Importo)} a tuo favore. Durante l'anno hai pagato un po' troppe tasse e ora ti vengono restituite.";
                continue;
            }
            var segno = v.Tipo switch
            {
                TipoVoce.Trattenuta => "tolti ",
                TipoVoce.Competenza => "",
                _ => ""
            };
            yield return $"{regola.Nome}: {segno}{Formato.Euro(v.Importo)}. {regola.Spiegazione}";
        }

        if (!c.QuadraturaOk)
            yield return "Attenzione: i conti di questo cedolino non tornano del tutto con le voci che conosco, quindi qualche spiegazione potrebbe essere incompleta.";
    }

    /// <summary>Spiega perché il netto è cambiato tra due mesi.</summary>
    public static Confronto Confronta(Cedolino precedente, Cedolino attuale)
    {
        var diff = attuale.Netto - precedente.Netto;
        // Valori con segno: competenze positive, trattenute negative.
        // Così un conguaglio che passa da debito a credito viene confrontato correttamente.
        var prima = SaldoPerCategoria(precedente);
        var dopo = SaldoPerCategoria(attuale);

        var variazioni = prima.Keys.Union(dopo.Keys)
            .Select(cat =>
            {
                var p = prima.GetValueOrDefault(cat);
                var d = dopo.GetValueOrDefault(cat);
                return (cat, p, d, effetto: d - p);
            })
            .Where(x => Math.Abs(x.effetto) >= 0.01m)
            .OrderByDescending(x => Math.Abs(x.effetto))
            .Select(x => new Variazione(x.cat, CatalogoVoci.NomeDi(x.cat), x.p, x.d, x.effetto,
                Messaggio(x.cat, x.p, x.d, x.effetto)))
            .ToList();

        var nonSpiegato = diff - variazioni.Sum(v => v.EffettoSulNetto);
        if (Math.Abs(nonSpiegato) < 0.01m) nonSpiegato = 0;

        var riepilogo = Math.Abs(diff) < 0.01m
            ? $"A {Mese(attuale)} prendi esattamente come a {Mese(precedente)}: {Formato.Euro(attuale.Netto)}."
            : $"A {Mese(attuale)} prendi {Formato.Euro(Math.Abs(diff))} {(diff > 0 ? "in più" : "in meno")} rispetto a {Mese(precedente)}: {Formato.Euro(attuale.Netto)} invece di {Formato.Euro(precedente.Netto)}.";

        return new Confronto(precedente, attuale, diff, riepilogo, variazioni, nonSpiegato);
    }

    private static string Mese(Cedolino c) => c.Mese is int m ? Formato.NomeMese(m) : "questo mese";

    private static Dictionary<CategoriaVoce, decimal> SaldoPerCategoria(Cedolino c) =>
        c.Voci.Where(v => v.Tipo is TipoVoce.Competenza or TipoVoce.Trattenuta)
              .GroupBy(v => v.Categoria)
              .ToDictionary(g => g.Key, g => g.Sum(v => v.Tipo == TipoVoce.Competenza ? v.Importo : -v.Importo));

    /// <param name="prima">Saldo con segno nel mese precedente (negativo = trattenuta).</param>
    /// <param name="dopo">Saldo con segno nel mese attuale.</param>
    private static string Messaggio(CategoriaVoce cat, decimal prima, decimal dopo, decimal effetto)
    {
        var regola = CatalogoVoci.Per(cat);
        var nome = CatalogoVoci.NomeDi(cat);
        var contesto = regola?.Contesto is { } c ? " " + c : "";
        var quanto = Formato.EuroConSegno(effetto);

        if (prima == 0)
            return dopo > 0
                ? $"Questo mese c'è in più la voce «{nome}»: {quanto}.{contesto}"
                : $"È iniziata la trattenuta «{nome}»: {quanto}.{contesto}";

        if (dopo == 0)
            return prima > 0
                ? $"Questo mese non c'è più la voce «{nome}»: {quanto}.{contesto}"
                : $"Questo mese non c'è più la trattenuta «{nome}», quindi ti resta di più: {quanto}.{contesto}";

        if (Math.Sign(prima) != Math.Sign(dopo))
            return dopo > 0
                ? $"La voce «{nome}» prima era una trattenuta ({Formato.Euro(-prima)}), ora è a tuo favore ({Formato.Euro(dopo)}): sul netto fa {quanto}.{contesto}"
                : $"La voce «{nome}» prima era a tuo favore ({Formato.Euro(prima)}), ora è una trattenuta ({Formato.Euro(-dopo)}): sul netto fa {quanto}.{contesto}";

        var (a, b) = (Math.Abs(prima), Math.Abs(dopo));
        var verbo = b > a ? "è aumentata" : "è diminuita";
        return $"La voce «{nome}» {verbo} da {Formato.Euro(a)} a {Formato.Euro(b)}: sul netto fa {quanto}.{contesto}";
    }
}
