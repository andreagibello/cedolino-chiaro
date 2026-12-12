# CedolinoInps — estrattore e spiegatore del cedolino della pensione

Prototipo del motore dell'app "Pensione e cedolino spiegati".

## Progetti

| Progetto | Cosa fa | Dipendenze |
|---|---|---|
| `CedolinoInps.Core` | Riconosce le voci dal testo, verifica i conti, spiega le voci e il confronto tra due mesi | nessuna |
| `CedolinoInps.Pdf` | Ricompone in righe il PDF scaricato da MyINPS | PdfPig |
| `CedolinoInps.Demo` | Console di prova | Core (+ Pdf) |

Il Core non sa da dove arriva il testo: va bene sia per il PDF sia per l'OCR di una foto (es. ML Kit su Android).

## Prova

```bash
dotnet run --project src/CedolinoInps.Demo                          # esempi inventati nov/dic 2026
dotnet run --project src/CedolinoInps.Demo -- ottobre.pdf novembre.pdf
dotnet run --project src/CedolinoInps.Demo -p:SenzaPdf=true          # senza PdfPig
```

## Adattare ai cedolini reali

1. Lancia la demo su un PDF vero. Se compare `[verifica] Voce non riconosciuta`, aggiungi una regola in `CatalogoVoci.Regole` (l'ordine conta: le più specifiche prima).
2. Se descrizione e importo non finiscono sulla stessa riga, regola `EstrattorePdf.TolleranzaRiga`.
3. Se il PDF mette competenze e trattenute in due colonne separate, va letta la posizione X dell'importo in `EstrattorePdf`.

## Scelte di progetto

- **I conti li fa il codice, non un'AI.** Gli importi vengono letti e confrontati in modo deterministico; un LLM, se aggiunto, serve solo a rispondere a domande libere.
- **Quadratura:** se competenze − trattenute ≠ netto stampato, l'app lo dice invece di dare spiegazioni sicure.
- **Privacy:** tutto gira in locale, nessun dato esce dal telefono.
- I testi "di solito da gennaio a novembre" ecc. sono indicazioni generali: vanno verificati con un patronato prima della pubblicazione.
