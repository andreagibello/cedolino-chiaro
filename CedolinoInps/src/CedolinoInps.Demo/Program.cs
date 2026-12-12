using CedolinoInps.Core;
#if !SENZA_PDF
using CedolinoInps.Pdf;
#endif

// Uso:
//   dotnet run                              -> usa i due cedolini di esempio (novembre e dicembre)
//   dotnet run -- cedolino.pdf              -> spiega un cedolino
//   dotnet run -- ottobre.pdf novembre.pdf  -> spiega l'ultimo e lo confronta con il precedente
// Accetta anche file .txt (testo copiato o uscito da un OCR).

Console.OutputEncoding = System.Text.Encoding.UTF8;

var file = args.Length > 0
    ? args
    : new[]
    {
        Path.Combine(AppContext.BaseDirectory, "Esempi", "novembre-2026.txt"),
        Path.Combine(AppContext.BaseDirectory, "Esempi", "dicembre-2026.txt"),
    };

var cedolini = file.Select(Carica).ToList();
var ultimo = cedolini[^1];

Console.WriteLine($"=== Cedolino di {ultimo.Periodo} ===");
foreach (var frase in Spiegatore.SpiegaVoci(ultimo))
    Console.WriteLine("• " + frase);

if (cedolini.Count > 1)
{
    var confronto = Spiegatore.Confronta(cedolini[^2], ultimo);
    Console.WriteLine();
    Console.WriteLine("=== Cosa è cambiato ===");
    Console.WriteLine(confronto.Riepilogo);
    foreach (var v in confronto.Variazioni)
        Console.WriteLine("• " + v.Messaggio);
    if (confronto.NonSpiegato != 0)
        Console.WriteLine($"• Restano {Formato.Euro(Math.Abs(confronto.NonSpiegato))} di differenza che non so spiegare: controlla le voci non riconosciute.");
}

if (!ultimo.QuadraturaOk)
{
    Console.WriteLine();
    Console.WriteLine($"[verifica] Netto stampato {Formato.Euro(ultimo.NettoDichiarato!.Value)}, ricostruito {Formato.Euro(ultimo.NettoCalcolato)}.");
    foreach (var v in ultimo.VociNonRiconosciute)
        Console.WriteLine($"[verifica] Voce non riconosciuta: \"{v.DescrizioneOriginale}\" {Formato.Euro(v.Importo)}");
}

static Cedolino Carica(string percorso)
{
    if (Path.GetExtension(percorso).Equals(".pdf", StringComparison.OrdinalIgnoreCase))
    {
#if SENZA_PDF
        throw new NotSupportedException("Compilato senza supporto PDF: togli -p:SenzaPdf=true.");
#else
        return EstrattorePdf.LeggiCedolino(percorso);
#endif
    }
    return LettoreCedolino.Leggi(File.ReadAllText(percorso));
}
