using System.Text.RegularExpressions;

namespace CedolinoInps.Core;

/// <summary>
/// Le regole che riconoscono le voci del cedolino e le spiegano in parole semplici.
/// Sono provate nell'ordine in cui sono scritte: le più specifiche vanno prima
/// (es. "acconto addizionale comunale" prima di "addizionale comunale",
/// "totale trattenute" prima di tutto il resto).
/// Quando avrai i cedolini reali, quasi tutto l'adattamento si fa qui.
/// </summary>
public static class CatalogoVoci
{
    public sealed record Regola(
        Regex Schema,
        CategoriaVoce Categoria,
        TipoVoce Tipo,
        string Nome,
        string Spiegazione,
        string? Contesto = null);

    private static Regola R(string schema, CategoriaVoce cat, TipoVoce tipo, string nome, string spiegazione, string? contesto = null) =>
        new(new Regex(schema, RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant),
            cat, tipo, nome, spiegazione, contesto);

    public static readonly IReadOnlyList<Regola> Regole = new[]
    {
        // --- Totali (non si sommano, servono per la verifica) ---
        R(@"totale\s+trattenut", CategoriaVoce.TotaleTrattenute, TipoVoce.Totale,
            "Totale trattenute", "È la somma di tutto quello che ti viene tolto questo mese."),
        R(@"totale\s+(lordo|competenz)|importo\s+lordo", CategoriaVoce.TotaleLordo, TipoVoce.Totale,
            "Totale lordo", "È quanto ti spetta prima di togliere tasse e trattenute."),
        R(@"\bnetto\b|importo\s+(pagato|accreditato)|da\s+pagare", CategoriaVoce.Netto, TipoVoce.Totale,
            "Netto", "È quello che arriva davvero sul tuo conto o alla posta."),

        // --- Tasse locali ---
        R(@"acconto.*addizional.*comunal|addizional.*comunal.*acconto", CategoriaVoce.AccontoAddizionaleComunale, TipoVoce.Trattenuta,
            "Acconto addizionale comunale",
            "È un anticipo della tassa del tuo Comune per l'anno in corso.",
            "L'acconto di solito si paga a rate da marzo a novembre."),
        R(@"addizional.*regional", CategoriaVoce.AddizionaleRegionale, TipoVoce.Trattenuta,
            "Addizionale regionale",
            "È la tassa della tua Regione sull'anno precedente, pagata a rate.",
            "Le rate di solito vanno da gennaio a novembre."),
        R(@"addizional.*comunal", CategoriaVoce.AddizionaleComunale, TipoVoce.Trattenuta,
            "Addizionale comunale",
            "È la tassa del tuo Comune sull'anno precedente, pagata a rate.",
            "Le rate di solito vanno da gennaio a novembre."),

        // --- IRPEF e dintorni ---
        R(@"conguagli", CategoriaVoce.ConguaglioFiscale, TipoVoce.Trattenuta,
            "Conguaglio fiscale",
            "Sistema i conti delle tasse dell'anno: se durante l'anno hai pagato poco, ora paghi la differenza.",
            "Il conguaglio arriva di solito a fine anno o a inizio anno successivo."),
        R(@"detrazion", CategoriaVoce.Detrazioni, TipoVoce.Informativa,
            "Detrazioni",
            "È lo sconto sulle tasse a cui hai diritto. È già conteggiato nella riga dell'IRPEF."),
        R(@"\birpef\b|ritenut[ae]\s+fiscal|imposta\s+lorda|imposta\s+netta", CategoriaVoce.Irpef, TipoVoce.Trattenuta,
            "IRPEF",
            "È la tassa sul reddito che l'INPS trattiene per conto dello Stato.",
            "L'IRPEF sale quando sale il lordo, ad esempio nel mese della tredicesima."),

        // --- Altre trattenute ---
        R(@"sindaca|quota\s+associativ", CategoriaVoce.TrattenutaSindacale, TipoVoce.Trattenuta,
            "Trattenuta sindacale",
            "È la quota per il sindacato o il patronato a cui sei iscritto."),
        R(@"recuper|indebit", CategoriaVoce.Recupero, TipoVoce.Trattenuta,
            "Recupero",
            "L'INPS si sta riprendendo somme pagate in più in passato. Se non sai perché, chiedi al patronato."),

        // --- Somme in più (arretrati per primi: "Arretrati perequazione" sono arretrati) ---
        R(@"arretrat", CategoriaVoce.Arretrati, TipoVoce.Competenza,
            "Arretrati",
            "Sono soldi che ti spettavano per i mesi passati e che ricevi adesso."),
        R(@"tredicesim|13\s*[ªa°^]?\s*mensilit", CategoriaVoce.Tredicesima, TipoVoce.Competenza,
            "Tredicesima",
            "È la mensilità in più di fine anno.",
            "La tredicesima arriva con la rata di dicembre."),
        R(@"quattordicesim|somma\s+aggiuntiva|14\s*[ªa°^]?\s*mensilit", CategoriaVoce.Quattordicesima, TipoVoce.Competenza,
            "Quattordicesima",
            "È una somma in più per chi ha i requisiti di età e di reddito.",
            "Di solito arriva con la rata di luglio."),
        R(@"perequazion|rivalutazion", CategoriaVoce.Perequazione, TipoVoce.Competenza,
            "Perequazione",
            "È l'aumento della pensione per stare al passo con l'aumento dei prezzi.",
            "Di solito scatta con la rata di gennaio."),
        R(@"maggiorazion|integrazion|increment", CategoriaVoce.Maggiorazione, TipoVoce.Competenza,
            "Maggiorazione",
            "È un'aggiunta alla pensione prevista dalla legge per alcune situazioni."),

        // --- Rata base: per ultima, perché "pensione" compare ovunque ---
        R(@"rata\s+(di\s+)?pension|importo\s+(mensile|pensione)|rata\s+mensile|^pensione\b", CategoriaVoce.PensioneBase, TipoVoce.Competenza,
            "Pensione",
            "È l'importo della tua pensione del mese, prima delle tasse."),
    };

    private static readonly Regex ConguaglioACredito =
        new(@"credit|rimbors|restituz", RegexOptions.Compiled | RegexOptions.IgnoreCase);

    public static Regola? Trova(string descrizione) =>
        Regole.FirstOrDefault(r => r.Schema.IsMatch(descrizione));

    public static Regola? Per(CategoriaVoce categoria) =>
        Regole.FirstOrDefault(r => r.Categoria == categoria);

    public static string NomeDi(CategoriaVoce categoria) =>
        Per(categoria)?.Nome ?? (categoria == CategoriaVoce.NonRiconosciuta ? "voce sconosciuta" : categoria.ToString());

    /// <summary>
    /// Il tipo di una riga può dipendere dal suo testo o dal segno:
    /// un conguaglio "a credito" è un rimborso, non una trattenuta.
    /// </summary>
    internal static TipoVoce TipoEffettivo(Regola regola, string descrizione, bool negativo)
    {
        if (regola.Categoria == CategoriaVoce.ConguaglioFiscale && ConguaglioACredito.IsMatch(descrizione))
            return TipoVoce.Competenza;
        return regola.Tipo;
    }
}
