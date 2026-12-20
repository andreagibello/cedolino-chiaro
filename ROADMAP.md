# Roadmap Cedolino Chiaro 2.0

| Area | Stato | Criterio di completamento |
| --- | --- | --- |
| App MAUI e core C# | App condivisa con target Android, iOS e Windows | Build Android, simulatore iOS e Windows, test di avvio e navigazione sui tre sistemi |
| Interfaccia 1.12 | Inizio e Altro riprendono la gerarchia della 1.12. Documenti separa importazione, archivio, diario e riepilogo | Ripristinare la scheda Novità, la scelta del profilo in Home, la scheda dell’ultimo cedolino e i servizi per lavoratori e pensionati |
| Backup e archivio | Lettura CEDB1 e CED1, SQLite cifrato, consultazione di cedolini e diario, esportazione CEDB1 | Collaudo dei flussi su dispositivo, revisione del recupero delle chiavi, migrazione in-place, migrazione di profili e impostazioni |
| Buste paga e pensioni PDF | Motore legacy condiviso, importazione di cedolini, cartellini e documenti misti, correzione del periodo in anteprima | Ampliare il corpus ai formati MyINPS e CU, ai PDF multipagina e alla correzione delle singole voci riconosciute |
| Scansioni e foto | OCR locale su Android e iOS per foto e PDF con una grande immagine per pagina. L’anteprima spiega il problema e chiede una nuova foto se il riconoscimento è incerto | Collaudare la fotocamera e l’OCR reale con fotografie sintetiche, pagine ruotate e documenti multipagina. Per Windows, collaudare un adattatore nella modalità di distribuzione scelta |
| Simulazione fiscale | Stima dipendente 2026, confronto offerte, mensilità 12/13/14 | Coprire periodo parziale, più redditi, componenti contrattuali, trattamento integrativo fuori dal caso base e addizionali territoriali |
| Analisi retributiva | Anteprima di periodo, netto, quadratura, ferie, ROL, voci retributive e TFR letto | Integrare stato ferie e ROL nel tempo, calcolo TFR, analisi contributiva, scatti, anomalie storiche, CU e assistenza 730 con fixture di regressione |
| Nuvi e accessibilità | Guida iniziale, sintesi vocale, spiegazioni contestuali delle voci archiviate, modalità facile e tema di sistema | Portare il riconoscimento vocale e verificare TalkBack, VoiceOver, Narrator e layout tablet |
| Traduzioni | Dieci lingue per Home, navigazione, guida e spiegazioni di Nuvi, simulatore, controlli di Documenti, diario, riepiloghi e confronti. Interfaccia da destra a sinistra in arabo | Tradurre i messaggi operativi residui, le descrizioni specifiche del motore di lettura e verificare in esecuzione i flussi nelle dieci lingue |
| Calendario e promemoria | Timbrature e note modificabili, riepilogo delle ore, importazione dei cartellini ed esportazione mensile iCalendar con promemoria facoltativo | Collaudare l’importazione nelle app calendario Android, Apple e Windows. Completare calendario e notifiche native |
| Integrazioni | Rimandi informativi a INPS e Agenzia delle Entrate | Portare percorsi guidati MyINPS, checklist CU/730 e spiegazioni con fonti aggiornate |
| Distribuzione | Anteprima con identificativo separato | Parità verificata e aggiornamento da 1.12 firmato e collaudato prima di qualsiasi rilascio |
