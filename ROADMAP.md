# Roadmap Cedolino Chiaro 2.0

| Area | Stato | Criterio di completamento |
| --- | --- | --- |
| App MAUI e core C# | App condivisa con target Android, iOS e Windows | Build Android, simulatore iOS e Windows, test di avvio e navigazione sui tre sistemi |
| Backup e archivio | Lettura CEDB1 e CED1, SQLite cifrato, consultazione di cedolini e diario, esportazione CEDB1 | Collaudo dei flussi su dispositivo, revisione del recupero delle chiavi, migrazione in-place, migrazione di profili e impostazioni |
| Buste paga e pensioni PDF | Motore legacy condiviso, prove sintetiche e correzione del periodo in anteprima | Coprire pensione MyINPS, CU, cartellini, PDF multipagina e formati misti e correzione delle voci riconosciute |
| Scansioni | Pipeline in memoria su Android e iOS per PDF con una grande immagine per pagina | Provare OCR reale su corpus sintetico, fotografie e pagine ruotate, quindi aggiungere un adattatore Windows |
| Simulazione fiscale | Stima dipendente 2026, confronto offerte, mensilità 12/13/14 | Coprire periodo parziale, più redditi, componenti contrattuali, trattamento integrativo fuori dal caso base e addizionali territoriali |
| Analisi retributiva | Anteprima di periodo, netto, quadratura, ferie, ROL, voci retributive e TFR letto | Integrare stato ferie e ROL nel tempo, calcolo TFR, analisi contributiva, scatti, anomalie storiche, CU e assistenza 730 con fixture di regressione |
| Nuvi e accessibilità | Guida iniziale, sintesi vocale e tema di sistema | Portare assistenza contestuale, riconoscimento vocale, modalità facile globale e dieci traduzioni, verificare TalkBack, VoiceOver, Narrator e layout tablet |
| Calendario e promemoria | Presenze importate consultabili e note giornaliere modificabili | Portare modifica delle timbrature, importazione cartellini, calendario e promemoria con prove di permessi e cancellazione |
| Integrazioni | Rimandi informativi a INPS e Agenzia delle Entrate | Portare percorsi guidati MyINPS, checklist CU/730 e spiegazioni con fonti aggiornate |
| Distribuzione | Anteprima con identificativo separato | Parità verificata e aggiornamento da 1.12 firmato e collaudato prima di qualsiasi rilascio |
