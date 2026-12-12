# Il mio cedolino — app Android (prototipo)

- `assets/motore.js`: porting 1:1 del motore C# (`CedolinoInps.Core`): riconoscimento voci, quadratura, spiegazioni, confronto.
- `assets/index.html`, `assets/app.js`: interfaccia a caratteri grandi, archivio locale dei mesi, lettura ad alta voce.
- `assets/pdf.min.js`, `pdf.worker.min.js`: pdf.js 3.11 (legacy), per leggere il PDF di MyINPS sul telefono.
- `src/.../MainActivity.java`: guscio WebView, scelta file, "Apri con"/"Condividi" per i PDF, sintesi vocale italiana.
- Nessun permesso INTERNET: i dati non possono uscire dal telefono.

Compilazione: `./build.sh` (vedi commenti nel file). Le regole delle voci vanno tenute allineate
tra `motore.js` e `CatalogoVoci.cs` finché le due versioni convivono.
