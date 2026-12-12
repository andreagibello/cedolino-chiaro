namespace CedolinoInps.Core;

/// <summary>Come una voce incide sul netto.</summary>
public enum TipoVoce
{
    /// <summary>Somma che si aggiunge (pensione, tredicesima, arretrati...).</summary>
    Competenza,
    /// <summary>Somma tolta (IRPEF, addizionali, quote sindacali...).</summary>
    Trattenuta,
    /// <summary>Riga di totale (lordo, trattenute, netto): non si somma.</summary>
    Totale,
    /// <summary>Riga solo informativa (detrazioni, voci non riconosciute): non si somma.</summary>
    Informativa
}

public enum CategoriaVoce
{
    PensioneBase,
    Tredicesima,
    Quattordicesima,
    Perequazione,
    Maggiorazione,
    Arretrati,
    Irpef,
    Detrazioni,
    AddizionaleRegionale,
    AddizionaleComunale,
    AccontoAddizionaleComunale,
    ConguaglioFiscale,
    TrattenutaSindacale,
    Recupero,
    TotaleLordo,
    TotaleTrattenute,
    Netto,
    NonRiconosciuta
}

/// <param name="DescrizioneOriginale">Il testo così come compare sul cedolino.</param>
/// <param name="Importo">Sempre positivo: il segno lo dà <see cref="Tipo"/>.</param>
public sealed record Voce(
    string DescrizioneOriginale,
    decimal Importo,
    CategoriaVoce Categoria,
    TipoVoce Tipo);

public sealed class Cedolino
{
    public int? Mese { get; init; }
    public int? Anno { get; init; }
    public IReadOnlyList<Voce> Voci { get; init; } = Array.Empty<Voce>();

    /// <summary>Il netto stampato sul cedolino, se trovato.</summary>
    public decimal? NettoDichiarato =>
        Voci.LastOrDefault(v => v.Categoria == CategoriaVoce.Netto)?.Importo;

    public decimal TotaleCompetenze => Voci.Where(v => v.Tipo == TipoVoce.Competenza).Sum(v => v.Importo);
    public decimal TotaleTrattenute => Voci.Where(v => v.Tipo == TipoVoce.Trattenuta).Sum(v => v.Importo);
    public decimal NettoCalcolato => TotaleCompetenze - TotaleTrattenute;

    /// <summary>Il netto ufficiale se presente, altrimenti quello ricostruito dalle voci.</summary>
    public decimal Netto => NettoDichiarato ?? NettoCalcolato;

    /// <summary>
    /// Vero se le voci riconosciute spiegano tutto il netto. Se è falso c'è una voce
    /// che il catalogo non conosce: meglio non dare spiegazioni sicure all'utente.
    /// </summary>
    public bool QuadraturaOk =>
        NettoDichiarato is null || Math.Abs(NettoDichiarato.Value - NettoCalcolato) <= 0.01m;

    public IEnumerable<Voce> VociNonRiconosciute =>
        Voci.Where(v => v.Categoria == CategoriaVoce.NonRiconosciuta);

    public string Periodo => Mese is int m && Anno is int a
        ? $"{Formato.NomeMese(m)} {a}"
        : "mese non indicato";
}
