# Rapporto di collaudo

## Recupero funzionale della 1.12 del 22 dicembre 2026

- **xUnit.** 72 test superati, zero falliti e zero saltati con .NET 10. Copertura aggiunta per glossario nelle dieci lingue, bozze, segnali dei messaggi sospetti, date dei promemoria, CSV analitico, simulazioni, CU da PDF sintetico e timbrature concorrenti con un turno che termina il giorno successivo.
- **Traduzioni.** Verificati 280 messaggi in dieci lingue e 132 riferimenti distinti alle risorse testuali XAML.
- **Compilazione locale.** APK di collaudo Android Release ARM64 compilato con .NET 10.0.405, zero errori e zero avvisi. Per questo collaudo locale sono stati disattivati trimming e AOT, perché l’host di compilazione non riusciva ad avviare il processo MSBuild del trimmer.
- **Emulatore Android 16.** Quattro test di interfaccia superati su 360 × 640 dp con navigazione di sistema a tre pulsanti. Verificati apertura del glossario da Altro, guida di Nuvi, accesso al diario e calcolo nel simulatore. L’esempio aggiunto dopo l’avvio del collaudo è coperto dalla build locale. [Esecuzione Android](https://github.com/andreagibello/cedolino-chiaro/actions/runs/51097409953).
- **Piattaforme.** Restano da verificare i flussi su Android fisico, iOS e Windows, inclusa la migrazione in-place dalla 1.12.

## Barra inferiore e Nuvi del 22 dicembre 2026

- **Build 42.** La build locale Release ARM64 è riuscita con zero avvisi ed errori. La [build firmata](https://github.com/andreagibello/cedolino-chiaro/actions/runs/50990603022) ha superato i 64 test xUnit. Verificati identificativo, codice versione, certificato corrispondente alla 1.12 e copia consegnata.
- **Regressione riprodotta.** Con Android 16, tre pulsanti e schermo da 360 × 640 dp, il primo tentativo basato sulle sole aree sicure MAUI lasciava alcuni tocchi alla navigazione di sistema. La build 42 gestisce gli insets nel contenitore Android.
- **Interfaccia Android.** Sull’emulatore, la navigazione fra Inizio, Documenti e Altro, l’apertura del diario e i suggerimenti di Nuvi sono passati. Nel primo collaudo della build 42 la scheda Simula non si è aperta al primo tocco. Con il test che attende la transizione d’avvio sono passati tutti e tre i casi, compresi apertura del simulatore, tastiera e calcolo. [Esecuzione Android 16](https://github.com/andreagibello/cedolino-chiaro/actions/runs/50991811484).

## Build Android firmata del 21 dicembre 2026

- [GitHub Actions 50839079551](https://github.com/andreagibello/cedolino-chiaro/actions/runs/50839079551) ha compilato l’APK Release ARM64, eseguito i 64 test xUnit e firmato il pacchetto con la chiave custodita nei segreti GitHub.
- Verificati con `aapt` e `apksigner` l’identificativo `it.cedolino.spiegato`, il codice versione 40 e la corrispondenza del certificato con l’APK ufficiale 1.12. L’aggiornamento su un dispositivo fisico e la migrazione automatica dell’archivio non sono stati collaudati.

## Icona Android del 21 dicembre 2026

- **Regressione riprodotta.** Il manifest binario dell’APK precedente era privo di `android:icon` e `android:roundIcon`.
- **Build Android ARM64.** Compilazione Release locale riuscita con zero errori e zero avvisi, con trimming e AOT disattivati. Firma di prova verificata, con certificato diverso dalla build precedente.
- **Pacchetto finale.** Confermati codice versione 2, i due riferimenti del manifest e le risorse standard, rotonde, adattive e monocromatiche. Nessun dispositivo Android usato per il collaudo visivo.
- **Test portabili.** 64 test xUnit superati.

## Layout WaveAir del 20 dicembre 2026

- **Android ARM64.** Build Release locale riuscita con zero errori e zero avvisi. Trimming e AOT disattivati per questa build. Firma di prova verificata.
- **Test portabili.** 64 test xUnit superati. Verificati anche 8 file XAML, 88 chiavi disponibili nelle dieci lingue e le quattro rotte della barra.
- **Interfaccia.** Compilati i test Android aggiornati per il passaggio tra le schede, l’importazione, il diario e il simulatore. Nessun dispositivo ADB collegato per l’esecuzione. Resta da verificare la resa su Android, iOS e Windows.

## Temi WaveAir del 20 dicembre 2026

- **XAML e contrasto.** Tutti i riferimenti statici delle schermate risolti. Verificate 14 coppie di testo e sfondo, con rapporto minimo di 5,72:1.
- **Test portabili.** 64 test xUnit superati in Release.
- **Android ARM64.** Build Release locale del commit `a717eaa` riuscita con zero errori e zero avvisi, con trimming e AOT disattivati. Firma dell’APK di prova verificata, con le tre icone di navigazione presenti nel pacchetto.
- **Interfaccia.** Il progetto dei test Android compila. La resa grafica sui dispositivi resta da verificare. In questa revisione sono state eseguite compilazioni per Android.

## Revisione dell’interfaccia del 20 dicembre 2026

- **Test portabili.** 64 test xUnit superati. Verificati anche 182 riferimenti nel catalogo a dieci lingue e le risorse XAML.
- **Interfaccia Android.** Compilato il progetto dei test di navigazione con il caso Inizio → Aggiungi → Diario → Aggiungi. Non erano collegati dispositivi ADB per eseguire il test.
- **Android ARM64.** Compilazione Release locale riuscita con zero errori e zero avvisi, con trimming e AOT disattivati. Firma dell’APK di prova verificata e icone della navigazione presenti nel pacchetto.

14 dicembre 2026. Fixture sintetiche. Nessun dato personale impiegato.

| Verifica | Esito |
| --- | --- |
| xUnit portabile su .NET 10, Release, warning come errori | 43 test superati. Copertura di CEDB1 e CED1, riapertura archivio, note e turni concorrenti, PDF sintetici con cedolini e presenze, OCR simulato, cifratura, password errata, idempotenza, correzione del periodo, esportazione calendario, calcoli fiscali e confronto mensile |
| Avviso per foto o scansione | I test xUnit verificano il salvataggio per foto con risultati coerenti, il blocco se il netto è assente o non quadra, la richiesta di una nuova foto se l’OCR non legge il documento e la permanenza del blocco dopo la correzione del periodo. Sei asserzioni Node hanno verificato anche le regole del motore legacy, inclusa la ricostruzione delle trattenute e l’esclusione dell’arrotondamento come unica voce |
| Linux, build del progetto xUnit UI Android | Compilato con zero errori e zero warning. L’esecuzione richiede un emulatore o un dispositivo con ADB |
| Chromium headless, test legacy Nuvi e flussi IT/EN | Eseguiti `e2e_nuvi4.py`, `e2e_nuove.py` e `e2e_nuove_en.py`. Nessun errore JavaScript riportato. Lo script EN ha rilevato stringhe legacy non tradotte |
| Dizionari e JavaScript 1.12 | `valida.py` ha riportato zero problemi. `node --check` superato per app, motore, lingua e Nuvi |
| Audit dipendenze NuGet | Nessuna vulnerabilità riportata nei grafi portabile e Android nella [CI 49238833588](https://github.com/andreagibello/cedolino-chiaro/actions/runs/49238833588). Sostituito il bundle SQLite con una versione aggiornata per rimuovere l’avviso su `SQLitePCLRaw.lib.e_sqlite3` 2.1.11 |
| Android precedente senza OCR | Build Debug locale riuscita |
| Android, iOS e Windows | Build Android ARM64, simulatore iOS ARM64 con Vision e Windows x64 superate nella [CI 49238833588](https://github.com/andreagibello/cedolino-chiaro/actions/runs/49238833588) sul commit `094e1b0` con l’avviso OCR |
| Interfaccia Android | Installazione su emulatore e test di navigazione e simulazione stipendio superati nella [CI 49238833588](https://github.com/andreagibello/cedolino-chiaro/actions/runs/49238833588). La suite portabile CI è riuscita sullo stesso codice |
| Compatibilità CEDB1 in uscita | File sintetico esportato in .NET e decifrato con WebCrypto secondo il formato del lettore 1.12. Verificata la presenza dei documenti e del diario |
| Fotocamera, biometria, OCR reale, calendario e parità grafica | Non collaudati su dispositivi fisici. Le prove del riconoscimento usano dati sintetici |

Il test portabile OCR usa un adattatore simulato. La build iOS usa .NET 10.0.401 e Xcode 26.6 come WaveAir.

## Compilazione locale del 15 dicembre 2026

Collegata al commit `3a97bf6` con le dieci lingue per Home, navigazione e avvisi di lettura.

- **Test portabili.** 47 test xUnit superati con SDK .NET 10.0.405, in Release con avvisi trattati come errori. Il nuovo test copre le dieci lingue, le istruzioni per rifare la foto e la direzione di lettura dell’arabo.
- **Android.** Compilazione Debug locale per ARM64 con .NET 10.0.100, JDK 21 e Android SDK 36 riutilizzati dalla configurazione WaveAir. Zero errori e zero avvisi. `apksigner` ha verificato la firma di debug e `aapt` ha verificato l’identificativo `it.cedolino.spiegato.preview` e l’architettura ARM64.
- **Android Release.** Compilazione locale ARM64 riuscita con zero errori e zero avvisi disattivando trimming e AOT per quella build. La configurazione Release standard si è fermata nel processo ILLink di MSBuild. L’installazione del workload aggiornato ha esaurito lo spazio disponibile.
- **Collaudo sui dispositivi.** L’emulatore locale non ha potuto creare la partizione dati. Restano da verificare installazione, cambio lingua e avvisi nell’app in esecuzione. Il commit precedente `9811b55` ha superato la [verifica multipiattaforma precedente](https://github.com/andreagibello/cedolino-chiaro/actions/runs/49240729071).

## Compilazione locale del 19 dicembre 2026

- **Test portabili.** 60 test xUnit superati in Release con avvisi trattati come errori. I nuovi casi verificano la lettura delle cifre e dei separatori decimali e il rifiuto di importi con raggruppamenti ambigui.
- **Traduzioni.** Verificate 78 chiavi complete nelle dieci lingue e la risoluzione delle risorse dichiarate nelle schermate XAML.
- **Android ARM64.** Compilazioni locali Debug e Release riuscite con zero errori e zero avvisi. Per la build Release sono stati disattivati trimming e AOT, come nella precedente compilazione locale.
- **Collaudo Android.** Compilato in locale anche il progetto dei test di interfaccia. Installazione, sintesi vocale e cambio lingua in esecuzione restano da collaudare su emulatore o dispositivo.

### Diario, riepiloghi, Nuvi e icona

- **Test portabili.** 64 test xUnit superati. Le verifiche coprono i valori interpolati nei messaggi dei report e la selezione delle voci archiviate nelle dieci lingue.
- **Android ARM64.** Build Release locale con trimming e AOT disattivati, zero errori e zero avvisi. Verificate firma di prova e inclusione della nuova icona. L’immagine estratta dall’APK corrisponde alla risorsa generata dal progetto.
