# Changelog

## 2.0.0 – anteprima di sviluppo

- Inizio ripropone l’esempio della 1.12 con due cedolini sintetici della pensione, confronto mensile e spiegazione della tredicesima.
- Altro recupera glossario ricercabile con pronuncia italiana, domande scritte a Nuvi, bozze per chiedere chiarimenti, scatti di anzianità, promemoria di paga e scudo per i messaggi sospetti.
- Il controllo CU da PDF confronta gli importi disponibili nell’archivio. L’archivio mostra e ricerca le singole voci ed esporta un CSV analitico.
- Il diario registra entrata e uscita con l’orario del dispositivo. Il simulatore aggiunge scenari per straordinari, aumenti e part-time. Le impostazioni consentono di scegliere il tema e ingrandire il testo.

- Nuvi torna a presentarsi al primo avvio, a spiegare le sezioni alla prima apertura e ad accompagnare la prima esecuzione dei comandi di importazione, archivio, backup ed esportazione.

- La barra di Cedolino Chiaro rispetta lo spazio della navigazione di sistema. Le schermate scorrono nello spazio disponibile quando compare la tastiera.

- Android mostra l’icona Cedolino verificato nel launcher, anche sui dispositivi che usano icone tonde.

- Interfaccia ispirata alle schermate WaveAir, con quattro schede fisse, indicatore della scheda attiva, testate compatte, ricerca nell’archivio dalla testata e accesso diretto al simulatore.

- Temi chiaro e scuro ripresi da WaveAir. La palette prugna, rosa e pesca si applica alla navigazione, ai comandi e ai riquadri di stato e riepilogo.
- Inizio riprende la gerarchia della 1.12 con accesso principale per aggiungere un documento. Altro raccoglie simulatore, Nuvi, lingua e modalità facile.
- Documenti offre percorsi distinti per importazione, archivio, diario e riepilogo. La ricerca nell’archivio usa mese, anno o tipo e il netto dichiarato ha un riquadro dedicato.

- Nuova app MAUI con Home, Documenti, Simula e Nuvi, tema di sistema e impaginazione adattiva.
- C# e XAML condivisi con progetti di avvio Android, iOS e Windows.
- Lettura locale di PDF, cartellini e documenti misti. OCR Android e iOS per foto e scansioni a immagine singola, verifica della quadratura, anteprima delle voci e correzione del periodo. Se la lettura OCR è incerta, l’app chiede subito una nuova foto e blocca il salvataggio.
- Importazione backup CEDB1 e copie di archivi CED1 in SQLite con cifratura AES-GCM e sblocco del dispositivo. Esportazione CEDB1 protetta da password su Android, iOS e Windows.
- Consultazione dei cedolini, modifica dei turni e delle note nel diario cifrato, riepilogo mensile delle ore ed esportazione iCalendar con promemoria facoltativo.
- Report mensili e annuali del netto dichiarato con grafico, confronto mese su mese ed esportazione CSV.
- Simulazione RAL e confronto offerte per il 2026 con ipotesi contributive e addizionali regolabili e 12/13/14 mensilità.
- Guida Nuvi iniziale con lettura vocale e rimando a INPS e alla precompilata.
- Suite xUnit portabile e test di interfaccia Android predisposti per GitHub Actions.

Il dettaglio di copertura, le piattaforme collaudate e il lavoro residuo sono in [PROGRESS.md](PROGRESS.md), [TEST_REPORT.md](TEST_REPORT.md) e [ROADMAP.md](ROADMAP.md).
