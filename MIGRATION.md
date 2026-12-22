# Migrazione 1.12 → 2.0

La versione MAUI usa l’identificativo di anteprima `it.cedolino.spiegato.preview`. La versione 1.12 usa `it.cedolino.spiegato`. L’anteprima è installabile a fianco della 1.12 e conserva i propri dati in un archivio distinto.

## Build firmata per l’aggiornamento da 1.12

L’APK Android firmato usa il package `it.cedolino.spiegato`, il certificato della 1.12 e, per la build con Nuvi e la barra corretta, il codice versione 42. Prima di installarlo sulla 1.12, esportare un backup per ciascun profilo. La build rimane compatibile con il percorso di importazione CEDB1. L’apertura automatica dei dati legacy dopo un aggiornamento non è stata collaudata.

## Backup esportabile

1. Nella 1.12, aprire **Impostazioni** e creare un backup `.cedolino` per ogni profilo con la password scelta dall’utente.
2. Nell’anteprima, aprire **Documenti**, inserire la password del backup e scegliere il file.
3. Confermare lo sblocco di sistema. Aprire l’archivio e confrontare il conteggio dei documenti con quello di partenza.

Il formato `CEDB1` usa AES-256-GCM e PBKDF2-SHA256. L’importazione conserva i dati JSON della busta, le voci e il diario nel payload cifrato, anche quando il contenuto è assente dall’interfaccia attuale. Ogni backup distinto resta separato. La ripetizione di un backup con lo stesso payload è idempotente. Il riepilogo include i soli documenti con periodo valido e netto esplicitamente dichiarato. In **Vedi cedolini e diario** si possono riaprire i dati riconosciuti, consultare le presenze importate e salvare una nota per un giorno. Le note sono cifrate con il resto dell’archivio. Reimportare lo stesso backup conserva le note aggiornate e le timbrature. Il file di origine rimane disponibile per un nuovo tentativo.

Il lettore importa anche una copia disponibile dell’archivio interno `CED1` usando il PIN originale. Il test usa un archivio sintetico generato con la classe Java Cassaforte della 1.12. Il package di anteprima non ha accesso alla cartella privata della 1.12, quindi il percorso ordinario è il backup esportabile. Trasferimento automatico in-place, preferenze, profili e biometria precedente richiedono ancora un aggiornamento collaudato. Il database SQLite contiene identificativi casuali, impronte HMAC e dati cifrati con AES-GCM. La chiave viene conservata tramite MAUI SecureStorage. Lo sblocco usa la protezione del dispositivo.

### Esportare da 2.0

In **Vedi cedolini e diario**, aprire **Backup cifrato**, scegliere una password di almeno otto caratteri, ripeterla ed esportare il file `.cedolino`. Il backup contiene i dati dell’archivio selezionato e il diario con le note aggiornate. Il formato rimane CEDB1 per spostare l’archivio tra le installazioni e per usare il lettore legacy.

## Foto, cartellini e calendario

Su Android e iOS, **Documenti** permette di scattare una foto o sceglierla dal dispositivo. Se gli importi essenziali della busta paga non sono leggibili, non quadrano o sono ricostruiti dal motore, l’app indica il problema, chiede una nuova foto o il PDF originale e blocca il salvataggio. La correzione manuale del periodo non rimuove l’avviso. Su Windows la lettura dei PDF con testo è disponibile e l’OCR è da implementare.

Su Windows l’anteprima usa una build senza pacchetto. Il motore OCR di sistema `Windows.Media.Ocr` richiede un’identità MSIX per un’app desktop. L’adozione del motore richiede una build con pacchetto installabile e un collaudo oppure un motore locale compatibile con la build attuale. [Documentazione Microsoft](https://learn.microsoft.com/en-us/uwp/api/windows.media.ocr)

I cartellini PDF confluiscono nel diario selezionato. Se il giorno ha già un turno registrato, l’importazione lo conserva. L’esportazione mensile in formato `.ics` include i turni e un promemoria facoltativo di 30 minuti. L’app calendario dell’utente gestisce l’importazione del file e la notifica. Il file calendario omette le note private.

## Sorgenti e verifiche

- `CedolinoApp/` conserva l’app Java/WebView, gli asset di traduzione, OCR e Nuvi e il workflow legacy.
- `CedolinoInps/` conserva il prototipo C# originario. La MAUI incorpora il motore geometrico di `CedolinoApp/assets/motore.js` tramite una risorsa condivisa, con estrazione PdfPig e JS isolato in Jint.
- WaveAir `feature/dotnet-maui`, verificato nei commit di porting e nella CI a tre piattaforme, usa un core .NET separato, fixture xUnit, limiti di importazione e CI di branch a privilegi minimi. Cedolino adotta lo stesso approccio. Android usa Java 21 e Android SDK 36. La CI iOS usa il workload .NET 10.0.401 con Xcode 26.6, come WaveAir. Il target Windows richiede Windows 11 22H2 per lo sblocco tramite Windows Hello. Playlist, Media3 e provider WaveAir sono specifici del lettore musicale.
- I moduli Core, Application e Infrastructure si compilano su .NET 10 senza dipendenze Android. MAUI contiene navigazione e adattatori del sistema operativo. Le compilazioni Apple e Windows vanno validate sui runner rispettivi.
