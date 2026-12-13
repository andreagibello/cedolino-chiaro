# Cedolino Chiaro

App Android che spiega busta paga e cedolino della pensione INPS in parole semplici.
I documenti restano sul telefono, cifrati con il PIN. Interfaccia in 10 lingue.

- `CedolinoApp/` — app Android (WebView + JavaScript), compilazione con `build.sh` (aapt, javac, d8/dx, apksigner)
- `CedolinoApp/conoscenze.json` — regole e spiegazioni aggiornabili
- `CedolinoApp/traduzioni/` — dizionari e script delle traduzioni
- `CedolinoInps/` — progetto precedente

La chiave di firma non è nel repository: tienila al sicuro fuori da qui.

## Compilazione automatica su GitHub

A ogni salvataggio su `main` (oppure a mano da **Actions › Compila APK › Run workflow**) GitHub compila l'APK con `.github/workflows/apk.yml`, usando gli stessi strumenti di `CedolinoApp/build.sh`.

- **Senza chiave**: è solo una prova di compilazione. L'APK non firmata si scarica dall'esecuzione, in *Artifacts*.
- **Con la chiave**: se nei *Secrets* del repository (Settings › Secrets and variables › Actions) ci sono `KEYSTORE_BASE64` (il file .jks in base64) e `KEYSTORE_PASSWORD`, l'APK viene firmata e pubblicata in **Releases** come `CedolinoChiaro-<versione>.apk`.

La chiave non sta mai nel codice: GitHub la tiene cifrata e la usa solo durante la compilazione.
