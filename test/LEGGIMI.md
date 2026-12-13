# Prove automatiche

- `pdf/`: documenti di prova **inventati** (buste paga, cedolini, cartellini, CU), generati con `script/genbuste.py`. Non contengono dati reali.
- `script/`: prove end-to-end con Playwright (`e2e_*.py`), schermate (`shot*.py`) e raccolta dei testi non tradotti (`giro_lingua.py`).

Come si usano:

1. Copia i PDF in `/tmp` (gli script li cercano lì): `cp test/pdf/*.pdf /tmp/`
2. Avvia un server sugli asset: `cd CedolinoApp/assets && python3 -m http.server 8766`
3. Lancia una prova, per esempio `python3 test/script/e2e_nuove.py`. Alcuni script vecchi usano la porta 8765 o 8767: cambia il numero se serve.

Le prove sulle foto (`e2e_foto*.py`, `e2e_scan.py`) usavano documenti reali di Andrea, che **non** sono nel repository.
