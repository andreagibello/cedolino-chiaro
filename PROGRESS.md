# Avanzamento al 22 dicembre 2026

## Recupero delle funzionalità della 1.12

Verificati le sezioni, i pulsanti e i gestori dell’app originale in `CedolinoApp/assets/index.html`, `app.js` e `motore.js`.

| Area | Funzioni ripristinate |
| --- | --- |
| Inizio | Esempio guidato con due cedolini sintetici, confronto con il mese precedente e spiegazione della tredicesima. |
| Altro | Glossario con pronuncia, domande a Nuvi, bozze per chiedere chiarimenti, stima dei prossimi scatti, promemoria della paga, verifica locale di messaggi sospetti e riferimenti ufficiali. |
| Documenti | Controllo CU da PDF con confronto limitato ai dati omogenei disponibili. Ricerca e consultazione delle voci archiviate ed esportazione CSV analitica protetta dallo sblocco del dispositivo. |
| Diario | Entrata e uscita all’ora effettiva, anche per un turno che termina dopo mezzanotte. Scritture concorrenti serializzate nel diario cifrato. |
| Simula e impostazioni | Scenari per straordinari, aumento lordo e part-time, tema a scelta e dimensione del testo regolabile. |

La roadmap elenca le funzioni ancora da portare e i collaudi aperti, fra cui profili con archivi separati, ultimo cedolino in Home, Novità, QR familiare, riconoscimento vocale e servizi specifici per lavoro e pensione.

| Commit sul branch di sviluppo | Contenuto |
| --- | --- |
| `3fb0a30` | Motore degli strumenti recuperati, confronto CU, CSV e test |
| `17edd65` | Integrazione degli strumenti e delle preferenze in MAUI |
| `797f7bc` | Timbrature in tempo reale nel diario cifrato |
| `98e81fa` | Esempio guidato della pensione in Inizio |

## Navigazione Android e guida Nuvi

Su Android la finestra riserva lo spazio dei pulsanti di sistema e della tastiera prima di misurare le schermate, senza altezze fisse. La barra di Cedolino Chiaro resta nella propria riga, mentre il contenuto centrale può scorrere nello spazio residuo. Nuvi torna a presentarsi al primo avvio, a spiegare le sezioni alla prima apertura e a introdurre i comandi principali prima della prima esecuzione. La 2.0 riusa la mascotte della 1.12 e conserva lo stato delle spiegazioni sul dispositivo.

## Icona Android

Il pacchetto di anteprima conteneva l’immagine Cedolino verificato, ma il manifest non la associava al launcher. Sono stati esplicitati i riferimenti all’icona standard e rotonda e aggiunta la silhouette per le icone a tema. La build con la correzione ha codice versione 2.

## Layout WaveAir

