// Motore del cedolino: porting 1:1 di CedolinoInps.Core (C#).
// Riconosce le voci, verifica i conti, spiega le voci e confronta due mesi.
// Tutto in locale: nessun dato lascia il telefono.
(function (global) {
  "use strict";

  // ---------- Formato ----------
  const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno",
    "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];

  const IMPORTO_FINALE = /(-)?\s*(?:€|EUR)?\s*(\d{1,3}(?:\.\d{3})+,\d{2}|\d+,\d{2})\s*(-)?\s*(?:€|EUR)?\s*$/;
  const MESE_ANNO = /\b(gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\s+((?:19|20)\d{2})\b/i;

  // Lavora in centesimi interi per evitare errori di arrotondamento.
  function centesimi(testo) { return parseInt(testo.replace(/\./g, "").replace(",", ""), 10); }

  function euro(cent) {
    const neg = cent < 0; cent = Math.abs(cent);
    const intero = Math.floor(cent / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
    return (neg ? "-" : "") + intero + "," + String(cent % 100).padStart(2, "0") + " €";
  }
  function euroConSegno(cent) { return (cent >= 0 ? "+" : "-") + euro(Math.abs(cent)); }
  function nomeMese(m) { return MESI[m - 1]; }

  function separaRiga(riga) {
    const m = IMPORTO_FINALE.exec(riga);
    if (!m) return null;
    const descrizione = riga.slice(0, m.index).trim().replace(/[:.€\s]+$/, "");
    if (!descrizione || !/\p{L}/u.test(descrizione)) return null;
    return { descrizione, importo: centesimi(m[2]), negativo: !!(m[1] || m[3]) };
  }

  function trovaPeriodo(righe) {
    for (const r of righe) {
      const m = MESE_ANNO.exec(r);
      if (m) return { mese: MESI.indexOf(m[1].toLowerCase()) + 1, anno: parseInt(m[2], 10) };
    }
    return { mese: null, anno: null };
  }

  // ---------- Catalogo voci ----------
  // L'ordine conta: le regole più specifiche vanno prima.
  const R = (schema, cat, tipo, nome, spiegazione, contesto) =>
    ({ schema: new RegExp(schema, "i"), cat, tipo, nome, spiegazione, contesto: contesto || null });

  const REGOLE = [
    R("totale\\s+trattenut", "TotaleTrattenute", "Totale", "Totale trattenute",
      "È la somma di tutto quello che ti viene tolto questo mese."),
    R("totale\\s+(lordo|competenz)|importo\\s+lordo", "TotaleLordo", "Totale", "Totale lordo",
      "È quanto ti spetta prima di togliere tasse e trattenute."),
    R("\\bnetto\\b|importo\\s+(pagato|accreditato)|da\\s+pagare", "Netto", "Totale", "Netto",
      "È quello che arriva davvero sul tuo conto o alla posta."),

    R("acconto.*addizional.*comunal|addizional.*comunal.*acconto", "AccontoAddizionaleComunale", "Trattenuta",
      "Acconto addizionale comunale", "È un anticipo della tassa del tuo Comune per l'anno in corso.",
      "L'acconto di solito si paga a rate da marzo a novembre."),
    R("addizional.*regional", "AddizionaleRegionale", "Trattenuta", "Addizionale regionale",
      "È la tassa della tua Regione sull'anno precedente, pagata a rate.",
      "Le rate di solito vanno da gennaio a novembre."),
    R("addizional.*comunal", "AddizionaleComunale", "Trattenuta", "Addizionale comunale",
      "È la tassa del tuo Comune sull'anno precedente, pagata a rate.",
      "Le rate di solito vanno da gennaio a novembre."),

    R("conguagli", "ConguaglioFiscale", "Trattenuta", "Conguaglio fiscale",
      "Sistema i conti delle tasse dell'anno: se durante l'anno hai pagato poco, ora paghi la differenza.",
      "Il conguaglio arriva di solito a fine anno o a inizio anno successivo."),
    R("detrazion", "Detrazioni", "Informativa", "Detrazioni",
      "È lo sconto sulle tasse a cui hai diritto. È già conteggiato nella riga dell'IRPEF."),
    R("\\birpef\\b|ritenut[ae]\\s+fiscal|imposta\\s+lorda|imposta\\s+netta", "Irpef", "Trattenuta", "IRPEF",
      "È la tassa sul reddito che l'INPS trattiene per conto dello Stato.",
      "L'IRPEF sale quando sale il lordo, ad esempio nel mese della tredicesima."),

    R("sindaca|quota\\s+associativ", "TrattenutaSindacale", "Trattenuta", "Trattenuta sindacale",
      "È la quota per il sindacato o il patronato a cui sei iscritto."),
    R("recuper|indebit", "Recupero", "Trattenuta", "Recupero",
      "L'INPS si sta riprendendo somme pagate in più in passato. Se non sai perché, chiedi al patronato."),

    // Prima di tutto gli arretrati: "Arretrati perequazione" sono arretrati, non la perequazione del mese.
    R("arretrat", "Arretrati", "Competenza", "Arretrati",
      "Sono soldi che ti spettavano per i mesi passati e che ricevi adesso."),
    R("tredicesim|13\\s*[ªa°^]?\\s*mensilit", "Tredicesima", "Competenza", "Tredicesima",
      "È la mensilità in più di fine anno.", "La tredicesima arriva con la rata di dicembre."),
    R("quattordicesim|somma\\s+aggiuntiva|14\\s*[ªa°^]?\\s*mensilit", "Quattordicesima", "Competenza", "Quattordicesima",
      "È una somma in più per chi ha i requisiti di età e di reddito.", "Di solito arriva con la rata di luglio."),
    R("perequazion|rivalutazion", "Perequazione", "Competenza", "Perequazione",
      "È l'aumento della pensione per stare al passo con l'aumento dei prezzi.",
      "Di solito scatta con la rata di gennaio."),
    R("maggiorazion|integrazion|increment", "Maggiorazione", "Competenza", "Maggiorazione",
      "È un'aggiunta alla pensione prevista dalla legge per alcune situazioni."),

    R("rata\\s+(di\\s+)?pension|importo\\s+(mensile|pensione)|rata\\s+mensile|^pensione\\b", "PensioneBase", "Competenza",
      "Pensione", "È l'importo della tua pensione del mese, prima delle tasse."),
  ];

  const CONGUAGLIO_A_CREDITO = /credit|rimbors|restituz/i;
  const trovaRegola = d => REGOLE.find(r => r.schema.test(d)) || null;
  const regolaPer = cat => REGOLE.find(r => r.cat === cat) || REGOLE_BP.find(r => r.cat === cat) || null;
  const nomeDi = cat => (regolaPer(cat) || {}).nome || (cat === "NonRiconosciuta" ? "voce sconosciuta" : cat);

  // ---------- Lettore ----------
  function leggi(testoOrighe) {
    const righe = (Array.isArray(testoOrighe) ? testoOrighe : testoOrighe.split("\n"))
      .map(r => r.trim()).filter(r => r.length > 0);
    const { mese, anno } = trovaPeriodo(righe);
    const voci = [];
    for (const riga of righe) {
      const s = separaRiga(riga);
      if (!s) continue;
      const regola = trovaRegola(s.descrizione);
      if (!regola) {
        voci.push({ descrizione: s.descrizione, importo: s.importo, cat: "NonRiconosciuta",
          tipo: s.negativo ? "Trattenuta" : "Informativa" });
        continue;
      }
      let tipo = regola.tipo;
      if (regola.cat === "ConguaglioFiscale" && CONGUAGLIO_A_CREDITO.test(s.descrizione)) tipo = "Competenza";
      voci.push({ descrizione: s.descrizione, importo: s.importo, cat: regola.cat, tipo });
    }
    return creaCedolino({ mese, anno, voci });
  }

  // Aggiunge i campi calcolati (serve anche per i cedolini riletti dall'archivio).
  function creaCedolino(dati) {
    const c = { mese: dati.mese, anno: dati.anno, voci: dati.voci,
      tipoDoc: dati.tipoDoc || "pensione", avvisi: dati.avvisi || [], extra: dati.extra || {}, daFoto: !!dati.daFoto };
    const nettoV = c.voci.filter(v => v.cat === "Netto").pop();
    c.nettoDichiarato = nettoV ? nettoV.importo : null;
    c.totaleCompetenze = c.voci.filter(v => v.tipo === "Competenza").reduce((a, v) => a + v.importo, 0);
    c.totaleTrattenute = c.voci.filter(v => v.tipo === "Trattenuta").reduce((a, v) => a + v.importo, 0);
    c.nettoCalcolato = c.totaleCompetenze - c.totaleTrattenute;
    c.netto = c.nettoDichiarato != null ? c.nettoDichiarato : c.nettoCalcolato;
    c.quadraturaOk = c.nettoDichiarato == null || Math.abs(c.nettoDichiarato - c.nettoCalcolato) <= 1;
    c.periodo = c.mese && c.anno ? nomeMese(c.mese) + " " + c.anno : "mese non indicato";
    c.chiave = c.mese && c.anno ? c.anno * 100 + c.mese : null;
    return c;
  }

  // Una quadratura ottenuta ricostruendo un importo non conferma la lettura delle voci.
  function problemaLettura(c) {
    if (!c || !c.voci.some(v => (v.tipo === "Competenza" || v.tipo === "Trattenuta") &&
      v.cat !== "Arrotondamento" && Number.isSafeInteger(v.importo))) return "voci";
    if (!Number.isSafeInteger(c.nettoDichiarato)) return "netto";
    if (c.daFoto && c.tipoDoc === "busta" && !c.voci.some(v =>
      (v.cat === "TotaleLordo" || v.cat === "TotaleTrattenute") && Number.isSafeInteger(v.importo))) return "totali";
    if (!c.quadraturaOk || c.extra.totaliIncoerenti) return "quadratura";
    if (c.voci.some(v => v.ricavata)) return "ricostruzione";
    return null;
  }

  // ---------- Spiegatore ----------
  function spiegaVoci(c) {
    const out = [];
    for (const v of c.voci) {
      if (v.testo) { // voci della busta paga: nome e spiegazione decisi in lettura
        out.push({ voce: v, titolo: v.descrizione || v.nome, tipo: v.tipo, testo: v.testo,
          importo: v.importo == null ? (v.quantita || "")
            : (v.tipo === "Trattenuta" ? "tolti " : "") + euro(v.importo) });
        continue;
      }
      if (v.cat === "NonRiconosciuta") {
        out.push({ voce: v, titolo: v.descrizione, importo: euro(v.importo), tipo: v.tipo,
          testo: "Questa voce non la conosco ancora: chiedi al patronato o a un familiare." });
        continue;
      }
      const r = regolaPer(v.cat);
      if (v.cat === "ConguaglioFiscale" && v.tipo === "Competenza") {
        out.push({ voce: v, titolo: r.nome, importo: euro(v.importo) + " a tuo favore", tipo: v.tipo,
          testo: "Durante l'anno hai pagato un po' troppe tasse e ora ti vengono restituite." });
        continue;
      }
      out.push({ voce: v, titolo: r.nome, importo: (v.tipo === "Trattenuta" ? "tolti " : "") + euro(v.importo),
        tipo: v.tipo, testo: r.spiegazione });
    }
    return out;
  }

  function saldoPerCategoria(c) {
    const m = new Map();
    for (const v of c.voci) {
      if (v.tipo !== "Competenza" && v.tipo !== "Trattenuta") continue;
      m.set(v.cat, (m.get(v.cat) || 0) + (v.tipo === "Competenza" ? v.importo : -v.importo));
    }
    return m;
  }

  const meseDi = c => c.mese ? nomeMese(c.mese) : "questo mese";

  function confronta(prec, att) {
    const diff = att.netto - prec.netto;
    const prima = saldoPerCategoria(prec), dopo = saldoPerCategoria(att);
    const cats = new Set([...prima.keys(), ...dopo.keys()]);
    const variazioni = [...cats]
      .map(cat => { const p = prima.get(cat) || 0, d = dopo.get(cat) || 0; return { cat, p, d, effetto: d - p }; })
      .filter(x => Math.abs(x.effetto) >= 1)
      .sort((a, b) => Math.abs(b.effetto) - Math.abs(a.effetto))
      .map(x => ({ cat: x.cat, nome: nomeDi(x.cat), prima: x.p, dopo: x.d, effetto: x.effetto,
        messaggio: messaggio(x.cat, x.p, x.d, x.effetto) }));

    let nonSpiegato = diff - variazioni.reduce((a, v) => a + v.effetto, 0);
    if (Math.abs(nonSpiegato) < 1) nonSpiegato = 0;

    const riepilogo = Math.abs(diff) < 1
      ? `A ${meseDi(att)} prendi esattamente come a ${meseDi(prec)}: ${euro(att.netto)}.`
      : `A ${meseDi(att)} prendi ${euro(Math.abs(diff))} ${diff > 0 ? "in più" : "in meno"} rispetto a ${meseDi(prec)}: ${euro(att.netto)} invece di ${euro(prec.netto)}.`;

    return { precedente: prec, attuale: att, differenza: diff, riepilogo, variazioni, nonSpiegato };
  }

  function messaggio(cat, prima, dopo, effetto) {
    const r = regolaPer(cat);
    const nome = nomeDi(cat);
    const contesto = r && r.contesto ? " " + r.contesto : "";
    const quanto = euroConSegno(effetto);

    if (prima === 0)
      return dopo > 0
        ? `Questo mese c'è in più la voce «${nome}»: ${quanto}.${contesto}`
        : `È iniziata la trattenuta «${nome}»: ${quanto}.${contesto}`;
    if (dopo === 0)
      return prima > 0
        ? `Questo mese non c'è più la voce «${nome}»: ${quanto}.${contesto}`
        : `Questo mese non c'è più la trattenuta «${nome}», quindi ti resta di più: ${quanto}.${contesto}`;
    if (Math.sign(prima) !== Math.sign(dopo))
      return dopo > 0
        ? `La voce «${nome}» prima era una trattenuta (${euro(-prima)}), ora è a tuo favore (${euro(dopo)}): sul netto fa ${quanto}.${contesto}`
        : `La voce «${nome}» prima era a tuo favore (${euro(prima)}), ora è una trattenuta (${euro(-dopo)}): sul netto fa ${quanto}.${contesto}`;
    const a = Math.abs(prima), b = Math.abs(dopo);
    return `La voce «${nome}» ${b > a ? "è aumentata" : "è diminuita"} da ${euro(a)} a ${euro(b)}: sul netto fa ${quanto}.${contesto}`;
  }

  // ---------- Righe da PDF (pdf.js) ----------
  // Raggruppa i pezzi di testo per altezza sulla pagina, poi da sinistra a destra.
  // Pezzi di testo con posizione, da un elenco di item di pdf.js.
  function pezziDaItems(items, spostamentoY) {
    return items.filter(i => i.str && i.str.trim())
      .map(i => ({ s: i.str.trim(), x: i.transform[4], y: i.transform[5] - (spostamentoY || 0), w: i.width || 0 }));
  }

  function righeDaTesto(items, tolleranza) { return righeDaPezzi(pezziDaItems(items), tolleranza); }

  function righeDaPezzi(pezziIn, tolleranza) {
    tolleranza = tolleranza || 2.5;
    const pezzi = pezziIn.slice().sort((a, b) => b.y - a.y);
    const gruppi = [];
    for (const p of pezzi) {
      const g = gruppi[gruppi.length - 1];
      if (g && Math.abs(g[0].y - p.y) <= tolleranza) g.push(p); else gruppi.push([p]);
    }
    return gruppi.map(g => g.sort((a, b) => a.x - b.x).map(p => p.s).join(" "));
  }



  // =====================================================================
  // ---------- Cartellino presenze (timbrature) ----------
  // Righe di testo del cartellino (PDF o foto). Per ogni riga che comincia con un giorno
  // (o con una data) prende gli orari: il primo è l'entrata, l'ultimo della sequenza crescente
  // l'uscita; con 4 orari la pausa è tra il secondo e il terzo. I totali in fondo alla riga
  // (es. "8:00" dopo "17:30") si scartano perché rompono l'ordine crescente.
  // =====================================================================
  // Una pagina è un cartellino presenze (e non una busta paga)?
  function eCartellino(righe) {
    const t = righe.join("\n").toLowerCase();
    const busta = /\bnetto\b|competenze|trattenute|imponibile|irpef|\bnetto\s+(?:a\s+pagare|in\s+busta)/.test(t);
    const parole = (t.match(/presenz|timbratur|cartellin|entrata|uscita|\bore\s+lavorat|giustificativ|causal/g) || []).length;
    const r = leggiTimbrature(righe, 2000, 1);
    const giorni = Object.keys(r.giorni).length;
    if (giorni >= 8 && !busta) return true;
    if (giorni >= 5 && parole >= 2 && !busta) return true;
    if (giorni >= 12 && parole >= 3) return true;        // pagina mista con poche parole da busta
    return false;
  }
  function leggiTimbrature(righe, annoDef, meseDef) {
    const testo = righe.join("\n").toLowerCase();
    let anno = annoDef, mese = meseDef, daTesto = false;
    const mm = /(gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\s*((?:19|20)\d{2})/.exec(testo);
    if (mm) { mese = MESI.indexOf(mm[1]) + 1; anno = +mm[2]; daTesto = true; }
    else {
      const d = /\b\d{1,2}[\/.-](\d{1,2})[\/.-]((?:19|20)?\d{2})\b/.exec(testo);
      if (d) { mese = +d[1]; anno = +d[2] < 100 ? 2000 + +d[2] : +d[2]; daTesto = true; }
    }
    const ORA = /\b([01]?\d|2[0-3])[:.h]([0-5]\d)\b/g;
    // Causali del cartellino: giornate senza lavoro (o con un permesso)
    const CAUSALI = [[/ferie|\bfer\b/, "F"], [/permess|\brol\b|ex.?fest|\bperm\b/, "P"], [/malatt|\bmal\b/, "M"],
      [/infortun|\binf\b/, "I"], [/festiv|\bfest\b/, "FS"], [/riposo|\brip\b/, "R"]];
    const causale = t => { t = t.toLowerCase(); const c = CAUSALI.find(([re]) => re.test(t)); return c ? c[1] : ""; };
    const giorni = {};
    let scartate = 0;
    for (const r0 of righe) {
      const r = r0.replace(/\s+/g, " ").trim();
      let giorno = null, resto = r;
      // "03/11/2026 ..." oppure "03/11 ..."
      let m = /^(?:[a-zà]{2,9}\.?\s+)?(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{2,4}))?\b(.*)$/i.exec(r);
      if (m && +m[2] >= 1 && +m[2] <= 12) {
        if (+m[2] !== mese) continue;                  // altro mese
        giorno = +m[1]; resto = m[4];
      } else {
        // "Lun 03 ...", "03 Lun ...", "3 ..."
        m = /^(?:(?:lun|mar|mer|gio|ven|sab|dom)[a-z]*\.?\s+)?(\d{1,2})\b(?!\s*[:.h]\d{2})(.*)$/i.exec(r);
        if (m) { giorno = +m[1]; resto = m[2]; }
      }
      if (!giorno || giorno < 1 || giorno > 31) continue;
      const ore = [];
      let x; ORA.lastIndex = 0;
      while ((x = ORA.exec(resto))) ore.push((+x[1]) * 60 + (+x[2]));
      if (!ore.length) {
        const c = causale(resto);
        if (c) giorni[giorno] = { t: c };
        continue;
      }
      // sequenza crescente dall'inizio (le timbrature), il resto sono totali
      // turno di notte: "21:00 06:00"
      if (ore.length === 2 && ore[1] < ore[0] && ore[0] >= 18 * 60 && ore[1] <= 10 * 60) {
        const hm2 = t => String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0");
        giorni[giorno] = { e: hm2(ore[0]), u: hm2(ore[1]) };
        continue;
      }
      const seq = [ore[0]];
      for (let i = 1; i < ore.length; i++) { if (ore[i] > seq[seq.length - 1]) seq.push(ore[i]); else break; }
      if (seq.length < 2) { scartate++; continue; }
      const hm = t => String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0");
      const voce = { e: hm(seq[0]), u: hm(seq.length >= 4 ? seq[3] : seq[seq.length - 1]) };
      if (seq.length >= 4) voce.p = String(seq[2] - seq[1]);
      // durata plausibile (fino a 16 ore)
      const dur = (seq.length >= 4 ? seq[3] : seq[seq.length - 1]) - seq[0];
      if (dur <= 0 || dur > 16 * 60) { scartate++; continue; }
      if (causale(resto) === "P") voce.t = "P";
      giorni[giorno] = voce;
    }
    return { anno, mese, daTesto, giorni, scartate };
  }

  // =====================================================================
  // ---------- Busta paga di un'azienda (modello INAIL) ----------
  // Il corpo ha le colonne Quantità / Base / TRATTENUTE / COMPETENZE e i flag C I N:
  // l'asterisco in colonna N dice se la voce entra nel netto. Contributi e IRPEF
  // sono nel riquadro in basso. Tutto si legge per POSIZIONE, non per ordine del testo.
  // =====================================================================
  const B = (schema, cat, nome, spiegazione, extra) =>
    Object.assign({ schema: new RegExp(schema, "i"), cat, nome, spiegazione, contesto: null }, extra || {});

  const REGOLE_BP = [
    B("addiz.*regional", "AddizionaleRegionale", "Addizionale regionale",
      "Una rata della tassa della tua Regione.",
      { informativa: "È il totale della tassa regionale per l'anno: ti verrà trattenuto a rate nei mesi successivi." }),
    B("addiz.*comunal", "AddizionaleComunale", "Addizionale comunale",
      "Una rata della tassa del tuo Comune.",
      { informativa: "È il totale della tassa comunale per l'anno: ti verrà trattenuto a rate nei mesi successivi." }),
    B("trattamento\\s+integrativo|credito\\s+art|dl\\s*66|bonus\\s+(irpef|renzi)", "TrattamentoIntegrativo", "Trattamento integrativo",
      "È il bonus fino a 100 € al mese per i redditi medio-bassi, pagato in busta paga.",
      { trattenuta: "Ne stai restituendo una parte a rate: guardando tutto l'anno, te ne spettava meno di quanto hai ricevuto.",
        informativa: "È il calcolo del bonus spettante per tutto l'anno: serve per il conguaglio, non cambia il netto di questo mese." }),
    B("straordinar", "Straordinari", "Straordinari", "Ore lavorate oltre l'orario normale, pagate di più."),
    B("lavoro\\s+(festiv|notturn|domenical)|maggioraz|notturn", "Maggiorazioni", "Maggiorazioni",
      "Un extra per aver lavorato di notte, di domenica o in un giorno festivo."),
    B("ferie|permess|\\brol\\b|banca\\s+ore|ex.?festiv", "FeriePermessi", "Ferie e permessi",
      "Ferie o permessi che hai usato: sono pagati come lavoro normale."),
    B("festivit", "Festivita", "Festività",
      "Le festività del mese, ad esempio una festa caduta di domenica, ti vengono pagate."),
    B("malatti|carenza|infortun|ricover", "Malattia", "Malattia",
      "Giorni di malattia o infortunio: li paga in parte l'azienda e in parte l'INPS o l'INAIL."),
    B("13\\s*[.ªa°^]?\\s*m|tredicesim", "Tredicesima", "Tredicesima",
      "La mensilità in più di fine anno."),
    B("14\\s*[.ªa°^]?\\s*m|quattordicesim", "Quattordicesima", "Quattordicesima",
      "La mensilità in più prevista da alcuni contratti, di solito d'estate."),
    B("ticket|mensa|buon[io]\\s+pasto", "BuoniPasto", "Buoni pasto", "Il valore dei buoni pasto del mese."),
    B("sindac|\\bsind\\b|quota\\s+associativ|\\bcisl\\b|\\bcgil\\b|\\buil\\b", "TrattenutaSindacale", "Trattenuta sindacale",
      "La quota per il sindacato a cui sei iscritto."),
    B("anticip|prestit|cession|pignor|acconto", "Anticipi", "Anticipi e prestiti",
      "Soldi che hai già ricevuto prima, o la rata di un prestito: per questo vengono tolti."),
    B("premio|produttivit|una\\s*tantum", "Premi", "Premi",
      "Una somma in più legata ai risultati o a un accordo aziendale. Spesso ha tasse ridotte."),
    B("rimbors|trasfert|indennit", "Rimborsi", "Rimborsi e indennità",
      "Rimborsi spese o indennità aggiuntive previste dal contratto."),
    B("retribuzione\\s*ordinaria|paga\\s+base|stipendio|retribuzione", "RetribuzioneOrdinaria", "Stipendio base",
      "È la paga per le ore o i giorni lavorati nel mese."),
    // Voci del riquadro in basso
    B("^$", "ContributiInps", "Contributi INPS",
      "È la tua parte di contributi per la pensione e le tutele (malattia, disoccupazione). L'altra parte, più grande, la versa l'azienda."),
    B("^$", "Irpef", "IRPEF", "È la tassa sul reddito, che l'azienda trattiene per conto dello Stato."),
    B("^$", "ConguaglioFiscale", "Conguaglio IRPEF",
      "A fine anno, o quando finisce il lavoro, l'azienda ricalcola le tasse di tutto l'anno: se ne hai pagate poche, paghi la differenza.",
      { credito: "A fine anno l'azienda ha ricalcolato le tasse: ne avevi pagate troppe e ora ti vengono restituite.",
        contesto: "Il conguaglio arriva di solito con la busta di dicembre o all'ultima busta." }),
    B("^$", "Arrotondamento", "Arrotondamento",
      "I centesimi vengono arrotondati e riportati sulla busta del mese successivo."),
  ];

  const AMT = /^-?\d{1,3}(?:\.\d{3})*,\d{2,5}-?$/;
  const UNITA = /^(ore|or|gior|giorni|gg|ni|ratei|rat|%|nr|num)$/i;
  const centro = p => p.x + p.w / 2;
  const numero = t => { const neg = /^-|-$/.test(t); const c = centesimi(t.replace(/-/g, "").replace(/,(\d{2})\d*$/, ",$1")); return neg ? -c : c; };

  // Confronto tollerante agli errori dell'OCR: solo lettere, distanza di modifica piccola.
  function lettere(t) { return String(t).toUpperCase().replace(/[^A-Z]/g, ""); }
  function distanza(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  }
  const somiglia = (t, parola, tolleranza) => {
    const l = lettere(t);
    return l.length >= parola.length - 2 && l.length <= parola.length + 3 && distanza(l, parola) <= (tolleranza == null ? 2 : tolleranza);
  };

  function eBustaPaga(pezzi) {
    const testo = pezzi.map(p => p.s).join(" ");
    const intestazioni = pezzi.some(p => somiglia(p.s, "COMPETENZE")) || pezzi.some(p => somiglia(p.s, "TRATTENUTE"));
    const piede = /netto\s+in\s+busta/i.test(testo) || (/totale\s+competenze/i.test(testo) && /totale\s+trattenute/i.test(testo));
    return intestazioni && piede;
  }

  function leggiBustaPaga(pezzi, opz) {
    opz = opz || {};
    const conTesto = re => pezzi.filter(p => re.test(p.s)).sort((a, b) => b.y - a.y);
    const simile = parola => pezzi.filter(p => somiglia(p.s, parola)).sort((a, b) => b.y - a.y);
    let hT = simile("TRATTENUTE")[0], hC = simile("COMPETENZE")[0];
    const yH = hT && hC ? (hT.y + hC.y) / 2 : (hT || hC).y;
    const vicinoAllaTesta = (parola, toll) => pezzi.filter(p => somiglia(p.s, parola, toll) && Math.abs(p.y - yH) < 15)[0];
    const hQ = vicinoAllaTesta("QUANTITA"), hB = vicinoAllaTesta("BASE", 1), hD = vicinoAllaTesta("DESCRIZIONE");
    // Intestazione di colonna mancante (OCR): la si ricava dalle vicine.
    const finto = (cx, y) => ({ s: "", x: cx - 20, w: 40, y });
    if (!hT && hC && hB) hT = finto((centro(hB) + centro(hC)) / 2, yH);
    if (!hC && hT) hC = finto(centro(hT) + (hB ? centro(hT) - centro(hB) : 70), yH);
    if (!hT || !hC) return creaCedolino({ mese: null, anno: null, voci: [], tipoDoc: "busta" });

    const fine = pezzi.filter(p => p.y < yH - 5 && /imponibile\s*contributivo|causale\s+presenze/i.test(p.s))
      .sort((a, b) => b.y - a.y)[0];
    const yFine = fine ? fine.y : -Infinity;
    const colonne = [[hQ, "Q"], [hB, "B"], [hT, "T"], [hC, "C"]].filter(c => c[0]).map(c => ({ id: c[1], c: centro(c[0]) }));
    const colonnaDi = p => colonne.reduce((m, c) => Math.abs(centro(p) - c.c) < Math.abs(centro(p) - m.c) ? c : m).id;

    // --- Corpo: righe delle voci ---
    const corpo = pezzi.filter(p => p.y < yH - 4 && p.y > yFine + 2);
    const stelle = corpo.filter(p => p.s === "*");
    const xN = stelle.length && !opz.daFoto ? Math.max(...stelle.map(centro)) : null; // nelle foto non è affidabile
    const righe = [];
    for (const p of corpo.slice().sort((a, b) => b.y - a.y)) {
      const r = righe[righe.length - 1];
      if (r && Math.abs(r.y - p.y) <= 3) r.pezzi.push(p); else righe.push({ y: p.y, pezzi: [p] });
    }

    const voci = [], avvisi = [];
    let compCorpo = 0, trattCorpo = 0;
    for (const r of righe) {
      const ps = r.pezzi.sort((a, b) => a.x - b.x);
      const xDesc = hD ? hD.x : 0;
      const testo = ps.filter(p => !AMT.test(p.s) && p.s !== "*" && !UNITA.test(p.s) && !/^(19|20)\d\d$/.test(p.s)
        && !(/^\d{1,4}$/.test(p.s) && p.x + p.w < xDesc + 2) && !/^\d+$/.test(p.s));
      const descrizione = testo.map(p => p.s).join(" ").trim();
      if (!descrizione) continue;
      const unita = (ps.find(p => UNITA.test(p.s)) || {}).s || "";
      let comp = null, tratt = null, qta = null, base = null;
      for (const p of ps.filter(p => AMT.test(p.s))) {
        const col = colonnaDi(p);
        if (col === "C") comp = numero(p.s); else if (col === "T") tratt = numero(p.s);
        else if (col === "Q") qta = p.s; else if (col === "B") base = p.s;
      }
      const nelNetto = xN == null ? true : ps.some(p => p.s === "*" && Math.abs(centro(p) - xN) < 6);
      const regola = REGOLE_BP.find(g => g.schema.test(descrizione));
      const v = { descrizione, cat: regola ? regola.cat : "NonRiconosciuta", nome: regola ? regola.nome : descrizione,
        qta, base, unita: nomeUnita(unita) };

      if (comp == null && tratt == null) { // solo ore/giorni (es. ferie godute): informativa
        if (!qta) continue;
        Object.assign(v, { importo: null, tipo: "Informativa", quantita: (String(parseFloat(qta.replace(/\./g, "").replace(",", "."))).replace(".", ",") + " " + nomeUnita(unita)).trim(),
          testo: regola ? regola.spiegazione : "Voce senza importo." });
      } else if (!nelNetto) {
        Object.assign(v, { importo: Math.abs(comp != null ? comp : tratt), tipo: "Informativa",
          testo: (regola && regola.informativa) || "È un importo di calcolo: non cambia il netto di questo mese." });
      } else {
        const importo = comp != null ? comp : tratt;
        const tipo = (comp != null) === (importo >= 0) ? "Competenza" : "Trattenuta";
        if (tipo === "Competenza") compCorpo += Math.abs(importo); else trattCorpo += Math.abs(importo);
        Object.assign(v, { importo: Math.abs(importo), tipo,
          testo: regola ? (tipo === "Trattenuta" && regola.trattenuta) || regola.spiegazione
            : "Questa voce non la conosco ancora: chiedi all'ufficio del personale." });
      }
      if (v.cat === "NonRiconosciuta") v.nome = descrizione;
      voci.push(v);
    }

    // --- Riquadro in basso: valori sotto le etichette ---
    // Un valore appartiene alla casella dell'ultima etichetta che inizia alla sua sinistra
    // sulla stessa riga di etichette: così un numero non letto non "ruba" quello accanto.
    const etichette = pezzi.filter(p => !AMT.test(p.s) && /[a-z]{3}/i.test(p.s));
    const proprietario = (val, l) => etichette
      .filter(q => Math.abs(q.y - l.y) < 4 && q.x <= centro(val) + 5)
      .reduce((m, q) => (!m || q.x > m.x ? q : m), null);
    const valoreSotto = (l, finestra) => {
      if (!l) return null;
      const c = pezzi.filter(p => AMT.test(p.s) && p.y < l.y - 2 && p.y > l.y - finestra
        && centro(p) >= l.x - 5 && centro(p) < l.x + l.w + 90 && proprietario(p, l) === l)
        .sort((a, b) => ((l.y - a.y) + Math.abs(centro(a) - centro(l)) * 0.3) - ((l.y - b.y) + Math.abs(centro(b) - centro(l)) * 0.3))[0];
      return c ? numero(c.s) : null;
    };
    const sotto = re => valoreSotto(conTesto(re)[0], 45);
    // Testo o numero "grezzo" (con tutti i decimali) sotto un'etichetta, nella sua casella
    const grezzoSotto = (re, numerico) => {
      const l = conTesto(re)[0];
      if (!l) return null;
      const c = pezzi.filter(p => (numerico ? AMT.test(p.s) : !AMT.test(p.s) && p.s.length < 60) && p !== l
        && p.y < l.y - 2 && p.y > l.y - 25 && centro(p) >= l.x - 5 && proprietario(p, l) === l)
        .sort((a, b) => (l.y - a.y) - (l.y - b.y))[0];
      return c ? c.s : null;
    };
    // n-esima etichetta dall'alto (le etichette del riquadro "anno" ripetono quelle del "mese")
    const sottoN = (re, n) => valoreSotto(conTesto(re)[n], 30);
    const extra = {
      irpefMese: { imponibile: sottoN(/imponibile\s+fiscale/i, 0), lorda: sottoN(/^irpef\s+lorda$/i, 0),
        detrazioni: sottoN(/detr\.?\s*lav/i, 0) },
      irpefAnno: { imponibile: sottoN(/imponibile\s+fiscale/i, 1), netta: sottoN(/^irpef\s+netta$/i, 1),
        trattenuta: sottoN(/^irpef\s+trattenuta$/i, 0) },
      contributi: leggiContributi(pezzi, conTesto),
      imponibileContributivo: sotto(/imponibile\s*contributivo/i),
      contratto: {
        nome: grezzoSotto(/contratto\s+di\s+lavoro/i, false),
        livello: grezzoSotto(/^livello$/i, false),
        minimo: grezzoSotto(/^minimo$/i, true),
        orario: grezzoSotto(/retribuzione\s+oraria/i, true),
        mensile: grezzoSotto(/retribuzione\s+mensile/i, true)
      },
      ferie: leggiFerie(pezzi, yH, valoreSotto),
      tfr: {
        retribuzioneUtile: sotto(/utile\s*t\.?\s*f\.?\s*r/i),
        contributoAggiuntivo: sotto(/agg\.?\s*t\.?\s*f\.?\s*r|contrib.*agg.*t\.?f\.?r/i),
        progressivo: sotto(/(fondo|progressiv|maturat[oa]).{0,12}t\.?\s*f\.?\s*r|t\.?\s*f\.?\s*r.{0,6}(progressiv|maturat)/i)
      }
    };
    const totComp = sotto(/totale\s+competenze/i), totTratt = sotto(/totale\s+trattenute/i);
    const netto = sotto(/netto\s+in\s+busta/i);
    let contributi = sotto(/totale\s+contributi/i);
    const contributiStampati = contributi != null;
    // Totale contributi non letto (foto): somma delle righe della tabella contributi
    if (contributi == null && extra.contributi.length) contributi = extra.contributi.reduce((t, k) => t + k.importo, 0);
    let conguaglio = sotto(/cong\.?\s*irpef/i);
    if (conguaglio == null) conguaglio = sotto(/irpef\s+conguaglio/i);
    const irpefMese = sotto(/irpef\s*\+\s*imp/i);

    const regBP = cat => REGOLE_BP.find(g => g.cat === cat);
    const aggiungi = (cat, importo, tipo, testo) => {
      const g = regBP(cat);
      voci.push({ descrizione: g.nome, cat, nome: g.nome, importo: Math.abs(importo), tipo, testo: testo || g.spiegazione });
    };
    if (contributi) aggiungi("ContributiInps", contributi, contributi > 0 ? "Trattenuta" : "Competenza");
    if (conguaglio) aggiungi("ConguaglioFiscale", conguaglio, conguaglio > 0 ? "Trattenuta" : "Competenza",
      conguaglio > 0 ? null : regBP("ConguaglioFiscale").credito);

    // IRPEF del mese: dall'etichetta se c'è, altrimenti quello che resta del totale trattenute.
    let irpef = irpefMese;
    if (totTratt != null) {
      const residuo = totTratt - trattCorpo - (contributi || 0) - (conguaglio || 0);
      if (irpef == null && residuo > 0) irpef = residuo;
    }
    if (irpef) {
      aggiungi("Irpef", irpef, "Trattenuta", !contributiStampati && irpefMese == null
        ? "Questa parte non sono riuscito a leggerla con precisione dalla foto: è IRPEF oppure un contributo. Controlla sul foglio." : null);
      if (irpefMese == null) voci[voci.length - 1].ricavata = true;
      if (!contributiStampati && irpefMese == null) voci[voci.length - 1].descrizione = "Altre trattenute (tasse o contributi)";
    }

    // Colonna N illeggibile (tipico delle foto): scegliamo le righe la cui somma dà
    // esattamente il totale competenze stampato; le altre sono informative.
    const trattPrima = voci.filter(v => v.tipo === "Trattenuta").reduce((a, v) => a + v.importo, 0)
      + (contributi || 0) + (conguaglio > 0 ? conguaglio : 0);
    const obiettivo = totComp != null ? totComp
      : netto != null ? netto + (totTratt != null ? totTratt : trattPrima) : null;
    const tolleranza = totComp != null ? 1 : 100; // senza totale stampato c'è l'arrotondamento (< 1 €)
    if (obiettivo != null && Math.abs(obiettivo - compCorpo) > tolleranza) {
      const cand = voci.filter(v => v.tipo === "Competenza");
      if (cand.length >= 2 && cand.length <= 16) {
        let migliore = null;
        for (let maschera = 1; maschera < (1 << cand.length); maschera++) {
          let somma = 0, n = 0;
          for (let i = 0; i < cand.length; i++) if (maschera & (1 << i)) { somma += cand[i].importo; n++; }
          if (Math.abs(somma - obiettivo) <= tolleranza && (!migliore || n > migliore.n)) migliore = { maschera, n };
        }
        if (migliore) {
          cand.forEach((v, i) => {
            if (migliore.maschera & (1 << i)) return;
            const regola = REGOLE_BP.find(g => g.cat === v.cat);
            v.tipo = "Informativa";
            v.testo = (regola && regola.informativa) || "È un importo di calcolo: non cambia il netto di questo mese.";
            compCorpo -= v.importo;
          });
        }
      }
    }

    // Controlli sui totali stampati
    const forseFoto = opz.daFoto ? " Può essere un errore di lettura della foto: controlla sul foglio." : "";
    if (totComp != null && Math.abs(totComp - compCorpo) > 1)
      avvisi.push("Il totale competenze stampato è " + euro(totComp) + ", ma le voci che ho letto fanno " + euro(compCorpo) + "." + forseFoto);
    const trattLette = voci.filter(v => v.tipo === "Trattenuta").reduce((a, v) => a + v.importo, 0);
    extra.totaliIncoerenti = (totComp != null && Math.abs(totComp - compCorpo) > 1) ||
      (totTratt != null && Math.abs(totTratt - trattLette) > 1);
    if (totTratt != null && Math.abs(totTratt - trattLette) > 1)
      avvisi.push("Il totale trattenute stampato è " + euro(totTratt) + ", ma le voci che ho letto fanno " + euro(trattLette) + "." + forseFoto);

    // Arrotondamento: la differenza (sotto 1 €) tra il netto stampato e competenze - trattenute
    if (netto != null && (totComp != null || compCorpo > 0)) {
      // con le trattenute lette voce per voce: il totale stampato potrebbe essere letto male (foto)
      const arr = netto - ((totComp != null ? totComp : compCorpo) - trattLette);
      if (arr !== 0 && Math.abs(arr) < 100) aggiungi("Arrotondamento", arr, arr > 0 ? "Competenza" : "Trattenuta");
    }
    if (totComp != null) voci.push({ descrizione: "Totale competenze", cat: "TotaleLordo", nome: "Totale lordo",
      importo: totComp, tipo: "Totale", testo: "È quanto hai guadagnato questo mese, prima di contributi e tasse." });
    if (totTratt != null) voci.push({ descrizione: "Totale trattenute", cat: "TotaleTrattenute", nome: "Totale trattenute",
      importo: totTratt, tipo: "Totale", testo: "È la somma di tutto quello che ti viene tolto questo mese." });
    if (netto != null) voci.push({ descrizione: "Netto in busta", cat: "Netto", nome: "Netto in busta",
      importo: netto, tipo: "Totale", testo: "È quello che ti arriva davvero sul conto." });

    const { mese, anno } = trovaPeriodo(righeDaPezzi(pezzi));
    extra.totComp = totComp; extra.totTratt = totTratt; extra.netto = netto;
    return creaCedolino({ mese, anno, voci, tipoDoc: "busta", avvisi, extra, daFoto: !!opz.daFoto });
  }


  // ---------- Ferie e permessi (riquadro in alto, in ore) ----------
  // Tre gruppi: FERIE, PERMESSI RIDUZIONE ORARIO (ROL), PERMESSI EX FESTIVITÀ.
  // In ogni gruppo: RES. ANNI PREC., MATURATI, GODUTI, RESIDUI TOTALI.
  function leggiFerie(pezzi, yCorpo, valoreSotto) {
    const sopra = pezzi.filter(p => p.y > yCorpo + 5);
    const gruppi = [
      { id: "ferie", nome: "Ferie", re: /^ferie\b/i },
      { id: "rol", nome: "Permessi (ROL)", re: /riduzione\s*orario|\brol\b/i },
      { id: "exfest", nome: "Permessi ex festività", re: /ex.?\s*festiv/i }
    ].map(g => Object.assign(g, { testa: sopra.filter(p => g.re.test(p.s)).sort((a, b) => b.y - a.y)[0] }))
     .filter(g => g.testa);
    if (!gruppi.length) return null;
    const campi = [["precedenti", /res\.?\s*anni|anni\s*prec/i], ["maturati", /^maturat/i], ["goduti", /^godut/i], ["residui", /residu/i]];
    const out = {};
    for (const g of gruppi) out[g.id] = { nome: g.nome };
    // I gruppi stanno uno accanto all'altro, nell'ordine ferie → ROL → ex festività:
    // ogni gruppo comincia dalla sua colonna "RES. ANNI PREC." (se l'OCR l'ha letta),
    // altrimenti ci si orienta con l'intestazione più vicina.
    gruppi.sort((a, b) => a.testa.x - b.testa.x);
    const inizi = sopra.filter(p => campi[0][1].test(p.s)).sort((a, b) => a.x - b.x);
    const gruppoDi = l => {
      if (inizi.length === gruppi.length) {
        let k = -1;
        for (let i = 0; i < inizi.length; i++) if (inizi[i].x <= l.x + 3) k = i;
        return k >= 0 ? gruppi[k] : null;
      }
      return gruppi.filter(g => g.testa.y > l.y - 2 && g.testa.y - l.y < 30)
        .sort((a, b) => Math.abs(centro(a.testa) - centro(l)) - Math.abs(centro(b.testa) - centro(l)))[0];
    };
    for (const [campo, re] of campi) {
      for (const l of sopra.filter(p => re.test(p.s))) {
        const g = gruppoDi(l);
        if (!g || out[g.id][campo] !== undefined) continue;
        out[g.id][campo] = valoreSotto(l, 25);
      }
    }
    const utili = Object.keys(out).filter(k => ["precedenti", "maturati", "goduti", "residui"].some(c => out[k][c] != null));
    if (!utili.length) return null;
    const r = {}; for (const k of utili) r[k] = out[k];
    return r;
  }

  // Tabella dei contributi: righe tra "DESCRIZIONE CONTRIBUTO" e il primo "IMPONIBILE FISCALE".
  function leggiContributi(pezzi, conTesto) {
    const inizio = conTesto(/descrizione\s+contributo/i)[0], fine = conTesto(/imponibile\s+fiscale/i)[0];
    if (!inizio || !fine) return [];
    const zona = pezzi.filter(p => p.y < inizio.y - 2 && p.y > fine.y + 2).sort((a, b) => b.y - a.y);
    const righe = [];
    for (const p of zona) {
      const r = righe[righe.length - 1];
      if (r && Math.abs(r.y - p.y) <= 3) r.p.push(p); else righe.push({ y: p.y, p: [p] });
    }
    const out = [];
    for (const r of righe) {
      const ps = r.p.sort((a, b) => a.x - b.x);
      const descr = ps.filter(p => !AMT.test(p.s)).map(p => p.s).join(" ").trim();
      const num = ps.filter(p => AMT.test(p.s));
      if (!descr || !num.length || /descrizione|aliq|imponibile|importo|totale|inail|tariffa/i.test(descr)) continue;
      const v = num.map(p => p.s);
      out.push(v.length >= 3 ? { descrizione: descr, aliquota: v[0], imponibile: numero(v[1]), importo: numero(v[2]) }
        : { descrizione: descr, importo: numero(v[v.length - 1]) });
    }
    return out;
  }

  // ---------- Spiegazione approfondita di una voce ----------
  let K = null; // conoscenze (spiegazioni e regole dell'anno)
  function usaConoscenze(k) { K = k; }
  function conoscenze() { return K; }

  function numIt(t) { return parseFloat(String(t).replace(/\./g, "").replace(",", ".").replace(/-$/, "")); }
  function qtaBella(t) { return String(numIt(t)).replace(".", ","); }
  const migliaia = n => n.toLocaleString ? String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".") : String(n);

  function righeRegole(cat) {
    if (!K || !K.regole) return [];
    const r = K.regole, out = [];
    if (cat === "Irpef" && r.irpef) {
      out.push("Aliquote IRPEF " + r.anno + ": " + r.irpef.map(s => s.aliquota + "% " +
        (s.a ? (s.da ? "da " + migliaia(s.da) + " " : "") + "fino a " + migliaia(s.a) + " €" : "oltre " + migliaia(s.da) + " €")).join(", ") + " di reddito annuo.");
    }
    if (cat === "TrattamentoIntegrativo" && r.trattamento_integrativo) {
      const t = r.trattamento_integrativo;
      out.push("Regole " + r.anno + ": fino a " + t.mensile_max + " € al mese se guadagni fino a " + migliaia(t.pieno_fino_a) +
        " € l'anno; ridotto fino a " + migliaia(t.ridotto_fino_a) + " €; oltre non spetta.");
    }
    if (cat === "Perequazione" && r.perequazione)
      r.perequazione.forEach(p => out.push("Dal " + p.dal + ": +" + p.percento + "% (" + p.stato + ")."));
    if (cat === "ContributiInps" && r.contributi_dipendente_percento)
      out.push("La quota normale a carico del dipendente è il " + String(r.contributi_dipendente_percento).replace(".", ",") + "%.");
    return out;
  }

  function calcolo(v, c) {
    const x = c.extra || {}, out = [];
    if (v.qta && v.base && v.importo != null) {
      const q = numIt(v.qta), b = numIt(v.base);
      if (Math.abs(Math.round(q * b * 100) - v.importo) <= 100) {
        const unita = q === 1 ? ({ ore: "ora", giorni: "giorno", ratei: "rateo" }[v.unita] || v.unita) : v.unita;
        out.push(qtaBella(v.qta) + " " + (unita || "") + " × " + v.base + " € = " + euro(v.importo));
        // Confronto con la paga normale (voce "Retribuzione ordinaria") per capire la maggiorazione
        const perc = /(\d+)\s*%/.exec(v.descrizione);
        const ord = c.voci.find(o => o.cat === "RetribuzioneOrdinaria" && o.base && o !== v);
        if (perc && ord) {
          const b0 = numIt(ord.base), p = parseInt(perc[1], 10) / 100;
          if (Math.abs(b / b0 - (1 + p)) < 0.01)
            out.push("È la paga normale (" + ord.base + " €) più il " + perc[1] + "% previsto dal contratto.");
          else if (Math.abs(b / b0 - p) < 0.01)
            out.push("È solo la parte in più: il " + perc[1] + "% della paga normale di " + ord.base + " €. Le ore normali sono già pagate nello stipendio base.");
        }
      }
    }
    if (v.cat === "ContributiInps" && x.contributi && x.contributi.length) {
      for (const k of x.contributi) {
        if (k.importo < 0) out.push(k.descrizione + ": sconto di " + euro(-k.importo));
        else if (k.aliquota && k.imponibile) out.push(k.descrizione + ": " + k.aliquota.replace(/0+$/, "").replace(/,$/, "") + "% di " + euro(k.imponibile) + " = " + euro(k.importo));
        else out.push(k.descrizione + ": " + euro(k.importo));
      }
      out.push("Totale contributi: " + euro(v.importo));
    }
    if (v.cat === "Irpef" && c.tipoDoc === "busta" && x.irpefMese && x.irpefMese.lorda != null) {
      const m = x.irpefMese;
      if (m.imponibile != null) out.push("Reddito tassabile del mese (lordo meno contributi): " + euro(m.imponibile));
      out.push("IRPEF calcolata con le aliquote: " + euro(m.lorda));
      if (m.detrazioni != null) out.push("Meno gli sconti per lavoro dipendente: −" + euro(m.detrazioni));
      else if (m.lorda > v.importo) out.push("Meno detrazioni e altri sconti: −" + euro(m.lorda - v.importo));
      out.push("IRPEF trattenuta questo mese: " + euro(v.importo));
    }
    if (v.cat === "ConguaglioFiscale" && x.irpefAnno && x.irpefAnno.netta != null && x.irpefAnno.trattenuta != null) {
      out.push("IRPEF dovuta su tutto l'anno: " + euro(x.irpefAnno.netta));
      out.push("IRPEF già trattenuta nei mesi precedenti: " + euro(x.irpefAnno.trattenuta));
      const d = x.irpefAnno.netta - x.irpefAnno.trattenuta;
      out.push((d >= 0 ? "Differenza da pagare ora: " : "Differenza che ti viene restituita: ") + euro(Math.abs(d)));
    }
    if (v.cat === "Arrotondamento" && x.totComp != null && x.totTratt != null)
      out.push("Netto esatto: " + euro(x.totComp - x.totTratt) + " → netto pagato: " + euro(x.netto));
    if (v.cat === "Netto") {
      out.push("Voci a tuo favore: " + euro(c.totaleCompetenze));
      out.push("Trattenute: −" + euro(c.totaleTrattenute));
      out.push("Netto: " + euro(c.netto));
    }
    return out.concat(righeRegole(v.cat));
  }

  function approfondisci(v, c) {
    const base = (K && K.voci && K.voci[v.cat]) || {};
    const spec = base[c.tipoDoc] || {};
    const testo = campo => spec[campo] || base[campo] || "";
    return {
      cosE: testo("cosE"), perche: testo("perche"), attenzione: testo("attenzione"),
      calcolo: calcolo(v, c),
      aggiornato: K && K.versione ? K.versione : null
    };
  }

  function nomeUnita(u) {
    u = (u || "").toLowerCase();
    return { ore: "ore", or: "ore", gior: "giorni", giorni: "giorni", gg: "giorni", ratei: "ratei", rat: "ratei" }[u] || "";
  }


  // =====================================================================
  // ---------- Da OCR (foto) a pezzi posizionati ----------
  // Le parole lette da Tesseract diventano "pezzi" come quelli del PDF:
  // coordinate in punti (pagina larga 595, y verso l'alto), parole vicine unite in frasi,
  // numeri ripuliti dagli errori tipici dell'OCR.
  // =====================================================================
  function ripulisciNumero(t) {
    let s = t.replace(/[|)(\[\]{}"'`’]+$/g, "").replace(/^[|)(\[\]{}"'`’]+/g, "");
    if (!/\d/.test(s)) return t;
    // lettere scambiate per cifre, solo dentro token quasi numerici
    if (/^[\dOoIlSB.,\-]+$/.test(s) && (s.match(/\d/g) || []).length >= 2)
      s = s.replace(/[Oo]/g, "0").replace(/[Il]/g, "1").replace(/S/g, "5").replace(/B/g, "8");
    const neg = /-$/.test(s) || /^-/.test(s);
    s = s.replace(/-/g, "");
    // "1.694.41" / "1,694,41" / "1694.41" -> "1.694,41": l'ultimo separatore prima di 2-5 cifre è la virgola
    const m = /^(\d[\d.,]*?)[.,](\d{2,5})$/.exec(s);
    if (m && /^\d{1,3}([.,]\d{3})*$|^\d+$/.test(m[1])) {
      const intero = m[1].replace(/[.,]/g, "");
      const conPunti = intero.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
      return conPunti + "," + m[2] + (neg ? "-" : "");
    }
    return t;
  }

  function pezziDaOcr(parole, larghezzaImmagine) {
    // In una foto il foglio non riempie mai esattamente l'inquadratura: la scala si basa
    // sull'ampiezza del testo trovato (un modulo A4 ha circa 540 punti di contenuto).
    const buone = parole.filter(p => p.text && p.text.trim().length > 1 && (p.conf == null || p.conf > 50));
    let minX = Infinity, maxX = -Infinity;
    for (const p of buone) { minX = Math.min(minX, p.bbox.x0); maxX = Math.max(maxX, p.bbox.x1); }
    const ampiezza = isFinite(minX) && maxX - minX > larghezzaImmagine * 0.4 ? maxX - minX : larghezzaImmagine * 0.9;
    const k = 540 / ampiezza, x0 = isFinite(minX) ? minX : 0;
    // Tesseract a volte dà fiducia 0 a importi letti benissimo: quelli dal formato pulito si tengono
    const importoPulito = t => /^\d{1,3}([.,]\d{3})*[.,]\d{2}[!\/|)]?$/.test(t) || /^\d{2}\)$/.test(t);
    const pz = parole.filter(p => p.text && p.text.trim() && (p.conf == null || p.conf > 20 || importoPulito(p.text.trim()))).map(p => {
      let t = p.text.trim().replace(/^[|¦]+|[|¦]+$/g, "");
      if (/^[*xX×»«+#]$/.test(t) && (p.bbox.x1 - p.bbox.x0) < (p.bbox.y1 - p.bbox.y0) * 1.2) t = "*"; // asterischi letti male
      t = ripulisciNumero(t);
      return { s: t, x: 27 + (p.bbox.x0 - x0) * k, y: -p.bbox.y1 * k, w: (p.bbox.x1 - p.bbox.x0) * k,
        h: (p.bbox.y1 - p.bbox.y0) * k, riga: p.riga };
    }).filter(p => p.s && !/^[|¦_—–-]+$/.test(p.s));

    // Unisce parole della stessa riga vicine tra loro (non numeri, non asterischi)
    const unibile = p => !AMT.test(p.s) && p.s !== "*";
    const ordinati = pz.slice().sort((a, b) => (a.riga === b.riga ? a.x - b.x : 0));
    const perRiga = new Map();
    for (const p of pz) { if (!perRiga.has(p.riga)) perRiga.set(p.riga, []); perRiga.get(p.riga).push(p); }
    const out = [];
    for (const riga of perRiga.values()) {
      riga.sort((a, b) => a.x - b.x);
      let cur = null;
      for (const p of riga) {
        if (cur && unibile(cur) && unibile(p) && p.x - (cur.x + cur.w) < Math.max(cur.h, p.h) * 1.1) {
          cur.s += " " + p.s; cur.w = p.x + p.w - cur.x; cur.y = Math.min(cur.y, p.y);
        } else { if (cur) out.push(cur); cur = Object.assign({}, p); }
      }
      if (cur) out.push(cur);
    }
    return out.map(p => ({ s: p.s.replace(/\s+/g, " ").trim(), x: p.x, y: p.y, w: p.w }));
  }


  // =====================================================================
  // ---------- Busta paga modello "Libro Unico del Lavoro" ----------
  // (es. CopernicoPaghe): colonne Cod | Descrizione | Ore/GG | % | Dato Base | Ritenute | Competenze,
  // in fondo "Totale Ritenute", "Totale Competenze" e "NETTO IN BUSTA". Spesso arriva scansionato.
  // =====================================================================
  const eIntestazioneRitenute = p => somiglia(p.s, "RITENUTE", 2) && !/totale|social/i.test(p.s);
  function eLibroUnico(pezzi) {
    const hR = pezzi.filter(eIntestazioneRitenute);
    return hR.some(h => pezzi.some(q => /descriz/i.test(q.s) && Math.abs(q.y - h.y) < 8))
      && !pezzi.some(p => somiglia(p.s, "TRATTENUTE") && !/totale/i.test(p.s));
  }

  function leggiLibroUnico(pezzi, opz) {
    opz = opz || {};
    const avvisi = [], voci = [], extra = {};
    // Intestazioni delle colonne (una per pagina, se il documento è su più pagine)
    const teste = pezzi.filter(eIntestazioneRitenute)
      .filter(h => pezzi.some(q => /descriz/i.test(q.s) && Math.abs(q.y - h.y) < 8))
      .sort((a, b) => b.y - a.y);
    const piedi = pezzi.filter(p => /^totale\s+ritenute$/i.test(p.s) || /^pagamento/i.test(p.s)).sort((a, b) => b.y - a.y);
    const hR = teste[0];
    const hC = pezzi.filter(p => Math.abs(p.y - hR.y) < 8 && p.x > hR.x + hR.w && /compet|petenz/i.test(p.s))[0];
    const cR = centro(hR), cC = hC ? centro(hC) : cR + 78;
    const passo = cC - cR, meta = (cR + cC) / 2;
    const colonna = p => {
      const c = centro(p);
      if (c >= meta - 2 && c < cC + passo * 0.6) return "C";
      if (c >= cR - passo * 0.3 && c < meta - 2) return "R";
      return null;
    };
    // Tratti del corpo: da ogni intestazione al primo piede sotto
    const tratti = teste.map(h => { const f = piedi.find(p => p.y < h.y - 5); return { su: h.y - 4, giu: f ? f.y + 2 : -Infinity }; });
    const nelCorpo = p => tratti.some(t => p.y < t.su && p.y > t.giu);

    // Numeri spezzati dall'OCR: "1.594" e sotto "56)" → 1.594,56
    const numeri = [];
    const pulito = t => t.replace(/[!\/|)\]}'"’`*]+$/, "");
    for (const p0 of pezzi) {
      if (!nelCorpo(p0)) continue;
      const p = Object.assign({}, p0, { s: pulito(p0.s) });
      // Nelle colonne dei soldi ci sono sempre 2 decimali: "1,594" è in realtà "1.594" con i
      // centesimi finiti sulla riga sotto ("56)")
      const tre = /^(\d{1,3})[.,](\d{3})$/.exec(p.s);
      if (tre && colonna(p)) {
        const resto = pezzi.find(q => /^\d{2}$/.test(pulito(q.s)) && q.y < p.y && q.y > p.y - 10 && q.x > p.x - 5 && q.x < p.x + p.w + 25);
        if (resto) numeri.push(Object.assign(p, { s: tre[1] + "." + tre[2] + "," + pulito(resto.s) }));
        continue;
      }
      if (AMT.test(p.s) && (!colonna(p) || /,\d{2}-?$/.test(p.s))) numeri.push(p);
    }
    // Righe di testo (descrizioni)
    const testi = pezzi.filter(p => nelCorpo(p) && !AMT.test(p.s) && /[a-z]{3}/i.test(p.s) && centro(p) < cR - passo * 0.6);
    const righe = [];
    for (const p of testi.sort((a, b) => b.y - a.y)) {
      const r = righe[righe.length - 1];
      if (r && Math.abs(r.y - p.y) <= 4) r.pezzi.push(p); else righe.push({ y: p.y, pezzi: [p] });
    }
    for (const r of righe) {
      r.pezzi.sort((a, b) => a.x - b.x);
      r.testo = r.pezzi.map(p => p.s).join(" ").replace(/^[|'‘’"_\s]+/, "")
        .replace(/^[a-z]\s+/, "").replace(/^(\S*\d\S*|INPS|IRPEF|DETRFI|MATINP\S*)\s+/i, "").replace(/[|_]+/g, " ").replace(/\s+/g, " ").trim()
        // "|" letto come "I" davanti alla parola: "IINDENNITA'", "IRIMBORSO"
        .replace(/^[Il1](?=(IND|INDENNIT|RIMBORS|PREMIO|RETRIB|MAGG|TRATT|ORDIN|FESTIV|ANTICIP|RECUPER|PERMESS|STRAORD|ASSEGN|SOSTITUT|ADDEB|PEDAGG))/, "");
    }
    const rigaDi = re => righe.find(r => re.test(r.testo));
    const valoreSuRiga = (r, colonnaVoluta) => {
      if (!r) return null;
      const cand = pezzi.filter(p => AMT.test(p.s) && Math.abs(p.y - r.y) < 6 && centro(p) > cR - passo * 2.2)
        .filter(p => colonnaVoluta === undefined || colonna(p) === colonnaVoluta)
        .sort((a, b) => b.x - a.x);
      return cand.length ? numero(cand[0].s) : null;
    };

    // Ogni importo in colonna Ritenute/Competenze va alla descrizione più vicina (gli importi
    // stampati stanno spesso un po' più in alto della loro riga).
    const usate = new Set();
    const coppie = [];
    for (const n of numeri) {
      const col = colonna(n);
      if (!col) continue;
      for (const r of righe) {
        const d = Math.abs(n.y - (r.y + 4));
        if (d < 12) coppie.push({ n, r, col, d });
      }
    }
    coppie.sort((a, b) => a.d - b.d);
    const assegnati = new Set();
    for (const k of coppie) {
      if (assegnati.has(k.n) || usate.has(k.r.y + k.col)) continue;
      assegnati.add(k.n); usate.add(k.r.y + k.col);
      const desc = k.r.testo || "Voce";
      let regola = null;
      if (/contribut|ritenute\s+social|\bfap\b|\bivs\b/i.test(desc)) regola = REGOLE_BP.find(g => g.cat === "ContributiInps");
      else if (/ritenuta\s+fiscale.*netta|^irpef|irpef\s+netta/i.test(desc)) regola = REGOLE_BP.find(g => g.cat === "Irpef");
      else regola = REGOLE_BP.find(g => g.schema.test(desc));
      const tipo = k.col === "C" ? "Competenza" : "Trattenuta";
      const importo = Math.abs(numero(k.n.s));
      voci.push({ descrizione: desc, cat: regola ? regola.cat : "NonRiconosciuta", nome: regola ? regola.nome : desc,
        importo, tipo, testo: regola ? (tipo === "Trattenuta" && regola.trattenuta) || regola.spiegazione
          : "Questa voce non la conosco ancora: chiedi all'ufficio del personale.", _y: k.r.y });
    }
    // importi senza descrizione vicina
    for (const n of numeri) if (!assegnati.has(n) && colonna(n)) {
      const tipo = colonna(n) === "C" ? "Competenza" : "Trattenuta";
      voci.push({ descrizione: tipo === "Competenza" ? "Altra competenza" : "Altra trattenuta", cat: "NonRiconosciuta",
        nome: tipo === "Competenza" ? "Altra competenza" : "Altra trattenuta", importo: Math.abs(numero(n.s)), tipo,
        testo: "Non sono riuscito a leggere la descrizione di questa voce: controlla sul foglio.", _y: n.y });
    }
    voci.sort((a, b) => b._y - a._y); voci.forEach(v => delete v._y);

    // Totali in fondo: il valore sotto l'etichetta (l'ultima pagina con i valori)
    const sottoEtichetta = (re, larg) => {
      const ets = pezzi.filter(p => re.test(p.s)).sort((a, b) => a.y - b.y);   // dal basso
      for (const l of ets) {
        const v = pezzi.filter(p => AMT.test(p.s) && p.y < l.y - 1 && p.y > l.y - 45 && centro(p) > l.x - 25 && centro(p) < l.x + l.w + (larg || 40))
          .sort((a, b) => (l.y - a.y) - (l.y - b.y))[0];
        if (v) return numero(v.s);
      }
      return null;
    };
    const totRit = sottoEtichetta(/^totale\s+ritenute$/i), totComp = sottoEtichetta(/^totale\s+competenze$/i);
    const netto = sottoEtichetta(/netto\s+in\s+busta|^netto$/i, 60);
    extra.imponibileContributivo = valoreSuRiga(rigaDi(/imponibile\s+previdenziale/i));
    extra.totComp = totComp; extra.totTratt = totRit; extra.netto = netto;
    extra.contributi = [];

    const regBP = cat => REGOLE_BP.find(g => g.cat === cat);
    const somma = tipo => voci.filter(v => v.tipo === tipo).reduce((t, v) => t + v.importo, 0);
    // Letto qualcosa di troppo (righe doppie dell'OCR): si tengono le voci che danno esattamente il totale
    for (const [tipo, tot] of [["Competenza", totComp], ["Trattenuta", totRit]]) {
      const cand = voci.filter(v => v.tipo === tipo);
      if (tot == null || somma(tipo) - tot <= 1 || cand.length > 18) continue;
      let migliore = null;
      for (let m = 1; m < (1 << cand.length); m++) {
        let sm = 0, n = 0;
        for (let i = 0; i < cand.length; i++) if (m & (1 << i)) { sm += cand[i].importo; n++; }
        if (Math.abs(sm - tot) <= 1 && (!migliore || n > migliore.n)) migliore = { m, n };
      }
      if (migliore) cand.forEach((v, i) => { if (!(migliore.m & (1 << i))) voci.splice(voci.indexOf(v), 1); });
    }
    // IRPEF o contributi con la riga letta ma l'importo no: è quello che manca al totale ritenute
    if (totRit != null && totRit - somma("Trattenuta") > 1) {
      const manca = totRit - somma("Trattenuta");
      const cat = !voci.some(v => v.cat === "Irpef") && rigaDi(/ritenuta\s+fiscale.*netta/i) ? "Irpef"
        : !voci.some(v => v.cat === "ContributiInps") && rigaDi(/contribut|ritenute\s+social/i) ? "ContributiInps" : null;
      if (cat) { const g = regBP(cat); voci.push({ descrizione: g.nome, cat, nome: g.nome, importo: manca, tipo: "Trattenuta", ricavata: true,
        testo: g.spiegazione + " (Importo ricavato dal totale delle ritenute.)" }); }
    }
    const forseFoto = opz.daFoto ? " Può essere un errore di lettura: controlla sul foglio." : "";
    if (totComp != null && totComp - somma("Competenza") > 1) {
      voci.push({ descrizione: "Altre competenze non lette", cat: "NonRiconosciuta", nome: "Altre competenze non lette",
        importo: totComp - somma("Competenza"), tipo: "Competenza", ricavata: true, testo: "Una parte delle competenze non sono riuscito a leggerla voce per voce: è la differenza con il totale stampato." });
      avvisi.push("Alcune competenze non le ho lette voce per voce: le ho messe insieme in «Altre competenze non lette»." + forseFoto);
    } else if (totComp != null && somma("Competenza") - totComp > 1)
      avvisi.push("Il totale competenze stampato è " + euro(totComp) + ", ma le voci che ho letto fanno " + euro(somma("Competenza")) + "." + forseFoto);
    if (totRit != null && totRit - somma("Trattenuta") > 1) {
      voci.push({ descrizione: "Altre trattenute non lette", cat: "NonRiconosciuta", nome: "Altre trattenute non lette",
        importo: totRit - somma("Trattenuta"), tipo: "Trattenuta", ricavata: true, testo: "Una parte delle trattenute non sono riuscito a leggerla voce per voce: è la differenza con il totale stampato." });
      avvisi.push("Alcune trattenute non le ho lette voce per voce: le ho messe insieme in «Altre trattenute non lette»." + forseFoto);
    } else if (totRit != null && somma("Trattenuta") - totRit > 1)
      avvisi.push("Il totale ritenute stampato è " + euro(totRit) + ", ma le voci che ho letto fanno " + euro(somma("Trattenuta")) + "." + forseFoto);
    extra.totaliIncoerenti = (totComp != null && Math.abs(totComp - somma("Competenza")) > 1) ||
      (totRit != null && Math.abs(totRit - somma("Trattenuta")) > 1);
    if (netto != null) {
      const arr = netto - ((totComp != null ? totComp : somma("Competenza")) - (totRit != null ? totRit : somma("Trattenuta")));
      if (arr !== 0 && Math.abs(arr) < 100) {
        const g = regBP("Arrotondamento");
        voci.push({ descrizione: g.nome, cat: "Arrotondamento", nome: g.nome, importo: Math.abs(arr), tipo: arr > 0 ? "Competenza" : "Trattenuta", testo: g.spiegazione });
      }
    }
    if (totComp != null) voci.push({ descrizione: "Totale competenze", cat: "TotaleLordo", nome: "Totale lordo",
      importo: totComp, tipo: "Totale", testo: "È quanto hai guadagnato questo mese, prima di contributi e tasse." });
    if (totRit != null) voci.push({ descrizione: "Totale ritenute", cat: "TotaleTrattenute", nome: "Totale trattenute",
      importo: totRit, tipo: "Totale", testo: "È la somma di tutto quello che ti viene tolto questo mese." });
    if (netto != null) voci.push({ descrizione: "Netto in busta", cat: "Netto", nome: "Netto in busta",
      importo: netto, tipo: "Totale", testo: "È quello che ti arriva davvero sul conto." });

    // Periodo: "Agosto2010" (anche attaccato), "13-esima2010", altrimenti la data della valuta
    const testo = pezzi.map(p => p.s).join(" ");
    let mese = null, anno = null;
    const m1 = /(gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\s*((?:19|20)\d{2})/i.exec(testo);
    const m13 = /(1\s*3\s*[-.ªa°]?\s*esima|tredicesima|xiii)\s*((?:19|20)\d{2})/i.exec(testo);
    const m14 = /(1\s*4\s*[-.ªa°]?\s*esima|quattordicesima|xiv)\s*((?:19|20)\d{2})/i.exec(testo);
    if (m13) { mese = 12; anno = +m13[2]; extra.mensilitaAggiuntiva = 13; }
    else if (m14) { mese = 7; anno = +m14[2]; extra.mensilitaAggiuntiva = 14; }
    else if (m1) { mese = MESI.indexOf(m1[1].toLowerCase()) + 1; anno = +m1[2]; }
    else {
      const val = pezzi.find(p => /^valuta$/i.test(p.s));
      const d = val && pezzi.filter(p => /^\d{2}\/\d{2}\/(19|20)\d{2}$/.test(p.s) && Math.abs(p.y - val.y) < 6 && p.x > val.x)[0];
      if (d) { mese = +d.s.slice(3, 5); anno = +d.s.slice(6); avvisi.push("Il mese l'ho ricavato dalla data del pagamento: controlla che sia giusto."); }
    }
    return creaCedolino({ mese, anno, voci, tipoDoc: "busta", avvisi, extra, daFoto: !!opz.daFoto });
  }

  // Punto d'ingresso unico per i PDF: sceglie da solo pensione o busta paga.
  function leggiPezzi(pezzi, opz) {
    if (eLibroUnico(pezzi)) return leggiLibroUnico(pezzi, opz);
    return eBustaPaga(pezzi) ? leggiBustaPaga(pezzi, opz) : leggi(righeDaPezzi(pezzi));
  }


  // ---------- PDF con più documenti (es. tutte le buste dell'anno) ----------
  // pagine: un elenco di pezzi per pagina. Una pagina inizia un nuovo documento se ha
  // una sua intestazione (colonne della busta o mese) e il documento precedente è già
  // completo (ha il netto); altrimenti è la continuazione del precedente.
  function leggiPacchetto(pagine, opz) {
    const docs = [];
    const unisci = gruppo => [].concat(...gruppo.map((pz, i) => pz.map(q => Object.assign({}, q, { y: q.y - i * 10000 }))));
    for (const pz of pagine) {
      if (!pz.length) continue;
      const c = leggiPezzi(pz, opz);
      const intestazione = pz.some(p => somiglia(p.s, "COMPETENZE") || somiglia(p.s, "TRATTENUTE") || eIntestazioneRitenute(p)) || c.chiave != null;
      const ultimo = docs[docs.length - 1];
      // un mese diverso da quello in corso apre sempre un documento nuovo
      const altroMese = ultimo && c.chiave != null && ultimo.c.chiave != null && c.chiave !== ultimo.c.chiave;
      if (ultimo && !altroMese && (!intestazione || ultimo.c.nettoDichiarato == null)) {
        ultimo.pagine.push(pz);
        const c2 = leggiPezzi(unisci(ultimo.pagine), opz);
        if (c2.voci.length) ultimo.c = c2;
      } else if (c.voci.length) {
        docs.push({ pagine: [pz], c });
      }
    }
    return docs.map(d => d.c);
  }

  // Riepilogo per anno di più documenti dello stesso tipo
  function riepilogoAnni(cedolini) {
    const anni = {};
    for (const c of cedolini) {
      if (!c.anno) continue;
      const a = anni[c.anno] || (anni[c.anno] = { anno: c.anno, documenti: 0, netto: 0, lordo: 0, trattenute: 0, contributi: 0, tasse: 0, tfr: 0, mesi: new Set() });
      a.documenti++; a.mesi.add(c.mese);
      a.netto += c.netto;
      const tot = cat => c.voci.filter(v => v.cat === cat).reduce((t, v) => t + v.importo, 0);
      a.lordo += tot("TotaleLordo") || c.totaleCompetenze;
      a.trattenute += tot("TotaleTrattenute") || c.totaleTrattenute;
      a.contributi += tot("ContributiInps");
      a.tasse += c.voci.filter(v => /^(Irpef|ConguaglioFiscale|AddizionaleRegionale|AddizionaleComunale|AccontoAddizionaleComunale)$/.test(v.cat) && v.tipo === "Trattenuta")
        .reduce((t, v) => t + v.importo, 0);
      const t = c.extra && c.extra.tfr;
      if (t && t.retribuzioneUtile) a.tfr += t.retribuzioneUtile / 13.5 - (t.contributoAggiuntivo || 0);
    }
    return Object.values(anni).sort((x, y) => y.anno - x.anno).map(a => Object.assign(a, { mesi: a.mesi.size, tfr: Math.round(a.tfr) }));
  }


  // =====================================================================
  // ---------- Calcolo del netto annuo (regole 2026, stima) ----------
  // Lavoratore dipendente: contributi 9,19%, IRPEF a scaglioni, detrazione per lavoro
  // dipendente (art. 13 TUIR), taglio del cuneo (somma esente o ulteriore detrazione),
  // trattamento integrativo pieno fino a 15.000 €, addizionali stimate.
  // Importi in euro (non centesimi).
  // =====================================================================
  function calcolaNettoAnnuo(lordo, opz) {
    opz = opz || {};
    const r = (K && K.regole) || {};
    const aliqContr = (r.contributi_dipendente_percento || 9.19) / 100;
    const scaglioni = r.irpef || [{ da: 0, a: 28000, aliquota: 23 }, { da: 28000, a: 50000, aliquota: 33 }, { da: 50000, a: null, aliquota: 43 }];
    const addiz = (opz.addizionaliPercento != null ? opz.addizionaliPercento : 2) / 100;
    const contributi = lordo * aliqContr;
    const R = Math.max(0, lordo - contributi);          // reddito imponibile
    let irpefLorda = 0;
    for (const s of scaglioni) {
      const alto = s.a == null ? Infinity : s.a;
      if (R > s.da) irpefLorda += (Math.min(R, alto) - s.da) * s.aliquota / 100;
    }
    let detrLavoro = 0;
    if (R <= 15000) detrLavoro = 1955;
    else if (R <= 28000) detrLavoro = 1910 + 1190 * (28000 - R) / 13000;
    else if (R <= 50000) detrLavoro = 1910 * (50000 - R) / 22000;
    const c = r.cuneo || { somma_esente_fino_a: 20000, ulteriore_detrazione: 1000, detrazione_piena_fino_a: 32000, detrazione_fino_a: 40000 };
    let sommaEsente = 0, ulteriore = 0;
    if (R <= c.somma_esente_fino_a) sommaEsente = R * (R <= 8500 ? 0.071 : R <= 15000 ? 0.053 : 0.048);
    else if (R <= c.detrazione_piena_fino_a) ulteriore = c.ulteriore_detrazione;
    else if (R <= c.detrazione_fino_a) ulteriore = c.ulteriore_detrazione * (c.detrazione_fino_a - R) / (c.detrazione_fino_a - c.detrazione_piena_fino_a);
    const irpef = Math.max(0, irpefLorda - detrLavoro - ulteriore);
    const tir = R <= 15000 && irpefLorda > detrLavoro ? 1200 : 0;
    const addizionali = R * addiz;
    const netto = lordo - contributi - irpef - addizionali + sommaEsente + tir;
    const tondo = x => Math.round(x * 100) / 100;
    return { lordo: tondo(lordo), contributi: tondo(contributi), imponibile: tondo(R), irpefLorda: tondo(irpefLorda),
      detrazioni: tondo(detrLavoro + ulteriore), irpef: tondo(irpef), addizionali: tondo(addizionali),
      sommaEsente: tondo(sommaEsente), trattamentoIntegrativo: tir, netto: tondo(netto) };
  }

  // Scenario "cosa succede se": confronta il netto annuo attuale con quello nuovo
  function scenario(lordoMensile, mensilita, tipo, valore, opz) {
    const base = calcolaNettoAnnuo(lordoMensile * mensilita, opz);
    let nuovoLordo = lordoMensile * mensilita;
    if (tipo === "straordinari") nuovoLordo += valore.ore * valore.pagaOraria * (1 + valore.maggiorazione / 100) * 12;
    else if (tipo === "aumento") nuovoLordo += valore.euroMese * mensilita;
    else if (tipo === "parttime") nuovoLordo = lordoMensile * mensilita * valore.percento / 100;
    const nuovo = calcolaNettoAnnuo(nuovoLordo, opz);
    return { base, nuovo, lordoInPiu: nuovo.lordo - base.lordo, nettoInPiu: Math.round((nuovo.netto - base.netto) * 100) / 100 };
  }

  // ---------- Minimi del contratto nazionale ----------
  function confrontaMinimi(c) {
    const ct = c.extra && c.extra.contratto;
    if (!ct || !ct.nome || !K || !K.minimi) return null;
    const tabella = K.minimi.find(t => new RegExp(t.riconosci, "i").test(ct.nome));
    if (!tabella) return { stato: "sconosciuto", contratto: ct.nome };
    const livello = (ct.livello || "").toUpperCase().replace(/\s+/g, "");
    const minimoMese = tabella.livelli[livello];
    const out = { contratto: tabella.contratto, livello, dal: tabella.dal, fonte: tabella.fonte, divisore: tabella.divisore_orario };
    if (minimoMese == null) return Object.assign(out, { stato: "livello-sconosciuto" });
    const dataBusta = c.anno && c.mese ? c.anno * 100 + c.mese : null;
    const dataTabella = parseInt(tabella.dal.slice(0, 4), 10) * 100 + parseInt(tabella.dal.slice(5, 7), 10);
    if (dataBusta && dataBusta < dataTabella) return Object.assign(out, { stato: "busta-precedente", minimoMese });
    const tuo = ct.minimo ? numIt(ct.minimo) : ct.orario ? numIt(ct.orario) : null;
    if (tuo == null) return Object.assign(out, { stato: "senza-paga", minimoMese });
    const orario = tuo < 100;                                     // paga oraria o mensile?
    const minimo = orario ? minimoMese / tabella.divisore_orario : minimoMese;
    const diff = (tuo - minimo) / minimo;
    const stato = diff >= -0.01 ? "ok" : "sotto";
    // Se il minimo nuovo non è applicato: quanto manca al mese e arretrati dal giorno del rinnovo
    let mancaMese = null, mesiArretrati = null, arretrati = null;
    if (stato === "sotto") {
      mancaMese = (minimo - tuo) * (orario ? tabella.divisore_orario : 1);
      mesiArretrati = dataBusta ? Math.max(0, (Math.floor(dataBusta / 100) - Math.floor(dataTabella / 100)) * 12 + (dataBusta % 100) - (dataTabella % 100) + 1) : null;
      arretrati = mesiArretrati ? mancaMese * mesiArretrati : null;
    }
    return Object.assign(out, { stato, orario, tuo, minimo, minimoMese, differenza: tuo - minimo, mancaMese, mesiArretrati, arretrati });
  }

  // ---------- Certificazione Unica ----------
  function leggiCU(pezzi) {
    const testo = pezzi.map(p => p.s).join(" ");
    const anno = /certificazione\s+unica\s+(20\d\d)/i.exec(testo);
    const conTesto = re => pezzi.filter(p => re.test(p.s)).sort((a, b) => b.y - a.y);
    const valore = re => {
      const l = conTesto(re)[0];
      if (!l) return null;
      // il valore sta sotto l'etichetta o, in alcuni modelli, alla sua destra
      const c = pezzi.filter(p => AMT.test(p.s) && ((p.y < l.y + 3 && p.y > l.y - 30 && p.x >= l.x - 10 && p.x < l.x + l.w + 150)))
        .sort((a, b) => (Math.abs(l.y - a.y) + Math.abs(a.x - l.x) * 0.05) - (Math.abs(l.y - b.y) + Math.abs(b.x - l.x) * 0.05))[0];
      return c ? numero(c.s) : null;
    };
    return {
      annoRedditi: anno ? parseInt(anno[1], 10) - 1 : null,
      reddito: valore(/redditi\s+di\s+lavoro\s+dipendente/i),
      ritenuteIrpef: valore(/^ritenute\s+irpef/i),
      addizionaleRegionale: valore(/addizionale\s+regionale/i),
      contributi: valore(/contributi.*carico\s+del\s+lavoratore|contributi\s+a\s+carico/i)
    };
  }

  // Confronta la CU con le buste dell'anno (dalla più recente: i progressivi annui di dicembre)
  function confrontaCU(cu, docs) {
    const anno = cu.annoRedditi;
    const buste = docs.filter(d => d.tipoDoc === "busta" && d.anno === anno).sort((a, b) => b.chiave - a.chiave);
    if (!buste.length) return { anno, righe: [], buste: 0 };
    const ultima = buste[0], A = (ultima.extra && ultima.extra.irpefAnno) || {};
    const somma = f => buste.reduce((t, d) => t + (f(d) || 0), 0);
    const righe = [];
    const aggiungi = (nome, daCU, daBuste, nota) => { if (daCU != null && daBuste) righe.push({ nome, cu: daCU, buste: daBuste, ok: Math.abs(daCU - daBuste) <= Math.max(100, daCU * 0.005), nota }); };
    const anno12 = new Set(buste.map(b => b.mese)).size >= 12;
    aggiungi("Reddito di lavoro dipendente", cu.reddito, A.imponibile || (anno12 ? somma(d => d.extra && d.extra.irpefMese && d.extra.irpefMese.imponibile) : 0),
      A.imponibile ? "dal progressivo annuo della busta di " + nomeMese(ultima.mese) : "somma dei mesi salvati");
    aggiungi("IRPEF trattenuta", cu.ritenuteIrpef, A.netta, "dal progressivo annuo della busta di " + nomeMese(ultima.mese));
    const mesi = new Set(buste.map(b => b.mese)).size;
    // le somme mese per mese hanno senso solo con l'anno completo
    if (mesi >= 12) aggiungi("Contributi a tuo carico", cu.contributi, somma(d => (d.voci.find(v => v.cat === "ContributiInps") || {}).importo), "somma dei 12 mesi salvati");
    return { anno, righe, buste: buste.length, mesi };
  }

  // ---------- Tabella per Excel (CSV all'italiana: ";" e virgola decimale) ----------
  function csvDocumenti(docs) {
    const n = cent => cent == null ? "" : (cent / 100).toFixed(2).replace(".", ",");
    const somma = (c, re) => c.voci.filter(v => re.test(v.cat) && (v.tipo === "Trattenuta" || v.tipo === "Competenza")).reduce((t, v) => t + v.importo, 0);
    const cella = t => /[;"\n]/.test(String(t)) ? '"' + String(t).replace(/"/g, '""') + '"' : String(t);
    const righe = [["Anno", "Mese", "Tipo", "Netto", "Lordo", "Trattenute", "Contributi", "IRPEF", "Addizionali", "TFR stimato", "Ferie residue (ore)", "ROL residui (ore)", "Ex festività residue (ore)", "Letto da foto"]];
    for (const c of docs.slice().sort((a, b) => (a.chiave || 0) - (b.chiave || 0))) {
      const tot = cat => (c.voci.find(v => v.cat === cat) || {}).importo;
      const F = (c.extra && c.extra.ferie) || {}, T = c.extra && c.extra.tfr;
      const res = g => g ? (g.residui != null ? g.residui : (g.precedenti || 0) + (g.maturati || 0) - (g.goduti || 0)) : null;
      righe.push([c.anno || "", c.mese ? nomeMese(c.mese) : "", c.tipoDoc === "busta" ? "Busta paga" : "Pensione",
        n(c.netto), n(tot("TotaleLordo") || c.totaleCompetenze), n(tot("TotaleTrattenute") || c.totaleTrattenute),
        n(somma(c, /^ContributiInps$/)), n(somma(c, /^(Irpef|ConguaglioFiscale)$/)), n(somma(c, /Addizionale/)),
        T && T.retribuzioneUtile ? n(Math.round(T.retribuzioneUtile / 13.5 - (T.contributoAggiuntivo || 0))) : "",
        n(res(F.ferie)), n(res(F.rol)), n(res(F.exfest)), c.daFoto ? "sì" : ""]);
    }
    return "﻿" + righe.map(r => r.map(cella).join(";")).join("\r\n") + "\r\n";
  }

  // ---------- Date di pagamento della pensione ----------
  // Primo giorno "bancabile" del mese (gennaio: il secondo). Le Poste contano anche il sabato.
  function pasqua(anno) {
    const a = anno % 19, b = Math.floor(anno / 100), c = anno % 100, d = Math.floor(b / 4), e = b % 4,
      f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30,
      i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
      mese = Math.floor((h + l - 7 * m + 114) / 31), giorno = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(anno, mese - 1, giorno);
  }
  function festivo(d) {
    const md = (d.getMonth() + 1) * 100 + d.getDate();
    if ([101, 106, 425, 501, 602, 815, 1101, 1208, 1225, 1226].indexOf(md) >= 0) return true;
    const p = pasqua(d.getFullYear()); p.setDate(p.getDate() + 1);       // lunedì dell'Angelo
    return d.getMonth() === p.getMonth() && d.getDate() === p.getDate();
  }
  function dataPagamentoPensione(anno, mese, poste) {
    const quale = mese === 1 ? 2 : 1;
    let n = 0;
    for (let g = 1; g <= 10; g++) {
      const d = new Date(anno, mese - 1, g), dow = d.getDay();
      if (festivo(d) || dow === 0 || (!poste && dow === 6)) continue;
      if (++n === quale) return d;
    }
    return new Date(anno, mese - 1, 1);
  }

  // ---------- Mesi mancanti nell'archivio ----------
  function mesiMancanti(docs, tipo, oggi) {
    const chiavi = [...new Set(docs.filter(d => d.tipoDoc === tipo && d.chiave).map(d => d.chiave))].sort((a, b) => a - b);
    if (!chiavi.length) return [];
    const indice = k => Math.floor(k / 100) * 12 + (k % 100) - 1;
    const daIndice = i => ({ anno: Math.floor(i / 12), mese: i % 12 + 1 });
    const presenti = new Set(chiavi.map(indice));
    // la busta di un mese di solito arriva entro la metà del mese dopo; la pensione si paga a inizio mese
    oggi = oggi || new Date();
    let ultimoAtteso = oggi.getFullYear() * 12 + oggi.getMonth() - (tipo === "busta" ? (oggi.getDate() >= 16 ? 1 : 2) : 0);
    const out = [];
    // solo l'ultimo anno: le buste vecchie non caricate non sono "mancanti"
    for (let i = Math.max(indice(chiavi[0]), ultimoAtteso - 11); i <= ultimoAtteso; i++) if (!presenti.has(i)) out.push(daIndice(i));
    return out;
  }


  // =====================================================================
  // ---------- Detective delle anomalie ----------
  // Confronta un documento con i precedenti dello stesso tipo e segnala solo le cose strane.
  // =====================================================================
  function anomalie(c, storico) {
    const out = [];
    const somma = (d, cat) => d.voci.filter(v => v.cat === cat && (v.tipo === "Trattenuta" || v.tipo === "Competenza")).reduce((t, v) => t + v.importo, 0);
    const lordo = d => (d.voci.find(v => v.cat === "TotaleLordo") || {}).importo || d.totaleCompetenze;
    const prec = storico.filter(d => d.tipoDoc === c.tipoDoc && d.chiave && c.chiave && d.chiave < c.chiave).sort((a, b) => b.chiave - a.chiave);
    const ultimi = prec.slice(0, 6), p = prec[0];
    const stagionale = cat => (cat === "Tredicesima" && c.mese === 12) || (cat === "Quattordicesima" && (c.mese === 6 || c.mese === 7))
      || (cat === "ConguaglioFiscale" && [12, 1, 2, 3].indexOf(c.mese) >= 0) || (cat === "Perequazione" && c.mese === 1)
      || (/Addizionale/.test(cat) && [1, 2, 3].indexOf(c.mese) >= 0) || cat === "Arrotondamento";
    // 1) conti che non tornano
    if (!c.quadraturaOk) out.push({ livello: "attenzione", testo: "I totali stampati non tornano con le voci: può essere un errore della busta o della lettura." });
    // 2) voci doppie
    const viste = {};
    for (const v of c.voci) if (v.tipo === "Trattenuta" || v.tipo === "Competenza") {
      const k = (v.descrizione || v.nome) + "|" + v.importo;
      if (viste[k]) out.push({ livello: "attenzione", testo: "La voce «" + (v.descrizione || v.nome) + "» compare due volte con lo stesso importo." });
      viste[k] = true;
    }
    // 3) recuperi e trattenute sindacali sempre da far notare
    if (somma(c, "Recupero") > 0) out.push({ livello: "attenzione", testo: "C'è un «recupero» di " + euro(somma(c, "Recupero")) + ": ti stanno riprendendo soldi pagati in passato. Hai diritto a sapere perché." });
    if (!ultimi.length) return out;
    // 4) trattenute nuove mai viste negli ultimi mesi
    const catPrima = new Set([].concat(...ultimi.map(d => d.voci.filter(v => v.tipo === "Trattenuta").map(v => v.cat))));
    for (const v of c.voci.filter(v => v.tipo === "Trattenuta")) {
      if (catPrima.has(v.cat) || stagionale(v.cat) || v.cat === "Recupero") continue;
      if (v.cat === "TrattenutaSindacale") out.push({ livello: "attenzione", testo: "È comparsa una quota sindacale di " + euro(v.importo) + ". L'hai autorizzata tu? Se no, puoi revocarla." });
      else out.push({ livello: "info", testo: "Trattenuta nuova rispetto ai mesi scorsi: «" + (v.descrizione || v.nome) + "» di " + euro(v.importo) + "." });
      catPrima.add(v.cat);
    }
    if (!p) return out;
    // 5) tasse su senza che sia salito il lordo
    const irpef = d => somma(d, "Irpef"), lc = lordo(c), lp = lordo(p);
    if (irpef(p) > 0 && irpef(c) > irpef(p) * 1.15 && lc <= lp * 1.03 && [12, 1, 2, 3].indexOf(c.mese) < 0)
      out.push({ livello: "attenzione", testo: "L'IRPEF è salita da " + euro(irpef(p)) + " a " + euro(irpef(c)) + " ma il lordo è rimasto quasi uguale. Chiedi il motivo (detrazioni tolte? familiari a carico?)." });
    // 6) netto molto più basso senza motivo stagionale
    if (c.netto < p.netto * 0.9 && !c.voci.some(v => v.tipo === "Trattenuta" && stagionale(v.cat)) && p.mese !== 12 && p.mese !== 7)
      out.push({ livello: "attenzione", testo: "Il netto è sceso del " + Math.round((1 - c.netto / p.netto) * 100) + "% rispetto a " + nomeMese(p.mese) + ". Guarda le variazioni qui sotto." });
    // 7) paga base più bassa
    const base = d => { const v = d.voci.find(v => v.cat === "RetribuzioneOrdinaria" && v.base); return v ? numIt(v.base) : null; };
    // stesso contratto e calo plausibile (un calo enorme di solito è un'unità diversa: ora/giorno, o un altro lavoro)
    const nomeContratto = d => d.extra && d.extra.contratto && d.extra.contratto.nome;
    const stessoContratto = !(nomeContratto(c) && nomeContratto(p) && nomeContratto(c) !== nomeContratto(p));
    if (stessoContratto && base(c) && base(p) && base(c) < base(p) * 0.995 && base(c) > base(p) * 0.6)
      out.push({ livello: "attenzione", testo: "La paga oraria o giornaliera è scesa (da " + String(base(p)).replace(".", ",") + " a " + String(base(c)).replace(".", ",") + "). Normalmente non dovrebbe mai diminuire." });
    // 8) straordinari spariti dopo mesi in cui c'erano
    if (c.tipoDoc === "busta" && prec.slice(0, 2).length === 2 && prec.slice(0, 2).every(d => somma(d, "Straordinari") > 0) && !somma(c, "Straordinari"))
      out.push({ livello: "info", testo: "Questo mese non ci sono straordinari, mentre nei due mesi prima sì. Se li hai fatti, segnalalo." });
    return out;
  }

  // ---------- Verifica dell'aumento della pensione a gennaio ----------
  function verificaPerequazione(c, storico) {
    if (c.tipoDoc !== "pensione" || c.mese !== 1 || !K || !K.regole) return null;
    const dic = storico.find(d => d.tipoDoc === "pensione" && d.anno === c.anno - 1 && d.mese === 12);
    if (!dic) return { stato: "manca-dicembre" };
    const rata = d => d.voci.filter(v => v.cat === "PensioneBase" || v.cat === "Maggiorazione").reduce((t, v) => t + v.importo, 0);
    const prima = rata(dic), dopo = rata(c);
    const per = (K.regole.perequazione || []).find(p => new RegExp(String(c.anno)).test(p.dal));
    if (!prima || !dopo || !per) return { stato: "dati-insufficienti" };
    const perc = parseFloat(String(per.percento).replace(",", ".")) / 100;
    const tm = Math.round((K.regole.trattamento_minimo_mensile || 611.85) * 100);
    const fasce = K.regole.perequazione_fasce || [{ fino_a_volte_minimo: 4, percento_applicato: 100 }, { fino_a_volte_minimo: 5, percento_applicato: 90 }, { fino_a_volte_minimo: null, percento_applicato: 75 }];
    let atteso = 0, da = 0;
    for (const f of fasce) {
      const a = f.fino_a_volte_minimo == null ? Infinity : f.fino_a_volte_minimo * tm;
      if (prima > da) atteso += (Math.min(prima, a) - da) * perc * f.percento_applicato / 100;
      da = a;
    }
    atteso = Math.round(atteso);
    const aumento = dopo - prima;
    const sopraSoglia = prima > 4 * tm;
    if (aumento <= 0 && sopraSoglia) return { stato: "a-marzo", prima, dopo, atteso, perc: per.percento };
    return { stato: Math.abs(aumento - atteso) <= Math.max(100, atteso * 0.05) ? "ok" : aumento < atteso ? "meno" : "piu", prima, dopo, atteso, aumento, perc: per.percento };
  }

  // ---------- La pensione che ti stai costruendo ----------
  function pensioneFutura(c) {
    if (c.tipoDoc !== "busta" || !K || !K.regole || !K.regole.pensione_futura) return null;
    const r = K.regole.pensione_futura;
    const imponibile = (c.extra && c.extra.imponibileContributivo) || (c.voci.find(v => v.cat === "TotaleLordo") || {}).importo;
    if (!imponibile) return null;
    const versati = imponibile * r.aliquota_ivs_totale / 100;                  // tu + azienda
    const tuoi = (c.voci.find(v => v.cat === "ContributiInps") || {}).importo || imponibile * 0.0919;
    const annua = versati * r.coefficiente_67_anni / 100;
    return { imponibile, versati: Math.round(versati), tuoi: Math.round(tuoi), azienda: Math.round(versati - tuoi),
      pensioneAnnua: Math.round(annua), pensioneMese: Math.round(annua / 13) };
  }

  // ---------- Il giorno di liberazione ----------
  function giornoLiberazione(c) {
    const lordo = (c.voci.find(v => v.cat === "TotaleLordo") || {}).importo || c.totaleCompetenze;
    if (!lordo || !c.mese) return null;
    const pesi = c.voci.filter(v => v.tipo === "Trattenuta" && /^(Irpef|ConguaglioFiscale|ContributiInps|AddizionaleRegionale|AddizionaleComunale|AccontoAddizionaleComunale)$/.test(v.cat))
      .reduce((t, v) => t + v.importo, 0);
    const giorni = new Date(c.anno, c.mese, 0).getDate();
    const quota = pesi / lordo;
    return { quota, giorno: Math.min(giorni, Math.max(1, Math.ceil(quota * giorni))), giorni, tasseContributi: pesi };
  }

  // ---------- Potere d'acquisto ----------
  function potereAcquisto(docs) {
    const inf = K && K.regole && K.regole.inflazione_foi;
    if (!inf) return null;
    const normali = docs.filter(d => d.chiave && [6, 7, 12].indexOf(d.mese) < 0).sort((a, b) => b.chiave - a.chiave);
    if (normali.length < 2) return null;
    const ora = normali[0];
    const vecchio = normali.filter(d => d.tipoDoc === ora.tipoDoc && d.anno <= ora.anno - 1).sort((a, b) =>
      Math.abs(a.mese - ora.mese) - Math.abs(b.mese - ora.mese) || a.anno - b.anno)[0];
    if (!vecchio) return null;
    let fattore = 1;
    for (let y = vecchio.anno + 1; y <= ora.anno; y++) { const v = inf[String(y)]; if (v == null) return null; fattore *= 1 + v / 100; }
    const equivalente = Math.round(vecchio.netto * fattore);
    return { ora, vecchio, fattore, equivalente, differenzaNominale: ora.netto - vecchio.netto, differenzaReale: ora.netto - equivalente };
  }

  // ---------- Scudo anti-truffa ----------
  function scudo(testo) {
    const t = " " + String(testo || "").toLowerCase().replace(/\s+/g, " ") + " ";
    const segnali = [];
    const aggiungi = (peso, testo) => segnali.push({ peso, testo });
    const link = (t.match(/https?:\/\/[^\s]+|www\.[^\s]+|\b[a-z0-9-]+\.(?:it|com|net|org|info|xyz|top|online|site|click|link|ly)\/?[^\s]*/g) || []);
    const linkNonUfficiali = link.filter(u => !/(^|\.|\/\/)(inps\.it|gov\.it|agenziaentrate\.gov\.it)(\/|$)/.test(u.replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/?#]/)[0] + "/"));
    const parlaInps = /\binps\b|pension|cedolin|naspi|assegno unico|bonus/.test(t);
    if (linkNonUfficiali.length) aggiungi(parlaInps ? 3 : 2, "Contiene un link a un sito che non è quello ufficiale (" + linkNonUfficiali[0].slice(0, 40) + "). I siti veri dell'INPS finiscono con «inps.it».");
    else if (link.length && parlaInps) aggiungi(1, "Contiene un link: anche se sembra ufficiale, è meglio aprire l'app o il sito INPS da soli.");
    if (/\b(pin|password|codice otp|otp|codice di (sicurezza|verifica|accesso)|credenziali|spid)\b/.test(t)) aggiungi(3, "Chiede codici, PIN, password o credenziali SPID: l'INPS non li chiede mai.");
    if (/\b(iban|carta di credito|numero (della )?carta|cvv|carta prepagata|postepay)\b/.test(t)) aggiungi(3, "Chiede dati della carta o del conto.");
    if (/urgent|entro 24|entro 48|immediatamente|ultimo avviso|sospes|bloccat|scadut|disattivat|verrà (annullat|cancellat)/.test(t)) aggiungi(2, "Mette fretta o minaccia un blocco: è il trucco tipico per non farti pensare.");
    if (/aggiorna(re)? (i (tuoi )?dati|il profilo|la posizione)|verifica(re)? (i tuoi dati|l'identit)|conferma(re)? (i dati|l'identit)/.test(t)) aggiungi(2, "Chiede di «aggiornare» o «verificare» i dati.");
    if (/rimborso|accredito in sospeso|pagamento in sospeso|hai diritto a|bonus di|somma (spettante|a tuo favore)|arretrati da riscuotere/.test(t)) aggiungi(1, "Promette soldi (rimborsi, bonus, arretrati) da sbloccare.");
    if (/(chiama|contatta|richiama)[^.]{0,30}\b\d{3}[\s.]?\d{3,}/.test(t) && !/803[\s.]?164|06[\s.]?164[\s.]?164/.test(t)) aggiungi(2, "Ti chiede di chiamare un numero che non è quello ufficiale dell'INPS.");
    if (/selfie|foto (del|della) (documento|carta d'identit)|documento d'identit/.test(t)) aggiungi(3, "Chiede un selfie o la foto del documento.");
    if (/installa|scarica (l'|la )?app|apk/.test(t)) aggiungi(3, "Chiede di installare un'app: può essere un virus.");
    const punteggio = segnali.reduce((s, x) => s + x.peso, 0);
    const livello = punteggio >= 4 ? "truffa" : punteggio >= 2 ? "sospetto" : "nessuno";
    return { livello, punteggio, segnali: segnali.sort((a, b) => b.peso - a.peso), contatti: (K && K.regole && K.regole.inps_contatti) || { fisso: "803 164", cellulare: "06 164 164" } };
  }

  // Quando il mese non si legge (capita con le foto) lo sceglie l'utente.
  function impostaPeriodo(c, mese, anno) {
    return creaCedolino({ mese, anno, voci: c.voci, tipoDoc: c.tipoDoc,
      avvisi: c.avvisi, extra: c.extra, daFoto: c.daFoto });
  }

  global.Motore = { problemaLettura, eCartellino, leggiTimbrature, righeDaPezzi, anomalie, verificaPerequazione, pensioneFutura, giornoLiberazione, potereAcquisto, scudo, calcolaNettoAnnuo, scenario, confrontaMinimi, leggiCU, confrontaCU, csvDocumenti,
    dataPagamentoPensione, mesiMancanti, leggiPacchetto, riepilogoAnni, impostaPeriodo, pezziDaOcr, ripulisciNumero, approfondisci, usaConoscenze, conoscenze, leggi, leggiPezzi, leggiBustaPaga, eBustaPaga, pezziDaItems, creaCedolino, spiegaVoci, confronta,
    righeDaTesto, righeDaPezzi, euro, euroConSegno, nomeMese };
})(typeof window !== "undefined" ? window : globalThis);
