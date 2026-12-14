# Rapporto di collaudo

14 dicembre 2026. Fixture sintetiche. Nessun dato personale impiegato.

| Verifica | Esito |
| --- | --- |
| xUnit portabile su .NET 10, Release, warning come errori | 33 test superati, inclusa scrittura CEDB1 e reimportazione in un archivio con chiave diversa. Riapertura dell’archivio, note concorrenti, correzione del periodo e due documenti nello stesso mese. Importazione CED1 con un campione generato da Cassaforte Java. Riconoscimento e netto esatto per due PDF, scansione con adattatore OCR simulato, dati backup e diario, cifratura e password errata, idempotenza concorrente, calcoli fiscali e confronto mensile |
| Linux, build del progetto xUnit UI Android | Compilato con zero errori e zero warning. L’esecuzione richiede un emulatore o un dispositivo con ADB |
| Chromium headless, test legacy Nuvi e flussi IT/EN | Eseguiti `e2e_nuvi4.py`, `e2e_nuove.py` e `e2e_nuove_en.py`. Nessun errore JavaScript riportato. Lo script EN ha rilevato stringhe legacy non tradotte |
| Dizionari e JavaScript 1.12 | `valida.py` ha riportato zero problemi. `node --check` superato per app, motore, lingua e Nuvi |
| Audit dipendenze NuGet | Nessuna vulnerabilità riportata nei grafi portabile e Android all’ultimo audit locale. Sostituito il bundle SQLite con una versione aggiornata per rimuovere l’avviso su `SQLitePCLRaw.lib.e_sqlite3` 2.1.11 |
| Android precedente senza OCR | Build Debug locale riuscita |
| Android, iOS e Windows | Build Android ARM64, simulatore iOS ARM64 e Windows x64 superate nella [CI 49141934647](https://github.com/andreagibello/cedolino-chiaro/actions/runs/49141934647) |
| Interfaccia Android | Installazione su emulatore e test di navigazione e simulazione stipendio superati nella [CI 49141934647](https://github.com/andreagibello/cedolino-chiaro/actions/runs/49141934647) |
| Modifiche del 14 dicembre | Build iOS con Vision e Windows Release riuscite nella [CI 49228122850](https://github.com/andreagibello/cedolino-chiaro/actions/runs/49228122850). La [CI 49228634518](https://github.com/andreagibello/cedolino-chiaro/actions/runs/49228634518) verifica anche l’esportazione multiplatform |
| Compatibilità CEDB1 in uscita | File sintetico esportato in .NET e decifrato con WebCrypto secondo il formato del lettore 1.12. Verificata la presenza dei documenti e del diario |
| Biometria, OCR reale e parità grafica | Non collaudati su dispositivi fisici |

Il test portabile OCR usa un adattatore simulato. La build iOS usa .NET 10.0.401 e Xcode 26.6 come WaveAir.