Le schermate WaveAir e il [sorgente della pagina principale](https://github.com/andreagibello/concentratore/blob/feature/dotnet-maui/dotnet/WaveAir.App/MainPage.xaml) hanno guidato la revisione della struttura. La barra inferiore mostra Inizio, Documenti, Simula e Altro. Le pagine condividono la testata compatta, le superfici arrotondate e i temi WaveAir. In Archivio la lente apre il filtro dei cedolini salvati. Nuvi resta accessibile da Inizio e Altro.

## Temi chiaro e scuro

La palette e le forme dei controlli riprendono [WaveAir](https://github.com/andreagibello/concentratore/blob/292314e112dca8c0abf91c7207b70b015cac20f2/dotnet/WaveAir.App/App.xaml). Il commit `a717eaa` applica le risorse XAML condivise alla navigazione, alle sezioni di Documenti, ai pulsanti e ai riquadri con esiti e importi. I colori seguono il tema di sistema.

## Revisione dell’interfaccia

La 1.12 metteva in primo piano il comando Aggiungi e il riepilogo. Nella prima anteprima MAUI, Home dava lo stesso rilievo a documenti, simulatore e Nuvi, mentre Documenti accumulava importazione, archivio, diario e report in un solo pannello.

- Inizio torna a dare priorità all’importazione. Altro raccoglie gli strumenti e le preferenze.
- Documenti offre percorsi distinti per importare, consultare l’archivio, gestire le presenze e leggere il riepilogo. La ricerca usa mese, anno o tipo e il netto dichiarato del documento selezionato ha un riquadro dedicato.
- Dal confronto con i prodotti analoghi sono ripresi la separazione fra documenti e servizi, la ricerca nell’archivio e la precedenza dell’importo netto. [NoiPA](https://apps.apple.com/it/app/noipa-mef/id1449271674) · [Personio](https://support.personio.de/hc/en-us/articles/22089774701853-Overview-of-the-Personio-mobile-app) · [ADP](https://sbshrs.adpinfo.com/hubfs/ADP_Clocking%20in%20and%20out%20mobile_20230823.pdf#page=2)

Il branch `feature/cedolino-2.0` partiva dallo stesso commit di `main`, `499306679d3318c4583641ee1f0919d86d3d25fb`. Gli interventi sono incrementali. La cronologia remota contiene:

| Commit | Intervento |
| --- | --- |
| `e86b571` | Importazione e archiviazione cifrata dei backup legacy |
| `fb52b3f` | Lettura dei PDF, simulazione fiscale e report |
| `191092d` | Schermate MAUI Android e collegamenti ai casi d’uso |
| `84af2b7` | CI Android aggiunta in parallelo e preservata nella cronologia |
| `372c598` | Avvio iOS e Windows, sblocco ed esportazione nativi, OCR Android |
| `3a35417` | Ampliamento CI e test xUnit d’interfaccia Android |
| `d19ff9e` | Selezione SDK .NET 10 e restore separato per piattaforma |
| `cd5416a` | Dettaglio delle voci riconosciute, ferie, TFR e avvisi |
| `aa11a3a` | Toolchain Android e Xcode allineate a WaveAir |
| `c15fd0c` | Grafico e confronto del netto con il mese precedente |
| `f0ce6b6` | Navigazione Shell e test Android con identificatori di accessibilità |
| `48f105d` | Riapertura dei cedolini salvati e consultazione del diario importato |
| `caa7470` | Correzione del periodo dei singoli cedolini PDF prima del salvataggio |
| `323e806` | Modifica delle note giornaliere nell’archivio cifrato |
| `ab1906b` | Adattatore Vision per l’OCR locale su iOS |
| `097cf22` | Esportazione CEDB1 protetta da password con i selettori nativi |
| `9801072` | Modifica delle timbrature e riepilogo delle ore per mese |
| `724e3be` | Importazione di cartellini PDF e documenti misti |
| `351fb8e` | Unione delle presenze con il diario senza sovrascrivere i turni esistenti |
| `9edabf0` | Esportazione mensile dei turni in iCalendar con promemoria facoltativo |
| `094e1b0` | Importazione foto su Android e iOS, avviso e blocco immediato per letture OCR incerte |
| `a8b9dd2` | Modalità facile memorizzata tra gli avvii |
| `7b851f7` | Spiegazioni di Nuvi per il cedolino selezionato |
| `9811b55` | Confronto annuale tra mesi presenti in entrambi gli anni |
| `3a97bf6` | Dieci lingue per Home, navigazione e avvisi di lettura. Compilazione Android locale con la toolchain WaveAir |
| `43534a6` e `812b08f` | Gestione dei campi malformati in importazione e test di regressione |
| `0e3dff0` | Guida di Nuvi nelle dieci lingue e selezione delle voci disponibili sul dispositivo |
| `c2e7a01` | Simulatore localizzato, con supporto ai separatori decimali e alle cifre di più tastiere |
| `e8c555d` | Comandi di importazione di PDF e backup nelle dieci lingue |
| `65be36e` | Diario, controlli di esportazione e confronti dei report nelle dieci lingue |

Le spiegazioni contestuali di Nuvi e le etichette delle voci riconosciute seguono la lingua selezionata. L’icona condivisa raffigura un cedolino avorio con una spunta verde su fondo petrolio.

Lo stato di verifica è aggiornato in [TEST_REPORT.md](TEST_REPORT.md).

## Riferimenti fiscali

La simulazione 2026 applica gli scaglioni al 23%, 33% e 43%. Contributi e addizionali sono stime configurabili. Il modello considera un solo reddito da lavoro dipendente per l’intero anno. La media su 12, 13 o 14 rate serve a confrontare offerte e non rappresenta la composizione delle singole mensilità.

- [Legge 30 dicembre 2025, n. 199, art. 1 comma 3](https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:legge:2025-12-30;199)
- [Legge 30 dicembre 2024, n. 207, art. 1 commi 2–7](https://www.gazzettaufficiale.it/atto/serie_generale/caricaArticoloDefault/originario?atto.codiceRedazionale=24G00229&atto.dataPubblicazioneGazzetta=2024-12-31&atto.tipoProvvedimento=LEGGE)
- [TUIR art. 13, detrazione per lavoro dipendente](https://def.finanze.it/DocTribFrontend/getAttoNormativoDetail.do?ACTION=getArticolo&codiceOrdinamento=0000000000000130000000000000000000000000000000000000000000000000000000000000000000000000000000000000&id=%7B31D694E8-4398-4030-873B-FEAF5A6647F9%7D)
- [Agenzia delle Entrate, accesso alla dichiarazione precompilata](https://infoprecompilata.agenziaentrate.gov.it/portale/accedere-alla-dichiarazione)
- [INPS, guida per consultare i cedolini della pensione](https://www.inps.it/docallegatiNP/Mig/InpsComunica/guide/Documents/guida_in_7_passi_per_pensionati.pdf)

## Residuo

Restano aperti il collaudo con foto su dispositivi fisici, l’OCR Windows, la migrazione in-place, le dieci lingue, il calendario nativo, il riconoscimento vocale, l’analisi approfondita del cedolino e la parità con l’app 1.12. Il dettaglio dei criteri per area è in [ROADMAP.md](ROADMAP.md).
