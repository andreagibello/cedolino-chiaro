# Rapporto di collaudo

13 dicembre 2026. Fixture sintetiche. Nessun dato personale impiegato.

| Verifica | Esito |
| --- | --- |
| xUnit portabile su .NET 10, Release, warning come errori | 27 test superati. Importazione CED1 con un campione generato da Cassaforte Java. Riconoscimento e netto esatto per due PDF, scansione con adattatore OCR simulato, dati backup e diario, cifratura e password errata, idempotenza concorrente, calcoli fiscali e confronto mensile |
| Linux, build del progetto xUnit UI Android | Compilato con zero errori e zero warning. L’esecuzione richiede un emulatore o un dispositivo con ADB |
| Chromium headless, test legacy Nuvi e flussi IT/EN | Eseguiti `e2e_nuvi4.py`, `e2e_nuove.py` e `e2e_nuove_en.py`. Nessun errore JavaScript riportato. Lo script EN ha rilevato stringhe legacy non tradotte |
| Dizionari e JavaScript 1.12 | `valida.py` ha riportato zero problemi. `node --check` superato per app, motore, lingua e Nuvi |
| Audit dipendenze NuGet | Nessuna vulnerabilità riportata nei grafi portabile e Android all’ultimo audit locale. Sostituito il bundle SQLite con una versione aggiornata per rimuovere l’avviso su `SQLitePCLRaw.lib.e_sqlite3` 2.1.11 |
| Android precedente senza OCR | Build Debug locale riuscita |
| Android con OCR | Build Release ARM64 riuscita nella [CI 49141215096](https://github.com/andreagibello/cedolino-chiaro/actions/runs/49141215096). Il confezionamento locale Debug si era interrotto nel processo Java/D8 con codice 137 |
| Windows WinUI x64 | Build Release riuscita nella [CI 49141215096](https://github.com/andreagibello/cedolino-chiaro/actions/runs/49141215096) |
| iOS simulatore ARM64 | Il workload precedente richiedeva Xcode 27.2, mentre il runner usa Xcode 26.6. Configurazione riallineata a WaveAir. Il runner ha raggiunto actool. Corretto il nome dell’icona richiesta dal catalogo iOS, esito da confermare |
| Biometria, OCR reale e parità grafica | Non collaudati su dispositivi fisici |

L’installazione locale del workload Android usava .NET SDK 10.0.100 e un workload Android preesistente 36 RC. La CI seleziona il canale .NET 10 stabile. Il workflow [49141215096](https://github.com/andreagibello/cedolino-chiaro/actions/runs/49141215096) comprende il collaudo Android, la build simulatore iOS e la build WinUI.
