# Migrazione 1.12 → 2.0

La versione MAUI usa l’identificativo di anteprima `it.cedolino.spiegato.preview`. La versione 1.12 usa `it.cedolino.spiegato`. L’anteprima è installabile a fianco della 1.12 e conserva i propri dati in un archivio distinto.

## Backup esportabile

1. Nella 1.12, aprire **Impostazioni** e creare un backup `.cedolino` per ogni profilo con la password scelta dall’utente.
2. Nell’anteprima, aprire **Documenti**, inserire la password del backup e scegliere il file.
3. Confermare lo sblocco di sistema. Aprire l’archivio e confrontare il conteggio dei documenti con quello di partenza.

Il formato `CEDB1` usa AES-256-GCM e PBKDF2-SHA256. L’importazione conserva i dati JSON della busta, le voci e il diario nel payload cifrato, anche quando il contenuto è assente dall’interfaccia attuale. Ogni backup distinto resta separato. La ripetizione di un backup con lo stesso payload è idempotente. Il riepilogo include i soli documenti con periodo valido e netto esplicitamente dichiarato. Il file di origine rimane disponibile per un nuovo tentativo.

La compatibilità dell’archivio interno `CED1`, le preferenze, la biometria precedente e i dati salvati localmente prima della funzione backup richiedono un aggiornamento in-place collaudato. La migrazione attuale agisce tramite backup esportato dall’utente. Il database SQLite contiene identificativi casuali, impronte HMAC e dati cifrati con AES-GCM. La chiave viene conservata tramite MAUI SecureStorage. Lo sblocco usa la protezione del dispositivo.

## Sorgenti e verifiche

- `CedolinoApp/` conserva l’app Java/WebView, gli asset di traduzione, OCR e Nuvi e il workflow legacy.
- `CedolinoInps/` conserva il prototipo C# originario. La MAUI incorpora il motore geometrico di `CedolinoApp/assets/motore.js` tramite una risorsa condivisa, con estrazione PdfPig e JS isolato in Jint.
- WaveAir `feature/dotnet-maui`, verificato nei commit di porting e nella CI a tre piattaforme, usa un core .NET separato, fixture xUnit, limiti di importazione e CI di branch a privilegi minimi. Cedolino adotta lo stesso approccio. Android usa Java 21 e Android SDK 36. La CI iOS usa il workload .NET 10.0.401 con Xcode 26.6, come WaveAir. Il target Windows richiede Windows 11 22H2 per lo sblocco tramite Windows Hello. Playlist, Media3 e provider WaveAir sono specifici del lettore musicale.
- I moduli Core, Application e Infrastructure si compilano su .NET 10 senza dipendenze Android. MAUI contiene navigazione e adattatori del sistema operativo. Le compilazioni Apple e Windows vanno validate sui runner rispettivi.
