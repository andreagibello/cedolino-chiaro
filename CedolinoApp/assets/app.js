(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const Android = window.Android || null; // ponte Java; assente quando si prova nel browser
  try { if (Android && Android.lingua) Android.lingua(window.LINGUA_VOCE || "it-IT", window.traduci("Chiedimi qualcosa sul tuo cedolino"), window.traduci("Sì"), window.traduci("No")); } catch (e) { }

  // Indirizzo da cui scaricare le spiegazioni aggiornate (file conoscenze.json pubblicato).
  // Vuoto = l'app usa solo le spiegazioni incluse. Deve essere https.
  const URL_CONOSCENZE = "";
  const GIORNI_TRA_CONTROLLI = 3;

  if (window.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc = "pdf.worker.min.js";

  // =====================================================================
  // Conoscenze: spiegazioni, regole dell'anno e novità
  // =====================================================================
  const CHIAVE_CONOSCENZE = "conoscenze.v1";
  let K = window.CONOSCENZE_INCLUSE || null;

  function conoscenzeValide(k) {
    if (!k || k.schema !== 1 || typeof k.versione !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(k.versione)) return false;
    if (typeof k.voci !== "object" || typeof k.regole !== "object") return false;
    for (const cat in k.voci) {
      const v = k.voci[cat];
      for (const campo of ["cosE", "perche", "attenzione"])
        if (v[campo] != null && typeof v[campo] !== "string") return false;
    }
    if (k.novita && !Array.isArray(k.novita)) return false;
    return true;
  }

  (function caricaConoscenze() {
    try {
      const salvate = JSON.parse(localStorage.getItem(CHIAVE_CONOSCENZE));
      if (conoscenzeValide(salvate) && (!K || salvate.versione > K.versione)) K = salvate;
    } catch (e) { /* niente di salvato */ }
    Motore.usaConoscenze(K);
  })();

  const senzaInternet = () => Pref.leggi("senzaInternet", "no") === "si";
  function controllaAggiornamenti(forzato) {
    if (!Android || !URL_CONOSCENZE || senzaInternet()) return false;
    let ultimo = 0;
    try { ultimo = parseInt(localStorage.getItem("conoscenze.controllo") || "0", 10); } catch (e) { }
    if (!forzato && Date.now() - ultimo < GIORNI_TRA_CONTROLLI * 86400000) return false;
    Android.scaricaConoscenze(URL_CONOSCENZE);
    return true;
  }

  // Chiamata da Java con il testo scaricato (o null se non c'è rete).
  window.riceviConoscenze = function (testo) {
    if (testo == null) { if (aggiornamentoManuale) avviso("Non riesco a collegarmi: riprova più tardi."); aggiornamentoManuale = false; return; }
    try { localStorage.setItem("conoscenze.controllo", String(Date.now())); } catch (e) { }
    let nuove = null;
    try { nuove = JSON.parse(testo); } catch (e) { }
    if (conoscenzeValide(nuove) && (!K || nuove.versione > K.versione)) {
      K = nuove;
      Motore.usaConoscenze(K);
      try { localStorage.setItem(CHIAVE_CONOSCENZE, JSON.stringify(K)); } catch (e) { }
      avviso("Spiegazioni aggiornate al " + dataBella(K.versione));
      if (schermata === "home") mostraHome(); else if (schermata === "regole") mostraRegole();
    } else if (aggiornamentoManuale) {
      avviso("Le spiegazioni sono già aggiornate.");
    }
    aggiornamentoManuale = false;
  };
  let aggiornamentoManuale = false;

  // =====================================================================
  // Archivio cifrato (la cifratura avviene in Java: qui i dati esistono in chiaro
  // solo in memoria, finché l'archivio è aperto)
  // =====================================================================
  // Nel browser (solo per le prove) l'archivio "finto" sta in chiaro in localStorage.
  const prova = {
    leggi(k, d) { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } },
    scrivi(k, v) { localStorage.setItem(k, JSON.stringify(v)); }
  };

  const Arch = {
    dati: null,       // { versione: 1, cedolini: { "busta-202511": {...} } }
    profilo: "io",    // di chi è l'archivio in uso

    // ---- Persone ----
    profili() {
      try { return JSON.parse(Android ? Android.profili() : JSON.stringify(prova.leggi("PROVA.profili", []))); } catch (e) { return []; }
    },
    salvaProfili(lista) {
      if (Android) return Android.salvaProfili(JSON.stringify(lista));
      prova.scrivi("PROVA.profili", lista); return true;
    },
    profiloCorrente() { return this.profili().find(p => p.id === this.profilo) || { id: this.profilo, nome: "Io", icona: "🙂" }; },
    usa(id) {
      if (id !== this.profilo) this.blocca();
      this.profilo = id;
      try { localStorage.setItem("pref.profilo", id); } catch (e) { }
    },
    // il primo archivio creato registra anche la persona, se manca
    assicuraProfilo() {
      const l = this.profili();
      if (!l.find(p => p.id === this.profilo)) { l.push({ id: this.profilo, nome: this.profilo === "io" ? "Io" : this.profilo, icona: "🙂" }); this.salvaProfili(l); }
    },

    // ---- Archivio della persona in uso ----
    esiste(id) {
      id = id || this.profilo;
      return Android ? Android.esisteArchivio(id) : !!localStorage.getItem("PROVA.archivio." + id);
    },
    aperto() { return this.dati != null; },

    crea(pin, iniziali) {
      const dati = { versione: 1, cedolini: {} };
      for (const k in (iniziali || {})) dati.cedolini[(iniziali[k].tipoDoc || "pensione") + "-" + k] = iniziali[k];
      let r;
      if (Android) r = JSON.parse(Android.creaArchivio(this.profilo, pin, JSON.stringify(dati)));
      else { prova.scrivi("PROVA.archivio." + this.profilo, { pin, dati }); r = { ok: true }; }
      if (r.ok) { this.dati = dati; this.assicuraProfilo(); }
      return r;
    },

    apri(pin) {
      let r;
      if (Android) r = JSON.parse(Android.apriArchivio(this.profilo, pin));
      else {
        const p = prova.leggi("PROVA.archivio." + this.profilo, null);
        r = p && p.pin === pin ? { ok: true, dati: JSON.stringify(p.dati) } : { ok: false, errore: "pin_sbagliato", restanti: 3, attesa: 0 };
      }
      if (r.ok) this.dopoApertura(r.dati);
      return r;
    },
    dopoApertura(testo) { this.dati = JSON.parse(testo); this.migra(); },

    // Ogni documento ha un id "tipo-AAAAMM" (es. "busta-202511"); se nello stesso mese ci sono più
    // documenti diversi (es. la tredicesima su una busta a parte) si aggiunge "-2", "-3"...
    idBase(c) { return c.tipoDoc + "-" + c.chiave; },
    registra(c, id) {
      this.dati.cedolini[id] = { mese: c.mese, anno: c.anno, voci: c.voci, tipoDoc: c.tipoDoc,
        avvisi: c.avvisi, extra: c.extra, daFoto: !!c.daFoto };
    },
    // Salva un documento: se il mese c'era già lo sostituisce e lo dice.
    salva(c) {
      if (!this.aperto() || !c.chiave) return null;
      const id = c.id || this.idBase(c);
      const prima = this.dati.cedolini[id];
      this.registra(c, id);
      if (!this.scrivi()) return null;
      c.id = id;
      return { id, sostituito: !!prima && Motore.creaCedolino(prima).netto !== c.netto };
    },
    // Salva più documenti insieme (PDF con tante buste)
    salvaTanti(lista) {
      if (!this.aperto()) return 0;
      const usati = {};
      let n = 0;
      const giaVisti = new Set();
      for (const c of lista) {
        if (!c.chiave) continue;
        const firma = this.idBase(c) + "|" + c.netto;   // stesso documento arrivato due volte (es. PDF e foto)
        if (giaVisti.has(firma)) continue;
        giaVisti.add(firma);
        const base = this.idBase(c);
        usati[base] = (usati[base] || 0) + 1;
        c.id = usati[base] === 1 ? base : base + "-" + usati[base];
        this.registra(c, c.id); n++;
      }
      return this.scrivi() ? n : 0;
    },
    togli(id) {
      if (!this.aperto() || !this.dati.cedolini[id]) return false;
      delete this.dati.cedolini[id];
      return this.scrivi();
    },
    // Archivi della 0.3: chiavi solo numeriche → "tipo-AAAAMM"
    migra() {
      if (!this.dati) return;
      let cambiato = false;
      for (const k of Object.keys(this.dati.cedolini)) if (/^\d+$/.test(k)) {
        const v = this.dati.cedolini[k], nuovo = (v.tipoDoc || "pensione") + "-" + k;
        if (!this.dati.cedolini[nuovo]) this.dati.cedolini[nuovo] = v;
        delete this.dati.cedolini[k]; cambiato = true;
      }
      if (cambiato) this.scrivi();
    },
    // Documenti salvati come cedolini pronti, ognuno con il suo id
    documenti() {
      const a = this.elenco();
      return Object.keys(a).map(id => Object.assign(Motore.creaCedolino(a[id]), { id }))
        .filter(c => c.chiave)
        .sort((x, y) => y.chiave - x.chiave || x.id.localeCompare(y.id));
    },

    scrivi() {
      if (Android) return JSON.parse(Android.salvaArchivio(JSON.stringify(this.dati))).ok;
      const p = prova.leggi("PROVA.archivio." + this.profilo, null); p.dati = this.dati;
      prova.scrivi("PROVA.archivio." + this.profilo, p); return true;
    },

    blocca() { this.dati = null; importiVisibili = false; if (Android) Android.bloccaArchivio(); },
    cancella(id) {
      id = id || this.profilo;
      if (id === this.profilo) this.dati = null;
      if (Android) Android.cancellaArchivio(id); else localStorage.removeItem("PROVA.archivio." + id);
    },

    elenco() { return this.aperto() ? this.dati.cedolini : {}; }
  };

  try { const pr = localStorage.getItem("pref.profilo"); if (pr && /^[a-z0-9]{1,16}$/.test(pr)) Arch.profilo = pr; } catch (e) { }

  // Cedolini salvati dalla versione 0.2, ancora in chiaro: vanno protetti con un PIN.
  const CHIAVE_VECCHIA = "cedolini.v1";
  function vecchiNonProtetti() {
    try { return JSON.parse(localStorage.getItem(CHIAVE_VECCHIA)) || null; } catch (e) { return null; }
  }

  // Il documento dello stesso tipo del mese più recente prima di c (il principale, non i "-2")
  function precedenteDi(c) {
    if (!c.chiave) return null;
    const prima = Arch.documenti().filter(d => d.tipoDoc === c.tipoDoc && d.chiave < c.chiave);
    if (!prima.length) return null;
    const mese = prima[0].chiave;
    return prima.filter(d => d.chiave === mese).sort((x, y) => x.id.length - y.id.length)[0];
  }

  // Java chiama questa funzione quando l'app va in secondo piano.
  window.archivioBloccato = function () {
    Arch.dati = null;
    importiVisibili = false;
    fermaLettura();
    if (ricezioneInCorso || schermata === "attesa") return;   // il PIN lo chiede la lettura, alla fine
    if (Arch.esiste()) chiediPin("apri", () => mostraHome(), () => mostraHome());
  };

  // =====================================================================
  // Navigazione
  // =====================================================================
  let schermata = "home";
  const SCHERMATE = ["home", "documenti", "sezione-novita", "attesa", "risultato", "pin", "regole", "camera", "pacchetto", "impostazioni", "pagina"];
  const SCHEDE = ["home", "documenti", "sezione-novita", "impostazioni"]; // con la barra in basso
  function mostra(id) {
    for (const s of SCHERMATE) $(s).classList.toggle("nascosto", s !== id);
    schermata = id;
    chiudiAggiungi();
    // Barra in basso sempre presente; evidenzia la scheda da cui si è arrivati
    if (SCHEDE.indexOf(id) >= 0) ultimaScheda = id;
    $("nav").classList.remove("nascosto");
    document.querySelector("main").classList.add("con-nav");
    for (const b of $("nav").querySelectorAll("[data-tab]")) {
      b.classList.toggle("attivo", b.dataset.tab === ultimaScheda);
      if (b.dataset.tab === ultimaScheda) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
    }
    // Azione principale (Aggiungi) come pulsante flottante, solo dove serve
    // (senza documenti salvati c'è già il grande invito «Aggiungi il primo documento»)
    $("nav-aggiungi").classList.toggle("nascosto", !((id === "home" || id === "documenti") && Arch.esiste()));
    // Azioni della testata: condividi e menu ⋮ (azioni meno frequenti)
    $("azione-condividi").classList.toggle("nascosto", id !== "risultato");
    $("menu-app").classList.toggle("nascosto", !(id === "risultato" || (id === "documenti" && Arch.aperto() && Arch.documenti().length)));
    // "Indietro" in alto nelle schermate interne
    const interna = !!TORNA[id];
    $("su-indietro").classList.toggle("nascosto", !interna);
    $("titolo-app").textContent = id === "pagina" ? $("pagina-titolo").textContent.replace(/^[^\p{L}]+/u, "") : (TITOLI[id] || "Cedolino Chiaro");
    window.scrollTo(0, 0);
    if (id !== "risultato") fermaLettura();
    if (id !== "camera") spegniCamera();
    if (id !== "pin" && Android && Android.annullaImpronta) Android.annullaImpronta();
    guidaSchermata(id);
  }
  // Per ogni schermata interna: il pulsante "indietro" che c'è già in fondo alla pagina.
  // Il pulsante in alto e il tasto Indietro del telefono fanno la stessa cosa.
  let ultimaScheda = "home";
  // Pagine aperte da una scheda (Inizio, Documenti, Novità, Altro): «indietro» torna lì
  function tornaAllaScheda() {
    domandaInCorso = null;
    if (ultimaScheda === "documenti") mostraDocumenti();
    else if (ultimaScheda === "sezione-novita") mostraNovita();
    else if (ultimaScheda === "impostazioni") mostraImpostazioni();
    else mostraHome();
  }
  const TORNA = { risultato: "indietro", pacchetto: "pacchetto-indietro", regole: "regole-indietro",
    pagina: "pagina-indietro", camera: "camera-annulla", pin: "pin-annulla" };
  const TITOLI = { risultato: "Il documento", pacchetto: "Documenti trovati", regole: "Le regole", camera: "Fotografa",
    pin: "PIN", documenti: "Documenti", "sezione-novita": "Novità", impostazioni: "Altro" };
  function tornaIndietro() {
    const b = TORNA[schermata] && $(TORNA[schermata]);
    if (b) { b.click(); return true; }
    if (schermata === "attesa") {                         // durante la lettura: chiede se interrompere
      if (confirm("Vuoi interrompere l'importazione?")) interrompiLettura();
      return true;
    }
    if (schermata === "home") return false;
    mostraHome();
    return true;
  }
  $("su-indietro").onclick = tornaIndietro;
  window.indietro = function () {
    if (window.Nuvi && Nuvi.attivo()) { Nuvi.chiudi(); return true; }
    // prima si chiudono pannelli e finestre aperte
    for (const v of ["velo-aggiungi", "condividi", "velo-ai", "velo-password"]) {
      if (!$(v).classList.contains("nascosto")) {
        const annulla = { "velo-aggiungi": "agg-annulla", condividi: "cond-annulla", "velo-ai": "ai-annulla", "velo-password": "pw-annulla" }[v];
        $(annulla).click(); return true;
      }
    }
    if (!$("velo-impronta").classList.contains("nascosto")) { $("impronta-annulla").click(); return true; }
    if (!$("velo-qr").classList.contains("nascosto")) { $("qr-chiudi").click(); return true; }
    if (!$("velo-avvisi").classList.contains("nascosto")) { $("av-chiudi").click(); return true; }
    if (!$("velo-notifiche").classList.contains("nascosto")) { $("notifiche-chiudi").click(); return true; }
    if (!$("velo-menu").classList.contains("nascosto")) { $("menu-chiudi").click(); return true; }
    return tornaIndietro();
  };

  // Con la tastiera aperta la barra in basso si toglie di mezzo
  if (window.visualViewport) {
    const altezzaPiena = window.innerHeight;
    window.visualViewport.addEventListener("resize", () =>
      document.body.classList.toggle("tastiera", window.visualViewport.height < altezzaPiena * 0.75));
  }

  // =====================================================================
  // Schermata iniziale
  // =====================================================================
  // ---------- Importi nascosti nelle schermate principali (privacy) ----------
  // Come nelle app delle banche: nascosti finché non si tocca "Mostra"; si rinascondono
  // uscendo dall'app. Si può disattivare in "Altro".
  let importiVisibili = false;
  const nascondiAttivo = () => Pref.leggi("nascondiImporti", "si") === "si";
  const mostraImporti = () => importiVisibili || !nascondiAttivo();
  const MASCHERA = '<span class="mascherato" aria-label="importo nascosto">••••• €</span>';
  // importo in centesimi → testo (già sicuro per l'HTML) oppure maschera
  function soldi(cent, arrotonda) {
    if (!mostraImporti()) return MASCHERA;
    const t = Motore.euro(arrotonda ? Math.round(cent / 100) * 100 : cent);
    return esc(arrotonda ? t.replace(/,00 €$/, " €") : t);
  }
  // Il pulsante per mostrare/nascondere gli importi sta sempre nello stesso posto: la testata.
  function bottoneOcchio() { return ""; }
  function aggiornaOcchio() {
    const b = $("occhio-app");
    b.classList.toggle("nascosto", !nascondiAttivo() || !(Arch.aperto() && Arch.documenti().length));
    b.setAttribute("aria-pressed", importiVisibili);
    b.setAttribute("aria-label", importiVisibili ? "Nascondi gli importi" : "Mostra gli importi");
    b.innerHTML = importiVisibili ? "🙈" : "👁️";
  }
  function legaOcchi(dove) {
    for (const b of dove.querySelectorAll("[data-occhio]")) b.onclick = e => {
      e.stopPropagation();
      importiVisibili = !importiVisibili;
      if (schermata === "documenti") mostraDocumenti(); else mostraHome();
    };
  }

  // Aggiorna tutte le schede (sono leggere da disegnare)
  function aggiornaSchede() {
    aggiornaOcchio();
    disegnaInizio();
    disegnaDocumenti();
    disegnaNovita();
  }
  function mostraHome() { aggiornaSchede(); mostra("home"); }
  function mostraDocumenti() { aggiornaSchede(); mostra("documenti"); }
  function schedaDocumenti(id) {
    for (const b of $("doc-segmenti").children) {
      const si = b.dataset.pannello === id;
      b.setAttribute("aria-selected", si);
      $(b.dataset.pannello).classList.toggle("nascosto", !si);
    }
  }
  for (const b of $("doc-segmenti").children) b.onclick = () => schedaDocumenti(b.dataset.pannello);
  function mostraNovita() { aggiornaSchede(); mostra("sezione-novita"); }

  // ---------- Lavoratore, pensionato o entrambi (per ogni persona) ----------
  function tipoUtente() {
    const scelto = Pref.leggi("tipo." + Arch.profilo, null);
    if (scelto) return scelto;
    const docs = Arch.documenti();                    // se ci sono documenti, lo si capisce da quelli
    const b = docs.some(d => d.tipoDoc === "busta"), p = docs.some(d => d.tipoDoc === "pensione");
    return b && p ? "entrambi" : b ? "lavoratore" : p ? "pensionato" : null;
  }
  const perLavoro = t => t === "lavoratore" || t === "entrambi";
  const perPensione = t => t === "pensionato" || t === "entrambi";
  function scegliTipo(t) { Pref.scrivi("tipo." + Arch.profilo, t); }

  // ---------- Inizio ----------
  function disegnaInizio() {
    const persone = Arch.profili(), io = Arch.profiloCorrente();
    $("chip-profilo").classList.toggle("nascosto", !persone.length);
    // Solo l'icona della persona (come un avatar): lascia spazio al titolo
    $("chip-profilo").textContent = io.icona || "🙂";
    $("chip-profilo").setAttribute("aria-label", "Documenti di " + io.nome + ": tocca per cambiare persona");
    const oggi = new Date();
    const nome = io.nome && io.nome !== "Io" ? ", " + io.nome : "";
    $("saluto").innerHTML = `<div class="riga-saluto"><div><div class="ciao">Ciao${esc(nome)}, ecco il tuo riepilogo</div><div class="data">${esc(maiuscola(dataLunga(oggi).replace(/ \d{4}$/, "")))}</div></div>${window.Nuvi ? `<button class="nuvi-home" id="nuvi-home" aria-label="Guida con Nuvi">${Nuvi.disegno()}</button>` : ""}</div>`;
    if ($("nuvi-home")) $("nuvi-home").onclick = () => apriGuida(GUIDA_INIZIO);

    // Scheda principale: ultimo documento, archivio chiuso o benvenuto
    const docs = Arch.documenti(), card = $("card-principale");
    const tipoScelto = tipoUtente();
    const pertinenti = docs.filter(d => !tipoScelto || tipoScelto === "entrambi" || (tipoScelto === "pensionato") === (d.tipoDoc === "pensione"));
    if (Arch.aperto() && pertinenti.length) {
      const ultimo = pertinenti[0], prec = precedenteDi(ultimo);
      const diff = prec ? ultimo.netto - prec.netto : null;
      card.innerHTML = `<div class="card-netto" id="apri-ultimo" role="button" tabindex="0">
        <div class="piccolo">${ultimo.tipoDoc === "busta" ? "💼 Busta paga" : "🏛️ Pensione"} di ${esc(ultimo.periodo)}</div>
        <div class="cifra">${soldi(ultimo.netto)}</div>
        <div class="piccolo">netto ricevuto${mostraImporti() ? "" : " · tocca 👁️ in alto per vederlo"}</div>
        ${diff != null ? `<div class="diff">${diff === 0 ? "= uguale a " : diff > 0 ? "▲ " + (mostraImporti() ? esc(Motore.euro(diff)) + " " : "") + "in più di " : "▼ " + (mostraImporti() ? esc(Motore.euro(-diff)) + " " : "") + "in meno di "}${esc(Motore.nomeMese(prec.mese))}</div>` : ""}
        <div class="vai">Vedi la spiegazione ›</div></div>
        <div class="azioni-netto"><button class="primario" id="vedi-spiegazione">Vedi la spiegazione</button></div>`;
      legaOcchi(card);
      $("apri-ultimo").onclick = () => mostraRisultato(ultimo, { salvare: false });
      $("vedi-spiegazione").onclick = () => mostraRisultato(ultimo, { salvare: false });
    } else if (Arch.esiste() && !Arch.aperto()) {
      card.innerHTML = `<div class="scheda vuoto"><div class="grande-ico">🔒</div>
        <h2 style="margin:6px 0">I tuoi documenti sono protetti</h2>
        <p class="nota" style="margin:0 0 14px">Inserisci il PIN per vederli.</p>
        <button class="primario" id="card-sblocca">Sblocca</button></div>`;
      $("card-sblocca").onclick = () => chiediPin("apri", mostraHome, mostraHome);
    } else {
      card.innerHTML = `<div class="scheda vuoto"><div class="grande-ico">📄</div>
        <h2 style="margin:6px 0">${{ lavoratore: "Capire la busta paga", pensionato: "Capire la pensione" }[tipoUtente()] || "Capire la busta paga e la pensione"}</h2>
        <p style="margin:0 0 16px">Apri il PDF o fotografa il foglio: te lo spiego voce per voce, in parole semplici.</p>
        <button class="primario" id="card-aggiungi"><span class="icona">＋</span> Aggiungi il primo documento</button>
        <button class="secondario" id="card-esempio" style="margin-bottom:0"><span class="icona">👀</span> Prova con un esempio</button>
        <button class="leggero" id="card-privacy" style="margin:10px 0 0">🔒 I tuoi documenti restano sul telefono: scopri come</button></div>`;
      $("card-privacy").onclick = mostraPrivacy;
      $("card-aggiungi").onclick = apriAggiungi;
      $("card-esempio").onclick = mostraEsempio;
    }

    // Cosa vuoi controllare? (solo finché non si sa)
    const tipo = tipoUtente();
    $("scelta-tipo").innerHTML = tipo ? "" : `<div class="scheda scelta-tipo"><h2 style="margin:0 0 6px">Cosa vuoi controllare?</h2>
      <p class="nota" style="text-align:left;margin:0 0 12px">Così ti mostro solo i servizi che ti servono. Puoi cambiarlo quando vuoi in «Altro».</p>
      <button class="opzione" data-t="lavoratore"><span class="ico">💼</span><span><b>La mia busta paga</b><br><span class="nota">Lavoro come dipendente</span></span></button>
      <button class="opzione" data-t="pensionato"><span class="ico">🏛️</span><span><b>La mia pensione</b><br><span class="nota">Ricevo la pensione INPS</span></span></button>
      <button class="opzione" data-t="entrambi" style="margin-bottom:0"><span class="ico">👨‍👩‍👧</span><span><b>Entrambe</b><br><span class="nota">Per esempio aiuto anche un genitore</span></span></button></div>`;
    for (const b of $("scelta-tipo").querySelectorAll("[data-t]")) b.onclick = () => { scegliTipo(b.dataset.t); mostraHome(); };
    // Dopo la scelta: proposta della modalità facile (una volta sola)
    $("proposta-facile").innerHTML = tipo && !Pref.leggi("facile", "") ? `<div class="scheda scelta-tipo"><h2 style="margin:0 0 6px">Vuoi l'app più facile?</h2>
      <p class="nota" style="text-align:left;margin:0 0 12px">Scritte più grandi, meno pulsanti, e quando apri un documento te lo leggo io ad alta voce. Puoi cambiarlo quando vuoi in «Altro».</p>
      <button class="opzione" id="facile-si"><span class="ico">🌟</span><span><b>Sì, più facile</b></span></button>
      <button class="opzione" id="facile-no" style="margin-bottom:0"><span class="ico">🧰</span><span><b>No, la voglio completa</b></span></button></div>` : "";
    if ($("facile-si")) { $("facile-si").onclick = () => { scegliFacile(true); mostraHome(); }; $("facile-no").onclick = () => { scegliFacile(false); mostraHome(); }; }

    // Servizi divisi per chi lavora e per chi è in pensione
    const aperto = Arch.aperto();
    const ultimoTipo = t => docs.find(d => d.tipoDoc === t);
    const daCaricare = (ico, titolo, sotto) => ({ ico, val: aperto || !Arch.esiste() ? titolo : "Apri i documenti salvati", lbl: aperto || !Arch.esiste() ? sotto : "Serve il PIN", vuoto: true,
      vai: () => aperto || !Arch.esiste() ? apriAggiungi() : chiediPin("apri", mostraHome, mostraHome) });
    const gruppi = [], strumenti = [];
    if (perLavoro(tipo)) {
      const r = [], buste = docs.filter(d => d.tipoDoc === "busta");
      const conFerie = buste.find(d => d.extra && d.extra.ferie);
      if (conFerie) {
        const F = conFerie.extra.ferie;
        const tot = ["ferie", "rol", "exfest"].filter(k => F[k]).reduce((t, k) => t + (residuo(F[k]) || 0), 0);
        r.push({ k: "ferie", ico: "🏖️", val: fmt(tot) + " ore", lbl: "Ferie e permessi (≈ " + giorniDa(tot) + " gg)", vai: () => mostraRisultato(conFerie, { salvare: false }) });
      }
      const anniB = Motore.riepilogoAnni(buste.filter(d => buste[0] && d.anno === buste[0].anno));
      if (anniB.length && anniB[0].tfr) r.push({ k: "tfr", ico: "💼", html: soldi(anniB[0].tfr, true), lbl: "TFR messo da parte nel " + anniB[0].anno, vai: () => mostraDocumenti() });

      const ultima = buste[0], m = ultima ? Motore.confrontaMinimi(ultima) : null;
      if (m && (m.stato === "ok" || m.stato === "sotto")) r.push({ k: "paga", ico: m.stato === "ok" ? "✅" : "⚠️", val: m.stato === "ok" ? "In regola" : "Da controllare", lbl: "Ti pagano il giusto?", vai: () => mostraRisultato(ultima, { salvare: false }) });
      else if (ultima) r.push({ k: "paga", ico: "⚖️", val: "Paga e contratto", lbl: "Ti pagano il giusto?", vai: () => mostraRisultato(ultima, { salvare: false }) });
      // nessuna busta: una sola riga chiara al posto di tante «Carica un documento»
      if (!buste.length && docs.length) r.unshift(daCaricare("💼", "Carica la tua busta paga", "Vedrai ferie, TFR e se ti pagano il giusto"));      strumenti.push({ k: "simula", ico: "🧮", val: "Cosa succede se…", lbl: "Straordinari, aumenti, part-time", vai: () => mostraSimulatore(null) });
      strumenti.push({ k: "cu", ico: "📑", val: "Controlla la CU", lbl: "La Certificazione Unica", vai: () => $("file-cu").click() });
      if (anniB.length) r.splice(2, 0, { k: "netto-anno", ico: "📊", html: soldi(anniB[0].netto, true), lbl: "Stipendio netto " + anniB[0].anno, vai: () => mostraDocumenti() });
      gruppi.push({ titolo: "💼 Il tuo lavoro", r });
    }
    if (perPensione(tipo)) {
      const r = [], pens = docs.filter(d => d.tipoDoc === "pensione");
      const oggi0 = new Date(); oggi0.setHours(0, 0, 0, 0);
      const poste = Pref.leggi("pagamento", "banca") === "poste";
      let dp = Motore.dataPagamentoPensione(oggi0.getFullYear(), oggi0.getMonth() + 1, poste);
      if (dp < oggi0) dp = Motore.dataPagamentoPensione(oggi0.getMonth() === 11 ? oggi0.getFullYear() + 1 : oggi0.getFullYear(), oggi0.getMonth() === 11 ? 1 : oggi0.getMonth() + 2, poste);
      r.push({ k: "data-pensione", ico: "📅", val: dp.getDate() + " " + Motore.nomeMese(dp.getMonth() + 1), lbl: "Prossima pensione (" + (poste ? "Poste" : "banca") + ")",
        vai: () => { if (Android) Android.aggiungiAlCalendario("Arriva la pensione", "Controlla l'accredito con l'app Cedolino Chiaro.", iso(dp)); else avviso("Sul telefono si apre il calendario"); } });
      const per = K && K.regole && K.regole.perequazione ? K.regole.perequazione[K.regole.perequazione.length - 1] : null;
      if (per) r.push({ k: "aumento", ico: "📈", val: "+" + per.percento + "%", lbl: "Aumento dal " + per.dal, vai: () => mostraNovita() });
      const ultimaP = pens[0];
      if (ultimaP) r.push({ k: "ultima-pensione", ico: "🧾", html: soldi(ultimaP.netto, true), lbl: "Ultima pensione (" + Motore.nomeMese(ultimaP.mese) + ")", vai: () => mostraRisultato(ultimaP, { salvare: false }) });
      else if (docs.length) r.push(daCaricare("🏛️", "Carica il cedolino della pensione", "Vedrai cosa cambia ogni mese"));
      const anniP = Motore.riepilogoAnni(pens.filter(d => pens[0] && d.anno === pens[0].anno));
      if (anniP.length) r.push({ k: "pensione-anno", ico: "📊", html: soldi(anniP[0].netto, true), lbl: "Pensione netta " + anniP[0].anno, vai: () => mostraDocumenti() });
      strumenti.push({ k: "regole", ico: "📚", val: "Le regole della pensione", lbl: "Tasse, aumenti, quattordicesima", vai: () => mostraRegole() });
      gruppi.push({ titolo: "🏛️ La tua pensione", r });
    }
    const tutti = [];
    if (strumenti.length) gruppi.push({ titolo: "🧰 Strumenti", r: strumenti });
    // I tuoi preferiti: fino a 3 servizi scelti da te, in cima e tolti dai gruppi sotto
    const tuttiK = [].concat(...gruppi.map(g => g.r)).filter(x => x.k);
    let pref = null; try { pref = JSON.parse(Pref.leggi("preferiti", "null")); } catch (e) { }
    if (!Array.isArray(pref)) pref = tuttiK.slice(0, 3).map(x => x.k);
    const preferiti = pref.map(k => tuttiK.find(x => x.k === k)).filter(Boolean).slice(0, 3);
    if (preferiti.length && docs.length) {
      for (const g of gruppi) g.r = g.r.filter(x => preferiti.indexOf(x) < 0);
      gruppi.unshift({ titolo: "⭐ I tuoi preferiti", r: preferiti, modifica: true });
    }
    for (let i = gruppi.length - 1; i >= 0; i--) if (!gruppi[i].r.length) gruppi.splice(i, 1);
    serviziPerPreferiti = tuttiK;
    $("servizi").innerHTML = gruppi.map(g => `<div class="gruppo-servizi"><h2>${g.titolo}${g.modifica ? '<button class="link-modifica" id="modifica-preferiti">Modifica</button>' : ""}</h2><div class="lista">${g.r.map(x => {
      tutti.push(x);
      // un valore (ore, euro) va a destra; un nome di servizio diventa il titolo della riga
      const eValore = x.html != null || /\d/.test(x.val || "");
      const titolo = eValore ? esc(x.lbl) : esc(x.val), sotto = eValore ? "" : esc(x.lbl);
      return `<button class="riga ${x.vuoto ? "da-fare" : ""}" data-r="${tutti.length - 1}"><span class="tondo">${x.ico}</span>
        <span class="testi"><span class="t1">${titolo}</span>${sotto ? `<span class="t2">${sotto}</span>` : ""}</span>
        ${eValore ? `<span class="valore">${x.html != null ? x.html : esc(x.val)}</span>` : ""}<span class="freccia">›</span></button>`;
    }).join("")}</div></div>`).join("");
    if ($("modifica-preferiti")) $("modifica-preferiti").onclick = () => sceltaPreferiti();
    for (const b of $("servizi").querySelectorAll("[data-r]")) b.onclick = () => tutti[+b.dataset.r].vai();

    disegnaPromemoria();

    // Vecchi cedolini non protetti
    const vecchi = vecchiNonProtetti(), box = $("proteggi-vecchi");
    if (vecchi && Object.keys(vecchi).length) {
      box.className = "scheda proposta";
      box.innerHTML = `<p><b>Proteggi i tuoi cedolini.</b> Hai ${Object.keys(vecchi).length} cedolini salvati senza protezione.
        Scegli un PIN: verranno cifrati e potrai aprirli solo tu.</p>
        <button class="primario" id="proteggi-ora">🔒 Proteggi con un PIN</button>`;
      $("proteggi-ora").onclick = () => proteggiVecchi(vecchi);
    } else box.className = "nascosto";
  }

  // ---------- Per chi lavora in Italia da un altro paese ----------
  const datiStranieri = () => ((Motore.conoscenze() || {}).regole || {}).stranieri || {};
  const eur = n => Motore.euro(Math.round(n * 100));
  function pagina(titolo, html, indietro) {
    $("pagina-titolo").textContent = titolo;
    $("pagina-corpo").innerHTML = html;
    $("pagina-indietro").onclick = indietro || tornaAllaScheda;
    mostra("pagina");
    window.scrollTo(0, 0);
  }
  const rigaInfo = (ico, t1, t2, tinta) => `<div class="riga"><span class="tondo ${tinta || ""}">${ico}</span><span class="testi"><span class="t1">${t1}</span>${t2 ? `<span class="t2">${t2}</span>` : ""}</span></div>`;
  function pronuncia(testo) {
    if (Android && Android.pronuncia) Android.pronuncia(testo);
    else if (window.speechSynthesis) {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(testo); u.lang = "it-IT"; u.rate = 0.85; speechSynthesis.speak(u);
    }
  }

  function mostraStranieri() {
    const voci = [
      ["📖", "Le parole della busta paga", "In italiano, con la traduzione e la pronuncia", "str-parole"],
      ["✉️", "Chiedi spiegazioni", "Un messaggio in italiano corretto per il datore di lavoro", "str-chiedi"],
      ["🧹", "Colf, badanti e baby-sitter", "Quanto ti spetta come minimo", "str-domestico"],
      ["🕒", "Cartellino e timbrature", "Non ti convince la busta? Calcolo e confronto io", "str-ore"],
      ["🪪", "Reddito per il permesso di soggiorno", "Rinnovo e ricongiungimento familiare", "str-permesso"],
      ["👨‍👩‍👧", "Figli e familiari", "Assegno unico e familiari a carico", "str-familiari"],
      ["✈️", "Se torni nel tuo paese", "Cosa succede ai contributi versati in Italia", "str-ritorno"],
      ["🤝", "Dove chiedere aiuto gratis", "Patronati, sindacati, CAF, ispettorato", "str-aiuto"]];
    pagina("Lavori in Italia da un altro paese?", `
      <p class="nota" style="text-align:left">Strumenti per capire i tuoi diritti nel lavoro in Italia. Sono indicazioni generali: per il tuo caso chiedi sempre a un patronato o a un sindacato, è gratis.</p>
      <div class="lista">${voci.map(([i, t1, t2, id]) => `<button class="riga" id="${id}"><span class="tondo t-acqua">${i}</span><span class="testi"><span class="t1">${t1}</span><span class="t2">${t2}</span></span><span class="freccia">›</span></button>`).join("")}</div>`);
    $("str-parole").onclick = mostraParole;
    $("str-chiedi").onclick = () => mostraChiediSpiegazioni();
    $("str-domestico").onclick = mostraDomestico;
    $("str-ore").onclick = () => { meseDiario = null; mostraDiario(); };
    $("str-permesso").onclick = mostraPermesso;
    $("str-familiari").onclick = mostraFamiliari;
    $("str-ritorno").onclick = mostraRitorno;
    $("str-aiuto").onclick = mostraAiuto;
  }

  // Glossario: termine italiano (sempre visibile) + traduzione + spiegazione semplice
  const PAROLE = [
    ["Busta paga", "Il foglio che ricevi ogni mese con lo stipendio e tutte le voci."],
    ["Datore di lavoro", "La persona o l'azienda che ti fa lavorare e ti paga."],
    ["Contratto (CCNL)", "Le regole del tuo settore: paga minima, orario, ferie, malattia."],
    ["Livello", "La tua categoria nel contratto: decide la paga minima."],
    ["Lordo", "Lo stipendio prima di tasse e contributi."],
    ["Netto", "Quello che ricevi davvero sul conto."],
    ["Competenze", "Tutte le somme che ti spettano (paga, straordinari, indennità)."],
    ["Trattenute", "Le somme tolte dallo stipendio (contributi, tasse, anticipi)."],
    ["Paga base", "La paga minima del tuo livello, senza aggiunte."],
    ["Contributi INPS", "Soldi per la tua futura pensione, la malattia e la disoccupazione."],
    ["IRPEF", "La tassa sul reddito, che va allo Stato."],
    ["Addizionale regionale", "Una piccola tassa in più per la tua regione."],
    ["Addizionale comunale", "Una piccola tassa in più per il tuo comune."],
    ["Detrazioni", "Sconti sulle tasse, per esempio per il lavoro o per i familiari a carico."],
    ["Conguaglio", "Il ricalcolo di fine anno o di fine lavoro: puoi ricevere o pagare una differenza."],
    ["Straordinario", "Ore lavorate oltre l'orario normale, pagate di più."],
    ["Ferie", "Giorni di riposo pagati. Si maturano ogni mese."],
    ["Permessi (ROL)", "Ore di riposo pagate in più rispetto alle ferie."],
    ["Malattia", "Giorni in cui sei malato: servono il certificato del medico e la comunicazione al datore di lavoro."],
    ["Tredicesima", "Uno stipendio in più a dicembre."],
    ["Quattordicesima", "Uno stipendio in più d'estate, solo in alcuni contratti."],
    ["TFR (liquidazione)", "Soldi messi da parte ogni anno, che ricevi quando finisce il lavoro."],
    ["Ratei", "Le parti di ferie, tredicesima o TFR che maturi ogni mese."],
    ["Imponibile", "La parte dello stipendio su cui si calcolano tasse o contributi."],
    ["Assegno unico", "Soldi dall'INPS ogni mese per i figli a carico."],
    ["CU (Certificazione Unica)", "Il foglio annuale con tutto il reddito e le tasse dell'anno."],
    ["730", "La dichiarazione dei redditi: si fa al CAF e può darti un rimborso."],
    ["Dimissioni", "Quando sei tu a lasciare il lavoro: si fanno online, con un preavviso."],
    ["Licenziamento", "Quando è il datore di lavoro a chiudere il rapporto: deve essere scritto."],
    ["NASpI", "L'indennità di disoccupazione, se perdi il lavoro senza averlo lasciato tu."],
    ["Patronato", "Ufficio gratuito che ti aiuta con INPS, pensione, assegni, contributi."],
    ["CAF", "Ufficio che ti aiuta con tasse, 730 e ISEE."]];
  function mostraParole() {
    pagina("Le parole della busta paga", `
      <p class="nota" style="text-align:left">Le parole restano in italiano: sono quelle che senti dal datore di lavoro e negli uffici. Tocca 🔊 per sentire la pronuncia.</p>
      <div class="lista">${PAROLE.map(([p, s], i) => `<div class="riga"><button class="tondo-btn parola-btn" data-p="${i}" aria-label="Pronuncia">🔊</button>
        <span class="testi"><span class="t1 bilingue">${esc(p)}</span><span class="t2">${esc(s)}</span></span></div>`).join("")}</div>`, mostraStranieri);
    $("pagina-corpo").querySelectorAll("[data-p]").forEach(b => b.onclick = () => pronuncia(PAROLE[+b.dataset.p][0].replace(/\(.*\)/, "")));
  }

  // Messaggio in italiano per chiedere spiegazioni su una voce
  function ultimaBusta() {
    if (attuale && attuale.tipoDoc === "busta") return attuale;
    try { return Arch.aperto() ? Arch.documenti().filter(d => d.tipoDoc === "busta").sort((a, b) => (b.anno - a.anno) || (b.mese - a.mese))[0] : null; } catch (e) { return null; }
  }
  const MOTIVI = [
    ["capire", "Non capisco cos'è", "Non mi è chiaro cosa sia la voce «*»"],
    ["cambiata", "È cambiata rispetto al mese prima", "La voce «*» è cambiata rispetto al mese precedente"],
    ["sbagliata", "Mi sembra sbagliata", "Mi sembra che la voce «*» non sia corretta"],
    ["manca", "Manca qualcosa (ore, ferie, straordinari)", "Mi sembra che manchi qualcosa nella voce «*»"]];
  function mostraChiediSpiegazioni() {
    const c = ultimaBusta();
    const voci = c ? c.voci.filter(v => v.importo && !/^Totale|^Netto/.test(v.cat || "")).map(v => [v.descrizione || v.nome || v.cat, Motore.euro(v.importo)]) : [];
    pagina("Chiedi spiegazioni", `
      <p class="nota" style="text-align:left">Scegli cosa vuoi chiedere: preparo un messaggio in italiano corretto da mandare o da far leggere.</p>
      <div class="lista"><div class="dentro">
        <div class="nota" style="text-align:left;margin:0 0 6px">La voce della busta</div>
        ${voci.length ? `<select id="ch-voce" class="campo no-trad">${voci.map(([n, e], i) => `<option value="${i}">${esc(n)} · ${esc(e)}</option>`).join("")}</select>`
          : `<input id="ch-voce-testo" class="campo" type="text" placeholder="Scrivi il nome della voce, come è scritto sulla busta">`}
        <div class="nota" style="text-align:left;margin:12px 0 6px">Cosa vuoi chiedere</div>
        <div class="chip-gruppo" id="ch-motivo">${MOTIVI.map(([k, t], i) => `<button class="chip ${i ? "" : "scelto"}" data-v="${k}">${t}</button>`).join("")}</div>
        <div class="nota" style="text-align:left;margin:12px 0 6px">A chi</div>
        <div class="chip-gruppo" id="ch-chi">${["Datore di lavoro", "Ufficio del personale", "Consulente del lavoro"].map((t, i) => `<button class="chip ${i ? "" : "scelto"}" data-v="${i}">${t}</button>`).join("")}</div>
      </div></div>
      <div class="sezione-titolo">Il messaggio in italiano</div>
      <div class="scheda no-trad" id="ch-testo" style="white-space:pre-wrap;user-select:text"></div>
      <div id="ch-trad-blocco"><div class="sezione-titolo">Cosa vuol dire</div><div class="scheda" id="ch-trad" style="white-space:pre-wrap"></div></div>
      <button class="primario" id="ch-condividi">📤 Manda il messaggio</button>
      <button class="secondario" id="ch-copia">📋 Copia il testo</button>`, mostraStranieri);
    const scelto = g => ($(g).querySelector(".scelto") || $(g).firstElementChild).dataset.v;
    const SALUTI = ["Gentile datore di lavoro,", "Gentile ufficio del personale,", "Gentile consulente,"];
    let testo = "";
    const aggiorna = () => {
      const nome = voci.length ? voci[+$("ch-voce").value][0] : ($("ch-voce-testo").value.trim() || "…");
      const importo = voci.length ? voci[+$("ch-voce").value][1] : "";
      const m = MOTIVI.find(x => x[0] === scelto("ch-motivo"));
      const righe = [SALUTI[+scelto("ch-chi")],
        c ? "vorrei un chiarimento sulla busta paga di " + c.periodo + "." : "vorrei un chiarimento sulla mia busta paga.",
        m[2].replace("*", nome) + (importo ? " (" + importo + ")." : "."),
        "Potete spiegarmi come è stata calcolata?",
        "Grazie e cordiali saluti."];
      testo = righe.join("\n");
      $("ch-testo").textContent = testo;
      $("ch-trad-blocco").classList.toggle("nascosto", window.LINGUA === "it");
      $("ch-trad").textContent = window.traduciFrasi(testo);
    };
    $("pagina-corpo").querySelectorAll(".chip").forEach(b => b.onclick = () => {
      b.parentNode.querySelectorAll(".chip").forEach(x => x.classList.toggle("scelto", x === b)); aggiorna(); });
    if ($("ch-voce")) $("ch-voce").onchange = aggiorna; else $("ch-voce-testo").oninput = aggiorna;
    $("ch-condividi").onclick = () => { if (Android) Android.condividiTesto("Richiesta di chiarimento", testo); else alert(testo); };
    $("ch-copia").onclick = () => {
      try { navigator.clipboard.writeText(testo).then(() => avviso("Testo copiato"), () => avviso("Tieni premuto sul testo per copiarlo")); }
      catch (e) { avviso("Tieni premuto sul testo per copiarlo"); }
    };
    aggiorna();
  }

  // Lavoro domestico: minimi del contratto nazionale
  function mostraDomestico() {
    const D = datiStranieri().domestico;
    if (!D) { alert("Aggiorna le regole per vedere i minimi del lavoro domestico."); return; }
    const L = Object.keys(D.livelli);
    pagina("Colf, badanti e baby-sitter", `
      <div class="lista"><div class="dentro">
        <div class="nota" style="text-align:left;margin:0 0 6px">Vivi in casa con la famiglia?</div>
        <div class="chip-gruppo" id="dom-tipo"><button class="chip scelto" data-v="ore">No, lavoro a ore</button><button class="chip" data-v="convivente">Sì, sono convivente</button></div>
        <div class="nota" style="text-align:left;margin:12px 0 6px">Che lavoro fai (livello)</div>
        <select id="dom-livello" class="campo">${L.map(k => `<option value="${k}" ${k === "CS" ? "selected" : ""}>${k} · ${esc(D.livelli[k].ruolo)}</option>`).join("")}</select>
        <div id="dom-ore-blocco"><div class="nota" style="text-align:left;margin:12px 0 6px">Ore alla settimana</div>
          <input id="dom-ore" class="campo" type="number" inputmode="decimal" value="25" min="1" max="60"></div>
        <div class="nota" style="text-align:left;margin:12px 0 6px">Quanto ti pagano (lordo: <span id="dom-unita">all'ora</span>)</div>
        <input id="dom-paga" class="campo" type="number" inputmode="decimal" step="0.01" placeholder="Facoltativo">
      </div></div>
      <div id="dom-esito"></div>
      <div class="sezione-titolo">Diritti di base</div>
      <div class="lista">
        ${rigaInfo("🏖️", "26 giorni di ferie all'anno", "Pagati, anche se lavori a ore.")}
        ${rigaInfo("🎁", "Tredicesima", "A dicembre ricevi una mensilità in più (in proporzione ai mesi lavorati).")}
        ${rigaInfo("💼", "TFR", "Alla fine del lavoro ti spetta la liquidazione: circa una mensilità per ogni anno.")}
        ${rigaInfo("🧾", "Contributi INPS", "Li paga il datore di lavoro ogni tre mesi: controllali nel tuo estratto conto INPS.")}
        ${rigaInfo("📝", "Contratto scritto", "Hai diritto a una lettera di assunzione con livello, orario e paga.")}
      </div>
      <p class="nota">${esc(D.fonte)}. Sono i minimi: il datore di lavoro può pagare di più, non di meno.</p>`, mostraStranieri);
    const tipo = () => $("dom-tipo").querySelector(".scelto").dataset.v;
    const calcola = () => {
      const k = $("dom-livello").value, lv = D.livelli[k], ore = parseFloat(($("dom-ore").value || "0").replace(",", ".")) || 0;
      const conv = tipo() === "convivente";
      $("dom-ore-blocco").classList.toggle("nascosto", conv);
      $("dom-unita").textContent = conv ? "al mese" : "all'ora";
      const mese = conv ? lv.mese : lv.ora * ore * 52 / 12;
      const paga = parseFloat(($("dom-paga").value || "").replace(",", "."));
      let confronto = "";
      if (paga > 0) {
        const minimo = conv ? lv.mese : lv.ora;
        confronto = paga + 0.005 >= minimo
          ? `<div class="banner t-verde"><span class="tondo">✅</span><div><div class="t1">La tua paga rispetta il minimo</div><div class="t2">Ti pagano ${eur(paga)}, il minimo è ${eur(minimo)}.</div></div></div>`
          : `<div class="banner t-giallo"><span class="tondo">⚠️</span><div><div class="t1">La tua paga è sotto il minimo</div><div class="t2">Ti pagano ${eur(paga)}, il minimo è ${eur(minimo)}: ti mancano circa ${eur((minimo - paga) * (conv ? 1 : ore * 52 / 12))} al mese. Chiedi a un sindacato o a un patronato.</div></div></div>`;
      }
      $("dom-esito").innerHTML = `<div class="scheda" style="text-align:center">
        <div class="nota" style="margin:0">Minimo per il livello ${k}</div>
        <div style="font-size:1.8em;font-weight:700;margin:4px 0">${conv ? eur(lv.mese) + " <small>al mese</small>" : eur(lv.ora) + " <small>all'ora</small>"}</div>
        ${conv ? `<div class="nota" style="margin:0">Più vitto e alloggio. Quando sei in ferie ti spettano anche ${eur(D.vitto_alloggio_giorno)} al giorno al posto di vitto e alloggio.</div>`
          : `<div class="nota" style="margin:0">Con ${fmt(ore)} ore a settimana: circa ${eur(mese)} lordi al mese.</div>`}
        <div class="nota" style="margin:6px 0 0">Tredicesima: circa ${eur(mese)} · TFR: circa ${eur(mese * 13 / 13.5)} per ogni anno</div></div>${confronto}`;
    };
    $("dom-tipo").querySelectorAll(".chip").forEach(b => b.onclick = () => { $("dom-tipo").querySelectorAll(".chip").forEach(x => x.classList.toggle("scelto", x === b)); calcola(); });
    ["dom-livello", "dom-ore", "dom-paga"].forEach(id => { $(id).oninput = calcola; $(id).onchange = calcola; });
    calcola();
  }

  // Reddito annuo e soglie per permesso UE di lungo periodo e ricongiungimento familiare
  function mostraPermesso() {
    const S = datiStranieri(), base = S.assegno_sociale_annuo || 7101.12;
    let stima = null, annoStima = null;
    try {
      if (Arch.aperto()) {
        const anni = Motore.riepilogoAnni(Arch.documenti().filter(d => d.tipoDoc === "busta"));
        const pieno = anni.find(a => a.mesi >= 12) || anni[0];
        if (pieno) { annoStima = pieno.anno; stima = pieno.lordo / 100 * (pieno.mesi >= 12 ? 1 : 12 / pieno.mesi); }
      }
    } catch (e) { }
    pagina("Reddito per il permesso", `
      <p class="nota" style="text-align:left">Per alcuni permessi serve un reddito minimo. Il riferimento è l'assegno sociale: ${eur(base)} all'anno nel ${S.anno || 2026}.</p>
      <div class="lista"><div class="dentro">
        <div class="nota" style="text-align:left;margin:0 0 6px">Il tuo reddito lordo dell'anno (€)</div>
        <input id="pe-reddito" class="campo" type="number" inputmode="decimal" value="${stima ? Math.round(stima) : ""}" placeholder="Per esempio dalla CU">
        ${stima ? `<div class="nota" style="text-align:left;margin:6px 0 0">Stimato dalle buste paga del ${annoStima}. Il dato preciso è nella Certificazione Unica.</div>` : ""}
        <div class="nota" style="text-align:left;margin:12px 0 6px">Familiari da far venire in Italia (adulti e figli dai 14 anni)</div>
        <input id="pe-adulti" class="campo" type="number" inputmode="numeric" value="0" min="0" max="10">
        <div class="nota" style="text-align:left;margin:12px 0 6px">Figli sotto i 14 anni da far venire</div>
        <input id="pe-figli" class="campo" type="number" inputmode="numeric" value="0" min="0" max="10">
      </div></div>
      <div id="pe-esito"></div>
      <p class="nota">Conta il reddito di tutta la famiglia che vive con te. Le regole possono cambiare: prima di fare domanda verifica con lo Sportello Unico per l'Immigrazione o con un patronato.</p>`, mostraStranieri);
    const calcola = () => {
      const r = parseFloat(($("pe-reddito").value || "0").replace(",", ".")) || 0;
      const adulti = parseInt($("pe-adulti").value, 10) || 0, figli = parseInt($("pe-figli").value, 10) || 0;
      const soglia = figli >= 2 ? base * 2 + adulti * base / 2 : base + (adulti + figli) * base / 2;
      const riga = (ok, t1, t2) => `<div class="banner ${ok ? "t-verde" : "t-giallo"}"><span class="tondo">${ok ? "✅" : "⚠️"}</span><div><div class="t1">${t1}</div><div class="t2">${t2}</div></div></div>`;
      let h = riga(r >= base, "Permesso UE di lungo periodo", "Serve almeno " + eur(base) + " all'anno.");
      if (adulti + figli > 0) h += riga(r >= soglia, "Ricongiungimento familiare", "Per " + (adulti + figli) + " familiari serve almeno " + eur(soglia) + " all'anno." + (r < soglia ? " Ti mancano circa " + eur(soglia - r) + "." : ""));
      $("pe-esito").innerHTML = h;
    };
    ["pe-reddito", "pe-adulti", "pe-figli"].forEach(id => $(id).oninput = calcola);
    calcola();
  }

  function mostraFamiliari() {
    pagina("Figli e familiari", `
      <div class="sezione-titolo">Assegno unico per i figli</div>
      <div class="lista">
        ${rigaInfo("👶", "Cos'è", "Soldi dall'INPS ogni mese per ogni figlio a carico fino a 21 anni. L'importo dipende dall'ISEE.", "t-verde")}
        ${rigaInfo("🪪", "Chi può chiederlo", "Chi vive in Italia con i figli. Se vieni da un paese fuori dall'Unione Europea servono di solito il permesso UE di lungo periodo, il permesso unico di lavoro per più di 6 mesi, la protezione internazionale o il permesso per attesa occupazione.")}
        ${rigaInfo("🆕", "Novità del 2026", "Non servono più 2 anni di residenza in Italia. Per i figli che vivono in un altro paese dell'Unione Europea si può chiedere; per i figli fuori dall'Unione Europea no.")}
        ${rigaInfo("📝", "Come si chiede", "Online sul sito INPS o, gratis, con un patronato. Prima fai l'ISEE al CAF: senza ISEE ricevi l'importo minimo.")}
      </div>
      <div class="sezione-titolo">Familiari a carico nel tuo paese</div>
      <div class="lista">
        ${rigaInfo("💶", "Sconti sulle tasse", "Per il coniuge, i genitori o i figli dai 21 anni che vivono all'estero e che mantieni tu puoi avere detrazioni in busta paga.")}
        ${rigaInfo("📄", "Servono documenti", "Certificati di famiglia del tuo paese, tradotti in italiano e convalidati dal consolato. Chiedi al CAF quali servono nel tuo caso, poi consegnali al datore di lavoro.")}
      </div>
      <p class="nota">Fonte: INPS, assegno unico e universale (regole 2026). Indicazioni generali: per il tuo caso chiedi a un patronato.</p>`, mostraStranieri);
  }

  function mostraRitorno() {
    pagina("Se torni nel tuo paese", `
      <div class="banner t-verde"><span class="tondo">✅</span><div><div class="t1">I contributi non si perdono</div><div class="t2">Quelli versati in Italia restano tuoi anche se torni a vivere nel tuo paese.</div></div></div>
      <div class="lista">
        ${rigaInfo("🇪🇺", "Paesi dell'Unione Europea", "Gli anni di lavoro nei vari paesi si sommano. Ogni paese ti paga la sua parte di pensione.")}
        ${rigaInfo("🤝", "Paesi con un accordo con l'Italia", "Spesso gli anni si possono sommare, secondo l'accordo. Un patronato ti dice se il tuo paese ne ha uno.")}
        ${rigaInfo("🌍", "Paesi senza accordo", "Se hai iniziato a lavorare in Italia dal 1996, puoi avere la pensione di vecchiaia a 67 anni anche con meno di 20 anni di contributi. Se hai iniziato prima, ne servono 20. Non vale per i contratti stagionali.")}
        ${rigaInfo("📮", "Come si chiede", "Online con le credenziali INPS, al consolato italiano del tuo paese, oppure con un patronato.")}
      </div>
      <div class="sezione-titolo">Prima di partire</div>
      <div class="lista">
        ${rigaInfo("📂", "Conserva i documenti", "Buste paga, Certificazioni Uniche, contratto: salvali qui e fai un backup.")}
        ${rigaInfo("📊", "Scarica l'estratto conto INPS", "È l'elenco dei tuoi contributi. Controlla che non manchino periodi.")}
        ${rigaInfo("💼", "Chiedi il TFR", "Quando finisce il lavoro ti spetta la liquidazione.")}
      </div>
      <p class="nota">Fonte: INPS, trattamenti pensionistici ai lavoratori stranieri rimpatriati.</p>`, mostraStranieri);
  }

  function mostraAiuto() {
    pagina("Dove chiedere aiuto gratis", `
      <div class="lista">
        ${rigaInfo("🏢", "Patronati", "Gratis: pensione, contributi, assegno unico, disoccupazione, infortuni. Per esempio INCA CGIL, INAS CISL, ITAL UIL, ACLI.", "t-verde")}
        ${rigaInfo("✊", "Sindacati", "Per la paga, il contratto, le ore non pagate e i licenziamenti. Molti hanno sportelli per lavoratori stranieri.")}
        ${rigaInfo("🧾", "CAF", "Per il 730, l'ISEE e le detrazioni per i familiari.")}
        ${rigaInfo("⚖️", "Ispettorato del lavoro", "Se lavori in nero, se non ti pagano o se ti pagano meno del contratto, puoi chiedere un controllo.")}
        ${rigaInfo("📞", "INPS", "Contact center 803 164 da telefono fisso, gratis; 06 164 164 da cellulare.")}
        ${rigaInfo("🆘", "Numero verde antitratta 800 290 290", "Gratis, giorno e notte, in molte lingue: se qualcuno ti obbliga a lavorare, ti toglie i documenti o i soldi.", "t-rosso")}
      </div>
      <p class="nota">Porta con te le buste paga e il contratto: puoi mostrarli direttamente da questa app.</p>`, mostraStranieri);
  }

  // ---------- Correzione a mano delle voci lette ----------
  const leggiImporto = t => {
    t = String(t || "").replace(/[€\s]/g, "");
    if (!t) return null;
    if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, "").replace(",", ".");
    else t = t.replace(/,/g, "");
    const n = parseFloat(t);
    return isFinite(n) ? Math.round(Math.abs(n) * 100) : null;
  };
  function correggiVoce(c, i) {
    const nuova = i < 0, v = nuova ? { descrizione: "", importo: 0, tipo: "Trattenuta", cat: "NonRiconosciuta" } : c.voci[i];
    const tipi = [["Competenza", "A mio favore (+)"], ["Trattenuta", "Tolta (−)"], ["Informativa", "Solo informativa"]];
    const eTotale = v.tipo === "Totale" || v.cat === "Netto";
    const nome = v.descrizione || v.nome || (Motore.regolaPer ? "" : "");
    $("pagina-titolo").textContent = nuova ? "Aggiungi una voce" : "Correggi la voce";
    $("pagina-corpo").innerHTML = `
      <p class="nota" style="text-align:left">${nuova ? "Scrivi la voce come è stampata sul foglio." : "Se ho letto male, scrivi qui i dati giusti: li vedi sul foglio."} Il documento originale non cambia: correggo solo i dati salvati nell'app.</p>
      <div class="lista"><div class="dentro">
        <div class="nota" style="text-align:left;margin:0 0 6px">Nome della voce</div>
        <input id="cv-nome" class="campo" type="text" value="${esc(nome)}" placeholder="Per esempio: Straordinario diurno">
        <div class="nota" style="text-align:left;margin:12px 0 6px">Importo (€)</div>
        <input id="cv-importo" class="campo" type="text" inputmode="decimal" value="${v.importo != null ? esc(Motore.euro(v.importo).replace(/[€\s]/g, "")) : ""}" placeholder="0,00">
        ${eTotale ? "" : `<div class="nota" style="text-align:left;margin:12px 0 6px">Che tipo di voce è</div>
          <div class="chip-gruppo" id="cv-tipo">${tipi.map(([k, t]) => `<button class="chip ${k === v.tipo ? "scelto" : ""}" data-v="${k}">${t}</button>`).join("")}</div>`}
      </div></div>
      <button class="primario" id="cv-salva">💾 Salva la correzione</button>
      ${nuova || eTotale ? "" : `<button class="leggero pericolo" id="cv-elimina">🗑️ Questa voce non c'è: toglila</button>`}
      <button class="secondario" id="cv-annulla">Annulla</button>`;
    if ($("cv-tipo")) $("cv-tipo").querySelectorAll(".chip").forEach(b => b.onclick = () =>
      $("cv-tipo").querySelectorAll(".chip").forEach(x => x.classList.toggle("scelto", x === b)));
    const torna = () => mostraRisultato(c, { salvare: false });
    const applica = voci => {
      const nuovoC = Motore.creaCedolino({ mese: c.mese, anno: c.anno, voci, tipoDoc: c.tipoDoc, avvisi: c.avvisi,
        extra: Object.assign({}, c.extra, { corretto: true }), daFoto: c.daFoto });
      nuovoC.id = c.id;
      if (c.id && Arch.aperto() && Arch.dati.cedolini[c.id]) {
        Arch.registra(nuovoC, c.id);
        if (!Arch.scrivi()) { alert("Non sono riuscito a salvare la modifica."); return; }
        avviso("Correzione salvata");
        mostraRisultato(nuovoC, { salvare: false });
      } else mostraRisultato(nuovoC, { salvare: true });
    };
    $("cv-salva").onclick = () => {
      const imp = leggiImporto($("cv-importo").value), n = $("cv-nome").value.trim();
      if (imp == null) { alert("Scrivi un importo valido, per esempio 125,50."); return; }
      if (nuova && !n) { alert("Scrivi il nome della voce."); return; }
      const tipo = $("cv-tipo") ? $("cv-tipo").querySelector(".scelto").dataset.v : v.tipo;
      const voci = c.voci.slice();
      const aggiornata = Object.assign({}, v, { importo: imp, tipo, corretta: true });
      if (n && n !== nome) { aggiornata.descrizione = n; if (aggiornata.nome) aggiornata.nome = n; }
      if (nuova) voci.push(aggiornata); else voci[i] = aggiornata;
      applica(voci);
    };
    if ($("cv-elimina")) $("cv-elimina").onclick = () => {
      if (!confirm("Vuoi togliere questa voce dal documento salvato?")) return;
      applica(c.voci.filter((_, k) => k !== i));
    };
    $("cv-annulla").onclick = torna;
    $("pagina-indietro").onclick = torna;
    mostra("pagina");
    window.scrollTo(0, 0);
  }

  // ---------- Lingua dell'app ----------
  function mostraLingue() {
    $("pagina-titolo").textContent = "Lingua";
    const voci = [["auto", "🌐", "Come il telefono", ""]].concat(Object.keys(window.LINGUE).map(k => [k, "", window.LINGUE[k], k]));
    $("pagina-corpo").innerHTML = `<p class="nota" style="text-align:left">Le buste paga e i cedolini restano in italiano: l'app li spiega nella lingua che scegli.</p>
      <div class="lista">${voci.map(([k, ico, nome]) => `<button class="riga" data-l="${k}">
        <span class="tondo ${window.LINGUA_SCELTA === k ? "t-verde" : ""}">${window.LINGUA_SCELTA === k ? "✅" : (ico || k.toUpperCase())}</span>
        <span class="testi"><span class="t1 ${k === "auto" ? "" : "no-trad"}">${nome}</span></span></button>`).join("")}</div>`;
    $("pagina-corpo").querySelectorAll("[data-l]").forEach(b => b.onclick = () => {
      Pref.scrivi("lingua", b.dataset.l);
      location.reload();
    });
    $("pagina-indietro").onclick = tornaAllaScheda;
    mostra("pagina");
  }

  // ---------- La tua privacy ----------
  function mostraPrivacy() {
    $("pagina-titolo").textContent = "La tua privacy";
    const disegna = () => {
      const online = navigator.onLine !== false;
      const s = senzaInternet();
      $("pagina-corpo").innerHTML = `
        <div class="banner ${online ? "t-viola" : "t-verde"}" id="prova-aereo"><span class="tondo">${online ? "✈️" : "✅"}</span><div>
          <div class="t1">${online ? "Fai la prova: metti il telefono in modalità aereo" : "Sei senza internet e l'app funziona lo stesso"}</div>
          <div class="t2">${online ? "Poi torna qui: vedrai che puoi aprire, leggere e salvare i cedolini lo stesso. Vuol dire che non vengono mandati da nessuna parte."
            : "Apri un cedolino, salvalo, chiedi una spiegazione: tutto avviene qui, sul telefono."}</div></div></div>
        <div class="sezione-titolo">Dove stanno i tuoi dati</div>
        <div class="lista">
          <div class="riga"><span class="tondo t-verde">📱</span><span class="testi"><span class="t1">Solo su questo telefono</span><span class="t2">Niente account, niente registrazione, nessun server: l'app non ha un «archivio online».</span></span></div>
          <div class="riga"><span class="tondo t-verde">🔒</span><span class="testi"><span class="t1">Cifrati con il tuo PIN</span><span class="t2">I documenti salvati sono chiusi a chiave (cifratura AES-256). Senza PIN non si leggono, nemmeno copiando i file.</span></span></div>
          <div class="riga"><span class="tondo t-verde">👁️</span><span class="testi"><span class="t1">Importi nascosti</span><span class="t2">Nella pagina iniziale le cifre restano coperte finché non tocchi l'occhio.</span></span></div>
          <div class="riga"><span class="tondo t-giallo">💾</span><span class="testi"><span class="t1">Il backup lo tieni tu</span><span class="t2">Il file di backup è protetto da una password scelta da te e lo salvi dove vuoi.</span></span></div>
        </div>
        <div class="sezione-titolo">Quando usa internet</div>
        <div class="lista">
          <div class="riga"><span class="tondo">📰</span><span class="testi"><span class="t1">Scaricare le regole aggiornate</span><span class="t2">Aliquote, aumenti e novità. Si scarica un file uguale per tutti: non viene inviato nulla di tuo.</span></span></div>
          <div class="riga"><span class="tondo">🤖</span><span class="testi"><span class="t1">Assistente AI, solo se lo scegli tu</span><span class="t2">Prima ti mostra il testo esatto, senza nome e codice fiscale, e chiede il tuo consenso.</span></span></div>
        </div>
        <div class="lista" style="margin-top:12px"><button class="riga" id="priv-offline" aria-pressed="${s}"><span class="tondo ${s ? "t-verde" : ""}">✈️</span>
          <span class="testi"><span class="t1">Non usare mai internet</span><span class="t2">${s ? "Attivo: niente aggiornamenti e niente assistente AI. Tocca per disattivare." : "Disattivo: tocca per attivarlo. Le regole non si aggiorneranno più da sole."}</span></span></button></div>
        <div class="sezione-titolo">Permessi che l'app chiede</div>
        <div class="lista">
          <div class="riga"><span class="tondo">📷</span><span class="testi"><span class="t1">Fotocamera</span><span class="t2">Solo quando fotografi un foglio o leggi un QR. Le foto non vengono salvate.</span></span></div>
          <div class="riga"><span class="tondo">👆</span><span class="testi"><span class="t1">Impronta digitale</span><span class="t2">Se la attivi, per aprire l'archivio al posto del PIN. L'impronta resta al telefono, l'app non la vede.</span></span></div>
          <div class="riga"><span class="tondo">🎤</span><span class="testi"><span class="t1">Dettatura</span><span class="t2">Usa la tastiera vocale del telefono, solo quando tocchi il microfono.</span></span></div>
        </div>
        <p class="nota">Nessuna pubblicità, nessun tracciamento, nessun dato venduto o condiviso.</p>`;
      $("priv-offline").onclick = () => { Pref.scrivi("senzaInternet", s ? "no" : "si"); avviso(s ? "L'app potrà aggiornare le regole" : "L'app non userà più internet"); disegna(); };
    };
    disegna();
    window.onoffline = window.ononline = () => { if (schermata === "pagina" && $("prova-aereo")) disegna(); };
    $("pagina-indietro").onclick = tornaAllaScheda;
    mostra("pagina");
  }

  // ---------- Preferiti dell'Inizio ----------
  let serviziPerPreferiti = [];
  function sceltaPreferiti() {
    let pref = []; try { pref = JSON.parse(Pref.leggi("preferiti", "null")) || []; } catch (e) { }
    if (!Array.isArray(pref) || !pref.length) pref = serviziPerPreferiti.slice(0, 3).map(x => x.k);
    const sel = new Set(pref);
    const testoDi = x => (x.html != null || /\d/.test(x.val || "")) ? x.lbl : x.val;
    $("pagina-titolo").textContent = "I tuoi preferiti";
    const disegna = () => {
      $("pagina-corpo").innerHTML = `<p class="nota" style="text-align:left;margin:4px 4px 12px">Scegli fino a 3 servizi da vedere per primi nella pagina iniziale.</p>
        <div class="lista">${serviziPerPreferiti.map(x => `<button class="riga" data-k="${esc(x.k)}" aria-pressed="${sel.has(x.k)}">
          <span class="tondo">${x.ico}</span><span class="testi"><span class="t1">${esc(testoDi(x))}</span></span><span class="valore">${sel.has(x.k) ? "⭐" : ""}</span></button>`).join("")}</div>
        <p class="nota" id="pref-conta">${sel.size} di 3 scelti</p>
        <button class="primario" id="pref-ok">Fatto</button>`;
      for (const b of $("pagina-corpo").querySelectorAll("[data-k]")) b.onclick = () => {
        const k = b.dataset.k;
        if (sel.has(k)) sel.delete(k); else if (sel.size < 3) sel.add(k); else { avviso("Puoi sceglierne al massimo 3"); return; }
        disegna();
      };
      $("pref-ok").onclick = () => { Pref.scrivi("preferiti", JSON.stringify([...sel])); mostraHome(); };
    };
    disegna();
    $("pagina-indietro").onclick = mostraHome;
    mostra("pagina");
  }

  // ---------- Documenti ----------
  const filtroDoc = { testo: "", tipo: "tutti" };
  let anniAperti = null;
  const anniRiepilogo = new Set();      // anni aperti nell'elenco (null = il più recente)
  const normalizza = t => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  // Testo in cui si cerca: mese, anno, tipo, parole utili (tredicesima, foto…) e le voci presenti
  function testoRicerca(c) {
    if (c._cerca) return c._cerca;
    const parti = [Motore.nomeMese(c.mese), c.anno, c.mese, String(c.mese).padStart(2, "0") + "/" + c.anno,
      c.tipoDoc === "busta" ? "busta paga stipendio lavoro" : "pensione inps cedolino",
      c.mese === 12 ? "tredicesima natale" : "", (c.mese === 6 || c.mese === 7) && c.tipoDoc === "pensione" ? "quattordicesima" : "",
      c.daFoto ? "foto" : "", c.extra && c.extra.contratto && c.extra.contratto.nome || "",
      (c.voci || []).filter(v => v.tipo === "Competenza" || v.tipo === "Trattenuta").map(v => v.nome + " " + (v.descrizione || "")).join(" ")];
    Object.defineProperty(c, "_cerca", { value: " " + normalizza(parti.join(" ")) + " ", enumerable: false });
    return c._cerca;
  }
  function disegnaDocumenti() {
    const docs = Arch.documenti();
    $("blocco-archivio").classList.toggle("nascosto", docs.length === 0);
    // Filtro: testo cercato e tipo di documento
    const tipi = new Set(docs.map(d => d.tipoDoc));
    $("doc-filtro-tipo").classList.toggle("nascosto", tipi.size < 2);
    for (const b of $("doc-filtro-tipo").children) b.classList.toggle("scelto", b.dataset.v === filtroDoc.tipo);
    $("doc-cerca-blocco").classList.toggle("nascosto", docs.length < 4);
    const q = normalizza(filtroDoc.testo);
    const parole = q.split(" ").filter(Boolean);
    const trovati = docs.filter(c => (filtroDoc.tipo === "tutti" || c.tipoDoc === filtroDoc.tipo) &&
      parole.every(w => testoRicerca(c).indexOf(w) >= 0));
    const cerca = parole.length > 0 || filtroDoc.tipo !== "tutti";
    $("doc-risultati").textContent = cerca ? (trovati.length ? (trovati.length === 1 ? "1 documento trovato" : trovati.length + " documenti trovati") : "Nessun documento trovato") : "";
    // Raggruppati per anno: l'anno più recente è aperto, gli altri chiusi (si aprono al tocco).
    // Durante una ricerca tutti gli anni con risultati sono aperti.
    if (anniAperti === null && docs.length) anniAperti = new Set([docs[0].anno]);
    const perAnno = new Map();
    for (const c of trovati) { if (!perAnno.has(c.anno)) perAnno.set(c.anno, []); perAnno.get(c.anno).push(c); }
    $("archivio").innerHTML = "";
    for (const [anno, lista] of perAnno) {
      const aperto = cerca || modoScelta || anniAperti.has(anno);
      const totale = lista.reduce((t, c) => t + c.netto, 0);
      const testa = document.createElement("button");
      testa.className = "anno-testa";
      testa.setAttribute("aria-expanded", aperto);
      testa.innerHTML = `<span class="anno-num">${anno || "Senza data"}</span>
        <span class="anno-info">${lista.length} ${lista.length === 1 ? "documento" : "documenti"} · netto ${soldi(totale, true)}</span><span class="freccia">›</span>`;
      testa.onclick = () => { if (anniAperti.has(anno)) anniAperti.delete(anno); else anniAperti.add(anno); disegnaDocumenti(); };
      $("archivio").appendChild(testa);
      if (!aperto) continue;
      const gruppo = document.createElement("div"); gruppo.className = "lista";
      $("archivio").appendChild(gruppo);
      for (const c of lista) {
      const b = document.createElement("button");
      b.className = "riga archivio-riga";
      const n = /^[a-z]+-\d{6}-(\d+)$/.exec(c.id);
      const extra = n ? " (" + n[1] + "ª busta)" : "";
      b.innerHTML = (modoScelta ? `<span class="spunta">${selezione.has(c.id) ? "☑️" : "⬜"}</span>` : "") +
        `<span class="tondo ${c.tipoDoc === "busta" ? "" : "t-viola"}">${c.tipoDoc === "busta" ? "💼" : "🏛️"}</span>
        <span class="testi"><span class="t1">${esc(maiuscola(Motore.nomeMese(c.mese)))}${esc(extra)}${cerca ? " " + esc(c.anno) : ""}</span><span class="t2">${c.tipoDoc === "busta" ? "Busta paga" : "Pensione"}${c.daFoto ? " · da foto" : ""}</span></span>
        <span class="valore">${soldi(c.netto)}</span><span class="freccia">›</span>`;
      b.onclick = () => {
        if (modoScelta) { if (selezione.has(c.id)) selezione.delete(c.id); else selezione.add(c.id); mostraDocumenti(); }
        else mostraRisultato(c, { salvare: false });
      };
      gruppo.appendChild(b);
      }
    }
    $("archivio").classList.toggle("in-scelta", modoScelta);
    $("condividi-scegli").classList.toggle("nascosto", !docs.length || modoScelta);
    $("barra-scelta").classList.toggle("nascosto", !modoScelta);
    $("condividi-scelti").textContent = "📤 Condividi " + (selezione.size ? "(" + selezione.size + ")" : "");
    $("condividi-scelti").disabled = selezione.size === 0;
    $("sblocca").classList.toggle("nascosto", !(Arch.esiste() && !Arch.aperto()));
    $("blocca").classList.toggle("nascosto", !Arch.aperto());
    $("cancella").classList.toggle("nascosto", !Arch.esiste());

    // Riepilogo dell'anno più recente
    const anni = Motore.riepilogoAnni(docs);
    const vedi = mostraImporti();
    $("doc-segmenti").classList.toggle("nascosto", !anni.length);
    $("riepilogo-anno").innerHTML = anni.length ? '' +
      anni.map((a, i) => {
        const prima = anni[i + 1];
        const diff = prima && prima.mesi >= 12 && a.mesi >= 12 ? a.netto - prima.netto : null;
        const aperto = i === 0 || anniRiepilogo.has(a.anno);
        return `<button class="anno-testa" data-anno-r="${a.anno}" aria-expanded="${aperto}"><span class="anno-num">${a.anno}${i === 0 && a.mesi < 12 ? " finora" : ""}</span>
          <span class="anno-info">${a.documenti} ${a.documenti === 1 ? "documento" : "documenti"} · netto ${soldi(a.netto, true)}</span><span class="freccia">›</span></button>
          <div class="lista ${aperto ? "" : "nascosto"}">
          <div class="riga"><span class="tondo t-verde">✅</span><span class="testi"><span class="t1">Netto</span><span class="t2">${a.documenti} ${a.documenti === 1 ? "documento" : "documenti"}</span></span><span class="valore">${soldi(a.netto)}</span></div>
          ${a.lordo ? `<div class="riga"><span class="tondo">💶</span><span class="testi"><span class="t1">Lordo</span></span><span class="valore">${soldi(a.lordo)}</span></div>` : ""}
          ${a.tasse ? `<div class="riga"><span class="tondo t-rosso">🧾</span><span class="testi"><span class="t1">Tasse</span><span class="t2">IRPEF e addizionali</span></span><span class="valore">${soldi(a.tasse)}</span></div>` : ""}
          ${a.contributi ? `<div class="riga"><span class="tondo t-acqua">🌱</span><span class="testi"><span class="t1">Contributi per la pensione</span></span><span class="valore">${soldi(a.contributi)}</span></div>` : ""}
          ${a.tfr ? `<div class="riga"><span class="tondo t-giallo">💼</span><span class="testi"><span class="t1">TFR messo da parte</span><span class="t2">Stima</span></span><span class="valore">${soldi(a.tfr)}</span></div>` : ""}
          ${diff != null ? `<div class="riga"><span class="tondo">${diff >= 0 ? "📈" : "📉"}</span><span class="testi"><span class="t1">Rispetto al ${prima.anno}</span><span class="t2">Netto dell'anno intero</span></span><span class="valore">${vedi ? (diff >= 0 ? "+" : "−") + esc(Motore.euro(Math.abs(diff))) : "••••• €"}</span></div>` : ""}
        </div>`;
      }).join("") : "";
    for (const b of $("riepilogo-anno").querySelectorAll("[data-anno-r]")) b.onclick = () => {
      const a = +b.dataset.annoR; if (anniRiepilogo.has(a)) anniRiepilogo.delete(a); else anniRiepilogo.add(a); disegnaDocumenti();
    };

    // Stato vuoto
    const vuoto = $("documenti-vuoto");
    if (!docs.length && !(Arch.esiste() && !Arch.aperto())) {
      vuoto.innerHTML = `<div class="scheda vuoto"><div class="grande-ico">📂</div><h2 style="margin:6px 0">Nessun documento salvato</h2>
        <p class="nota" style="margin:0 0 14px">Quando apri un cedolino o una busta paga, puoi salvarla qui, protetta dal tuo PIN.</p>
        <button class="primario" id="vuoto-aggiungi" style="margin-bottom:0"><span class="icona">＋</span> Aggiungi un documento</button></div>`;
      $("vuoto-aggiungi").onclick = apriAggiungi;
    } else vuoto.innerHTML = "";
  }

  // ---------- Novità ----------
  function disegnaNovita() {
    const tipo = tipoUtente();
    if (!filtroNovita) filtroNovita = tipo === "pensionato" ? "pensione" : tipo === "lavoratore" ? "busta" : "tutte";
    for (const b of $("filtro-novita").children) b.classList.toggle("scelto", b.dataset.v === filtroNovita);
    const tutte = (K && K.novita ? K.novita.slice() : []).sort((x, y) => (y.data || "").localeCompare(x.data || ""));
    const nov = tutte.filter(n => filtroNovita === "tutte" || !n.per || n.per === filtroNovita);
    $("blocco-novita").classList.toggle("nascosto", tutte.length === 0);
    $("novita").innerHTML = nov.map(n => `
      <div class="scheda novita">
        <div class="data">${esc(dataBella(n.data))}${n.per === "pensione" ? '<span class="etichetta-tipo">Pensioni</span>'
          : n.per === "busta" ? '<span class="etichetta-tipo">Lavoratori</span>' : ""}</div>
        <div class="titolo">${esc(n.titolo)}</div>
        <div class="testo">${esc(n.testo)}</div>
      </div>`).join("");
  }

  let filtroNovita = null;
  for (const b of $("filtro-novita").children) b.onclick = () => { filtroNovita = b.dataset.v; disegnaNovita(); };

  // ---------- Barra in basso e pannello "Aggiungi" ----------
  for (const b of $("nav").querySelectorAll("[data-tab]")) b.onclick = () => {
    const t = b.dataset.tab;
    if (t === "home") mostraHome(); else if (t === "documenti") mostraDocumenti();
    else if (t === "sezione-novita") mostraNovita(); else mostraImpostazioni();
  };
  function apriAggiungi() { $("velo-aggiungi").classList.remove("nascosto"); guidaPrimaVolta("aggiungi", () => !$("velo-aggiungi").classList.contains("nascosto")); }
  function chiudiAggiungi() { $("velo-aggiungi").classList.add("nascosto"); }
  $("nav-aggiungi").onclick = apriAggiungi;
  $("agg-annulla").onclick = chiudiAggiungi;
  $("velo-aggiungi").onclick = e => { if (e.target === $("velo-aggiungi")) chiudiAggiungi(); };
  for (const l of $("velo-aggiungi").querySelectorAll("label.opzione")) l.addEventListener("click", () => setTimeout(chiudiAggiungi, 300));

  $("doc-cerca").oninput = () => { filtroDoc.testo = $("doc-cerca").value; disegnaDocumenti(); };
  $("doc-cerca-via").onclick = () => { $("doc-cerca").value = ""; filtroDoc.testo = ""; disegnaDocumenti(); $("doc-cerca").focus(); };
  for (const b of $("doc-filtro-tipo").children) b.onclick = () => { filtroDoc.tipo = b.dataset.v; disegnaDocumenti(); };
  $("occhio-app").onclick = () => {
    importiVisibili = !importiVisibili;
    aggiornaSchede();
    avviso(importiVisibili ? "Importi visibili" : "Importi nascosti");
  };

  let modoScelta = false;
  const selezione = new Set();
  $("condividi-scegli").onclick = () => { modoScelta = true; selezione.clear(); mostraDocumenti(); };
  $("scelta-annulla").onclick = () => { modoScelta = false; selezione.clear(); mostraDocumenti(); };
  $("scelta-tutti").onclick = () => { Arch.documenti().forEach(d => selezione.add(d.id)); mostraDocumenti(); };
  $("condividi-scelti").onclick = () => {
    const scelti = Arch.documenti().filter(d => selezione.has(d.id)).sort((x, y) => x.chiave - y.chiave);
    if (scelti.length) chiediComeCondividere(scelti);
  };

  function proteggiVecchi(vecchi) {
    if (Arch.esiste()) {
      chiediPin("apri", () => {
        for (const k in vecchi) { const id = (vecchi[k].tipoDoc || "pensione") + "-" + k; if (!Arch.dati.cedolini[id]) Arch.dati.cedolini[id] = vecchi[k]; }
        if (Arch.scrivi()) localStorage.removeItem(CHIAVE_VECCHIA);
        mostraHome();
      }, mostraHome);
    } else {
      chiediPin("crea", pin => {
        const r = Arch.crea(pin, vecchi);
        if (r.ok) localStorage.removeItem(CHIAVE_VECCHIA);
        mostraHome();
      }, mostraHome);
    }
  }

  // =====================================================================
  // PIN
  // =====================================================================
  const pinStato = { modo: "", cifre: "", primo: "", dopo: null, annulla: null, timer: null };

  (function costruisciTastierino() {
    const t = $("tastierino");
    for (const k of ["1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "OK"]) {
      const b = document.createElement("button");
      b.textContent = k;
      if (k === "OK") b.className = "ok";
      b.setAttribute("aria-label", k === "⌫" ? "Cancella" : k === "OK" ? "Conferma" : k);
      b.onclick = () => premi(k);
      t.appendChild(b);
    }
  })();

  // modo: "crea" (scegli + ripeti) oppure "apri". dopo(pin) viene chiamata quando va tutto bene.
  function chiediPin(modo, dopo, annulla) {
    clearInterval(pinStato.timer);
    Object.assign(pinStato, { modo, cifre: "", primo: "", dopo, annulla });
    $("pin-titolo").textContent = modo === "crea" ? "Scegli un PIN" : "Inserisci il PIN";
    messaggioPin(modo === "crea"
      ? "Da 4 a 6 cifre. Ti servirà per aprire i cedolini salvati: scegline uno che ricordi bene."
      : "Serve per aprire i cedolini salvati.");
    $("pin-dimenticato").classList.toggle("nascosto", modo !== "apri");
    const persone = Arch.profili(), io = Arch.profiloCorrente();
    $("pin-chi").textContent = persone.length > 1 ? "Documenti di " + (io.icona || "") + " " + io.nome : "";
    $("pin-persona").classList.toggle("nascosto", persone.length < 2);
    disegnaPuntini();
    abilitaTastierino(true);
    mostra("pin");
    const impronta = modo === "apri" && Android && Android.improntaAttiva(Arch.profilo);
    $("pin-impronta").classList.toggle("nascosto", !impronta);
    if (impronta) Android.sbloccaConImpronta(Arch.profilo);
  }

  function messaggioPin(t, errore) { const m = $("pin-msg"); m.textContent = t; m.className = errore ? "errore" : ""; }

  function disegnaPuntini() {
    const n = Math.max(4, pinStato.cifre.length);
    $("pin-puntini").innerHTML = Array.from({ length: Math.min(6, n) }, (_, i) =>
      `<span class="${i < pinStato.cifre.length ? "pieno" : ""}"></span>`).join("");
  }

  function abilitaTastierino(si) { for (const b of $("tastierino").children) b.disabled = !si; }

  function premi(k) {
    if (k === "⌫") pinStato.cifre = pinStato.cifre.slice(0, -1);
    else if (k === "OK") return confermaPin();
    else if (pinStato.cifre.length < 6) pinStato.cifre += k;
    disegnaPuntini();
  }

  function confermaPin() {
    const pin = pinStato.cifre;
    if (pin.length < 4) { messaggioPin("Il PIN deve avere almeno 4 cifre.", true); return; }

    if (pinStato.modo === "crea") {
      if (!pinStato.primo) {
        pinStato.primo = pin; pinStato.cifre = "";
        $("pin-titolo").textContent = "Ripeti il PIN";
        messaggioPin("Scrivilo di nuovo per conferma.");
        disegnaPuntini(); return;
      }
      if (pin !== pinStato.primo) {
        pinStato.primo = ""; pinStato.cifre = "";
        $("pin-titolo").textContent = "Scegli un PIN";
        messaggioPin("I due PIN non sono uguali. Ricominciamo.", true);
        disegnaPuntini(); return;
      }
      pinStato.cifre = "";
      pinStato.dopo(pin);
      return;
    }

    // apri: la verifica richiede circa un secondo (è voluto: rallenta chi prova a indovinare)
    messaggioPin("Controllo il PIN…");
    abilitaTastierino(false);
    setTimeout(() => {
      const r = Arch.apri(pin);
      pinStato.cifre = ""; disegnaPuntini();
      if (r.ok) { pinStato.dopo(pin); return; }
      if (r.attesa > 0) return attendi(r.attesa);
      abilitaTastierino(true);
      if (r.errore === "pin_sbagliato")
        messaggioPin(r.restanti > 0 ? `PIN sbagliato. Ti restano ${r.restanti} tentativi.` : "PIN sbagliato.", true);
      else messaggioPin("Non riesco ad aprire l'archivio.", true);
    }, 50);
  }

  function attendi(secondi) {
    abilitaTastierino(false);
    let s = secondi;
    const scrivi = () => messaggioPin(`Troppi tentativi sbagliati. Riprova tra ${s >= 60 ? Math.ceil(s / 60) + " min" : s + " secondi"}.`, true);
    scrivi();
    clearInterval(pinStato.timer);
    pinStato.timer = setInterval(() => {
      if (--s <= 0) { clearInterval(pinStato.timer); abilitaTastierino(true); messaggioPin("Puoi riprovare."); }
      else scrivi();
    }, 1000);
  }

  $("pin-annulla").onclick = () => { clearInterval(pinStato.timer); (pinStato.annulla || mostraHome)(); };
  $("pin-dimenticato").onclick = () => {
    if (confirm("Senza PIN i cedolini salvati non si possono aprire, nemmeno da noi: è il prezzo della sicurezza.\n\n" +
      "Vuoi cancellare l'archivio e ricominciare da capo? I PDF originali restano dove li hai scaricati.")) {
      Arch.cancella();
      mostraHome();
    }
  };

  // =====================================================================
  // Caricamento file
  // =====================================================================
  $("file").addEventListener("change", async e => {
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!f) return;
    await apri(f.name, await f.arrayBuffer());
  });

  // ---------- Interrompere una lettura in corso ----------
  // Ogni lettura ricorda la "generazione" con cui è partita: «Interrompi» la fa avanzare,
  // ferma l'OCR e il PDF, e la lettura vecchia, quando si risveglia, non mostra più niente.
  let generazione = 0, workerAttivo = null, pdfAttivo = null, scartaArrivi = false;
  const INTERROTTA = new Error("interrotta");
  const viva = gen => gen === generazione;
  const controllaViva = gen => { if (gen !== generazione) throw INTERROTTA; };
  function interrompiLettura() {
    generazione++;
    if (arrivi || ricezioneInCorso) scartaArrivi = true;   // i file ancora in viaggio da Condividi si buttano
    arrivi = null; ricezioneInCorso = false;
    try { if (workerAttivo) workerAttivo.terminate(); } catch (e) { }
    try { if (pdfAttivo) pdfAttivo.destroy(); } catch (e) { }
    workerAttivo = null; pdfAttivo = null;
    avanzamento("⏳ Sto leggendo il cedolino…", null);
    mostraHome();
    avviso("Importazione interrotta: non ho salvato niente");
  }
  $("attesa-stop").onclick = interrompiLettura;

  async function apri(nome, buffer) {
    const gen = generazione;
    mostra("attesa");
    try {
      let c;
      if (/\.pdf$/i.test(nome) || isPdf(buffer)) {
        const docs = await leggiPdf(buffer);
        if (!viva(gen)) return;
        const cart = preparaCartellini(docs.cartellini || [], docs);
        if (!docs.length && cart.length) { apriSoloCartellino(cart); return; }
        cartelliniInAttesa = cart;
        if (docs.length > 1) { mostraPacchetto(docs); return; }
        if (docs.daRifare) { errore("Non riesco a leggere con sicurezza tutte le voci della scansione. Scatta una nuova foto con il foglio intero, ben dritto e più luce, oppure importa il PDF originale."); return; }
        if (!docs.length && docs.scansione) { errore("È un PDF fatto di fotografie (una scansione) e non sono riuscito a leggerlo. Prova con una scansione più nitida, o fotografa i fogli con «Fotografa il foglio»."); return; }
        c = docs[0] || { voci: [] };
      } else c = Motore.leggi(new TextDecoder("utf-8").decode(buffer).split("\n"));
      if (!c.voci.length) { errore("Non riesco a leggere questo file. È il PDF del cedolino o della busta paga?"); return; }
      mostraRisultato(c, { salvare: true });
    } catch (err) {
      if (!viva(gen)) return;
      console.log(err);
      errore("Non riesco ad aprire questo file. Prova a scaricarlo di nuovo.");
    }
  }

  // Nei PDF possono esserci insieme buste paga e cartellino presenze: le pagine si separano
  function separaCartellini(pagine, tolleranza) {
    const buste = [], cartellini = [];
    for (const p of pagine) {
      const righe = tolleranza ? Motore.righeDaPezzi(p, tolleranza) : Motore.righeDaPezzi(p);
      if (Motore.eCartellino(righe)) cartellini.push(righe); else buste.push(p);
    }
    return { buste, cartellini };
  }
  // Cartellini trovati insieme alle buste: si salvano nel diario appena l'archivio è aperto
  let cartelliniInAttesa = [];
  function preparaCartellini(listaRighe, docs) {
    const rif = (docs || []).find(d => d.mese && d.anno && d.tipoDoc === "busta");
    const oggi = new Date();
    const perMese = {};
    for (const righe of listaRighe) {
      const r = Motore.leggiTimbrature(righe, rif ? rif.anno : oggi.getFullYear(), rif ? rif.mese : oggi.getMonth() + 1);
      if (!Object.keys(r.giorni).length) continue;
      const k = r.anno * 100 + r.mese;
      if (!perMese[k]) perMese[k] = { anno: r.anno, mese: r.mese, giorni: {}, daTesto: r.daTesto, scartate: 0 };
      Object.assign(perMese[k].giorni, r.giorni); perMese[k].scartate += r.scartate;
    }
    return Object.values(perMese);
  }
  function salvaCartelliniInAttesa() {
    if (!cartelliniInAttesa.length || !Arch.aperto()) return null;
    const dia = Arch.dati.diario || (Arch.dati.diario = {});
    const fatti = [];
    for (const r of cartelliniInAttesa) {
      let n = 0;
      const fine = new Date(r.anno, r.mese, 0).getDate();
      for (const g of Object.keys(r.giorni)) {
        if (+g > fine) continue;
        dia[r.anno + "-" + String(r.mese).padStart(2, "0") + "-" + String(g).padStart(2, "0")] = Object.assign({}, r.giorni[g]); n++;
      }
      if (n) fatti.push({ anno: r.anno, mese: r.mese, n });
    }
    cartelliniInAttesa = [];
    if (fatti.length) {
      Arch.scrivi();
      setTimeout(() => avviso("Ho trovato anche il cartellino: " + fatti.map(f => Motore.nomeMese(f.mese) + " " + f.anno + " (" + f.n + " giorni)").join(", ") + " nel diario"), 600);
    }
    return fatti;
  }
  // Solo cartellino nel file: si apre l'anteprima per controllarlo e salvarlo
  function apriSoloCartellino(lista) {
    const r = lista[0];
    conArchivio(() => anteprimaCartellino(r, Object.keys(r.giorni).map(Number).sort((a, b) => a - b)), tornaAllaScheda);
  }

  function isPdf(buf) {
    const b = new Uint8Array(buf, 0, Math.min(5, buf.byteLength));
    return String.fromCharCode.apply(null, b) === "%PDF-";
  }

  // Legge un PDF. Se è una scansione (pagine fatte di immagini, senza testo), disegna ogni pagina
  // e la legge con l'OCR come una foto. Restituisce i documenti trovati (array con .scansione).
  async function leggiPdf(buffer, nomeFile) {
    const gen = generazione;
    const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buffer.slice(0)), isEvalSupported: false }).promise;
    pdfAttivo = doc;
    controllaViva(gen);
    const pagine = [], pezziPerPagina = [];
    for (let i = 1; i <= doc.numPages; i++) {
      if (doc.numPages > 3) $("attesa-testo").textContent = "⏳ Leggo la pagina " + i + " di " + doc.numPages + "…";
      const pagina = await doc.getPage(i);
      const items = (await pagina.getTextContent()).items.filter(x => x.str && x.str.trim());
      controllaViva(gen);
      pezziPerPagina.push(items.length);
      pagine.push(Motore.pezziDaItems(items));
    }
    const conTesto = pezziPerPagina.filter(n => n >= 25).length;
    if (conTesto >= Math.ceil(doc.numPages / 2)) {
      if (pdfAttivo === doc) pdfAttivo = null;
      const { buste, cartellini } = separaCartellini(pagine, 0);
      const docs = buste.length ? Motore.leggiPacchetto(buste) : [];
      docs.scansione = false;
      docs.cartellini = cartellini;
      return docs;
    }
    // Scansione: OCR pagina per pagina, poi le pagine si raggruppano in documenti come per i PDF veri
    const pagineOcr = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const pagina = await doc.getPage(i);
      const v1 = pagina.getViewport({ scale: 1 });
      const scala = Math.min(4, 2400 / Math.min(v1.width, v1.height));
      const vista = pagina.getViewport({ scale: scala });
      const tela = document.createElement("canvas");
      tela.width = Math.round(vista.width); tela.height = Math.round(vista.height);
      const g = tela.getContext("2d");
      g.fillStyle = "#fff"; g.fillRect(0, 0, tela.width, tela.height);
      await pagina.render({ canvasContext: g, viewport: vista }).promise;
      pagina.cleanup();
      controllaViva(gen);
      const etichetta = (nomeFile ? nomeFile + ", p" : "P") + "agina " + i + " di " + doc.numPages;
      try { pagineOcr.push(await ocrPagina(tela, etichetta)); } catch (e) { controllaViva(gen); console.log("OCR pagina " + i, e); pagineOcr.push([]); }
      controllaViva(gen);
      tela.width = tela.height = 0;          // libera la memoria
    }
    if (pdfAttivo === doc) pdfAttivo = null;
    await doc.destroy();
    const { buste, cartellini } = separaCartellini(pagineOcr, 4);
    const letti = buste.length ? Motore.leggiPacchetto(buste, { daFoto: true }) : [];
    const docs = letti.filter(c => !Motore.problemaLettura(c));
    docs.daRifare = letti.length !== docs.length || pagineOcr.some(p => !p.length);
    docs.forEach(c => { c.daFoto = true; });
    docs.scansione = true;
    docs.cartellini = cartellini;
    return docs;
  }
  // Pagina scansionata: se è coricata (più larga che alta) si prova anche ruotata e si tiene
  // la lettura con più parole e importi riconosciuti.
  async function ocrPagina(tela, etichetta) {
    const punti = pz => pz.filter(p => /[a-z]{4,}/i.test(p.s)).length + 2 * pz.filter(p => /^\d{1,3}(\.\d{3})*,\d{2}$/.test(p.s)).length;
    let migliore = await ocrImmagine(tela, tela.width, tela.height, etichetta, true);
    if (tela.width > tela.height * 1.1) {
      for (const verso of [90, -90]) {
        const r = document.createElement("canvas");
        r.width = tela.height; r.height = tela.width;
        const g = r.getContext("2d");
        g.translate(r.width / 2, r.height / 2); g.rotate(verso * Math.PI / 180); g.drawImage(tela, -tela.width / 2, -tela.height / 2);
        const pz = await ocrImmagine(r, r.width, r.height, etichetta + " (girata)", true);
        r.width = r.height = 0;
        if (punti(pz) > punti(migliore)) migliore = pz;
      }
    }
    return migliore;
  }

  // Testo del PDF con la posizione di ogni pezzo, pagina per pagina.
  async function paginePdf(buffer) {
    const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buffer), isEvalSupported: false }).promise;
    const pagine = [];
    for (let i = 1; i <= doc.numPages; i++) {
      if (doc.numPages > 3) $("attesa-testo").textContent = "⏳ Leggo la pagina " + i + " di " + doc.numPages + "…";
      const pagina = await doc.getPage(i);
      pagine.push(Motore.pezziDaItems((await pagina.getTextContent()).items));
    }
    return pagine;
  }

  // Chiamata da Java quando il PDF arriva da "Apri con" o "Condividi".
  // ---------- Documenti arrivati da altre app ("Condividi", "Apri con") ----------
  // Java li manda uno alla volta: riceviInizio(n), poi riceviFileAndroid(...) per ciascuno.
  // I documenti ricevuti hanno la precedenza su tutto: nessun PIN o ritorno all'inizio li deve perdere.
  let arrivi = null, ricezioneInCorso = false;
  window.riceviInizio = function (n) {
    arrivi = { attesi: n, file: [], gen: generazione };
    scartaArrivi = false;
    ricezioneInCorso = true;
    mostra("attesa");
    avanzamento(n > 1 ? "⏳ Ricevo " + n + " documenti…" : "⏳ Ricevo il documento…", null);
  };
  // indirizzo: "ricevuti/<codice>" servito una sola volta dall'app (vecchie versioni: base64)
  window.riceviFileAndroid = async function (nome, mime, indirizzo, i, n) {
    if (scartaArrivi) return;
    if (!arrivi || arrivi.attesi !== n) { arrivi = { attesi: n, file: [], gen: generazione }; ricezioneInCorso = true; }
    const lista = arrivi;
    const f = { nome: nome || "documento", mime: mime || "" };
    try {
      if (!indirizzo) throw new Error("non leggibile");
      if (/^ricevuti\/[0-9a-f]{32}$/.test(indirizzo)) {
        const r = await fetch(indirizzo, { cache: "no-store" });
        if (!r.ok) throw new Error("non arrivato");
        f.dati = await r.arrayBuffer();
      } else {
        const bin = atob(indirizzo), bytes = new Uint8Array(bin.length);
        for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
        f.dati = bytes.buffer;
      }
    } catch (e) { f.errore = true; }
    lista.file[i] = f;
    if (lista.gen !== generazione) return;              // importazione interrotta
    if (lista.file.filter(Boolean).length === n && arrivi === lista) {
      arrivi = null;
      elaboraFile(lista.file).finally(() => { ricezioneInCorso = false; });
    }
  };

  // Dopo la lettura: se l'archivio è chiuso chiede il PIN per salvare. Annullando, si vede lo stesso il documento.
  function dopoLetturaRicevuti(mostraDoc) {   // mostraDoc(pinDato)
    if (Arch.esiste() && !Arch.aperto()) {
      chiediPin("apri", () => mostraDoc(true), () => mostraDoc(false));
      messaggioPin("Ho letto il documento ricevuto. Inserisci il PIN per salvarlo, oppure tocca Annulla per vederlo senza salvarlo.");
    } else mostraDoc(true);
  }

  // Riconosce il tipo dal contenuto (non ci si fida del nome o del tipo dichiarato)
  function tipoFile(f) {
    const b = new Uint8Array(f.dati, 0, Math.min(16, f.dati.byteLength));
    const txt = String.fromCharCode.apply(null, b);
    if (txt.startsWith("%PDF-")) return "pdf";
    if (txt.startsWith("CEDB1")) return "backup";
    if (b[0] === 0xFF && b[1] === 0xD8) return "immagine";                       // JPEG
    if (b[0] === 0x89 && txt.substr(1, 3) === "PNG") return "immagine";          // PNG
    if (txt.startsWith("RIFF") && txt.substr(8, 4) === "WEBP") return "immagine"; // WEBP
    if (txt.startsWith("GIF8")) return "immagine";
    if (/^....ftyp(heic|heix|mif1|hevc)/.test(txt)) return "heic";
    if (/^text\//.test(f.mime)) return "testo";
    return null;
  }

  async function elaboraFile(files, daAltraApp) {
    if (daAltraApp === undefined) daAltraApp = true;
    const gen = generazione;
    mostra("attesa");
    const docs = [], problemi = [], cartTrovati = [];
    const foto = files.filter(f => !f.errore && tipoFile(f) === "immagine").length;
    let nFoto = 0;
    for (const f of files) {
      if (!viva(gen)) return;
      if (f.errore) { problemi.push(f.nome + " (non leggibile)"); continue; }
      const tipo = tipoFile(f);
      if (tipo === "backup") { avviaRipristino(f.dati); return; }
      try {
        if (tipo === "pdf") {
          const trovati = await leggiPdf(f.dati, files.length > 1 ? f.nome : null);
          if (trovati.cartellini && trovati.cartellini.length) cartTrovati.push(...trovati.cartellini);
          if (trovati.daRifare) problemi.push(f.nome + " (alcune voci della scansione sono incerte. Scatta una nuova foto delle pagine, oppure usa il PDF originale)");
          if (trovati.length) docs.push(...trovati);
          else if (!trovati.daRifare && !(trovati.cartellini && trovati.cartellini.length)) problemi.push(f.nome + (trovati.scansione ? " (PDF fatto di fotografie: non sono riuscito a leggerlo, prova con una scansione più nitida)" : ""));
        } else if (tipo === "immagine") {
          nFoto++;
          const bmp = await createImageBitmap(new Blob([f.dati], { type: f.mime || "image/jpeg" }));
          const c = await ocrImmagine(bmp, bmp.width, bmp.height, foto > 1 ? "Foto " + nFoto + " di " + foto : null);
          if (c) docs.push(c);
          else problemi.push(f.nome + " (non ho letto con sicurezza tutte le voci e il netto. Scatta una nuova foto con il foglio intero e più luce)");
        } else if (tipo === "testo") {
          const c = Motore.leggi(new TextDecoder("utf-8").decode(f.dati).split("\n"));
          if (c.voci.length) docs.push(c); else problemi.push(f.nome);
        } else if (tipo === "heic") {
          problemi.push(f.nome + " (formato HEIC: nella fotocamera scegli il formato JPG, oppure condividi la foto da WhatsApp)");
        } else {
          problemi.push(f.nome + " (non è un PDF né una foto)");
        }
      } catch (e) {
        console.log(e);
        problemi.push(f.nome);
      }
    }
    if (!viva(gen)) return;
    avanzamento("⏳ Sto leggendo il cedolino…", null);
    const cart = preparaCartellini(cartTrovati, docs);
    if (!docs.length && cart.length) { ricezioneInCorso = false; apriSoloCartellino(cart); return; }
    cartelliniInAttesa = cart;
    if (!docs.length) {
      errore(files.length > 1 ? "Non sono riuscito a leggere nessuno dei documenti:\n• " + problemi.join("\n• ")
        : "Non riesco a leggere questo documento. È il PDF o la foto di un cedolino o di una busta paga?" +
          (problemi[0] && problemi[0].indexOf("(") > 0 ? "\n\n" + problemi[0].slice(problemi[0].indexOf("(") + 1, -1) : ""));
      return;
    }
    if (daAltraApp) dopoLetturaRicevuti(salva => {
      // con l'archivio ancora chiuso resta il pulsante "Salva e confronta" per salvarlo dopo
      if (docs.length === 1) mostraRisultato(docs[0], { salvare: true });
      else mostraPacchetto(docs);
    });
    else if (docs.length === 1) mostraRisultato(docs[0], { salvare: true });
    else mostraPacchetto(docs);
    if (problemi.length) setTimeout(() => alert("Alcuni file non li ho potuti leggere:\n• " + problemi.join("\n• ")), 400);
  }

  function errore(msg) { mostraHome(); alert(msg); }


  // =====================================================================
  // Foto: fotocamera o immagine dalla galleria, lette con l'OCR sul telefono
  // =====================================================================
  let flusso = null, torciaAccesa = false;

  $("apri-camera").onclick = async () => {
    chiudiAggiungi();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      alert("Questo telefono non permette di usare la fotocamera dall'app. Fai una foto con l'app Fotocamera e scegli «Usa una foto già fatta».");
      return;
    }
    try {
      flusso = await navigator.mediaDevices.getUserMedia({ audio: false, video: {
        facingMode: { ideal: "environment" }, width: { ideal: 3840 }, height: { ideal: 2160 } } });
    } catch (e) {
      alert("Non riesco ad accendere la fotocamera. Controlla di aver dato il permesso all'app, oppure usa «Usa una foto già fatta».");
      return;
    }
    $("video").srcObject = flusso;
    const traccia = flusso.getVideoTracks()[0];
    const cap = traccia.getCapabilities ? traccia.getCapabilities() : {};
    $("torcia").classList.toggle("nascosto", !cap.torch);
    torciaAccesa = false; $("torcia").lastChild.textContent = " Accendi la luce";
    try { if (cap.focusMode && cap.focusMode.indexOf("continuous") >= 0) await traccia.applyConstraints({ advanced: [{ focusMode: "continuous" }] }); } catch (e) { }
    mostra("camera");
  };

  $("torcia").onclick = async () => {
    if (!flusso) return;
    torciaAccesa = !torciaAccesa;
    try { await flusso.getVideoTracks()[0].applyConstraints({ advanced: [{ torch: torciaAccesa }] }); } catch (e) { }
    $("torcia").lastChild.textContent = torciaAccesa ? " Spegni la luce" : " Accendi la luce";
  };

  // Scatto: se possibile una vera foto alla massima risoluzione del sensore (ImageCapture),
  // altrimenti il fotogramma del video.
  $("scatta").onclick = async () => {
    const v = $("video");
    if (!v.videoWidth || !flusso) return;
    $("scatta").disabled = true;
    try {
      const traccia = flusso.getVideoTracks()[0];
      if (window.ImageCapture) {
        try {
          const ic = new ImageCapture(traccia);
          let opzioni = {};
          try {
            const cap = await ic.getPhotoCapabilities();
            if (cap.imageWidth && cap.imageWidth.max) opzioni = { imageWidth: cap.imageWidth.max, imageHeight: cap.imageHeight.max };
            if (torciaAccesa) opzioni.fillLightMode = "flash";
          } catch (e) { }
          const blob = await ic.takePhoto(opzioni);
          const bmp = await createImageBitmap(blob);
          if (bmp.width >= v.videoWidth) { spegniCamera(); leggiImmagine(bmp, bmp.width, bmp.height); return; }
        } catch (e) { console.log("ImageCapture non disponibile: uso il video", e); }
      }
      const c = document.createElement("canvas");
      c.width = v.videoWidth; c.height = v.videoHeight;
      c.getContext("2d").drawImage(v, 0, 0);
      spegniCamera();
      leggiImmagine(c, c.width, c.height);
    } finally { $("scatta").disabled = false; }
  };

  $("camera-annulla").onclick = mostraHome;

  function spegniCamera() {
    if (flusso) { flusso.getTracks().forEach(t => t.stop()); flusso = null; }
    const v = $("video"); if (v) v.srcObject = null;
  }
  window.appInPausa = function () {
    importiVisibili = false;
    chatStoria = [];
    if (!$("velo-qr").classList.contains("nascosto")) $("qr-chiudi").click();
    $("velo-notifiche").classList.add("nascosto"); $("velo-avvisi").classList.add("nascosto");
    if (cercaQr) { fineQr(); mostraImpostazioni(); }
    if (schermata === "camera") mostraHome();
    else { spegniCamera(); if (schermata === "home" || schermata === "documenti") aggiornaSchede(); }
  };

  $("foto").addEventListener("change", e => {
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!f) return;
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); leggiImmagine(img, img.naturalWidth, img.naturalHeight); };
    img.onerror = () => { URL.revokeObjectURL(url); errore("Non riesco ad aprire questa immagine."); };
    img.src = url;
  });

  // Prepara l'immagine per l'OCR: grigi, contrasto, ~2400 pixel di larghezza.
  function preparaImmagine(sorgente, w, h) {
    const scala = w < 1800 ? Math.min(3, 2400 / w) : w > 3000 ? 2600 / w : 1;
    const c = document.createElement("canvas");
    c.width = Math.round(w * scala); c.height = Math.round(h * scala);
    const g = c.getContext("2d", { willReadFrequently: true });
    g.imageSmoothingQuality = "high";
    g.drawImage(sorgente, 0, 0, c.width, c.height);
    const dati = g.getImageData(0, 0, c.width, c.height), px = dati.data;
    const istogramma = new Uint32Array(256);
    for (let i = 0; i < px.length; i += 4) {
      const y = (px[i] * 299 + px[i + 1] * 587 + px[i + 2] * 114) / 1000 | 0;
      px[i] = y; istogramma[y]++;
    }
    // allunga il contrasto tra l'1% più scuro e il 99%
    const tot = px.length / 4; let acc = 0, basso = 0, alto = 255;
    for (let v = 0; v < 256; v++) { acc += istogramma[v]; if (acc > tot * 0.01) { basso = v; break; } }
    acc = 0; for (let v = 255; v >= 0; v--) { acc += istogramma[v]; if (acc > tot * 0.01) { alto = v; break; } }
    const f = 255 / Math.max(1, alto - basso);
    for (let i = 0; i < px.length; i += 4) {
      const y = Math.max(0, Math.min(255, (px[i] - basso) * f));
      px[i] = px[i + 1] = px[i + 2] = y;
    }
    g.putImageData(dati, 0, 0);
    return c;
  }

  function avanzamento(testo, frazione) {
    $("attesa-testo").textContent = testo;
    $("barra").classList.toggle("nascosto", frazione == null);
    if (frazione != null) $("barra-piena").style.width = Math.round(frazione * 100) + "%";
  }

  // Legge una foto con l'OCR e restituisce il documento (o null se non si legge).
  // etichetta: es. "Foto 2 di 5" quando ne arrivano tante insieme.
  async function ocrImmagine(sorgente, w, h, etichetta, soloPezzi) {
    const pre = etichetta ? etichetta + " — " : "";
    avanzamento("⏳ " + pre + "Preparo la foto…", 0.02);
    let worker = null;
    try {
      await new Promise(r => setTimeout(r, 30));
      const tela = preparaImmagine(sorgente, w, h);
      const gen = generazione;
      worker = await Tesseract.createWorker("ita", 1, {
        workerPath: "ocr/worker.min.js", corePath: "ocr", langPath: "ocr",
        gzip: false, cacheMethod: "none", workerBlobURL: false,
        logger: m => {
          if (m.status === "recognizing text") avanzamento("⏳ " + pre + "Sto leggendo la foto… " + Math.round(m.progress * 100) + "%", 0.15 + m.progress * 0.85);
          else if (/load|initializ/.test(m.status || "")) avanzamento("⏳ " + pre + "Preparo la lettura…", 0.08);
        }
      });
      workerAttivo = worker;
      controllaViva(gen);
      await worker.setParameters({ tessedit_pageseg_mode: "11", preserve_interword_spaces: "1", user_defined_dpi: "300" });
      const { data } = await worker.recognize(tela, { rotateAuto: true }, { blocks: true });
      controllaViva(gen);
      const parole = [];
      (data.blocks || []).forEach((b, bi) => b.paragraphs.forEach(p => p.lines.forEach((l, li) => l.words.forEach(wd =>
        parole.push({ text: wd.text, conf: wd.confidence, bbox: wd.bbox, riga: bi + "-" + li })))));
      const pezzi = Motore.pezziDaOcr(parole, tela.width);
      if (soloPezzi) return pezzi;
      const c = Motore.leggiPezzi(pezzi, { daFoto: true });
      if (Motore.problemaLettura(c)) return null;
      c.daFoto = true;
      return c;
    } finally {
      if (workerAttivo === worker) workerAttivo = null;
      try { if (worker) worker.terminate(); } catch (e) { }
    }
  }

  async function leggiImmagine(sorgente, w, h) {
    const gen = generazione;
    mostra("attesa");
    try {
      const c = await ocrImmagine(sorgente, w, h);
      if (!viva(gen)) return;
      if (!c) { errore("Non riesco a leggere bene la foto. Prova di nuovo con più luce, il foglio ben dritto e tutto dentro il riquadro. Se hai il PDF, è sempre meglio."); return; }
      mostraRisultato(c, { salvare: true });
    } catch (err) {
      if (!viva(gen)) return;
      console.log(err);
      errore("La lettura della foto non è riuscita su questo telefono. Se hai il PDF, usa «Apri cedolino o busta paga».");
    } finally {
      avanzamento("⏳ Sto leggendo il cedolino…", null);
    }
  }

  // =====================================================================
  // Risultato
  // =====================================================================
  let testoDaLeggere = "", attuale = null, spiegazioni = [];

  function mostraRisultato(c, opz) {
    attuale = c;
    salvaCartelliniInAttesa();
    let salvato = false;
    if (opz.salvare && Arch.aperto()) {
      const r = Arch.salva(c);
      salvato = !!r;
      if (r && r.sostituito) setTimeout(() => avviso("Ho aggiornato " + c.periodo + ", che era già salvato"), 300);
    }
    const prec = opz.precedente !== undefined ? opz.precedente : precedenteDi(c);
    const conf = prec ? Motore.confronta(prec, c) : null;

    $("r-netto").textContent = Motore.euro(c.netto);
    $("r-mese").textContent = (c.tipoDoc === "busta" ? "Busta paga di " : "Cedolino di ") + c.periodo;
    $("r-titolo").textContent = (c.tipoDoc === "busta" ? "Busta paga · " : "Pensione · ") + c.periodo;
    const d = $("r-diff");
    if (conf && conf.differenza !== 0) {
      d.textContent = (conf.differenza > 0 ? "▲ " : "▼ ") + Motore.euro(Math.abs(conf.differenza)) +
        (conf.differenza > 0 ? " in più" : " in meno") + " di " + prec.periodo;
      d.className = "differenza " + (conf.differenza > 0 ? "su" : "giu");
    } else if (conf) { d.textContent = "Uguale a " + prec.periodo; d.className = "differenza"; }
    else d.textContent = "";

    // Avvisi
    const avvisi = c.avvisi.map(a => ["Controlla questi numeri", a]);
    if (c.daFoto) avvisi.unshift(["Letto da una foto",
      "Controlla che gli importi principali corrispondano al foglio. Se qualcosa non torna, rifai la foto con più luce e il foglio ben dritto."]);
    if (!c.quadraturaOk) avvisi.push(["I conti non tornano del tutto",
      "Il netto stampato è " + Motore.euro(c.nettoDichiarato) + ", ma con le voci che conosco arrivo a " +
      Motore.euro(c.nettoCalcolato) + ". Qualche spiegazione potrebbe essere incompleta. Se ho letto male una cifra, apri la voce e tocca «Correggi questa voce»."]);
    if (conf && conf.nonSpiegato !== 0) avvisi.push(["Una parte della differenza non la so spiegare",
      "Mancano " + Motore.euro(Math.abs(conf.nonSpiegato)) + ". Controlla le voci segnate come sconosciute."]);
    $("r-avvisi").innerHTML = avvisi.map(([t, x]) =>
      `<div class="avv t-giallo conta"><span class="tondo">⚠️</span><div><div class="t1">${esc(t)}</div><div class="t2">${esc(x)}</div></div></div>`).join("");
    $("r-mese-box").innerHTML = "";

    // Mese non letto: lo sceglie l'utente (serve per salvare e confrontare)
    if (!c.chiave) {
      const oggi = new Date();
      const box = document.createElement("div");
      box.className = "scheda avviso";
      box.innerHTML = `<strong>📅 Di che mese è?</strong>Non riesco a leggere il mese: sceglilo tu, così posso salvarlo e confrontarlo.
        <div class="scegli-mese"><select id="m-mese" aria-label="Mese">${Array.from({ length: 12 }, (_, i) =>
          `<option value="${i + 1}" ${i === oggi.getMonth() ? "selected" : ""}>${maiuscola(Motore.nomeMese(i + 1))}</option>`).join("")}</select>
        <input id="m-anno" type="number" inputmode="numeric" aria-label="Anno" value="${oggi.getFullYear()}" min="1990" max="2100"></div>
        <button class="secondario" id="m-ok" style="margin:12px 0 0">Imposta il mese</button>`;
      $("r-mese-box").appendChild(box);
      $("m-ok").onclick = () => {
        const anno = parseInt($("m-anno").value, 10);
        if (!(anno >= 1990 && anno <= 2100)) { alert("Scrivi un anno valido, per esempio " + oggi.getFullYear() + "."); return; }
        mostraRisultato(Motore.impostaPeriodo(c, parseInt($("m-mese").value, 10), anno), { salvare: opz.salvare });
      };
    }

    // Proposta di salvataggio
    const prop = $("r-proposta");
    prop.innerHTML = "";
    if (opz.salvare && !salvato && c.chiave) {
      if (Arch.esiste()) {
        prop.innerHTML = `<div class="scheda proposta"><p>Inserisci il PIN per salvare questo documento e vedere cosa è cambiato rispetto al mese prima.</p>
          <button class="primario" id="p-salva">🔒 Salva e confronta</button></div>`;
        $("p-salva").onclick = () => chiediPin("apri", () => { mostraRisultato(c, { salvare: true }); },
          () => mostraRisultato(c, { salvare: false }));
      } else {
        prop.innerHTML = `<div class="scheda proposta"><p><b>Vuoi conservarlo?</b> Il mese prossimo potrò dirti cosa è cambiato.
          I documenti salvati sono cifrati e protetti da un PIN.</p>
          <button class="primario" id="p-crea">🔒 Salva con un PIN</button>
          <button class="leggero" id="p-no">No, grazie</button></div>`;
        $("p-crea").onclick = () => chiediPin("crea", pin => {
          const r = Arch.crea(pin, vecchiNonProtetti() || {});
          if (r.ok) { localStorage.removeItem(CHIAVE_VECCHIA); mostraRisultato(c, { salvare: true }); avviso("Salvato e protetto con il tuo PIN"); }
          else { mostraRisultato(c, { salvare: false }); alert("Non sono riuscito a creare l'archivio."); }
        }, () => mostraRisultato(c, { salvare: false }));
        $("p-no").onclick = () => { prop.innerHTML = ""; };
      }
    }

    // Confronto
    $("blocco-confronto").classList.toggle("nascosto", !conf);
    if (conf) {
      $("titolo-confronto").textContent = "Cosa è cambiato rispetto a " + prec.periodo;
      $("r-confronto").innerHTML = conf.variazioni.map(v =>
        `<div class="scheda variazione ${v.effetto > 0 ? "su" : "giu"}">
           <div class="freccia ${v.effetto > 0 ? "su" : "giu"}">${v.effetto > 0 ? "+" : "−"}</div>
           <p>${esc(v.messaggio)}</p></div>`).join("");
    }

    riepilogoDocumento(c);
    sezioneDipendente(c);
    analisi(c);
    aggiornaSchedeDocumento();
    disegnaSemaforo(c, conf);
    banner730(c);

    // Azioni sul documento
    $("r-condividi").onclick = () => chiediComeCondividere([c]);
    $("r-ai").onclick = () => mostraAssistente(c);
    const nellArchivio = c.id && Arch.aperto() && Arch.dati.cedolini[c.id];
    $("r-togli").classList.toggle("nascosto", !nellArchivio);
    $("r-togli").onclick = () => {
      if (confirm("Vuoi togliere " + c.periodo + " dai documenti salvati?")) { Arch.togli(c.id); avviso("Tolto dall'archivio"); mostraHome(); }
    };

    // Voci (toccando si apre la spiegazione completa)
    spiegazioni = Motore.spiegaVoci(c);
    $("r-voci").innerHTML = spiegazioni.map((s, i) =>
      `<div class="scheda voce ${s.tipo}" data-i="${i}" role="button" aria-expanded="false">
         <div class="riga"><span class="titolo bilingue">${esc(s.titolo)}</span><span class="importo">${esc(s.importo)}</span></div>
         ${s.voce && s.voce.corretta ? `<div class="nota" style="text-align:left;margin:2px 0 0">✏️ Corretta a mano</div>` : ""}
         <div class="testo">${esc(s.testo)}</div>
         <div class="apri">Spiegamelo meglio ▾</div>
         <div class="dettaglio nascosto"></div></div>`).join("");
    $("r-voci").insertAdjacentHTML("beforeend", `<button class="leggero" id="voce-aggiungi">➕ Aggiungi una voce che manca</button>`);
    $("voce-aggiungi").onclick = () => correggiVoce(c, -1);
    if (c.tipoDoc === "busta" && c.mese && c.anno) {
      $("r-voci").insertAdjacentHTML("beforeend", `<div class="banner t-viola" style="margin-top:12px"><span class="tondo">🕒</span><div><div class="t1">Non ti convince questa busta?</div>
        <div class="t2">Inserisci le timbrature o il cartellino (foto, PDF o a mano): calcolo ore, straordinari, ferie, permessi e malattia e li confronto con la busta, voce per voce.</div>
        <button class="secondario" id="vai-cartellino" style="margin:10px 0 0">Controlla con il cartellino</button></div></div>`);
      $("vai-cartellino").onclick = () => { meseDiario = { anno: c.anno, mese: c.mese }; diarioTutti = false; mostraDiario(); };
    }
    for (const el of $("r-voci").querySelectorAll(".voce")) el.onclick = e => {
      if (e.target.closest("button")) return;
      apriDettaglio(el);
    };

    // Testo per la lettura ad alta voce
    const parti = ["Questo mese ricevi " + perVoce(Motore.euro(c.netto)) + "."];
    if (conf) { parti.push(perVoce(conf.riepilogo)); conf.variazioni.forEach(v => parti.push(perVoce(v.messaggio))); }
    else spiegazioni.filter(s => s.tipo === "Competenza" || s.tipo === "Trattenuta")
      .forEach(s => parti.push(s.titolo + ", " + perVoce(s.importo) + ". " + s.testo));
    testoDaLeggere = (verdettoSemaforo ? verdettoSemaforo + ". " : "") + parti.join(" ");
    aggiornaPulsanteLettura(false);
    paroleToccabili($("r-voci"));
    mostra("risultato");
    // Modalità facile: un documento nuovo te lo leggo subito (se Nuvi non sta già spiegando)
    if (facile() && opz.salvare && window.Nuvi && Nuvi.vista("documento")) setTimeout(() => { if (schermata === "risultato" && !Nuvi.attivo()) leggi(testoDaLeggere); }, 700);
  }

  // ---------- Semaforo: la risposta in una riga, prima dei dettagli ----------
  let verdettoSemaforo = "";
  function disegnaSemaforo(c, conf) {
    const an = Motore.anomalie(c, storicoPrima(c));
    const gravi = an.filter(a => a.livello === "attenzione");
    const m = c.tipoDoc === "busta" ? Motore.confrontaMinimi(c) : null;
    const sotto = m && m.stato === "sotto";
    const altri = c.daFoto || (c.avvisi && c.avvisi.length) || an.length || (conf && conf.nonSpiegato !== 0);
    let colore, titolo, testo;
    if (!c.quadraturaOk || gravi.length || sotto) {
      colore = "rosso"; titolo = "Qualcosa non torna";
      testo = gravi.length ? gravi[0].testo : sotto ? "La paga sembra più bassa del minimo del contratto." : "I totali stampati non tornano con le voci: guarda gli avvisi.";
    } else if (altri) {
      colore = "giallo"; titolo = "Una cosa da guardare"; testo = "Niente di grave, ma c'è qualcosa da controllare.";
    } else {
      colore = "verde"; titolo = "Tutto regolare"; testo = "Non ho trovato niente di strano in questo documento.";
    }
    verdettoSemaforo = titolo;
    $("r-semaforo").innerHTML = `<div class="semaforo ${colore}" role="status"><span class="luce" aria-hidden="true">${colore === "verde" ? "✓" : "!"}</span>
      <div><div class="t1">${esc(titolo)}</div><div class="t2">${esc(testo)}</div>
      ${colore === "verde" ? "" : `<button class="secondario" id="semaforo-vedi">Vedi cosa</button>`}</div></div>`;
    if ($("semaforo-vedi")) $("semaforo-vedi").onclick = () => $("r-avvisi-btn").click();
  }

  // ---------- Conguaglio del 730 spiegato ----------
  function banner730(c) {
    const box = $("r-730"); box.innerHTML = "";
    const voci = c.voci.filter(v => (v.tipo === "Competenza" || v.tipo === "Trattenuta") && v.importo &&
      (/\b730\b|assist\w*\.?\s*fisc|ass\.\s*fisc|credito\s+irpef|rimborso\s+irpef/i.test((v.descrizione || "") + " " + (v.nome || ""))
        || (v.cat === "ConguaglioFiscale" && c.mese >= 7 && c.mese <= 11)));
    if (!voci.length) return;
    const credito = voci.filter(v => v.tipo === "Competenza").reduce((t, v) => t + v.importo, 0);
    const debito = voci.filter(v => v.tipo === "Trattenuta").reduce((t, v) => t + v.importo, 0);
    const pens = c.tipoDoc === "pensione";
    const righe = [];
    if (credito) righe.push(`<div class="t1">Ti restituiscono ${esc(Motore.euro(credito))} di tasse</div>
      <div class="t2">Dalla dichiarazione dei redditi (730) risulta che durante l'anno hai pagato più tasse del dovuto: ora ti vengono ridate. ${pens ? "Per i pensionati il rimborso arriva di solito ad agosto o settembre." : "Per i dipendenti il rimborso arriva di solito con la busta di luglio o agosto."}</div>`);
    if (debito) righe.push(`<div class="t1">Ti trattengono ${esc(Motore.euro(debito))} per il 730</div>
      <div class="t2">Dal 730 risulta che dovevi ancora delle tasse. Se nel 730 hai chiesto di pagare a rate, la trattenuta si ripete ogni mese fino a novembre. Il dettaglio è nel modello 730-4${pens ? " (su MyINPS: «Assistenza fiscale 730/4»)" : ", che ti dà il CAF o il datore di lavoro"}.</div>`);
    box.innerHTML = `<div class="banner t-blu-n" style="margin:0 0 12px"><span class="tondo">🧾</span><div>${righe.join('<div style="height:10px"></div>')}</div></div>`;
  }

  // ---------- Parole difficili toccabili (in italiano) ----------
  const GLOSSARIO = [
    [/\bIRPEF\b/, "IRPEF"], [/\bconguagli[oi]\b/i, "Conguaglio"], [/\bimponibile\b/i, "Imponibile"], [/\bdetrazion[ei]\b/i, "Detrazioni"],
    [/\baddizionale regionale\b/i, "Addizionale regionale"], [/\baddizionale comunale\b/i, "Addizionale comunale"],
    [/\bcontributi\b/i, "Contributi INPS"], [/\bratei\b/i, "Ratei"], [/\bTFR\b/, "TFR (liquidazione)"], [/\btredicesima\b/i, "Tredicesima"],
    [/\bquattordicesima\b/i, "Quattordicesima"], [/\bcompetenze\b/i, "Competenze"], [/\btrattenute\b/i, "Trattenute"], [/\blordo\b/i, "Lordo"],
    [/\bCCNL\b/, "Contratto (CCNL)"], [/\bROL\b/, "Permessi (ROL)"], [/\bpaga base\b/i, "Paga base"], [/\bassegno unico\b/i, "Assegno unico"],
    [/\bNASpI\b/i, "NASpI"], [/\b730\b/, "730"]];
  function paroleToccabili(radice) {
    if (window.LINGUA !== "it" || !radice) return;      // nelle altre lingue c'è il glossario tradotto
    const def = n => (PAROLE.find(p => p[0] === n) || [n, ""])[1];
    for (const box of radice.querySelectorAll(".testo")) {
      const usate = new Set();
      const nodi = []; const w = document.createTreeWalker(box, NodeFilter.SHOW_TEXT); let t;
      while ((t = w.nextNode())) nodi.push(t);
      for (const nodo of nodi) {
        let n = nodo;
        for (const [re, nome] of GLOSSARIO) {
          if (usate.has(nome) || !n) continue;
          const m = re.exec(n.data); if (!m) continue;
          usate.add(nome);
          const dopo = n.splitText(m.index); const resto = dopo.splitText(m[0].length);
          const sp = document.createElement("span"); sp.className = "termine"; sp.textContent = dopo.data; sp.dataset.parola = nome;
          sp.setAttribute("role", "button"); sp.tabIndex = 0;
          dopo.replaceWith(sp); n = resto;
        }
      }
    }
    for (const sp of radice.querySelectorAll(".termine")) sp.onclick = e => {
      e.stopPropagation();
      if (window.Nuvi) Nuvi.avvia(null, [{ dove: () => sp, titolo: sp.dataset.parola, testo: def(sp.dataset.parola), bottone: "Ho capito" }]);
    };
  }


  // =====================================================================
  // Per i dipendenti: ferie, permessi e TFR
  // =====================================================================
  function oreGiorno() {
    try { const v = parseFloat(localStorage.getItem("pref.oreGiorno")); if (v >= 2 && v <= 12) return v; } catch (e) { }
    return 8;
  }
  const ore = cent => cent / 100; // gli importi delle ore arrivano in centesimi come gli euro
  const fmt = (n, dec) => (Math.round(n * 100) / 100).toFixed(dec == null ? 2 : dec).replace(".", ",").replace(/,00$/, "");
  const giorniDa = h => fmt(h / oreGiorno(), 1).replace(/,0$/, "");

  // saldo di un gruppo, ricostruito se il residuo non è stampato
  function residuo(g) {
    if (g.residui != null) return ore(g.residui);
    if (g.maturati == null && g.goduti == null) return null;
    return ore((g.precedenti || 0) + (g.maturati || 0) - (g.goduti || 0));
  }

  function sezioneDipendente(c) {
    const box = $("r-dipendente");
    box.innerHTML = "";
    $("r-minimi").innerHTML = ""; $("av-minimi").innerHTML = ""; $("av-ferie").innerHTML = "";
    if (c.tipoDoc !== "busta") return;
    const F = c.extra && c.extra.ferie, T = c.extra && c.extra.tfr;
    let h = "";

    if (F && Object.keys(F).length) {
      const gruppi = ["ferie", "rol", "exfest"].filter(k => F[k]);
      const totResta = gruppi.reduce((t, k) => t + (residuo(F[k]) || 0), 0);
      // "Maturati" è di solito il dato del mese; alcuni programmi stampano il totale da inizio anno:
      // se è troppo alto per un mese solo, lo dividiamo per i mesi trascorsi.
      const cumulativo = F.ferie && F.ferie.maturati && ore(F.ferie.maturati) > 40 && c.mese > 1;
      const mensile = g => ore(g.maturati || 0) / (cumulativo ? c.mese : 1);
      const totMese = gruppi.reduce((t, k) => t + mensile(F[k]), 0);
      h += `<h2>🏖️ Ferie e permessi</h2>
        <div class="scheda"><div>In tutto ti restano</div>
          <div class="grande">${fmt(totResta)} ore <span style="font-size:1.1rem;font-weight:600">≈ ${giorniDa(totResta)} giorni</span></div>
          <div class="nota" style="text-align:left;margin:0">Una tua giornata di lavoro è di:</div>
          <div class="chip-gruppo" id="ore-giorno">${[6, 6.5, 7, 7.5, 8].map(v =>
            `<button class="chip ${v === oreGiorno() ? "scelto" : ""}" data-v="${v}">${String(v).replace(".", ",")} ore</button>`).join("")}</div>
        </div>`;
      for (const k of gruppi) {
        const g = F[k], r = residuo(g);
        const parti = [];
        if (g.precedenti != null) parti.push("dagli anni prima " + fmt(ore(g.precedenti)));
        if (g.maturati != null) parti.push((cumulativo ? "maturate da inizio anno " : "maturate questo mese ") + fmt(ore(g.maturati)));
        if (g.goduti != null) parti.push("usate questo mese " + fmt(ore(g.goduti)));
        h += `<div class="scheda saldo ${r < 0 ? "negativo" : ""}">
          <div class="riga"><span class="nome">${esc(g.nome)}</span>
            <span class="resta">${r == null ? "—" : fmt(r) + " ore"}</span></div>
          <div class="dettagli">${r != null ? "≈ " + giorniDa(r) + " giorni. " : ""}${esc(parti.join(" · "))} (ore).</div>
          ${r < 0 ? `<div class="dettagli" style="color:var(--rosso)">Sei in negativo: hai usato più ore di quelle maturate finora. Si recuperano con i mesi prossimi.</div>` : ""}
        </div>`;
      }
      if (totMese > 0) {
        const fe = F.ferie && F.ferie.maturati ? mensile(F.ferie) * 12 : 0;
        const pe = totMese * 12 - fe;
        h += `<p class="nota" style="text-align:left">Ogni mese maturi circa ${fmt(totMese)} ore: in un anno circa
          ${giorniDa(fe)} giorni di ferie${pe > 0 ? " e " + giorniDa(pe) + " giorni di permessi" : ""}.</p>`;
      }
      // Dai mesi salvati dello stesso anno
      const salvati = Object.values(Arch.elenco()).filter(x => x.tipoDoc === "busta" && x.anno === c.anno && x.extra && x.extra.ferie);
      if (salvati.length > 1) {
        let mat = 0, god = 0;
        for (const x of salvati) for (const k in x.extra.ferie) { mat += ore(x.extra.ferie[k].maturati || 0); god += ore(x.extra.ferie[k].goduti || 0); }
        h += `<p class="nota" style="text-align:left">Nei ${salvati.length} mesi del ${c.anno} che hai salvato: maturate ${fmt(mat)} ore, usate ${fmt(god)} ore.</p>`;
      }

      // Simulatore
      const mesi = [];
      if (c.mese && c.anno) for (let i = 1; i <= 12; i++) {
        const t = c.anno * 12 + (c.mese - 1) + i;
        mesi.push({ i, mese: t % 12 + 1, anno: Math.floor(t / 12) });
      }
      h += `<h3 style="margin:22px 4px 10px">Voglio chiedere dei giorni liberi</h3>
        <div class="scheda">
          <div>Quanti giorni?</div>
          <div class="contatore"><button id="sim-meno" aria-label="Un giorno in meno">−</button>
            <span class="numero" id="sim-giorni">5</span><button id="sim-piu" aria-label="Un giorno in più">+</button></div>
          ${mesi.length ? `<div>Per quando?</div><select class="ampio" id="sim-quando">
            <option value="0">Subito</option>${mesi.map(m => `<option value="${m.i}">${maiuscola(Motore.nomeMese(m.mese))} ${m.anno}</option>`).join("")}</select>` : ""}
          <div class="esito" id="sim-esito"></div>
          <p class="nota" style="text-align:left;margin:12px 0 0">È una stima: considera ferie e permessi insieme, e le ore che maturerai lavorando nei mesi prima. Di solito conviene usare prima i permessi, che possono scadere. Le regole precise le decide il tuo contratto.</p>
        </div>`;
      box.dataset.totResta = totResta; box.dataset.totMese = totMese;
    }

    if (T && T.retribuzioneUtile) {
      const regole = (K && K.regole && K.regole.tfr) || { divisore: 13.5 };
      const quota = T.retribuzioneUtile / regole.divisore;
      const netta = quota - (T.contributoAggiuntivo || 0);
      const salvati = Object.values(Arch.elenco()).filter(x => x.tipoDoc === "busta" && x.extra && x.extra.tfr && x.extra.tfr.retribuzioneUtile);
      const totSalvati = salvati.reduce((t, x) => t + x.extra.tfr.retribuzioneUtile / regole.divisore - (x.extra.tfr.contributoAggiuntivo || 0), 0);
      const a = Motore.approfondisci({ cat: "TFR" }, c);
      h += `<h2>💼 Il tuo TFR (liquidazione)</h2>
        <div class="scheda"><div>Questo mese l'azienda ha messo da parte per te circa</div>
          <div class="grande">${esc(Motore.euro(Math.round(netta)))}</div>
          <div class="dettaglio" style="border:0;padding:0;margin:0"><ul>
            <li>Retribuzione che conta per il TFR: ${esc(Motore.euro(T.retribuzioneUtile))}</li>
            <li>Diviso ${fmt(regole.divisore)} = ${esc(Motore.euro(Math.round(quota)))}</li>
            ${T.contributoAggiuntivo ? `<li>Meno il contributo all'INPS (0,50%): −${esc(Motore.euro(T.contributoAggiuntivo))}</li>` : ""}
            <li>In un anno sono circa ${esc(Motore.euro(Math.round(netta * 12)))}, più la rivalutazione.</li>
            ${salvati.length > 1 ? `<li>Nei ${salvati.length} mesi che hai salvato: circa ${esc(Motore.euro(Math.round(totSalvati)))}</li>` : ""}
            ${T.progressivo ? `<li>TFR accumulato finora, secondo la busta: ${esc(Motore.euro(T.progressivo))}</li>` : ""}
          </ul>
          ${a.cosE ? `<h3>Cos'è</h3><p>${esc(a.cosE)}</p>` : ""}${a.perche ? `<h3>Come cresce</h3><p>${esc(a.perche)}</p>` : ""}
          ${a.attenzione ? `<h3>Quando lo ricevi</h3><p>${esc(a.attenzione)}</p>` : ""}</div>
          <p class="nota" style="text-align:left;margin:12px 0 0">Stima calcolata dai dati della busta. L'importo esatto accumulato lo trovi nella Certificazione Unica o chiedendolo all'azienda (o al fondo pensione).</p>
        </div>`;
    }
    // Paga base e minimi del contratto nazionale
    const m = Motore.confrontaMinimi(c);
    if (m) {
      const unita = m.orario ? " €/ora" : " € al mese";
      const n2 = x => x.toFixed(2).replace(".", ",").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
      let t = "";
      if (m.stato === "ok") t = `<div class="esito ok">✅ <b>La tua paga base è in regola</b> con il minimo del contratto ${esc(m.contratto)}, livello ${esc(m.livello)}: ${esc(n2(m.tuo))}${unita} contro un minimo di ${esc(n2(m.minimo))}${unita}.</div>`;
      else if (m.stato === "sotto") t = `<div class="esito no">⚠️ <b>La paga base risulta più bassa del minimo</b> del contratto ${esc(m.contratto)}, livello ${esc(m.livello)}: ${esc(n2(m.tuo))}${unita} contro ${esc(n2(m.minimo))}${unita}. Può dipendere da part-time, apprendistato o da come è scritta la busta: chiedi al sindacato o a un consulente del lavoro.</div>`
        + (m.mancaMese > 0 ? `<p>💶 Se il nuovo minimo non ti è stato applicato, mancano circa <b>${esc(Motore.euro(Math.round(m.mancaMese * 100)))} lordi al mese</b>${m.mesiArretrati > 1 ? ` e, dal ${esc(dataBella(m.dal))}, gli <b>arretrati</b> sarebbero circa ${esc(Motore.euro(Math.round(m.arretrati * 100)))} lordi (${m.mesiArretrati} mesi)` : ""}. A volte gli arretrati vengono pagati tutti insieme qualche mese dopo il rinnovo.</p>` : "");
      else if (m.stato === "busta-precedente") t = `<p>ℹ️ Ho i minimi del contratto ${esc(m.contratto)} in vigore dal ${esc(m.dal.split("-").reverse().join("/"))}: per questa busta, più vecchia, valeva una tabella diversa.</p>`;
      else if (m.stato === "livello-sconosciuto") t = `<p>ℹ️ Per il contratto ${esc(m.contratto)} non ho ancora il minimo del livello ${esc(m.livello || "indicato")}.</p>`;
      else if (m.stato === "sconosciuto") t = `<p>ℹ️ Non ho ancora le tabelle del contratto «${esc(m.contratto)}». Le aggiungeremo con gli aggiornamenti.</p>`;
      $("r-minimi").innerHTML = t ? `<h2>⚖️ Ti pagano il giusto?</h2><div class="scheda">${t}
        ${m.fonte ? `<p class="nota" style="text-align:left;margin:10px 0 0">Minimi tabellari, senza scatti di anzianità e superminimi. Fonte: ${esc(m.fonte)}.</p>` : ""}</div>` : "";
      $("av-minimi").innerHTML = m.stato === "sotto" ? `<div class="avv t-rosso conta"><span class="tondo">⚖️</span><div><div class="t1">Paga base sotto il minimo del contratto</div>
        <div class="t2">${esc(m.contratto)}, livello ${esc(m.livello)}${m.mancaMese > 0 ? ": mancano circa " + esc(Motore.euro(Math.round(m.mancaMese * 100))) + " lordi al mese" : ""}.</div>
        <button class="secondario" data-vai-tab="p-confronti">Vedi il confronto</button></div></div>` : "";
    }
    // Ferie degli anni passati da usare entro i 18 mesi
    $("av-ferie").innerHTML = F && F.ferie && F.ferie.precedenti > 0 && c.anno
      ? `<div class="avv t-giallo conta"><span class="tondo">🏖️</span><div><div class="t1">Ferie da usare</div><div class="t2">Hai ${fmt(ore(F.ferie.precedenti))} ore di ferie degli anni passati: per legge le ferie vanno usate entro 18 mesi dalla fine dell'anno in cui le hai maturate, quindi quelle del ${c.anno - 1} entro il 30 giugno ${c.anno + 1}.</div></div></div>` : "";
    h += `<button class="secondario" id="vai-simulatore"><span class="icona">🧮</span> Cosa succede se… (straordinari, aumento, part-time)</button>`;
    box.innerHTML = h;
    $("vai-simulatore").onclick = () => mostraSimulatore(c);

    // Interazioni
    const scelte = $("ore-giorno");
    if (scelte) for (const b of scelte.querySelectorAll(".chip")) b.onclick = () => {
      try { localStorage.setItem("pref.oreGiorno", b.dataset.v); } catch (e) { }
      sezioneDipendente(c);
    };
    if ($("sim-giorni")) {
      let giorni = 5;
      const ricalcola = () => {
        $("sim-giorni").textContent = giorni;
        const tra = $("sim-quando") ? parseInt($("sim-quando").value, 10) : 0;
        const disp = parseFloat(box.dataset.totResta) + parseFloat(box.dataset.totMese) * tra;
        const servono = giorni * oreGiorno();
        const quando = tra === 0 ? "Oggi" : "A " + $("sim-quando").selectedOptions[0].textContent.toLowerCase();
        const avrai = tra === 0 ? "ne hai" : "ne avrai";
        const e = $("sim-esito");
        if (disp >= servono) {
          e.className = "esito ok";
          e.innerHTML = `✅ <b>Bastano.</b> Per ${giorni} ${giorni === 1 ? "giorno" : "giorni"} servono ${fmt(servono)} ore. ${esc(quando)} ${avrai} circa ${fmt(disp)}: te ne resteranno ${fmt(disp - servono)} (≈ ${giorniDa(disp - servono)} giorni).`;
        } else {
          const max = Math.max(0, Math.floor(disp / oreGiorno()));
          e.className = "esito no";
          e.innerHTML = `⚠️ <b>Non bastano.</b> Per ${giorni} ${giorni === 1 ? "giorno" : "giorni"} servono ${fmt(servono)} ore, ma ${esc(quando.toLowerCase())} ${avrai} circa ${fmt(Math.max(0, disp))}. Ti mancano ${fmt(servono - Math.max(0, disp))} ore. ${max > 0 ? "Potresti chiederne al massimo " + max + (max === 1 ? " giorno" : " giorni") + "." : ""}${tra < 12 ? " Oppure scegli un mese più avanti." : ""}`;
        }
      };
      $("sim-meno").onclick = () => { giorni = Math.max(1, giorni - 1); ricalcola(); };
      $("sim-piu").onclick = () => { giorni = Math.min(60, giorni + 1); ricalcola(); };
      if ($("sim-quando")) $("sim-quando").onchange = ricalcola;
      ricalcola();
    }
  }

  function apriDettaglio(el) {
    const box = el.querySelector(".dettaglio"), freccia = el.querySelector(".apri");
    const aperto = !box.classList.contains("nascosto");
    if (aperto) { box.classList.add("nascosto"); freccia.textContent = "Spiegamelo meglio ▾"; el.setAttribute("aria-expanded", "false"); return; }

    const s = spiegazioni[+el.dataset.i];
    const a = Motore.approfondisci(s.voce, attuale);
    const doc = attuale.tipoDoc === "busta" ? "sulla tua busta paga" : "sul tuo cedolino";
    let h = "";
    if (a.cosE) h += `<h3>Cos'è</h3><p>${esc(a.cosE)}</p>`;
    if (a.perche) h += `<h3>Perché la trovi</h3><p>${esc(a.perche)}</p>`;
    if (a.calcolo.length) h += `<h3>Il calcolo ${doc}</h3><ul>${a.calcolo.map(r => `<li>${esc(r)}</li>`).join("")}</ul>`;
    if (a.attenzione) h += `<h3>Quando chiedere spiegazioni</h3><p>${esc(a.attenzione)}</p>`;
    if (!h) h = `<p>Per questa voce non ho ancora una spiegazione completa. Chiedi ${attuale.tipoDoc === "busta" ? "all'ufficio del personale" : "al patronato"}.</p>`;
    if (a.aggiornato) h += `<div class="aggiornato">Spiegazioni aggiornate al ${esc(dataBella(a.aggiornato))}. Sono indicazioni generali: per il tuo caso specifico chiedi a patronato, CAF o ufficio del personale.</div>`;
    h += `<button class="secondario leggi-voce">🔊 Leggimelo</button>`;
    h += `<button class="leggero correggi-voce" style="margin-top:6px">✏️ Correggi questa voce</button>`;
    box.innerHTML = h;
    box.querySelector(".correggi-voce").onclick = e => { e.stopPropagation(); correggiVoce(attuale, attuale.voci.indexOf(s.voce)); };
    box.querySelector(".leggi-voce").onclick = () => {
      leggi([s.titolo + ", " + perVoce(s.importo) + ".", a.cosE, a.perche, a.calcolo.map(perVoce).join(". "), a.attenzione]
        .filter(Boolean).join(" "));
    };
    box.classList.remove("nascosto");
    freccia.textContent = "Chiudi ▴";
    el.setAttribute("aria-expanded", "true");
  }

  // "1.390,60 €" -> "1390 euro e 60": più naturale per la sintesi vocale
  function perVoce(t) {
    return String(t).replace(/([+\-−]?)(\d{1,3}(?:\.\d{3})*),(\d{2}) €/g, (m, s, i, c) => {
      const intero = i.replace(/\./g, "");
      const segno = s === "+" ? "più " : (s === "-" || s === "−") ? "meno " : "";
      return segno + intero + " euro" + (c !== "00" ? " e " + parseInt(c, 10) : "");
    }).replace(/[«»]/g, "").replace(/×/g, " per ").replace(/→/g, ", ");
  }


  // =====================================================================
  // PDF con tanti documenti insieme
  // =====================================================================
  function mostraPacchetto(docs) {
    docs.sort((x, y) => (x.chiave || 0) - (y.chiave || 0));
    const senzaMese = docs.filter(d => !d.chiave).length;
    const anni = Motore.riepilogoAnni(docs);
    let h = `<div class="scheda"><div class="grande" style="margin:0">${docs.length} documenti</div>
      <div>trovati${senzaMese ? ` (${senzaMese} senza mese leggibile: non verranno salvati)` : ""}.</div></div>`;
    if (cartelliniInAttesa.length) h += `<div class="banner t-viola"><span class="tondo">🕒</span><div><div class="t1">Nel file c'è anche il cartellino presenze</div><div class="t2">${esc(cartelliniInAttesa.map(r => maiuscola(Motore.nomeMese(r.mese)) + " " + r.anno).join(", "))}: salvando, metto le timbrature nel diario e le confronto con le buste.</div></div></div>`;
    for (const a of anni) {
      h += `<div class="scheda"><h3 style="margin:0 0 8px">📊 Il ${a.anno} in breve</h3><div class="dettaglio" style="border:0;padding:0;margin:0"><ul>
        <li>${a.documenti} ${a.documenti === 1 ? "documento" : "documenti"}, ${a.mesi} ${a.mesi === 1 ? "mese" : "mesi"}</li>
        <li>Netto ricevuto: <b>${esc(Motore.euro(a.netto))}</b></li>
        <li>Lordo: ${esc(Motore.euro(a.lordo))}</li>
        ${a.contributi ? `<li>Contributi per la pensione: ${esc(Motore.euro(a.contributi))}</li>` : ""}
        ${a.tasse ? `<li>Tasse (IRPEF e addizionali): ${esc(Motore.euro(a.tasse))}</li>` : ""}
        ${a.tfr ? `<li>TFR messo da parte (stima): ${esc(Motore.euro(a.tfr))}</li>` : ""}
      </ul></div></div>`;
    }
    h += `<h2>I documenti</h2>`;
    $("pacchetto-corpo").innerHTML = h;
    const lista = document.createElement("div");
    const visti = {};
    docs.forEach((d, i) => {
      const nVolta = d.chiave ? (visti[d.chiave] = (visti[d.chiave] || 0) + 1) : 1;
      const b = document.createElement("button");
      b.className = "archivio-voce";
      b.innerHTML = `<span>${d.tipoDoc === "busta" ? "💼" : "🏛️"} ${esc(d.chiave ? maiuscola(d.periodo) + (nVolta > 1 ? " (" + nVolta + "ª busta)" : "") : "Pagina " + (i + 1) + " — mese non letto")}</span><span>${esc(Motore.euro(d.netto))}</span>`;
      b.onclick = () => mostraRisultato(d, { salvare: false, precedente: null });
      lista.appendChild(b);
    });
    $("pacchetto-corpo").appendChild(lista);
    $("pacchetto-salva").onclick = () => {
      const salva = () => {
        const n = Arch.salvaTanti(docs);
        avviso(n + " documenti salvati e protetti");
        const ultimo = docs.filter(d => d.chiave).slice(-1)[0];
        if (ultimo) mostraRisultato(ultimo, { salvare: false }); else mostraHome();
      };
      if (Arch.aperto()) salva();
      else if (Arch.esiste()) chiediPin("apri", salva, () => mostraPacchetto(docs));
      else chiediPin("crea", pin => { const r = Arch.crea(pin, vecchiNonProtetti() || {}); if (r.ok) { localStorage.removeItem(CHIAVE_VECCHIA); salva(); } else mostraPacchetto(docs); }, () => mostraPacchetto(docs));
    };
    $("pacchetto-condividi").onclick = () => chiediComeCondividere(docs);
    $("pacchetto-indietro").onclick = mostraHome;
    mostra("pacchetto");
  }

  // =====================================================================
  // Condivisione: messaggio di testo o PDF di riepilogo
  // =====================================================================
  let daCondividere = [];
  function chiediComeCondividere(lista) {
    daCondividere = lista;
    $("cond-titolo").textContent = lista.length === 1 ? "Condividi " + (lista[0].tipoDoc === "busta" ? "la busta paga di " : "il cedolino di ") + lista[0].periodo
      : "Condividi " + lista.length + " documenti";
    $("condividi").classList.remove("nascosto");
  }
  $("cond-annulla").onclick = () => $("condividi").classList.add("nascosto");
  $("cond-testo").onclick = () => { $("condividi").classList.add("nascosto"); condividiTesto(daCondividere); };
  $("cond-pdf").onclick = () => { $("condividi").classList.add("nascosto"); condividiPdf(daCondividere); };

  function testoDocumento(c) {
    const righe = [];
    righe.push((c.tipoDoc === "busta" ? "💼 Busta paga di " : "🏛️ Pensione di ") + c.periodo);
    righe.push("Netto: " + Motore.euro(c.netto));
    const lordo = c.voci.find(v => v.cat === "TotaleLordo"), tratt = c.voci.find(v => v.cat === "TotaleTrattenute");
    if (lordo || tratt) righe.push([lordo && "Lordo " + Motore.euro(lordo.importo), tratt && "Trattenute " + Motore.euro(tratt.importo)].filter(Boolean).join(" · "));
    for (const v of c.voci) {
      if (v.tipo === "Competenza") righe.push("  + " + (v.descrizione || v.nome) + " " + Motore.euro(v.importo));
      else if (v.tipo === "Trattenuta") righe.push("  − " + (v.descrizione || v.nome) + " " + Motore.euro(v.importo));
    }
    const F = c.extra && c.extra.ferie;
    if (F) {
      const r = ["ferie", "rol", "exfest"].filter(k => F[k]).map(k => F[k].nome + " " + fmt(residuo(F[k]) || 0) + " h");
      if (r.length) righe.push("Restano: " + r.join(", "));
    }
    const T = c.extra && c.extra.tfr;
    if (T && T.retribuzioneUtile) righe.push("TFR del mese (stima): " + Motore.euro(Math.round(T.retribuzioneUtile / 13.5 - (T.contributoAggiuntivo || 0))));
    if (c.daFoto) righe.push("(letto da una foto: verificare sul foglio)");
    return righe.join("\n");
  }

  function condividiTesto(lista) {
    lista = lista.slice().sort((x, y) => (x.chiave || 0) - (y.chiave || 0));
    let t = lista.map(testoDocumento).join("\n\n");
    if (lista.length > 1) for (const a of Motore.riepilogoAnni(lista))
      t += `\n\n📊 ${a.anno}: netto totale ${Motore.euro(a.netto)} su ${a.documenti} documenti`;
    t += "\n\nPreparato con l'app «Cedolino Chiaro».";
    if (Android) Android.condividiTesto(lista.length === 1 ? testoDocumento(lista[0]).split("\n")[0] : "Riepilogo documenti", t);
    else if (navigator.share) navigator.share({ text: t }).catch(() => { });
    else { navigator.clipboard && navigator.clipboard.writeText(t); avviso("Testo copiato"); }
  }

  function condividiPdf(lista) {
    lista = lista.slice().sort((x, y) => (x.chiave || 0) - (y.chiave || 0));
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ unit: "mm", format: "a4" });
    const W = 210, M = 16;
    let y = 0;
    const testo = (t, x, opz) => pdf.text(String(t), x, y, opz);
    const vaiA = dy => { y += dy; if (y > 280) { pdf.addPage(); y = 20; } };
    const blu = () => pdf.setTextColor(31, 78, 121), nero = () => pdf.setTextColor(29, 27, 24), grigio = () => pdf.setTextColor(92, 87, 79);

    lista.forEach((c, i) => {
      if (i > 0) pdf.addPage();
      y = 20;
      pdf.setFont("helvetica", "bold"); pdf.setFontSize(18); blu();
      testo((c.tipoDoc === "busta" ? "Busta paga di " : "Pensione di ") + c.periodo, M);
      vaiA(10); pdf.setFontSize(12); grigio(); pdf.setFont("helvetica", "normal");
      testo("Netto ricevuto", M); vaiA(9);
      pdf.setFont("helvetica", "bold"); pdf.setFontSize(24); blu(); testo(Motore.euro(c.netto), M); vaiA(12);
      pdf.setFontSize(11);
      for (const s of Motore.spiegaVoci(c)) {
        if (s.tipo === "Totale") continue;
        pdf.setFont("helvetica", "bold"); nero();
        const tit = pdf.splitTextToSize(s.titolo, 120);
        testo(tit, M);
        if (s.tipo === "Trattenuta") pdf.setTextColor(163, 50, 31); else if (s.tipo === "Competenza") pdf.setTextColor(30, 107, 58); else grigio();
        testo(s.importo || "", W - M, { align: "right" });
        vaiA(5 * tit.length);
        pdf.setFont("helvetica", "normal"); grigio(); pdf.setFontSize(9.5);
        const sp = pdf.splitTextToSize(s.testo, W - 2 * M);
        testo(sp, M); vaiA(4.3 * sp.length + 3); pdf.setFontSize(11);
      }
      for (const s of Motore.spiegaVoci(c).filter(s => s.tipo === "Totale")) {
        pdf.setFont("helvetica", "bold"); nero(); testo(s.titolo, M); testo(s.importo, W - M, { align: "right" }); vaiA(6);
      }
      const F = c.extra && c.extra.ferie, T = c.extra && c.extra.tfr;
      if (F || (T && T.retribuzioneUtile)) {
        vaiA(4); pdf.setFont("helvetica", "bold"); blu(); testo("Ferie, permessi e TFR", M); vaiA(6);
        pdf.setFont("helvetica", "normal"); nero();
        if (F) for (const k of ["ferie", "rol", "exfest"]) if (F[k]) { testo(F[k].nome + ": restano " + fmt(residuo(F[k]) || 0) + " ore", M); vaiA(5.5); }
        if (T && T.retribuzioneUtile) { testo("TFR messo da parte questo mese (stima): " + Motore.euro(Math.round(T.retribuzioneUtile / 13.5 - (T.contributoAggiuntivo || 0))), M); vaiA(5.5); }
      }
      if (c.daFoto) { vaiA(3); grigio(); pdf.setFontSize(9); testo("Letto da una foto: verificare gli importi sul documento originale.", M); }
    });

    if (lista.length > 1) {
      pdf.addPage(); y = 20;
      pdf.setFont("helvetica", "bold"); pdf.setFontSize(18); blu(); testo("Riepilogo", M); vaiA(12);
      pdf.setFontSize(11);
      for (const a of Motore.riepilogoAnni(lista)) {
        pdf.setFont("helvetica", "bold"); nero(); testo(String(a.anno) + " (" + a.documenti + " documenti)", M); vaiA(6);
        pdf.setFont("helvetica", "normal");
        const r = [["Netto ricevuto", a.netto], ["Lordo", a.lordo], ["Contributi", a.contributi], ["Tasse (IRPEF e addizionali)", a.tasse], ["TFR messo da parte (stima)", a.tfr]];
        for (const [n, v] of r) if (v) { testo(n, M + 4); testo(Motore.euro(v), W - M, { align: "right" }); vaiA(6); }
        vaiA(4);
      }
      pdf.setFont("helvetica", "bold"); blu(); testo("Mese per mese", M); vaiA(7); pdf.setFont("helvetica", "normal"); nero();
      for (const c of lista) { testo(maiuscola(c.periodo), M + 4); testo(Motore.euro(c.netto), W - M, { align: "right" }); vaiA(6); }
    }
    const n = pdf.getNumberOfPages();
    for (let i = 1; i <= n; i++) {
      pdf.setPage(i); pdf.setFontSize(8); grigio(); pdf.setFont("helvetica", "normal");
      pdf.text("Preparato con l'app «Cedolino Chiaro» — spiegazioni indicative, aggiornate al " + (K ? dataBella(K.versione) : "") + ". Pagina " + i + " di " + n, M, 290);
    }
    const nomeFile = lista.length === 1 ? "Riepilogo " + lista[0].periodo + ".pdf"
      : "Riepilogo " + lista.length + " documenti.pdf";
    const b64 = pdf.output("datauristring").split(",")[1];
    if (Android) Android.condividiPdf(nomeFile, b64);
    else { pdf.save(nomeFile); }
  }


  // =====================================================================
  // Preferenze di lettura: caratteri e contrasto
  // =====================================================================
  const facile = () => Pref.leggi("facile", "") === "si";
  function scegliFacile(si) {
    Pref.scrivi("facile", si ? "si" : "no");
    if (si && Pref.leggi("caratteri", "normali") === "normali") Pref.scrivi("caratteri", "grandi");
    if (!si && Pref.leggi("caratteri", "normali") === "grandi") Pref.scrivi("caratteri", "normali");
    applicaAspetto();
  }
  const Pref = {
    leggi(k, d) { try { const v = localStorage.getItem("pref." + k); return v == null ? d : v; } catch (e) { return d; } },
    scrivi(k, v) { try { localStorage.setItem("pref." + k, v); } catch (e) { } }
  };
  function applicaAspetto() {
    const h = document.documentElement;
    h.classList.remove("grandi", "enormi");
    const c = Pref.leggi("caratteri", "normali");
    if (c === "grandi" || c === "enormi") h.classList.add(c);
    h.classList.toggle("contrasto", Pref.leggi("contrasto", "no") === "si");
    h.classList.toggle("facile", Pref.leggi("facile", "") === "si");
    // Tema: automatico segue il telefono (l'app Android lo comunica con temaSistema)
    const tema = Pref.leggi("tema", "auto");
    const sistema = window.__sistemaScuro != null ? window.__sistemaScuro
      : !!(window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches);
    const scuro = !h.classList.contains("contrasto") && (tema === "scuro" || (tema === "auto" && sistema));
    h.classList.toggle("scuro", scuro);
    const sfondo = getComputedStyle(h).getPropertyValue("--carta").trim() || (scuro ? "#1d2a35" : "#ffffff");
    try { if (Android && Android.coloreBarre) Android.coloreBarre(sfondo, !scuro); } catch (e) { }
  }
  window.temaSistema = function (scuro) { window.__sistemaScuro = !!scuro; applicaAspetto(); };
  if (window.matchMedia) try { matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => { if (window.__sistemaScuro == null) applicaAspetto(); }); } catch (e) { }
  addEventListener("scroll", () => document.body.classList.toggle("scorre", scrollY > 4), { passive: true });
  applicaAspetto();

  function aBase64(bytes) {
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  function scaricaNelBrowser(nome, bytes, tipo) {
    const url = URL.createObjectURL(new Blob([bytes], { type: tipo }));
    const a = document.createElement("a"); a.href = url; a.download = nome; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
  }
  function condividiBytes(nome, tipo, bytes) {
    if (Android) Android.condividiFile(nome, tipo, aBase64(bytes));
    else scaricaNelBrowser(nome, bytes, tipo);
  }
  const oggiPerNome = () => { const d = new Date(); return d.getDate() + "-" + (d.getMonth() + 1) + "-" + d.getFullYear(); };

  // Esegue f con l'archivio aperto (chiede il PIN se serve); se non c'è un archivio, avvisa.
  function conArchivio(f, annulla) {
    if (Arch.aperto()) return f();
    if (Arch.esiste()) return chiediPin("apri", f, annulla || mostraHome);
    // Nessun archivio: lo si crea ora (diario, domande e preferenze personali stanno lì dentro, cifrati)
    if (!confirm("Questa funzione salva i dati in modo protetto, con un PIN.\n\nVuoi scegliere il PIN adesso?")) { if (annulla) annulla(); return; }
    chiediPin("crea", pin => {
      const r = Arch.crea(pin, vecchiNonProtetti() || {});
      if (r.ok) { try { localStorage.removeItem(CHIAVE_VECCHIA); } catch (e) { } avviso("Archivio protetto creato"); f(); }
      else { alert("Non sono riuscito a creare l'archivio protetto."); if (annulla) annulla(); }
    }, annulla || mostraHome);
  }

  // =====================================================================
  // Impostazioni
  // =====================================================================
  function mostraImpostazioni() {
    for (const b of $("imp-caratteri").children) b.classList.toggle("scelto", b.dataset.v === Pref.leggi("caratteri", "normali"));
    $("imp-lingua-nome").textContent = (window.LINGUA_SCELTA === "auto" ? "Auto · " : "") + window.LINGUE[window.LINGUA] + (window.LINGUA === "it" ? "" : " · Lingua");
    const sotto = (id, t) => { $(id).querySelector(".t2").textContent = t; };
    sotto("imp-contrasto", Pref.leggi("contrasto", "no") === "si" ? "Attivo: tocca per disattivarlo" : "Disattivo: tocca per attivarlo");
    for (const b of $("imp-tema").children) b.classList.toggle("scelto", b.dataset.v === Pref.leggi("tema", "auto"));
    sotto("imp-facile", facile() ? "Attiva: scritte grandi, meno pulsanti, lettura automatica" : "Disattiva: tocca per avere l'app più semplice");
    sotto("imp-nascondi", nascondiAttivo() ? "Nascosti: tocca per mostrarli sempre" : "Visibili: tocca per nasconderli");
    const disp = !!(Android && Android.improntaDisponibile());
    $("imp-impronta").classList.toggle("nascosto", !disp || !Arch.esiste());
    if (disp) sotto("imp-impronta", Android.improntaAttiva(Arch.profilo) ? "Attiva: tocca per disattivarla" : "Apri l'archivio con il dito");
    for (const b of $("imp-pagamento").children) b.classList.toggle("scelto", b.dataset.v === Pref.leggi("pagamento", "banca"));
    const sel = $("imp-giorno-paga");
    if (!sel.options.length) sel.innerHTML = '<option value="">Non impostato</option>' + Array.from({ length: 31 }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join("");
    sel.value = Pref.leggi("giornoPaga", "");
    $("cancella").classList.toggle("nascosto", !Arch.esiste());
    const tipo = tipoUtente();
    for (const b of $("imp-tipo").children) b.classList.toggle("scelto", b.dataset.v === tipo);
    $("imp-blocco-pensione").classList.toggle("nascosto", !perPensione(tipo));
    $("imp-blocco-stipendio").classList.toggle("nascosto", !perLavoro(tipo));
    $("imp-cu").classList.toggle("nascosto", !perLavoro(tipo));
    $("imp-scatti").classList.toggle("nascosto", !perLavoro(tipo));
    $("imp-simulatore").classList.toggle("nascosto", !perLavoro(tipo));
    mostra("impostazioni");
  }
  $("vai-impostazioni").onclick = mostraImpostazioni;
  $("imp-indietro").onclick = mostraHome;
  for (const b of $("imp-caratteri").children) b.onclick = () => { Pref.scrivi("caratteri", b.dataset.v); applicaAspetto(); mostraImpostazioni(); };
  $("imp-nascondi").onclick = () => { Pref.scrivi("nascondiImporti", nascondiAttivo() ? "no" : "si"); importiVisibili = false; mostraImpostazioni(); };
  for (const b of $("imp-tema").children) b.onclick = () => { Pref.scrivi("tema", b.dataset.v); applicaAspetto(); mostraImpostazioni(); };
  $("imp-contrasto").onclick = () => { Pref.scrivi("contrasto", Pref.leggi("contrasto", "no") === "si" ? "no" : "si"); applicaAspetto(); mostraImpostazioni(); };
  for (const b of $("imp-pagamento").children) b.onclick = () => { Pref.scrivi("pagamento", b.dataset.v); mostraImpostazioni(); };
  $("imp-giorno-paga").onchange = e => Pref.scrivi("giornoPaga", e.target.value);
  for (const b of $("imp-tipo").children) b.onclick = () => { scegliTipo(b.dataset.v); mostraImpostazioni(); };
  $("imp-persone").onclick = () => mostraPersone();
  $("imp-impronta").onclick = () => {
    if (Android.improntaAttiva(Arch.profilo)) { Android.disattivaImpronta(Arch.profilo); avviso("Impronta disattivata: userai il PIN"); mostraImpostazioni(); }
    else attivaImpronta();
  };

  // =====================================================================
  // Impronta digitale (la parte sicura è in Java: qui solo i messaggi)
  // =====================================================================
  let improntaInAttivazione = false;
  function attivaImpronta() {
    if (!Arch.aperto()) { chiediPin("apri", () => { mostraImpostazioni(); attivaImpronta(); }, mostraImpostazioni); return; }
    improntaInAttivazione = true;
    $("impronta-msg").textContent = "Per attivare lo sblocco con l'impronta.";
    $("velo-impronta").classList.remove("nascosto");
    Android.attivaImpronta();
  }
  $("impronta-annulla").onclick = () => {
    if (Android) Android.annullaImpronta();
    $("velo-impronta").classList.add("nascosto"); improntaInAttivazione = false;
  };
  window.improntaEsito = function (stato, msg, dati) {
    if (improntaInAttivazione) {
      if (stato === "attivata") {
        $("velo-impronta").classList.add("nascosto"); improntaInAttivazione = false;
        avviso("Fatto: ora puoi aprire con l'impronta"); mostraImpostazioni();
      } else if (stato === "riprova" || stato === "aiuto") $("impronta-msg").textContent = msg;
      else { $("velo-impronta").classList.add("nascosto"); improntaInAttivazione = false; alert(msg || "Non sono riuscito ad attivare l'impronta."); }
      return;
    }
    if (schermata !== "pin") return;
    if (stato === "aperto" && dati) {
      Arch.dopoApertura(dati);
      clearInterval(pinStato.timer);
      pinStato.cifre = "";
      if (pinStato.dopo) pinStato.dopo();
    } else if (stato === "riprova" || stato === "aiuto") messaggioPin(msg, true);
    else { messaggioPin(msg || "Usa il PIN.", true); $("pin-impronta").classList.add("nascosto"); }
  };

  // =====================================================================
  // Persone (profili): ognuna con i suoi documenti e il suo PIN
  // =====================================================================
  // Le icone dei profili si salvano come emoji (compatibilità con i profili esistenti),
  // ma sullo schermo diventano icone a linea (vedi icone.js).
  const ICONE = ["🙂", "😊", "😎", "🧑", "👨", "👩", "👦", "👴", "👷", "👩‍⚕️", "👨‍🍳", "🎓",
    "🐶", "🐱", "🌻", "⭐", "❤️", "🏠", "🚗", "🎵", "⚽", "📖", "☕", "💼"];
  const grigliaIcone = (id, scelta) => `<div class="chip-gruppo icone" id="${id}">${ICONE.map(i =>
    `<button class="chip ${i === scelta ? "scelto" : ""}" data-i="${i}" aria-label="Icona ${i}">${i}</button>`).join("")}</div>`;
  const legaIcone = id => { for (const b of $(id).children) b.onclick = () => { for (const x of $(id).children) x.classList.toggle("scelto", x === b); }; };

  function mostraPersone() {
    let lista = Arch.profili();
    if (!lista.find(p => p.id === Arch.profilo)) lista = lista.concat([{ id: Arch.profilo, nome: Arch.profilo === "io" ? "Io" : Arch.profilo, icona: "🙂" }]);
    $("pagina-titolo").textContent = "👥 Persone";
    let h = `<p class="nota" style="text-align:left;margin:0 4px 12px">Ogni persona ha i suoi documenti e il suo PIN. Comodo se aiuti i tuoi genitori: la pensione della mamma, la tua busta paga…</p>`;
    for (const p of lista) {
      const inUso = p.id === Arch.profilo;
      h += `<div class="scheda persona"><span class="icona-grande">${esc(p.icona || "🙂")}</span>
        <span class="nome">${esc(p.nome)}${inUso ? ' <span class="etichetta-tipo">in uso</span>' : ""}<br>
        <span class="nota" style="margin:0">${Arch.esiste(p.id) ? "🔒 documenti protetti" : "nessun documento"}</span></span>
        <button class="chip" data-modifica="${esc(p.id)}" aria-label="Modifica ${esc(p.nome)}">✏️</button>
        ${inUso ? "" : `<button class="chip" data-usa="${esc(p.id)}">Apri</button>`}
        ${lista.length > 1 ? `<button class="chip" data-elimina="${esc(p.id)}" aria-label="Elimina ${esc(p.nome)}">🗑️</button>` : ""}</div>`;
    }
    h += `<div class="scheda"><h3 style="margin-top:0">➕ Aggiungi una persona</h3>
      <input id="nuova-nome" class="campo" maxlength="30" placeholder="Nome, es. Mamma">
      <div class="nota" style="text-align:left;margin:0">Scegli un'icona</div>
      ${grigliaIcone("nuova-icona", "👵")}
      <button class="primario" id="nuova-ok" style="margin:14px 0 0">Aggiungi</button></div>`;
    $("pagina-corpo").innerHTML = h;
    for (const b of $("pagina-corpo").querySelectorAll("[data-usa]")) b.onclick = () => passaA(b.dataset.usa);
    for (const b of $("pagina-corpo").querySelectorAll("[data-elimina]")) b.onclick = () => {
      const p = lista.find(x => x.id === b.dataset.elimina);
      if (!confirm("Vuoi eliminare " + p.nome + " e tutti i suoi documenti salvati? Non si potranno recuperare.")) return;
      Arch.cancella(p.id);
      const resto = lista.filter(x => x.id !== p.id);
      Arch.salvaProfili(resto);
      if (p.id === Arch.profilo) Arch.usa(resto[0].id);
      mostraPersone();
    };
    legaIcone("nuova-icona");
    // Modifica di nome e icona
    for (const b of $("pagina-corpo").querySelectorAll("[data-modifica]")) b.onclick = () => {
      const p = lista.find(x => x.id === b.dataset.modifica);
      const scheda = b.closest(".scheda");
      scheda.className = "scheda";
      scheda.innerHTML = `<h3 style="margin-top:0">✏️ Modifica ${esc(p.nome)}</h3>
        <label>Nome<input id="mod-nome" class="campo" maxlength="30" value="${esc(p.nome)}"></label>
        <div class="nota" style="text-align:left;margin:0">Icona</div>
        ${grigliaIcone("mod-icona", p.icona || "🙂")}
        <button class="primario" id="mod-ok" style="margin:14px 0 8px">Salva</button>
        <button class="leggero" id="mod-annulla">Annulla</button>`;
      legaIcone("mod-icona");
      $("mod-annulla").onclick = mostraPersone;
      $("mod-ok").onclick = () => {
        const nome = $("mod-nome").value.trim();
        if (!nome) { alert("Scrivi un nome."); return; }
        const icona = ($("mod-icona").querySelector(".scelto") || {}).dataset.i || p.icona || "🙂";
        const nuova = lista.map(x => x.id === p.id ? { id: x.id, nome, icona } : x);
        if (!Arch.salvaProfili(nuova)) { alert("Non sono riuscito a salvare la modifica."); return; }
        avviso("Fatto: " + icona + " " + nome);
        aggiornaSchede();
        mostraPersone();
      };
      $("mod-nome").focus();
    };
    $("nuova-ok").onclick = () => {
      const nome = $("nuova-nome").value.trim();
      if (!nome) { alert("Scrivi un nome."); return; }
      const icona = ($("nuova-icona").querySelector(".scelto") || {}).dataset.i || "🙂";
      let base = nome.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "").slice(0, 12) || "persona", id = base, n = 2;
      while (lista.find(x => x.id === id)) id = base.slice(0, 10) + n++;
      Arch.salvaProfili(lista.concat([{ id, nome, icona }]));
      passaA(id);
    };
    $("pagina-indietro").onclick = mostraHome;
    mostra("pagina");
  }
  function passaA(id) {
    Arch.usa(id);
    const p = Arch.profiloCorrente();
    if (Arch.esiste()) chiediPin("apri", () => { mostraHome(); avviso("Documenti di " + p.nome); }, mostraPersone);
    else { mostraHome(); avviso("Ora stai usando i documenti di " + p.nome); }
  }
  $("chip-profilo").onclick = () => mostraPersone();
  $("pin-persona").onclick = () => mostraPersone();

  // =====================================================================
  // Password (per il backup)
  // =====================================================================
  function chiediPassword(opz) {
    return new Promise(risolvi => {
      $("pw-titolo").textContent = opz.titolo; $("pw-testo").textContent = opz.testo || "";
      $("pw-1").value = ""; $("pw-2").value = ""; $("pw-errore").textContent = opz.errore || "";
      $("pw-2").classList.toggle("nascosto", !opz.conferma);
      $("pw-1").setAttribute("autocomplete", opz.conferma ? "new-password" : "current-password");
      $("velo-password").classList.remove("nascosto");
      setTimeout(() => $("pw-1").focus(), 50);
      const chiudi = v => { $("velo-password").classList.add("nascosto"); risolvi(v); };
      $("pw-annulla").onclick = () => chiudi(null);
      $("pw-ok").onclick = () => {
        const a = $("pw-1").value;
        if (opz.conferma && a.length < 8) { $("pw-errore").textContent = "Usa almeno 8 caratteri."; return; }
        if (opz.conferma && a !== $("pw-2").value) { $("pw-errore").textContent = "Le due password non sono uguali."; return; }
        if (!a) { $("pw-errore").textContent = "Scrivi la password."; return; }
        chiudi(a);
      };
    });
  }

  // =====================================================================
  // Backup cifrato: "CEDB1" | sale(16) | iv(12) | AES-256-GCM(JSON), chiave PBKDF2-SHA256 dalla password
  // =====================================================================
  const MAGIA_BACKUP = "CEDB1";
  async function chiaveBackup(password, sale) {
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", salt: sale, iterations: 310000, hash: "SHA-256" }, base,
      { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  async function creaBackup(password) {
    const contenuto = JSON.stringify({ app: "il-mio-cedolino", versione: 1, creato: new Date().toISOString(),
      persona: Arch.profiloCorrente().nome, cedolini: Arch.dati.cedolini, diario: Arch.dati.diario || {} });
    const sale = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode(MAGIA_BACKUP) },
      await chiaveBackup(password, sale), new TextEncoder().encode(contenuto)));
    const out = new Uint8Array(5 + 16 + 12 + ct.length);
    out.set(new TextEncoder().encode(MAGIA_BACKUP), 0); out.set(sale, 5); out.set(iv, 21); out.set(ct, 33);
    return out;
  }
  async function apriBackup(password, buffer) {
    const b = new Uint8Array(buffer);
    if (b.length < 50 || String.fromCharCode.apply(null, b.subarray(0, 5)) !== MAGIA_BACKUP) throw new Error("non è un backup");
    const testo = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.subarray(21, 33), additionalData: new TextEncoder().encode(MAGIA_BACKUP) },
      await chiaveBackup(password, b.subarray(5, 21)), b.subarray(33));
    const d = JSON.parse(new TextDecoder().decode(testo));
    if (d.app !== "il-mio-cedolino" || typeof d.cedolini !== "object") throw new Error("contenuto non valido");
    return d;
  }

  $("imp-backup").onclick = () => conArchivio(async () => {
    const pw = await chiediPassword({ titolo: "Scegli una password per il backup", conferma: true,
      testo: "Almeno 8 caratteri. Scrivila da qualche parte: senza password il backup non si può aprire, nemmeno da noi." });
    if (!pw) { mostraImpostazioni(); return; }
    mostra("attesa"); avanzamento("⏳ Preparo il backup…", null);
    try {
      const bytes = await creaBackup(pw);
      mostraImpostazioni();
      condividiBytes("Backup cedolini " + Arch.profiloCorrente().nome + " " + oggiPerNome() + ".cedolino", "application/octet-stream", bytes);
      avviso("Salvalo su Google Drive o mandalo a te stesso per email");
    } catch (e) { console.log(e); mostraImpostazioni(); alert("Non sono riuscito a creare il backup."); }
  }, mostraImpostazioni);

  $("file-backup").addEventListener("change", async e => {
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (f) avviaRipristino(await f.arrayBuffer());
  });

  async function avviaRipristino(buffer, errore) {
    const pw = await chiediPassword({ titolo: "Password del backup", conferma: false, errore,
      testo: "Scrivi la password che avevi scelto quando hai creato il backup." });
    if (!pw) { mostraHome(); return; }
    mostra("attesa"); avanzamento("⏳ Apro il backup…", null);
    let d;
    try { d = await apriBackup(pw, buffer); }
    catch (e) { return avviaRipristino(buffer, "Password sbagliata, oppure il file non è un backup di questa app."); }
    const unisci = () => {
      let aggiunti = 0, presenti = 0;
      for (const id in d.cedolini) {
        if (Arch.dati.cedolini[id]) { presenti++; continue; }
        Arch.dati.cedolini[id] = d.cedolini[id]; aggiunti++;
      }
      if (d.diario && typeof d.diario === "object") {
        if (!Arch.dati.diario) Arch.dati.diario = {};
        for (const k in d.diario) if (/^\d{4}-\d{2}-\d{2}$/.test(k) && !Arch.dati.diario[k]) Arch.dati.diario[k] = d.diario[k];
      }
      Arch.migra();
      Arch.scrivi();
      mostraHome();
      alert("Backup ripristinato: " + aggiunti + " documenti aggiunti" + (presenti ? ", " + presenti + " erano già presenti." : "."));
    };
    if (Arch.aperto()) unisci();
    else if (Arch.esiste()) chiediPin("apri", unisci, mostraHome);
    else chiediPin("crea", pin => { if (Arch.crea(pin, {}).ok) unisci(); else mostraHome(); }, mostraHome);
  }

  // =====================================================================
  // Certificazione Unica: confronto con le buste dell'anno
  // =====================================================================
  $("file-cu").addEventListener("change", async e => {
    const f = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!f) return;
    const buffer = await f.arrayBuffer();
    conArchivio(async () => {
      mostra("attesa"); avanzamento("⏳ Leggo la Certificazione Unica…", null);
      try {
        const pagine = await paginePdf(buffer);
        const pezzi = [].concat(...pagine.map((pz, i) => pz.map(q => Object.assign({}, q, { y: q.y - i * 10000 }))));
        mostraCU(Motore.leggiCU(pezzi));
      } catch (err) { console.log(err); errore("Non riesco a leggere questo PDF."); }
    }, tornaAllaScheda);
  });

  function mostraCU(cu) {
    const conf = Motore.confrontaCU(cu, Arch.documenti());
    $("pagina-titolo").textContent = "📑 Certificazione Unica" + (cu.annoRedditi ? " (redditi " + cu.annoRedditi + ")" : "");
    let h = "";
    const letti = [["Reddito di lavoro dipendente", cu.reddito], ["IRPEF trattenuta", cu.ritenuteIrpef], ["Addizionale regionale", cu.addizionaleRegionale], ["Contributi a tuo carico", cu.contributi]].filter(x => x[1] != null);
    if (!letti.length) h += `<div class="scheda avviso"><strong>⚠️ Non riesco a leggere questa CU</strong>Prova con il PDF originale (non una foto o una scansione).</div>`;
    else h += `<div class="scheda"><h3 style="margin-top:0">Cosa ho letto nella CU</h3>${letti.map(([n, v]) => `<div class="riga-cu"><span>${esc(n)}</span><b>${esc(Motore.euro(v))}</b></div>`).join("")}</div>`;
    if (letti.length && !conf.buste) h += `<div class="scheda avviso"><strong>ℹ️ Mancano le buste del ${esc(conf.anno || "")}</strong>Carica le buste paga di quell'anno (anche tutte insieme in un PDF) per fare il confronto.</div>`;
    if (conf.righe.length) {
      h += `<div class="scheda"><h3 style="margin-top:0">Confronto con le tue buste (${conf.mesi} mesi salvati)</h3>`;
      for (const r of conf.righe) h += `<div class="riga-cu"><span>${r.ok ? "✅" : "⚠️"} ${esc(r.nome)}<br><span class="nota" style="margin:0">${esc(r.nota)}</span></span>
        <span style="text-align:right">CU ${esc(Motore.euro(r.cu))}<br>buste ${esc(Motore.euro(r.buste))}</span></div>`;
      const tuttiOk = conf.righe.every(r => r.ok);
      h += `<p style="margin:12px 0 0">${tuttiOk ? "✅ Le cifre principali corrispondono." : "⚠️ Alcune cifre non corrispondono. Può dipendere da mesi mancanti nell'archivio, da altri redditi o da conguagli: fai controllare la CU al CAF o all'ufficio del personale."}</p></div>`;
    }
    h += `<p class="nota" style="text-align:left">Controllo indicativo: i modelli di CU cambiano tra aziende e anni, quindi alcune cifre potrebbero non essere lette.</p>`;
    $("pagina-corpo").innerHTML = h;
    $("pagina-indietro").onclick = tornaAllaScheda;
    mostra("pagina");
  }

  // =====================================================================
  // Simulatore "cosa succede se"
  // =====================================================================
  // ---------- Scatti di anzianità ----------
  const chiaveScatti = () => "scatti." + (Arch.profilo || "io");
  function datiScatti() { try { return JSON.parse(Pref.leggi(chiaveScatti(), "null")) || { ultimo: "", anni: 3 }; } catch (e) { return { ultimo: "", anni: 3 }; } }
  function prossimoScatto(d, oggi) {
    const m = /^(\d{4})-(\d{2})$/.exec(d.ultimo || ""); if (!m) return null;
    oggi = oggi || new Date();
    let x = new Date(+m[1], +m[2] - 1 + d.anni * 12, 1);
    const inizioMese = new Date(oggi.getFullYear(), oggi.getMonth(), 1);
    while (x < inizioMese) x = new Date(x.getFullYear() + d.anni, x.getMonth(), 1);
    return x;
  }
  function mostraScatti() {
    const b = ultimaBusta(), d = datiScatti();
    const voce = b && b.voci.find(v => v.importo && /scatt|anzianit/i.test((v.descrizione || "") + " " + (v.nome || "")));
    $("pagina-titolo").textContent = "Scatti di anzianità";
    $("pagina-corpo").innerHTML = `
      <div class="banner ${voce ? "t-verde" : "t-viola"}"><span class="tondo">🪜</span><div>
        <div class="t1">${voce ? "Nella busta di " + esc(b.periodo) + " ci sono" : b ? "Nella busta di " + esc(b.periodo) + " non trovo scatti" : "Non ho ancora una tua busta paga"}</div>
        <div class="t2">${voce ? "«" + esc(voce.descrizione || voce.nome) + "»: " + esc(Motore.euro(voce.importo)) + " al mese in più per gli anni di lavoro."
          : b ? "Forse non li hai ancora maturati, oppure nella busta hanno un altro nome." : "Aggiungi una busta paga: cerco gli scatti già maturati."}</div></div></div>
      <div class="scheda" style="margin-top:12px">
        <label>Quando è arrivato l'ultimo scatto? (o quando hai iniziato a lavorare lì)<input id="sc-ultimo" class="campo" type="month" value="${esc(d.ultimo)}"></label>
        <div class="nota" style="text-align:left;margin:10px 0 4px">Ogni quanti anni arriva uno scatto?</div>
        <div class="chip-gruppo" id="sc-anni">${[2, 3, 4].map(v => `<button class="chip ${v === d.anni ? "scelto" : ""}" data-v="${v}">${v} anni</button>`).join("")}</div>
        <p class="nota" style="text-align:left">Lo trovi nel tuo contratto. Per esempio: commercio ogni 3 anni, metalmeccanici ogni 2 anni. Gli scatti hanno un numero massimo.</p>
      </div>
      <div id="sc-esito" aria-live="polite"></div>`;
    const calcola = () => {
      const x = prossimoScatto(d);
      Pref.scrivi(chiaveScatti(), JSON.stringify(d));
      $("sc-esito").innerHTML = x ? `<div class="scheda netto"><div class="etichetta">Il prossimo scatto dovrebbe arrivare con la busta di</div>
        <div class="cifra">${esc(maiuscola(Motore.nomeMese(x.getMonth() + 1)))} ${x.getFullYear()}</div>
        <div class="etichetta">Te lo ricordo tra i promemoria della campanella.</div></div>
        <button class="secondario" id="sc-cal">📅 Aggiungi al calendario</button>` : "";
      if ($("sc-cal")) $("sc-cal").onclick = () => {
        const t = "Controlla lo scatto di anzianità", testo = "Dovrebbe esserci un nuovo scatto di anzianità: controlla la busta paga con l'app Cedolino Chiaro.";
        if (Android) Android.aggiungiAlCalendario(t, testo, iso(x)); else avviso("Sul telefono si apre il calendario");
      };
    };
    $("sc-ultimo").onchange = () => { d.ultimo = $("sc-ultimo").value; calcola(); };
    for (const c of $("sc-anni").children) c.onclick = () => { for (const y of $("sc-anni").children) y.classList.toggle("scelto", y === c); d.anni = +c.dataset.v; calcola(); };
    calcola();
    $("pagina-indietro").onclick = tornaAllaScheda;
    mostra("pagina");
  }

  function mostraSimulatore(c) {
    const buste = Arch.aperto() ? Arch.documenti().filter(d => d.tipoDoc === "busta") : [];
    const rif = c && c.tipoDoc === "busta" ? c : (buste.find(d => d.mese !== 12) || buste[0]);
    const lordoRif = rif ? ((rif.voci.find(v => v.cat === "TotaleLordo") || {}).importo || rif.totaleCompetenze) / 100 : 2000;
    const ct = rif && rif.extra && rif.extra.contratto;
    const orarioRif = ct && ct.orario && numeroIt(ct.orario) < 100 ? numeroIt(ct.orario) : Math.round(lordoRif / 173 * 100) / 100;
    const stato = { tipo: "straordinari", mens: 13, lordo: Math.round(lordoRif), paga: orarioRif, magg: 25, ore: 10, aumento: 100, pt: 75,
      ral: Math.round(lordoRif * 13 / 500) * 500 + 2000, mensOff: 13 };
    const e2 = n => Motore.euro(Math.round(n * 100));
    const DOMANDE = [
      ["straordinari", "⏱️", "Faccio degli straordinari", "Quanto mi resta in tasca?"],
      ["aumento", "📈", "Ricevo un aumento", "Quanto diventa al netto?"],
      ["parttime", "⏳", "Passo al part-time", "Quanto prenderei?"],
      ["offerta", "💼", "Mi offrono un altro lavoro", "Dal lordo annuo al netto, e il confronto"]];
    $("pagina-titolo").textContent = "Cosa succede se…";
    $("pagina-corpo").innerHTML = `
      <div class="scheda netto sim-esito" aria-live="polite">
        <div class="etichetta" id="sim-titolo"></div>
        <div class="cifra" id="sim-cifra"></div>
        <div class="etichetta" id="sim-da-a"></div>
      </div>
      <div class="sezione-titolo">Cosa vuoi provare?</div>
      <div class="lista" id="sim-tipo">${DOMANDE.map(([v, i, t1, t2]) => `<button class="riga" data-v="${v}" aria-pressed="false"><span class="tondo">${i}</span>
        <span class="testi"><span class="t1">${t1}</span><span class="t2">${t2}</span></span><span class="spunta-sim">✅</span></button>`).join("")}</div>
      <div class="scheda" id="sim-campi" style="margin-top:12px"></div>
      <div class="lista" id="sim-dettaglio"></div>
      <details class="scheda sim-partenza"><summary><b>I tuoi dati di partenza</b><br><span class="nota" id="sim-partenza-sotto" style="margin:0"></span></summary>
        <label>Lordo mensile normale (€)<input id="sim-lordo" class="campo" type="number" inputmode="decimal" step="10" value="${stato.lordo}"></label>
        <label>Paga oraria (€)<input id="sim-paga" class="campo" type="number" inputmode="decimal" step="0.01" value="${stato.paga}"></label>
        <div class="nota" style="text-align:left;margin:0">Mensilità all'anno</div>
        <div class="chip-gruppo" id="sim-mens"><button class="chip scelto" data-v="13">13</button><button class="chip" data-v="14">14</button></div>
      </details>
      <p class="nota" style="text-align:left">Stima con le regole ${esc(String((K && K.regole && K.regole.anno) || ""))}: contributi, IRPEF, detrazioni, taglio del cuneo e addizionali (stimate al 2%). Non considera familiari a carico o altri redditi.</p>`;
    // un numero con i pulsanti − e +
    const passo = (id, etichetta, valore, step, unita, min, max) => `<div class="passo"><div class="passo-lbl">${etichetta}</div>
      <div class="passo-riga"><button class="passo-btn" data-p="${id}" data-d="-${step}" aria-label="Meno">−</button>
      <output id="${id}" class="passo-val">${valore}${unita}</output>
      <button class="passo-btn" data-p="${id}" data-d="${step}" aria-label="Più">+</button></div></div>`;
    const limiti = { ore: [0, 80], aumento: [0, 2000], ral: [5000, 200000] };
    const campi = () => stato.tipo === "straordinari"
      ? passo("ore", "Ore di straordinario al mese", stato.ore, 1, " ore") +
        `<div class="nota" style="text-align:left;margin:12px 0 4px">Maggiorazione (la trovi nel contratto)</div>
         <div class="chip-gruppo" id="sim-magg">${[15, 25, 30, 50].map(v => `<button class="chip ${v === stato.magg ? "scelto" : ""}" data-v="${v}">+${v}%</button>`).join("")}</div>`
      : stato.tipo === "aumento" ? passo("aumento", "Aumento lordo al mese", stato.aumento, 10, " €")
      : stato.tipo === "offerta" ? passo("ral", "Stipendio lordo annuo offerto (RAL)", stato.ral, 500, " €") +
        `<div class="nota" style="text-align:left;margin:12px 0 4px">In quante mensilità?</div>
         <div class="chip-gruppo" id="sim-mens-off">${[12, 13, 14].map(v => `<button class="chip ${v === stato.mensOff ? "scelto" : ""}" data-v="${v}">${v}</button>`).join("")}</div>`
      : `<div class="passo-lbl">Percentuale di part-time</div><div class="chip-gruppo" id="sim-pt">${[50, 60, 75, 80, 90].map(v => `<button class="chip ${v === stato.pt ? "scelto" : ""}" data-v="${v}">${v}%</button>`).join("")}</div>`;
    const calcola = () => {
      const base = Motore.calcolaNettoAnnuo(stato.lordo * stato.mens);
      const nettoOggi = base.netto / stato.mens;
      if (stato.tipo === "offerta") {
        const n = Motore.calcolaNettoAnnuo(stato.ral), alMese = n.netto / stato.mensOff, annuo = n.netto - base.netto;
        $("sim-titolo").textContent = "Con " + e2(stato.ral) + " lordi all'anno in " + stato.mensOff + " mensilità prenderesti";
        $("sim-cifra").textContent = "circa " + e2(alMese) + " al mese";
        $("sim-da-a").textContent = "Rispetto a oggi: " + (annuo >= 0 ? "+" : "−") + e2(Math.abs(annuo)) + " netti all'anno (oggi " + e2(nettoOggi) + " al mese)";
        const riga = (i, t, l, v) => `<div class="riga"><span class="tondo ${t}">${i}</span><span class="testi"><span class="t1">${l}</span></span><span class="valore">${v}</span></div>`;
        const tasse = n.irpef + n.addizionali - n.sommaEsente - n.trattamentoIntegrativo;
        $("sim-dettaglio").innerHTML = `<div class="dentro" style="font-weight:700">L'offerta in un anno</div>` +
          riga("💶", "", "Lordo", e2(n.lordo)) + riga("🌱", "t-acqua", "Contributi (per la tua pensione)", "− " + e2(n.contributi)) +
          riga("🧾", "t-rosso", "Tasse", "− " + e2(tasse)) + riga("✅", "t-verde", "Netto", e2(n.netto));
        $("sim-partenza-sotto").textContent = "Oggi: lordo " + e2(stato.lordo) + " al mese · " + stato.mens + " mensilità" + (rif ? " (dalla busta di " + rif.periodo + ")" : "") + " · tocca per cambiare";
        return;
      }
      let r, titolo;
      if (stato.tipo === "straordinari") { r = Motore.scenario(stato.lordo, stato.mens, "straordinari", { ore: stato.ore, pagaOraria: stato.paga, maggiorazione: stato.magg }); titolo = `Con ${stato.ore} ore di straordinario al mese`; }
      else if (stato.tipo === "aumento") { r = Motore.scenario(stato.lordo, stato.mens, "aumento", { euroMese: stato.aumento }); titolo = `Con ${e2(stato.aumento)} lordi in più al mese`; }
      else { r = Motore.scenario(stato.lordo, stato.mens, "parttime", { percento: stato.pt }); titolo = `Con il part-time al ${stato.pt}%`; }
      // gli straordinari si pagano 12 mesi, aumento e part-time valgono su tutte le mensilità
      const mesi = stato.tipo === "straordinari" ? 12 : stato.mens;
      const diff = r.nettoInPiu / mesi, nuovo = nettoOggi + diff;
      $("sim-titolo").textContent = titolo + " prenderesti";
      $("sim-cifra").textContent = (diff >= 0 ? "+" : "−") + e2(Math.abs(diff)) + " al mese";
      $("sim-da-a").textContent = "netti: da " + e2(nettoOggi) + " a circa " + e2(nuovo);
      const tasse = (r.nuovo.irpef + r.nuovo.addizionali - r.nuovo.sommaEsente - r.nuovo.trattamentoIntegrativo) - (r.base.irpef + r.base.addizionali - r.base.sommaEsente - r.base.trattamentoIntegrativo);
      const contr = r.nuovo.contributi - r.base.contributi, lordo = r.lordoInPiu;
      const riga = (i, t, l, v) => `<div class="riga"><span class="tondo ${t}">${i}</span><span class="testi"><span class="t1">${l}</span></span><span class="valore">${v}</span></div>`;
      const segno = n => (n >= 0 ? "+" : "−") + e2(Math.abs(n) / mesi);
      $("sim-dettaglio").innerHTML = `<div class="dentro" style="font-weight:700">Dove vanno i soldi, al mese</div>` +
        riga("💶", "", "Lordo", segno(lordo)) + riga("🌱", "t-acqua", "Contributi (per la tua pensione)", segno(-contr)) +
        riga("🧾", "t-rosso", "Tasse", segno(-tasse)) + riga("✅", "t-verde", "Netto", segno(r.nettoInPiu));
      $("sim-partenza-sotto").textContent = "Lordo " + e2(stato.lordo) + " · paga oraria " + e2(stato.paga) + " · " + stato.mens + " mensilità" + (rif ? " (dalla busta di " + rif.periodo + ")" : "") + " · tocca per cambiare";
    };
    const disegnaCampi = () => {
      for (const b of $("sim-tipo").children) b.setAttribute("aria-pressed", b.dataset.v === stato.tipo);
      $("sim-campi").innerHTML = campi();
      for (const b of $("sim-campi").querySelectorAll(".passo-btn")) b.onclick = () => {
        const k = b.dataset.p, [mn, mx] = limiti[k];
        stato[k] = Math.max(mn, Math.min(mx, stato[k] + Number(b.dataset.d)));
        $(k).textContent = stato[k] + (k === "ore" ? " ore" : " €"); calcola();
      };
      for (const id of ["sim-magg", "sim-pt", "sim-mens-off"]) if ($(id)) for (const b of $(id).children) b.onclick = () => {
        for (const x of $(id).children) x.classList.toggle("scelto", x === b);
        if (id === "sim-magg") stato.magg = +b.dataset.v; else if (id === "sim-pt") stato.pt = +b.dataset.v; else stato.mensOff = +b.dataset.v; calcola();
      };
      calcola();
    };
    for (const b of $("sim-tipo").children) b.onclick = () => { stato.tipo = b.dataset.v; disegnaCampi(); };
    for (const b of $("sim-mens").children) b.onclick = () => { stato.mens = +b.dataset.v; for (const x of $("sim-mens").children) x.classList.toggle("scelto", x === b); calcola(); };
    $("sim-lordo").oninput = () => { stato.lordo = parseFloat($("sim-lordo").value.replace(",", ".")) || 0; calcola(); };
    $("sim-paga").oninput = () => { stato.paga = parseFloat($("sim-paga").value.replace(",", ".")) || 0; calcola(); };
    disegnaCampi();
    $("pagina-indietro").onclick = c ? () => mostraRisultato(c, { salvare: false }) : tornaAllaScheda;
    mostra("pagina");
  }
  function numeroIt(t) { return parseFloat(String(t).replace(/\./g, "").replace(",", ".")); }
  $("imp-simulatore").onclick = () => { if (Arch.esiste() && !Arch.aperto()) chiediPin("apri", () => mostraSimulatore(null), () => mostraSimulatore(null)); else mostraSimulatore(null); };

  // =====================================================================
  // Excel (CSV)
  // =====================================================================
  function condividiCsv(lista) {
    const testo = Motore.csvDocumenti(lista);
    condividiBytes("Documenti " + Arch.profiloCorrente().nome + " " + oggiPerNome() + ".csv", "text/csv", new TextEncoder().encode(testo));
  }
  $("imp-excel").onclick = () => conArchivio(() => {
    const docs = Arch.documenti();
    if (!docs.length) { alert("Non ci sono documenti salvati."); return; }
    mostraImpostazioni();
    condividiCsv(docs);
  }, mostraImpostazioni);
  $("cond-csv").onclick = () => { $("condividi").classList.add("nascosto"); condividiCsv(daCondividere); };

  // =====================================================================
  // Promemoria: pagamenti, documenti mancanti, ferie in scadenza
  // =====================================================================
  function dataLunga(d) {
    return ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"][d.getDay()] + " " + d.getDate() + " " + Motore.nomeMese(d.getMonth() + 1) + " " + d.getFullYear();
  }
  const iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");

  function promemoria() {
    const out = [], oggi = new Date(); oggi.setHours(0, 0, 0, 0);
    const docs = Arch.documenti();
    const pagamento = Pref.leggi("pagamento", "banca"), tipo = tipoUtente();
    if (perPensione(tipo)) {
      const poste = pagamento === "poste";
      let d = Motore.dataPagamentoPensione(oggi.getFullYear(), oggi.getMonth() + 1, poste);
      if (d < oggi) d = Motore.dataPagamentoPensione(oggi.getMonth() === 11 ? oggi.getFullYear() + 1 : oggi.getFullYear(), oggi.getMonth() === 11 ? 1 : oggi.getMonth() + 2, poste);
      out.push({ icona: "🏛️", testo: (d.getTime() === oggi.getTime() ? "Oggi" : "Prossima pensione: ") + (d.getTime() === oggi.getTime() ? " arriva la pensione" : dataLunga(d)) + (poste ? " (Poste)" : " (banca)") + ".",
        nota: "Calcolata con la regola INPS del primo giorno bancabile (a gennaio il secondo).",
        cal: { titolo: "Arriva la pensione", data: iso(d), testo: "Controlla l'accredito e apri il cedolino con l'app Cedolino Chiaro." } });
    }
    if (perPensione(tipo)) {
      // l'INPS pubblica il cedolino nell'ultima settimana del mese prima
      const fine = new Date(oggi.getFullYear(), oggi.getMonth() + 1, 0).getDate();
      const mm = oggi.getMonth() === 11 ? 1 : oggi.getMonth() + 2, aa = oggi.getMonth() === 11 ? oggi.getFullYear() + 1 : oggi.getFullYear();
      if (oggi.getDate() >= fine - 7 && !docs.some(d => d.tipoDoc === "pensione" && d.mese === mm && d.anno === aa))
        out.push({ icona: "📬", testo: "Il cedolino della pensione di " + Motore.nomeMese(mm) + " è già disponibile su MyINPS e nell'app INPS Mobile: scaricalo e aprilo qui per controllarlo.",
          nota: "L'INPS lo pubblica di solito nell'ultima settimana del mese prima." });
    }
    if (perLavoro(tipo)) {
      const x = prossimoScatto(datiScatti(), oggi);
      if (x && (x - oggi) / 86400000 <= 60)
        out.push({ icona: "🪜", testo: "Con la busta di " + Motore.nomeMese(x.getMonth() + 1) + " " + x.getFullYear() + " dovrebbe arrivare un nuovo scatto di anzianità: controlla che ci sia.",
          cal: { titolo: "Controlla lo scatto di anzianità", data: iso(x), testo: "Dovrebbe esserci un nuovo scatto di anzianità: controlla la busta paga con l'app Cedolino Chiaro." } });
    }
    const gp = parseInt(Pref.leggi("giornoPaga", ""), 10);
    if (perLavoro(tipo) && gp >= 1 && gp <= 31) {
      const ultimo = (a, m) => new Date(a, m + 1, 0).getDate();
      let d = new Date(oggi.getFullYear(), oggi.getMonth(), Math.min(gp, ultimo(oggi.getFullYear(), oggi.getMonth())));
      if (d < oggi) d = new Date(oggi.getFullYear(), oggi.getMonth() + 1, Math.min(gp, ultimo(oggi.getFullYear(), oggi.getMonth() + 1)));
      out.push({ icona: "💼", testo: "Prossimo stipendio: " + dataLunga(d) + ".", cal: { titolo: "Arriva lo stipendio", data: iso(d), testo: "Controlla la busta paga con l'app Cedolino Chiaro." } });
    }
    if (Arch.aperto()) {
      for (const tipoDoc of ["busta", "pensione"]) {
        if (tipoDoc === "busta" ? !perLavoro(tipo) : !perPensione(tipo)) continue;
        const m = Motore.mesiMancanti(docs, tipoDoc, oggi);
        if (m.length) out.push({ icona: "📭", testo: "Manca " + (tipoDoc === "busta" ? "la busta paga di " : "il cedolino della pensione di ") +
          m.slice(-3).map(x => Motore.nomeMese(x.mese) + " " + x.anno).join(", ") + (m.length > 3 ? " e altri " + (m.length - 3) : "") + "." });
      }
      const rin = perLavoro(tipo) ? avvisoRinnovo() : null;
      if (rin) out.push({ icona: "📜", testo: rin.testo, rinnovo: rin });
      const tr = prossimaTredicesima(oggi);
      if (tr) out.push({ icona: "🎁", testo: "Mancano " + tr.giorni + " giorni alla tredicesima" + (tr.importo && mostraImporti() ? ": circa " + Motore.euro(tr.importo) + " netti." : "."),
        cal: { titolo: "Arriva la tredicesima", data: iso(tr.data), testo: "Controlla l'importo con l'app Cedolino Chiaro." } });
      const ultimaFerie = !perLavoro(tipo) ? null : docs.find(d => d.tipoDoc === "busta" && d.extra && d.extra.ferie && d.extra.ferie.ferie && d.extra.ferie.ferie.precedenti > 0);
      if (ultimaFerie) {
        const ore = ultimaFerie.extra.ferie.ferie.precedenti / 100, entro = ultimaFerie.anno + 1;
        out.push({ icona: "🏖️", testo: "Hai " + fmt(ore) + " ore di ferie degli anni passati: per legge vanno usate entro il 30 giugno " + entro + ".",
          nota: "Dato della busta di " + ultimaFerie.periodo + ".", cal: { titolo: "Usare le ferie arretrate", data: entro + "-05-31", testo: "Scadono il 30 giugno: chiedi i giorni in tempo." } });
      }
    }
    return out;
  }

  function disegnaPromemoria() {
    const lista = promemoria();
    $("blocco-promemoria").classList.add("nascosto");
    $("notifiche-num").textContent = lista.length;
    $("notifiche-num").classList.toggle("nascosto", !lista.length);
    $("campanella-app").setAttribute("aria-label", lista.length ? lista.length + (lista.length === 1 ? " promemoria" : " promemoria e avvisi") : "Promemoria: nessuno");
    $("notifiche-vuoto").classList.toggle("nascosto", !!lista.length);
    $("promemoria").innerHTML = lista.map((p, i) => `<div class="avv t-blu-n"><span class="tondo">${p.icona}</span><div style="flex:1"><div class="t2" style="margin:0">${esc(p.testo)}</div>
      ${p.nota ? `<div class="nota" style="text-align:left;margin:6px 0 0">${esc(p.nota)}</div>` : ""}
      ${p.cal ? `<button class="chip" data-cal="${i}" style="margin-top:10px">📅 Aggiungi al calendario</button>` : ""}
      ${p.rinnovo ? `<button class="chip" data-rin="${i}" style="margin-top:10px">Vedi la mia busta</button> <button class="chip" data-visto="${i}" style="margin-top:10px">Ok, visto</button>` : ""}</div></div>`).join("");
    for (const b of $("promemoria").querySelectorAll("[data-rin]")) b.onclick = () => { $("notifiche-chiudi").click(); lista[+b.dataset.rin].rinnovo.vai(); };
    for (const b of $("promemoria").querySelectorAll("[data-visto]")) b.onclick = () => {
      let v = []; try { v = JSON.parse(Pref.leggi("rinnoviVisti", "[]")); } catch (e) { }
      v.push(lista[+b.dataset.visto].rinnovo.chiave); Pref.scrivi("rinnoviVisti", JSON.stringify(v.slice(-20))); disegnaPromemoria();
    };
    for (const b of $("promemoria").querySelectorAll("[data-cal]")) b.onclick = () => {
      const c = lista[+b.dataset.cal].cal;
      if (Android) Android.aggiungiAlCalendario(c.titolo, c.testo, c.data); else avviso("Sul telefono si apre il calendario: " + c.data);
    };
  }

  // =====================================================================
  // Domande all'assistente AI (facoltativo, con consenso e dati anonimi)
  // =====================================================================
  function testoPerAssistente(c, domanda) {
    const busta = c.tipoDoc === "busta";
    const r = [];
    r.push("Sono " + (busta ? "un lavoratore dipendente" : "un pensionato") + " in Italia. Ecco i dati " + (busta ? "della mia busta paga" : "del mio cedolino della pensione") +
      " di " + c.periodo + " (importi in euro, senza dati personali):");
    const ct = c.extra && c.extra.contratto;
    if (ct && ct.nome) r.push("Contratto: " + ct.nome + (ct.livello ? ", livello " + ct.livello : ""));
    for (const v of c.voci) {
      const nome = v.descrizione || v.nome;
      if (v.tipo === "Competenza") r.push("+ " + nome + ": " + Motore.euro(v.importo));
      else if (v.tipo === "Trattenuta") r.push("− " + nome + ": " + Motore.euro(v.importo));
      else if (v.tipo === "Informativa" && v.importo != null) r.push("(solo informativa) " + nome + ": " + Motore.euro(v.importo));
      else if (v.tipo === "Totale") r.push(nome + ": " + Motore.euro(v.importo));
    }
    const prec = precedenteDi(c);
    if (prec) {
      const k = Motore.confronta(prec, c);
      r.push(""); r.push("Confronto con " + prec.periodo + ": " + k.riepilogo);
      k.variazioni.slice(0, 6).forEach(v => r.push("• " + v.messaggio));
    }
    r.push("");
    r.push("Domanda: " + (domanda && domanda.trim() ? domanda.trim() : "spiegami in parole semplici le voci principali e dimmi se c'è qualcosa che dovrei controllare."));
    r.push(window.LINGUA && window.LINGUA !== "it"
      ? "Rispondi in " + ({ en: "inglese", fr: "francese", de: "tedesco", es: "spagnolo", ro: "rumeno", sq: "albanese", uk: "ucraino", ar: "arabo", zh: "cinese" })[window.LINGUA] + " semplice, come a una persona che non è esperta di buste paga e lavora in Italia da un altro paese. Lascia in italiano i nomi delle voci, con la traduzione tra parentesi."
      : "Rispondi in italiano semplice, come a una persona che non è esperta di buste paga.");
    return r.join("\n");
  }
  function mostraAssistente(c) {
    const aggiorna = () => { $("ai-anteprima").textContent = testoPerAssistente(c, $("ai-domanda").value); };
    $("ai-domanda").value = ""; $("ai-consenso").checked = false; $("ai-apri").disabled = true;
    $("ai-domanda").oninput = aggiorna; aggiorna();
    $("ai-consenso").onchange = () => { $("ai-apri").disabled = !$("ai-consenso").checked; };
    $("ai-annulla").onclick = () => $("velo-ai").classList.add("nascosto");
    $("ai-copia").onclick = () => {
      const t = testoPerAssistente(c, $("ai-domanda").value);
      (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(() => avviso("Testo copiato: incollalo nell'assistente"), () => alert("Non riesco a copiare il testo."));
    };
    $("ai-apri").onclick = () => {
      const url = "https://claude.ai/new?q=" + encodeURIComponent(testoPerAssistente(c, $("ai-domanda").value));
      $("velo-ai").classList.add("nascosto");
      if (Android) Android.apriAssistente(url); else window.open(url, "_blank", "noopener");
    };
    $("velo-ai").classList.remove("nascosto");
  }

  // =====================================================================
  // Regole dell'anno
  // =====================================================================
  function mostraRegole() {
    let h = "";
    if (!K) h = `<div class="scheda">Nessuna informazione disponibile.</div>`;
    else {
      const r = K.regole || {};
      const righe = cat => Motore.approfondisci({ cat, voci: [] }, { tipoDoc: "", voci: [], extra: {} }).calcolo;
      h += `<div class="scheda"><b>Aggiornate al ${esc(dataBella(K.versione))}</b><br><span class="nota">${esc(K.valide_per || "")}</span></div>`;
      h += `<div class="scheda regole"><h3 style="margin-top:0">Tasse sul reddito (IRPEF)</h3><ul>${righe("Irpef").map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>`;
      h += `<div class="scheda regole"><h3 style="margin-top:0">Bonus 100 euro</h3><ul>${righe("TrattamentoIntegrativo").map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>`;
      if (r.cuneo) h += `<div class="scheda regole"><h3 style="margin-top:0">Taglio del cuneo</h3><ul>
        <li>Fino a ${esc(migl(r.cuneo.somma_esente_fino_a))} € l'anno: una somma esente in busta paga.</li>
        <li>Da ${esc(migl(r.cuneo.somma_esente_fino_a))} a ${esc(migl(r.cuneo.detrazione_piena_fino_a))} €: sconto sulle tasse di ${esc(migl(r.cuneo.ulteriore_detrazione))} € l'anno, che scende fino a ${esc(migl(r.cuneo.detrazione_fino_a))} €.</li></ul></div>`;
      h += `<div class="scheda regole"><h3 style="margin-top:0">Aumento delle pensioni</h3><ul>${righe("Perequazione").map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>`;
      if (K.fonti && K.fonti.length) h += `<div class="scheda"><h3 style="margin-top:0">Fonti</h3><ul style="padding-left:18px;margin:0">${K.fonti.map(f => `<li style="margin-bottom:6px">${esc(f.titolo)}</li>`).join("")}</ul></div>`;
      h += `<p class="nota">Sono indicazioni generali per capire meglio i documenti. Per il tuo caso specifico chiedi a patronato, CAF o ufficio del personale.</p>`;
    }
    $("regole-corpo").innerHTML = h;
    $("aggiorna").classList.toggle("nascosto", !(Android && URL_CONOSCENZE));
    mostra("regole");
  }
  function migl(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, "."); }

  $("vai-regole").onclick = mostraRegole;
  $("regole-indietro").onclick = mostraNovita;
  $("aggiorna").onclick = () => { aggiornamentoManuale = true; controllaAggiornamenti(true); avviso("Controllo gli aggiornamenti…"); };

  // =====================================================================
  // Lettura ad alta voce
  // =====================================================================
  let staLeggendo = false;
  function aggiornaPulsanteLettura(v) {
    staLeggendo = v;
    $("leggi-testo").textContent = v ? "Ferma la lettura" : "Leggimelo ad alta voce";
  }
  function fermaLettura() {
    if (Android) Android.ferma(); else if (window.speechSynthesis) speechSynthesis.cancel();
    aggiornaPulsanteLettura(false);
  }
  function leggi(testo) {
    testo = window.traduciFrasi(testo);
    if (Android) Android.leggi(testo);
    else if (window.speechSynthesis) {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(testo);
      u.lang = window.LINGUA_VOCE || "it-IT"; u.rate = 0.9; u.onend = window.letturaFinita;
      speechSynthesis.speak(u);
    }
    aggiornaPulsanteLettura(true);
  }
  window.letturaFinita = () => { aggiornaPulsanteLettura(false); if (window.Nuvi) Nuvi.letturaFinita(); };
  $("leggi").onclick = () => { if (staLeggendo) fermaLettura(); else leggi(testoDaLeggere); };

  // =====================================================================
  // Analisi del documento: anomalie, aumento pensione, liberazione, pensione futura,
  // potere d'acquisto e tredicesima
  // =====================================================================
  function storicoPrima(c) {
    if (!Arch.aperto()) return [];
    return Arch.documenti().filter(d => d.id !== c.id && d.chiave && c.chiave && d.chiave < c.chiave);
  }
  // Stima del netto della tredicesima (o quattordicesima): netto con una mensilità in più meno netto senza
  function stimaMensilita(rif) {
    const lordo = ((rif.voci.find(v => v.cat === "TotaleLordo") || {}).importo || rif.totaleCompetenze) / 100;
    if (!lordo) return null;
    if (rif.tipoDoc === "pensione") {
      const rata = rif.voci.filter(v => v.cat === "PensioneBase" || v.cat === "Maggiorazione").reduce((t, v) => t + v.importo, 0);
      // per la pensione la tredicesima è la rata lorda; le tasse si stimano con la stessa aliquota del mese
      const quota = rif.netto / (rif.totaleCompetenze || rif.netto);
      return rata ? Math.round(rata * quota) : null;
    }
    const a = Motore.calcolaNettoAnnuo(lordo * 12), b = Motore.calcolaNettoAnnuo(lordo * 13);
    return Math.round((b.netto - a.netto) * 100);
  }
  function prossimaTredicesima(oggi) {
    if (!Arch.aperto()) return null;
    const docs = Arch.documenti();
    const tipo = tipoUtente();
    const rif = docs.find(d => (d.tipoDoc === "busta" ? perLavoro(tipo) : perPensione(tipo)) && [6, 7, 12].indexOf(d.mese) < 0);
    if (!rif) return null;
    let data;
    if (rif.tipoDoc === "pensione") data = Motore.dataPagamentoPensione(oggi.getFullYear(), 12, Pref.leggi("pagamento", "banca") === "poste");
    else {
      const gp = parseInt(Pref.leggi("giornoPaga", ""), 10) || 15;
      data = new Date(oggi.getFullYear(), 11, Math.min(gp, 23));
    }
    if (data < oggi) return null;
    const giorni = Math.round((data - oggi) / 86400000);
    if (giorni > 120) return null;
    return { giorni, data, importo: stimaMensilita(rif), rif };
  }

  function analisi(c) {
    const storico = storicoPrima(c);
    let h = "";
    $("av-pensione").innerHTML = "";
    const schede = [];   // { tipo: "confronto"|"stima", ico, tinta, num, lbl, titolo, corpo }
    // 1) Detective delle anomalie
    const an = Motore.anomalie(c, storico);
    if (storico.length || an.length) {
      const quanti = Math.min(storico.filter(d => d.tipoDoc === c.tipoDoc).length, 6);
      const grave = an.some(a => a.livello === "attenzione");
      h += an.length
        ? an.map(a => `<div class="avv ${a.livello === "attenzione" ? "t-giallo" : "t-viola"} conta"><span class="tondo">${a.livello === "attenzione" ? "⚠️" : "ℹ️"}</span><div><div class="t2" style="margin:0">${esc(a.testo)}</div></div></div>`).join("")
        : `<div class="avv t-verde"><span class="tondo">✅</span><div><div class="t1">Niente di strano</div>
            <div class="t2">Confrontato con ${quanti === 1 ? "il documento precedente" : "i " + quanti + " precedenti"}: nessuna trattenuta nuova, nessun calo sospetto.</div></div></div>`;
    }
    // 2) Aumento della pensione a gennaio
    const per = Motore.verificaPerequazione(c, storico);
    if (per) {
      let t;
      if (per.stato === "manca-dicembre") t = `<p>ℹ️ Per controllare l'aumento di gennaio mi serve anche il cedolino di <b>dicembre ${c.anno - 1}</b>. Caricalo e riapri questo.</p>`;
      else if (per.stato === "dati-insufficienti") t = `<p>ℹ️ Non riesco a separare la rata di pensione dalle altre voci: non posso controllare l'aumento.</p>`;
      else if (per.stato === "a-marzo") t = `<div class="esito">ℹ️ <b>L'aumento non c'è ancora, ed è normale.</b> Per le pensioni sopra ${esc(Motore.euro(Math.round(4 * 61185)))} lordi l'aumento del ${esc(per.perc)}% di quest'anno arriva di solito <b>a marzo, con gli arretrati</b> di gennaio e febbraio. Dovrebbe valere circa ${esc(Motore.euro(per.atteso))} lordi al mese.</div>`;
      else {
        const testo = { ok: `✅ <b>L'aumento è giusto.</b>`, meno: `⚠️ <b>L'aumento sembra più basso del previsto.</b>`, piu: `ℹ️ <b>L'aumento è più alto del previsto</b> (forse ci sono altre maggiorazioni).` }[per.stato];
        t = `<div class="esito ${per.stato === "ok" ? "ok" : per.stato === "meno" ? "no" : ""}">${testo} La rata lorda è passata da ${esc(Motore.euro(per.prima))} a ${esc(Motore.euro(per.dopo))}: +${esc(Motore.euro(per.aumento))}. Con la rivalutazione del ${esc(per.perc)}% mi aspettavo circa +${esc(Motore.euro(per.atteso))}.</div>`
          + (per.stato === "meno" ? `<p class="nota" style="text-align:left;margin:10px 0 0">Può dipendere da trattenute o redditi che l'INPS conosce e io no. Se vuoi capire, chiama l'INPS o un patronato.</p>` : "");
      }
      if (per.stato === "meno") $("av-pensione").innerHTML = `<div class="avv t-rosso conta"><span class="tondo">📈</span><div><div class="t1">L'aumento di gennaio sembra basso</div>
        <div class="t2">+${esc(Motore.euro(per.aumento))} invece di circa +${esc(Motore.euro(per.atteso))}.</div><button class="secondario" data-vai-tab="p-confronti">Vedi il confronto</button></div></div>`;
      schede.push({ tipo: "confronto", ico: "📈", tinta: per.stato === "ok" ? "t-verde" : per.stato === "meno" ? "t-rosso" : "t-giallo",
        num: per.aumento != null ? (per.aumento >= 0 ? "+" : "") + Motore.euro(per.aumento) : per.stato === "a-marzo" ? "A marzo" : "—",
        lbl: per.stato === "ok" ? "Aumento giusto" : per.stato === "meno" ? "Aumento basso?" : "Aumento di gennaio", titolo: "📈 L'aumento di gennaio", corpo: t });
    }
    // 3) Giorno di liberazione
    const lib = Motore.giornoLiberazione(c);
    if (lib && lib.tasseContributi > 0) {
      schede.push({ tipo: "stima", ico: "🗓️", tinta: "t-rosso", num: lib.giorno + " " + Motore.nomeMese(c.mese).slice(0, 3), lbl: "Giorno di liberazione",
        titolo: "🗓️ Il tuo giorno di liberazione", corpo: `
        <p>Con tasse e contributi di questo mese, è come se avessi lavorato <b>fino ${lib.giorno === 8 || lib.giorno === 11 ? "all'" : "al "}${lib.giorno} ${esc(Motore.nomeMese(c.mese))}</b> per lo Stato e l'INPS. Dal giorno dopo, lavori per te.</p>
        <div class="barra-tempo" aria-hidden="true"><div style="width:${Math.round(lib.quota * 100)}%"></div></div>
        <p class="nota" style="text-align:left;margin:6px 0 0">${Math.round(lib.quota * 100)}% del lordo (${esc(Motore.euro(lib.tasseContributi))}): IRPEF, addizionali e contributi${c.tipoDoc === "busta" ? " a tuo carico" : ""}.</p>` });
    }
    // 4) La pensione che ti stai costruendo
    const pf = Motore.pensioneFutura(c);
    if (pf) {
      schede.push({ tipo: "stima", ico: "🌱", tinta: "t-verde", num: "+" + Motore.euro(pf.pensioneMese), lbl: "Pensione futura, al mese",
        titolo: "🌱 La pensione che ti stai costruendo", corpo: `
        <p>Questo mese, per la tua pensione futura sono stati versati <b>${esc(Motore.euro(pf.versati))}</b>: ${esc(Motore.euro(pf.tuoi))} li paghi tu, ${esc(Motore.euro(pf.azienda))} l'azienda.</p>
        <p>Con le regole di oggi, questo solo mese vale circa <b>${esc(Motore.euro(pf.pensioneMese))} di pensione al mese</b>, per sempre, se andassi in pensione a 67 anni. Un anno intero di lavoro così vale circa <b>${esc(Motore.euro(pf.pensioneMese * 12))} al mese</b> di pensione.</p>
        <p class="nota" style="text-align:left;margin:6px 0 0">Stima con il sistema contributivo: 33% dell'imponibile × coefficiente a 67 anni del ${esc(String(K && K.regole && K.regole.pensione_futura ? K.regole.pensione_futura.coefficiente_67_anni : 5.514).replace(".", ","))}%, senza rivalutazione. Il dato vero è nell'estratto conto INPS.</p>` });
    }
    // 5) Potere d'acquisto (con un documento di almeno un anno prima)
    if (Arch.aperto()) {
      const pa = Motore.potereAcquisto([c].concat(storico.filter(d => d.tipoDoc === c.tipoDoc)));
      if (pa && pa.ora === c) {
        const su = pa.differenzaReale >= 0;
        schede.push({ tipo: "confronto", ico: "🛒", tinta: su ? "t-verde" : "t-rosso", num: (su ? "+" : "−") + Motore.euro(Math.abs(pa.differenzaReale)),
          lbl: "Potere d'acquisto da " + pa.vecchio.periodo, titolo: "🛒 Il tuo potere d'acquisto", corpo: `
          <p>A ${esc(pa.vecchio.periodo)} ricevevi ${esc(Motore.euro(pa.vecchio.netto))}. Con l'aumento dei prezzi da allora (+${esc(String(Math.round((pa.fattore - 1) * 1000) / 10).replace(".", ","))}%), oggi ti servirebbero <b>${esc(Motore.euro(pa.equivalente))}</b> per comprare le stesse cose.</p>
          <div class="esito ${su ? "ok" : "no"}">${su ? "✅" : "📉"} Ricevi ${esc(Motore.euro(c.netto))}: ${su ? "<b>ci guadagni " : "<b>hai perso "}${esc(Motore.euro(Math.abs(pa.differenzaReale)))} al mese</b> di potere d'acquisto.</div>
          <p class="nota" style="text-align:left;margin:10px 0 0">Inflazione ISTAT (indice FOI), media annua. ${K && K.regole && K.regole.inflazione_foi && K.regole.inflazione_foi.nota ? esc(K.regole.inflazione_foi.nota) : ""}</p>` });
      }
    }
    // 6) Conto alla rovescia della tredicesima
    const oggi = new Date(); oggi.setHours(0, 0, 0, 0);
    const tr = prossimaTredicesima(oggi);
    if (tr && tr.importo && tr.rif.id === c.id) {
      schede.push({ tipo: "stima", ico: "🎁", tinta: "t-giallo", num: tr.giorni + (tr.giorni === 1 ? " giorno" : " giorni"), lbl: "Alla tredicesima",
        titolo: "🎁 Conto alla rovescia", corpo: `<p>Mancano <b>${tr.giorni} giorni</b> alla tredicesima (${esc(dataLunga(tr.data))}). Dovrebbe valere circa <b>${esc(Motore.euro(tr.importo))} netti</b>.</p>
        <p class="nota" style="text-align:left;margin:6px 0 0">Stima: la cifra vera dipende da assenze, conguagli e mesi lavorati nell'anno.</p>` });
    }
    // Anomalie nella finestra degli avvisi; confronti e stime nelle loro schede
    $("av-anomalie").innerHTML = h;
    const elenco = tipo => {
      const qui = schede.map((x, i) => [x, i]).filter(([x]) => x.tipo === tipo);
      return qui.length ? `<div class="lista">${qui.map(([x, i]) => `<button class="riga" data-t="${i}" aria-expanded="false">
        <span class="tondo ${x.tinta}">${x.ico}</span><span class="testi"><span class="t1">${esc(x.num)}</span><span class="t2">${esc(x.lbl)}</span></span><span class="freccia">›</span></button>
        <div class="dettaglio-riga nascosto" id="dett-${i}"></div>`).join("")}</div>` : "";
    };
    const conf = elenco("confronto");
    $("r-confronti-piu").innerHTML = conf ? `<h2>Nel tempo</h2>` + conf : "";
    $("r-stime").innerHTML = elenco("stima");
    for (const b of document.querySelectorAll("#r-confronti-piu [data-t], #r-stime [data-t]")) b.onclick = () => {
      const i = +b.dataset.t, d = $("dett-" + i), apri = b.getAttribute("aria-expanded") !== "true";
      b.setAttribute("aria-expanded", apri);
      d.classList.toggle("nascosto", !apri);
      if (apri) d.innerHTML = schede[i].corpo;
    };
  }

  // Nuovi minimi del proprio contratto: un avviso una volta sola
  function avvisoRinnovo() {
    if (!Arch.aperto()) return null;
    const ultima = Arch.documenti().find(d => d.tipoDoc === "busta");
    const m = ultima && Motore.confrontaMinimi(ultima);
    if (!m || !m.contratto || !m.dal) return null;
    const chiave = m.contratto + "|" + m.dal;
    let visti = [];
    try { visti = JSON.parse(Pref.leggi("rinnoviVisti", "[]")); } catch (e) { }
    const oggi = new Date();
    const dal = new Date(m.dal);
    if (visti.indexOf(chiave) >= 0 || (oggi - dal) > 400 * 86400000) return null;
    return { chiave, testo: "Contratto " + m.contratto + ": nuovi minimi in vigore dal " + dataBella(m.dal) + "." +
      (m.stato === "sotto" ? " Nella tua ultima busta non risultano ancora applicati." : m.stato === "ok" ? " Nella tua ultima busta la paga base è in regola." : ""),
      vai: () => mostraRisultato(ultima, { salvare: false }) };
  }

  // =====================================================================
  // Diario delle ore (cifrato nell'archivio, insieme ai documenti)
  // =====================================================================
  let meseDiario = null;
  const minuti = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(t || ""); return m ? (+m[1]) * 60 + (+m[2]) : null; };
  function oreLavorate(g) {
    const e = minuti(g && g.e), u = minuti(g && g.u);
    if (e == null || u == null) return 0;
    let d = u - e; if (d < 0) d += 24 * 60;
    const pausa = parseInt(g.p || "0", 10) || 0;
    return Math.max(0, d - pausa) / 60;
  }
  // Tipi di giornata del cartellino
  const TIPI_GIORNO = { "": ["🕒", "Lavoro"], F: ["🏖️", "Ferie"], P: ["⏸️", "Permesso"], M: ["🤒", "Malattia"],
    I: ["🩹", "Infortunio"], FS: ["🎉", "Festivo"], R: ["😴", "Riposo"] };
  // Minuti notturni (22-6) tra entrata e uscita
  function minutiNotte(g) {
    const e = minuti(g && g.e), u = minuti(g && g.u);
    if (e == null || u == null) return 0;
    let f = u; if (f <= e) f += 1440;
    let n = 0;
    for (const [a, b] of [[0, 360], [1320, 1800], [2760, 2880]]) n += Math.max(0, Math.min(f, b) - Math.max(e, a));
    return n;
  }
  function calcoliDiario(anno, mese) {
    const dia = (Arch.dati && Arch.dati.diario) || {};
    const hg = oreGiorno();
    const r = { giorni: 0, totale: 0, ordinarie: 0, extraFeriali: 0, extraFestivi: 0, notturne: 0,
      ferie: 0, permessi: 0, malattia: 0, infortunio: 0, festivi: 0, riposo: 0, extra: 0 };
    const fine = new Date(anno, mese, 0).getDate();
    for (let g = 1; g <= fine; g++) {
      const v = dia[anno + "-" + String(mese).padStart(2, "0") + "-" + String(g).padStart(2, "0")];
      if (!v) continue;
      const t = v.t || "", o = oreLavorate(v);
      if (t === "F") r.ferie++; else if (t === "M") r.malattia++; else if (t === "I") r.infortunio++;
      else if (t === "FS") r.festivi++; else if (t === "R") r.riposo++;
      if (t === "P") r.permessi += v.po != null && v.po !== "" ? parseFloat(v.po) || 0 : Math.max(0, hg - o);
      if (!o) continue;
      r.giorni++; r.totale += o;
      const dow = new Date(anno, mese - 1, g).getDay();
      if (dow === 0 || dow === 6 || t === "FS") r.extraFestivi += o;
      else { r.ordinarie += Math.min(o, hg); r.extraFeriali += Math.max(0, o - hg); }
      r.notturne += minutiNotte(v) / 60;
    }
    r.extra = r.extraFeriali + r.extraFestivi;
    r.segnati = r.giorni + r.ferie + r.malattia + r.infortunio + r.festivi + r.riposo;
    r.completo = r.segnati >= 15;
    return r;
  }
  function riepilogoDiario(anno, mese) { return calcoliDiario(anno, mese); }
  // Paga oraria dalla busta: voce dello stipendio base, contratto, o lordo diviso le ore del mese
  function pagaOrariaBusta(b) {
    if (!b) return null;
    const conBase = b.voci.find(v => v.cat === "RetribuzioneOrdinaria" && v.base && v.unita !== "giorni" && numeroIt(v.base) > 1 && numeroIt(v.base) < 100);
    if (conBase) return numeroIt(conBase.base);
    const ord = b.voci.find(v => v.cat === "RetribuzioneOrdinaria" && v.qta && v.importo);
    if (ord && ord.unita !== "giorni") { const q = numeroIt(ord.qta); if (q > 0) return ord.importo / 100 / q; }
    const ct = b.extra && b.extra.contratto;
    if (ct && ct.orario) { const x = numeroIt(ct.orario); if (x > 0 && x < 100) return x; }
    const lordo = (b.voci.filter(v => v.cat === "TotaleLordo").reduce((t, v) => t + v.importo, 0) || b.totaleCompetenze || 0) / 100;
    return lordo > 0 ? lordo / (oreGiorno() * 21.7) : null;
  }
  // Confronto voce per voce tra cartellino e busta paga dello stesso mese
  function confrontoCartellino(r, b) {
    const hg = oreGiorno(), paga = pagaOrariaBusta(b);
    const desc = v => (v.descrizione || v.nome || "").toLowerCase();
    const RIGHE = [
      { nome: "Ore ordinarie", u: "ore", cart: r.ordinarie, f: v => v.cat === "RetribuzioneOrdinaria", fatt: 1 },
      { nome: "Straordinari", u: "ore", cart: r.extra, f: v => v.cat === "Straordinari", fatt: 1.25 },
      { nome: "Lavoro notturno o festivo", u: "ore", cart: r.notturne + r.extraFestivi, f: v => v.cat === "Maggiorazioni", fatt: 0.25, soloInfo: true },
      { nome: "Ferie", u: "giorni", cart: r.ferie, f: v => v.cat === "FeriePermessi" && /ferie/.test(desc(v)), fatt: 1 },
      { nome: "Permessi", u: "ore", cart: r.permessi, f: v => v.cat === "FeriePermessi" && !/ferie/.test(desc(v)), fatt: 1 },
      { nome: "Malattia", u: "giorni", cart: r.malattia, f: v => v.cat === "Malattia" && !/infortun/.test(desc(v)), fatt: 1 },
      { nome: "Infortunio", u: "giorni", cart: r.infortunio, f: v => v.cat === "Malattia" && /infortun/.test(desc(v)), fatt: 1 },
      { nome: "Festività", u: "giorni", cart: r.festivi, f: v => v.cat === "Festivita", fatt: 1 }];
    const out = [];
    for (const R of RIGHE) {
      const voci = b ? b.voci.filter(v => R.f(v) && v.tipo !== "Trattenuta") : [];
      let q = null, euro = 0;
      for (const v of voci) {
        if (v.importo) euro += v.importo / 100;
        if (v.qta) {
          let x = numeroIt(v.qta);
          if (R.u === "ore" && v.unita === "giorni") x *= hg;
          if (R.u === "giorni" && v.unita !== "giorni") x /= hg;
          q = (q || 0) + x;
        }
      }
      if (!R.cart && !voci.length) continue;
      const oreCart = R.u === "ore" ? R.cart : R.cart * hg;
      const unit = q && euro ? euro / q : paga ? paga * (R.u === "giorni" ? hg : 1) * R.fatt : null;
      const toll = R.u === "ore" ? 0.5 : 0.25;
      let stato = "info", diff = 0;
      if (R.nome === "Ore ordinarie" && !r.completo) { /* diario incompleto: solo informativo */ }
      else if (b && q != null && !R.soloInfo) { diff = R.cart - q; stato = Math.abs(diff) <= toll ? "ok" : diff > 0 ? "manca" : "piu"; }
      else if (b && R.cart && !voci.length && !R.soloInfo && R.nome !== "Ore ordinarie") { diff = R.cart; stato = "manca"; }
      out.push({ nome: R.nome, u: R.u, cart: R.cart, q, euro, unit, stato, diff, valore: unit ? R.cart * unit : (paga ? oreCart * paga * R.fatt : null), voci: voci.length });
    }
    return { righe: out, paga };
  }
  function oreStraordinarioBusta(anno, mese) {
    const b = Arch.documenti().find(d => d.tipoDoc === "busta" && d.anno === anno && d.mese === mese);
    if (!b) return null;
    const ore = b.voci.filter(v => v.cat === "Straordinari" && v.qta).reduce((t, v) => t + numeroIt(v.qta), 0);
    return { busta: b, ore };
  }
  let diarioTutti = false;
  function mostraDiario() {
    conArchivio(() => {
      if (!Arch.dati.diario) Arch.dati.diario = {};
      const oggi = new Date();
      if (!meseDiario) meseDiario = { anno: oggi.getFullYear(), mese: oggi.getMonth() + 1 };
      const { anno, mese } = meseDiario;
      const fine = new Date(anno, mese, 0).getDate();
      const dia = Arch.dati.diario;
      const chiave = g => anno + "-" + String(mese).padStart(2, "0") + "-" + String(g).padStart(2, "0");
      const meseCorrente = anno === oggi.getFullYear() && mese === oggi.getMonth() + 1;
      const kOggi = meseCorrente ? chiave(oggi.getDate()) : null;
      $("pagina-titolo").textContent = "Cartellino e timbrature";
      let righe = "", nascosti = 0;
      for (let g = 1; g <= fine; g++) {
        const k = chiave(g), d = new Date(anno, mese - 1, g), dow = d.getDay(), v = dia[k] || {};
        if (!diarioTutti && !dia[k] && k !== kOggi) { nascosti++; continue; }
        const o = oreLavorate(v), t = v.t || "", assente = t && t !== "P";
        righe += `<div class="giorno-diario ${dow === 0 || dow === 6 ? "festivo" : ""}" data-k="${k}">
          <button class="g g-btn" data-tipo="${k}" aria-label="Che giornata è il ${g}">${["Dom", "Lun", "Mar", "Mer", "Gio", "Ven", "Sab"][dow]} ${g}${k === kOggi ? "<br><small>oggi</small>" : ""}${t ? `<br><small>${TIPI_GIORNO[t][0]}</small>` : ""}</button>
          ${assente ? `<button class="giornata" data-tipo="${k}">${TIPI_GIORNO[t][0]} ${TIPI_GIORNO[t][1]}</button>`
            : `<input type="time" data-c="e" aria-label="Entrata del ${g}" value="${esc(v.e || "")}">
          <input type="time" data-c="u" aria-label="Uscita del ${g}" value="${esc(v.u || "")}">`}
          <span class="ore">${o ? String(Math.round(o * 100) / 100).replace(".", ",") : t === "P" ? `<small>${esc(fmt(v.po != null && v.po !== "" ? parseFloat(v.po) : Math.max(0, oreGiorno() - o)))}h⏸️</small>` : ""}</span></div>`;
      }
      const r = riepilogoDiario(anno, mese), b = oreStraordinarioBusta(anno, mese);
      let confronto = "";
      if (b && r.completo) {
        const lordo = (b.busta.voci.filter(x => x.cat === "TotaleLordo").reduce((t, x) => t + x.importo, 0) || b.busta.totaleCompetenze || 0) / 100;
        const m = Motore.confrontaMinimi(b.busta);
        const minOra = m && m.minimoMese ? m.minimoMese / (m.divisore || 173) : null;
        const allOra = lordo / r.totale;
        if (lordo > 0) confronto += minOra && allOra < minOra * 0.97
          ? `<div class="banner t-giallo"><span class="tondo">⚠️</span><div><div class="t1">Per le ore che hai lavorato, la paga è bassa</div><div class="t2">Con ${fmt(r.totale)} ore nel diario, la busta di ${esc(b.busta.periodo)} vale circa ${fmt(allOra)} € lordi all'ora, meno del minimo del contratto (${fmt(minOra)} €). Se lavori più ore di quelle scritte in busta, chiedi a un sindacato.</div></div></div>`
          : `<div class="banner t-viola"><span class="tondo">ℹ️</span><div><div class="t1">Quanto guadagni all'ora</div><div class="t2">Con ${fmt(r.totale)} ore nel diario, la busta di ${esc(b.busta.periodo)} vale circa ${fmt(allOra)} € lordi all'ora.</div></div></div>`;
      }
      const pagaRif = b ? pagaOrariaBusta(b.busta) : (() => { const u = Arch.documenti().filter(d => d.tipoDoc === "busta").sort((x, y) => (y.anno - x.anno) || (y.mese - x.mese))[0]; return u ? pagaOrariaBusta(u) : null; })();
      const eu = h => pagaRif ? `<span class="valore">${fmt(h)} h${importiVisibili ? `<br><small>≈ ${esc(Motore.euro(Math.round(h * pagaRif * 100)))}</small>` : ""}</span>` : `<span class="valore">${fmt(h)} h</span>`;
      const hg = oreGiorno();
      const calcoli = [
        ["🕒", "Ore lavorate", r.giorni + " " + (r.giorni === 1 ? "giorno" : "giorni"), r.totale, "t-acqua"],
        ["📋", "Ore ordinarie", "Fino a " + fmt(hg) + " ore al giorno", r.ordinarie, ""],
        ["📈", "Straordinari feriali", "Oltre " + fmt(hg) + " ore al giorno", r.extraFeriali, "t-giallo"],
        ["📅", "Lavoro nel weekend o nei festivi", "", r.extraFestivi, "t-giallo"],
        ["🌙", "Ore notturne", "Tra le 22 e le 6", r.notturne, "t-viola"],
        ["🏖️", "Ferie", r.ferie + " " + (r.ferie === 1 ? "giorno" : "giorni"), r.ferie * hg, "t-verde"],
        ["⏸️", "Permessi", "", r.permessi, "t-verde"],
        ["🤒", "Malattia", r.malattia + " " + (r.malattia === 1 ? "giorno" : "giorni"), r.malattia * hg, "t-rosso"],
        ["🩹", "Infortunio", r.infortunio + " " + (r.infortunio === 1 ? "giorno" : "giorni"), r.infortunio * hg, "t-rosso"],
        ["🎉", "Festività", r.festivi + " " + (r.festivi === 1 ? "giorno" : "giorni"), r.festivi * hg, ""]
      ].filter((x, i) => i < 3 || x[3] > 0);
      const blocCalcoli = `<h2 class="titolo-sezione">I calcoli del mese</h2><div class="lista" style="margin-bottom:12px">${calcoli.map(([ic, t1, t2, h, ti]) =>
        `<div class="riga"><span class="tondo ${ti}">${ic}</span><span class="testi"><span class="t1">${t1}</span>${t2 ? `<span class="t2">${esc(t2)}</span>` : ""}</span>${eu(h)}</div>`).join("")}</div>
        ${pagaRif ? `<p class="nota" style="text-align:left;margin-top:-4px">I valori in euro sono stime lorde con una paga di circa ${esc(fmt(pagaRif))} €/ora${b ? "" : " (dall'ultima busta salvata)"}.</p>` : ""}`;
      let blocBusta = "";
      if (b && r.segnati > 0) {
        const cf = confrontoCartellino(r, b.busta);
        const nU = (x, u) => fmt(x) + (u === "ore" ? " h" : x === 1 ? " giorno" : " giorni");
        const manca = cf.righe.filter(x => x.stato === "manca").reduce((t, x) => t + (x.unit ? x.diff * x.unit : 0), 0);
        blocBusta = `<h2 class="titolo-sezione">Cartellino e busta di ${esc(b.busta.periodo)}</h2>
          ${manca >= 1 ? `<div class="banner t-giallo"><span class="tondo">⚠️</span><div><div class="t1">In busta potrebbero mancare circa ${esc(Motore.euro(Math.round(manca * 100)))} lordi</div><div class="t2">Secondo il cartellino ti spettano più ore di quelle pagate. Controlla le righe segnate e chiedi spiegazioni all'ufficio del personale.</div></div></div>`
            : `<div class="banner t-verde"><span class="tondo">✅</span><div><div class="t1">Cartellino e busta tornano</div><div class="t2">Le voci che posso confrontare corrispondono.</div></div></div>`}
          <div class="lista" style="margin:12px 0">${cf.righe.map(x => {
            const ic = x.stato === "ok" ? "✅" : x.stato === "manca" ? "⚠️" : x.stato === "piu" ? "ℹ️" : "📄";
            const ti = x.stato === "ok" ? "t-verde" : x.stato === "manca" ? "t-giallo" : "";
            const busta = x.q != null ? "busta " + nU(x.q, x.u) : x.voci ? "in busta senza quantità" : "non in busta";
            const euro = x.euro ? " · " + Motore.euro(Math.round(x.euro * 100)) + (x.q ? " (" + fmt(x.euro / x.q) + " €/" + (x.u === "ore" ? "h" : "g") + ")" : "") : "";
            const nota = x.stato === "manca" ? (x.unit ? "Mancano " + nU(x.diff, x.u) + ", circa " + Motore.euro(Math.round(x.diff * x.unit * 100)) : "Mancano " + nU(x.diff, x.u))
              : x.stato === "piu" ? "In busta ci sono " + nU(-x.diff, x.u) + " in più: forse mancano giorni nel cartellino" : "";
            return `<div class="riga"><span class="tondo ${ti}">${ic}</span><span class="testi"><span class="t1">${esc(x.nome)}</span>
              <span class="t2">Cartellino ${esc(nU(x.cart, x.u))} · ${esc(busta)}${importiVisibili ? esc(euro) : ""}</span>${nota ? `<span class="t2"><b>${esc(nota)}</b></span>` : ""}</span></div>`;
          }).join("")}</div>
          ${r.completo ? "" : `<p class="nota" style="text-align:left">ℹ️ Nel cartellino ci sono solo ${r.segnati} giorni: le ore ordinarie le confronto quando il mese è completo.</p>`}
          <p class="nota" style="text-align:left">Controllo indicativo: ferie, permessi e malattia possono comparire in busta il mese dopo, o con nomi diversi. Gli importi del cartellino sono stime.</p>`;
      }
      const v = kOggi ? (dia[kOggi] || {}) : null;
      $("pagina-corpo").innerHTML = `
        <div class="mese-barra">
          <button class="tondo-btn" id="dia-prima" aria-label="Mese prima">‹</button>
          <b>${esc(maiuscola(Motore.nomeMese(mese)))} ${anno}</b>
          <button class="tondo-btn" id="dia-dopo" aria-label="Mese dopo">›</button></div>
        ${kOggi ? `<div class="stato-oggi"><div class="t1">Oggi · ${esc(dataLunga(oggi).replace(/ \d{4}$/, ""))}</div>
            <div class="t2">${!v.e ? "Entrata da registrare" : !v.u ? "Entrata alle " + esc(v.e) + " · uscita da registrare" : "Entrata " + esc(v.e) + " · uscita " + esc(v.u)}</div></div>
          <div class="azioni-oggi">
            <button class="${!v.e || v.u ? "primario" : "secondario"}" id="dia-entra">🕒 ${v.e ? "Cambia entrata (ora)" : "Registra entrata"}</button>
            <button class="${v.e && !v.u ? "primario" : "secondario"}" id="dia-esci">🕒 ${v.u ? "Cambia uscita (ora)" : "Registra uscita"}</button></div>` : ""}
        ${blocCalcoli}
        ${blocBusta}
        ${confronto}
        <div class="lista" style="margin:12px 0"><label class="riga" for="file-cartellino"><span class="tondo t-acqua">📥</span><span class="testi"><span class="t1">Importa il cartellino</span><span class="t2">PDF o foto delle timbrature: riempio io il diario</span></span><span class="freccia">›</span></label></div>
        <h2 class="titolo-sezione">Registro del mese</h2>
        <div class="lista">
          <div class="dentro giorno-diario" style="font-weight:700;border-bottom:1px solid var(--bordo)"><span>Giorno</span><span>Entrata</span><span>Uscita</span><span style="text-align:right">Ore</span></div>
          <div class="dentro" style="padding-top:0;padding-bottom:0">${righe || `<p class="nota" style="margin:14px 0">Nessun giorno segnato in questo mese.</p>`}</div>
        </div>
        ${nascosti || diarioTutti ? `<button class="leggero" id="dia-tutti">${diarioTutti ? "Mostra solo i giorni segnati" : "Mostra tutti i giorni del mese"}</button>` : ""}
        <p class="nota">🔒 Il diario è cifrato insieme ai tuoi documenti e resta sul telefono. Tocca il giorno per segnare ferie, permessi, malattia o festivi.${b ? "" : " Quando caricherai la busta di questo mese, confronterò il cartellino voce per voce."}</p>`;
      const salva = (k, campo, valore) => {
        const x = Object.assign({}, dia[k] || {}); x[campo] = valore;
        if (campo === "t" && !valore) delete x.po;
        if (!x.e && !x.u && !x.t) delete dia[k]; else dia[k] = x;
        Arch.scrivi(); mostraDiario();
      };
      for (const inp of $("pagina-corpo").querySelectorAll(".giorno-diario input")) inp.onchange = () => salva(inp.closest("[data-k]").dataset.k, inp.dataset.c, inp.value);
      for (const bt of $("pagina-corpo").querySelectorAll("[data-tipo]")) bt.onclick = () => sceltaGiornata(bt.dataset.tipo, salva);
      const adesso = () => { const d = new Date(); return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); };
      if (kOggi) {
        $("dia-entra").onclick = () => salva(kOggi, "e", adesso());
        $("dia-esci").onclick = () => salva(kOggi, "u", adesso());
      }
      if ($("dia-tutti")) $("dia-tutti").onclick = () => { diarioTutti = !diarioTutti; mostraDiario(); };
      const sposta = n => { let m = mese + n, a = anno; if (m < 1) { m = 12; a--; } if (m > 12) { m = 1; a++; } meseDiario = { anno: a, mese: m }; mostraDiario(); };
      $("dia-prima").onclick = () => sposta(-1);
      $("dia-dopo").onclick = () => sposta(1);
      $("pagina-indietro").onclick = tornaAllaScheda;
      if (schermata !== "pagina") mostra("pagina");
      else $("titolo-app").textContent = "Cartellino e timbrature";
    }, tornaAllaScheda);
  }

  function sceltaGiornata(k, salva) {
    const dia = Arch.dati.diario, v = dia[k] || {};
    const [a, m, g] = k.split("-").map(Number);
    $("menu-voci").innerHTML = `<div class="dentro"><b>${esc(dataLunga(new Date(a, m - 1, g)))}</b><div class="nota" style="text-align:left;margin:4px 0 0">Che giornata è?</div></div>` +
      Object.entries(TIPI_GIORNO).map(([t, [ic, nome]]) => `<button class="riga" data-t="${t}"><span class="tondo ${t === (v.t || "") ? "t-verde" : ""}">${ic}</span><span class="testi"><span class="t1">${nome}</span>${t === "P" ? `<span class="t2">Ore di permesso: scegli sotto</span>` : ""}</span></button>`).join("") +
      `<div class="dentro"><div class="nota" style="text-align:left;margin:0 0 6px">Ore di permesso</div><div class="chip-gruppo" id="po-ore">${[1, 2, 3, 4, 5, 6, 7, 8].map(h => `<button class="chip ${String(h) === String(v.po) ? "scelto" : ""}" data-h="${h}">${h}</button>`).join("")}</div></div>`;
    $("menu-voci").querySelectorAll("[data-t]").forEach(b => b.onclick = () => { $("menu-chiudi").click(); salva(k, "t", b.dataset.t); });
    $("po-ore").querySelectorAll("[data-h]").forEach(b => b.onclick = () => {
      const x = Object.assign({}, dia[k] || {}, { t: "P", po: b.dataset.h }); dia[k] = x; Arch.scrivi();
      $("menu-chiudi").click(); mostraDiario();
    });
    $("velo-menu").classList.remove("nascosto");
  }

  // ---------- Importazione del cartellino presenze ----------
  async function righeDaCartellino(buffer, mime, nome) {
    const gen = generazione;
    if (isPdf(buffer) || /\.pdf$/i.test(nome || "")) {
      const doc = await pdfjsLib.getDocument({ data: new Uint8Array(buffer.slice(0)), isEvalSupported: false }).promise;
      pdfAttivo = doc;
      const righe = [];
      for (let i = 1; i <= doc.numPages; i++) {
        controllaViva(gen);
        avanzamento("⏳ Leggo il cartellino: pagina " + i + " di " + doc.numPages + "…", null);
        const pagina = await doc.getPage(i);
        const items = (await pagina.getTextContent()).items.filter(x => x.str && x.str.trim());
        if (items.length >= 20) { righe.push(...Motore.righeDaPezzi(Motore.pezziDaItems(items))); continue; }
        // pagina scansionata: si legge come una foto
        const v1 = pagina.getViewport({ scale: 1 }), vista = pagina.getViewport({ scale: Math.min(4, 2400 / Math.min(v1.width, v1.height)) });
        const tela = document.createElement("canvas"); tela.width = Math.round(vista.width); tela.height = Math.round(vista.height);
        const g = tela.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, tela.width, tela.height);
        await pagina.render({ canvasContext: g, viewport: vista }).promise;
        righe.push(...Motore.righeDaPezzi(await ocrPagina(tela, "Cartellino, pagina " + i), 4));
        tela.width = tela.height = 0;
      }
      if (pdfAttivo === doc) pdfAttivo = null;
      await doc.destroy();
      return righe;
    }
    const bmp = await createImageBitmap(new Blob([buffer], { type: mime || "image/jpeg" }));
    return Motore.righeDaPezzi(await ocrImmagine(bmp, bmp.width, bmp.height, "Cartellino", true), 4);
  }
  async function importaCartellino(file) {
    const gen = generazione;
    mostra("attesa");
    avanzamento("⏳ Leggo il cartellino…", null);
    let r;
    try {
      const righe = await righeDaCartellino(await file.arrayBuffer(), file.type, file.name);
      if (!viva(gen)) return;
      const oggi = new Date();
      r = Motore.leggiTimbrature(righe, (meseDiario || {}).anno || oggi.getFullYear(), (meseDiario || {}).mese || oggi.getMonth() + 1);
    } catch (e) {
      if (!viva(gen)) return;
      console.log(e); avanzamento("⏳ Sto leggendo il cedolino…", null);
      alert("Non sono riuscito a leggere il file. Prova con un PDF o con una foto più nitida."); mostraDiario(); return;
    }
    avanzamento("⏳ Sto leggendo il cedolino…", null);
    const giorni = Object.keys(r.giorni).map(Number).sort((a, b) => a - b);
    if (!giorni.length) { alert("Non ho trovato timbrature nel file. Servono righe con il giorno e gli orari, per esempio «03 08:00 12:30 13:30 17:00»."); mostraDiario(); return; }
    anteprimaCartellino(r, giorni);
  }
  function anteprimaCartellino(r, giorni) {
    const dia = Arch.dati.diario || (Arch.dati.diario = {});
    const k = g => r.anno + "-" + String(r.mese).padStart(2, "0") + "-" + String(g).padStart(2, "0");
    const giaPieni = giorni.filter(g => dia[k(g)]).length;
    $("pagina-titolo").textContent = "Importa il cartellino";
    $("pagina-corpo").innerHTML = `
      <div class="banner t-verde"><span class="tondo">✅</span><div><div class="t1">Ho trovato ${giorni.length} ${giorni.length === 1 ? "giorno" : "giorni"}</div>
        <div class="t2">${esc(maiuscola(Motore.nomeMese(r.mese)))} ${r.anno}${r.daTesto ? "" : " (il mese non era scritto: controlla)"}. Controlla gli orari prima di salvare.</div></div></div>
      <div class="scheda"><div class="nota" style="text-align:left;margin:0 0 6px">Mese del cartellino</div>
        <div class="scegli-mese"><select id="ct-mese" aria-label="Mese">${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}" ${i + 1 === r.mese ? "selected" : ""}>${maiuscola(Motore.nomeMese(i + 1))}</option>`).join("")}</select>
        <input id="ct-anno" type="number" inputmode="numeric" aria-label="Anno" value="${r.anno}" min="1990" max="2100"></div></div>
      <div class="lista">
        <div class="dentro giorno-diario" style="font-weight:700"><span>Giorno</span><span>Entrata</span><span>Uscita</span><span style="text-align:right">Pausa</span></div>
        <div class="dentro" style="padding-top:0;padding-bottom:0">${giorni.map(g => { const x = r.giorni[g], t = x.t || "";
          return `<div class="giorno-diario" data-g="${g}"><span class="g">${g}${t ? `<br><small>${TIPI_GIORNO[t][0]}</small>` : ""}</span>
          ${t && t !== "P" && !x.e ? `<span class="giornata">${TIPI_GIORNO[t][0]} ${TIPI_GIORNO[t][1]}</span>`
            : `<input type="time" data-c="e" aria-label="Entrata del ${g}" value="${esc(x.e || "")}"><input type="time" data-c="u" aria-label="Uscita del ${g}" value="${esc(x.u || "")}">`}
          <span class="ore">${x.p ? esc(x.p) + "′" : ""}</span></div>`; }).join("")}</div></div>
      ${giaPieni ? `<p class="nota" style="text-align:left">⚠️ ${giaPieni} ${giaPieni === 1 ? "giorno era" : "giorni erano"} già nel diario: verranno sostituiti con questi orari.</p>` : ""}
      ${r.scartate ? `<p class="nota" style="text-align:left">ℹ️ ${r.scartate} ${r.scartate === 1 ? "riga non era chiara ed è stata saltata" : "righe non erano chiare e sono state saltate"}: aggiungile a mano.</p>` : ""}
      <button class="primario" id="ct-salva">💾 Salva nel diario</button>
      <button class="secondario" id="ct-annulla">Annulla</button>`;
    for (const inp of $("pagina-corpo").querySelectorAll("[data-g] input")) inp.onchange = () => { r.giorni[inp.closest("[data-g]").dataset.g][inp.dataset.c] = inp.value; };
    $("ct-salva").onclick = () => {
      const mese = +$("ct-mese").value, anno = +$("ct-anno").value;
      if (!(anno >= 1990 && anno <= 2100)) { alert("Scrivi un anno valido."); return; }
      const fine = new Date(anno, mese, 0).getDate();
      let n = 0;
      for (const g of giorni) {
        if (g > fine) continue;
        const v = r.giorni[g]; if (!v.e && !v.u && !v.t) continue;
        dia[anno + "-" + String(mese).padStart(2, "0") + "-" + String(g).padStart(2, "0")] = Object.assign({}, v); n++;
      }
      Arch.scrivi();
      meseDiario = { anno, mese }; diarioTutti = false;
      mostraDiario();
      avviso(n + (n === 1 ? " giorno salvato" : " giorni salvati") + " nel diario");
    };
    $("ct-annulla").onclick = mostraDiario;
    $("pagina-indietro").onclick = mostraDiario;
    mostra("pagina");
  }
  $("file-cartellino").onchange = e => {
    const f = e.target.files && e.target.files[0]; e.target.value = "";
    if (f) conArchivio(() => importaCartellino(f), tornaAllaScheda);
  };

  // =====================================================================
  // Scudo anti-truffa INPS
  // =====================================================================
  function mostraScudo(testo) {
    $("pagina-titolo").textContent = "È una truffa?";
    $("pagina-corpo").innerHTML = `
      <div id="scudo-esito"></div>
      <div class="scheda">
        <p style="margin-top:0">Hai ricevuto un SMS, una email o un messaggio WhatsApp «dell'INPS» che non ti convince? Incollalo qui, oppure dal messaggio tocca <b>Condividi → Cedolino Chiaro</b>.</p>
        <textarea id="scudo-testo" class="campo" rows="5" style="width:100%;font:inherit;font-size:1.05rem;padding:12px;border-radius:14px" placeholder="Incolla qui il messaggio"></textarea>
        <button class="primario" id="scudo-ok" style="margin:12px 0 0"><span class="icona">🔍</span> Controlla</button></div>
      <div class="sezione-titolo">Le regole d'oro</div>
      <div class="lista"><div class="dentro"><ul class="punti ok">
        <li>✅<span>L'INPS <b>non chiede mai</b> PIN, password, codici SMS o dati della carta.</span></li>
        <li>✅<span>Non toccare i link: apri tu l'app INPS o scrivi «inps.it».</span></li>
        <li>✅<span>Nel dubbio chiama tu: <b>803 164</b> da fisso, <b>06 164 164</b> da cellulare.</span></li></ul></div></div>
      <p class="nota">🔒 Il controllo avviene sul telefono: il messaggio non viene inviato a nessuno.</p>`;
    $("scudo-testo").value = testo || "";
    $("scudo-ok").onclick = () => esitoScudo($("scudo-testo").value);
    $("pagina-indietro").onclick = tornaAllaScheda;
    mostra("pagina");
    if (testo) esitoScudo(testo);
  }
  function esitoScudo(testo) {
    if (!testo.trim()) { $("scudo-esito").innerHTML = ""; return; }
    const r = Motore.scudo(testo);
    const v = { truffa: ["🚨", "Quasi certamente è una truffa", "t-rosso"], sospetto: ["⚠️", "Attenzione: ha segnali sospetti", "t-giallo"], nessuno: ["✅", "Non vedo i segnali tipici delle truffe", "t-verde"] }[r.livello];
    $("scudo-esito").innerHTML = `<div class="verdetto-banner ${v[2]}"><span class="tondo">${v[0]}</span><div class="t1">${v[1]}</div></div>
      ${r.segnali.length ? `<div class="lista"><div class="dentro"><ul class="punti">${r.segnali.map(s => `<li>⚠️<span>${esc(s.testo)}</span></li>`).join("")}</ul></div></div>` : ""}
      ${r.livello !== "nessuno" ? `<div class="banner t-rosso" style="margin-top:10px"><span class="tondo">✋</span><div><div class="t1">Cosa fare</div><div class="t2">Non rispondere, non toccare link, non chiamare numeri scritti nel messaggio. Cancellalo. Se hai già dato dati o codici, chiama subito la banca e l'INPS (${esc(r.contatti.fisso)} da fisso, ${esc(r.contatti.cellulare)} da cellulare).</div></div></div>`
        : `<p class="nota" style="text-align:left;margin:0 4px 12px">Anche così, se ti chiede soldi o dati, verifica chiamando tu l'INPS.</p>`}`;
    if (r.livello !== "nessuno") leggi(v[1] + ". " + r.segnali.map(s => s.testo).join(" "));
    scrollTo({ top: 0, behavior: "smooth" });
  }
  // Java: testo condiviso da un'altra app
  window.riceviTesto = function (t) { chiudiAggiungi(); mostraScudo(String(t || "").slice(0, 5000)); };

  // =====================================================================
  // QR "Fallo vedere a un familiare": riepilogo cifrato con un codice di 6 cifre
  // =====================================================================
  const MAGIA_QR = "CEDQ1.";
  async function chiaveQr(codice, sale) {
    const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(codice), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", salt: sale, iterations: 200000, hash: "SHA-256" }, base,
      { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  function riepilogoQr(c) {
    const prec = precedenteDi(c), conf = prec ? Motore.confronta(prec, c) : null;
    return { v: 1, t: c.tipoDoc, p: c.periodo, n: c.netto,
      l: (c.voci.find(v => v.cat === "TotaleLordo") || {}).importo || c.totaleCompetenze,
      r: Motore.spiegaVoci(c).filter(s => s.tipo === "Competenza" || s.tipo === "Trattenuta").slice(0, 18).map(s => [s.titolo.slice(0, 40), s.importo]),
      c: conf ? conf.riepilogo.slice(0, 200) : "",
      a: Motore.anomalie(c, storicoPrima(c)).slice(0, 4).map(a => a.testo.slice(0, 160)) };
  }
  async function mostraQr(c) {
    const codice = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
    const sale = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await chiaveQr(codice, sale),
      new TextEncoder().encode(JSON.stringify(riepilogoQr(c)))));
    const tutto = new Uint8Array(28 + ct.length); tutto.set(sale, 0); tutto.set(iv, 16); tutto.set(ct, 28);
    const q = qrcode(0, "L"); q.addData(MAGIA_QR + aBase64(tutto), "Byte"); q.make();
    $("qr-immagine").innerHTML = `<img alt="Codice QR cifrato" src="${q.createDataURL(8, 2)}">`;
    $("qr-codice").textContent = codice.slice(0, 3) + " " + codice.slice(3);
    $("velo-qr").classList.remove("nascosto");
  }
  $("qr-chiudi").onclick = () => { $("velo-qr").classList.add("nascosto"); $("qr-immagine").innerHTML = ""; $("qr-codice").textContent = ""; };

  // Lettura del QR con la fotocamera (stessa schermata della foto, ma senza scatto)
  let cercaQr = null;
  async function leggiQrCamera() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { alert("Questo telefono non permette di usare la fotocamera dall'app."); return; }
    try { flusso = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 } } }); }
    catch (e) { alert("Non riesco ad accendere la fotocamera. Controlla di aver dato il permesso all'app."); return; }
    $("video").srcObject = flusso;
    $("scatta").classList.add("nascosto"); $("torcia").classList.add("nascosto");
    $("camera-consiglio").innerHTML = "Inquadra il <b>codice QR</b> sul telefono del tuo familiare.";
    $("camera-annulla").onclick = () => { fineQr(); mostraImpostazioni(); };
    mostra("camera");
    $("titolo-app").textContent = "Leggi il QR";
    const tela = document.createElement("canvas"), ctx = tela.getContext("2d", { willReadFrequently: true });
    const giro = () => {
      if (schermata !== "camera" || !flusso) return;
      const v = $("video");
      if (v.videoWidth) {
        // quadrato centrale a piena risoluzione (al massimo 1000 pixel): i moduli del QR restano nitidi
        const lato = Math.min(v.videoWidth, v.videoHeight), out = Math.min(lato, 1000);
        tela.width = out; tela.height = out;
        ctx.drawImage(v, (v.videoWidth - lato) / 2, (v.videoHeight - lato) / 2, lato, lato, 0, 0, out, out);
        const img = ctx.getImageData(0, 0, tela.width, tela.height);
        const r = jsQR(img.data, img.width, img.height, { inversionAttempts: "dontInvert" });
        if (r && r.data) { fineQr(); apriQr(r.data); return; }
      }
      cercaQr = setTimeout(giro, 250);
    };
    giro();
  }
  function fineQr() {
    clearTimeout(cercaQr); cercaQr = null; spegniCamera();
    $("scatta").classList.remove("nascosto");
    $("camera-consiglio").innerHTML = "Appoggia il foglio su un tavolo, con <b>buona luce</b>.<br>Tieni il telefono <b>dritto sopra il foglio</b> e fai stare tutto il foglio nel riquadro.";
    $("camera-annulla").onclick = mostraHome;
  }
  async function apriQr(testo, errore) {
    if (testo.indexOf(MAGIA_QR) !== 0) { mostraImpostazioni(); alert("Questo non è un QR dell'app Cedolino Chiaro."); return; }
    const codice = await chiediPassword({ titolo: "Codice del QR", testo: "Scrivi le 6 cifre che vedi sotto il QR, sul telefono del tuo familiare.", errore });
    if (codice == null) { mostraImpostazioni(); return; }
    try {
      const b = Uint8Array.from(atob(testo.slice(MAGIA_QR.length)), ch => ch.charCodeAt(0));
      const chiaro = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b.subarray(16, 28) }, await chiaveQr(codice.replace(/\D/g, ""), b.subarray(0, 16)), b.subarray(28));
      mostraRiepilogoQr(JSON.parse(new TextDecoder().decode(chiaro)));
    } catch (e) { apriQr(testo, "Codice sbagliato: riprova."); }
  }
  function mostraRiepilogoQr(d) {
    $("pagina-titolo").textContent = "📲 Documento di un familiare";
    $("pagina-corpo").innerHTML = `
      <div class="scheda netto"><div class="nota" style="margin:0">${esc(d.t === "busta" ? "Busta paga di " : "Cedolino della pensione di ")}${esc(d.p)}</div>
        <div style="font-size:2rem;font-weight:800;margin:6px 0">${esc(Motore.euro(d.n))}</div>
        <div class="nota" style="margin:0">netti · lordo ${esc(Motore.euro(d.l || 0))}</div></div>
      ${d.c ? `<div class="scheda"><b>Rispetto al mese prima</b><p style="margin:6px 0 0">${esc(d.c)}</p></div>` : ""}
      ${d.a && d.a.length ? `<div class="scheda"><b>🔎 Da controllare</b>${d.a.map(t => `<div class="anomalia"><span>⚠️</span><span>${esc(t)}</span></div>`).join("")}</div>` : ""}
      <div class="scheda"><b>Le voci</b>${(d.r || []).map(([t, i]) => `<div class="riga" style="display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px dashed var(--bordo)"><span>${esc(t)}</span><b>${esc(i)}</b></div>`).join("")}</div>
      <p class="nota">Questo riepilogo non viene salvato: chiudendo la pagina sparisce.</p>`;
    $("pagina-indietro").onclick = tornaAllaScheda;
    mostra("pagina");
  }

  // =====================================================================
  // Domande a voce (o scritte): risposte fatte sul telefono, senza internet
  // =====================================================================
  const SINONIMI = [
    [/13th|thirteenth|treizième|13\.? ?monat|weihnachtsgeld|paga extra|aguinaldo|al 13|e 13-|тринадцят|الثالث عشر|十三/, "tredicesima"],
    [/when|quand|wann|cuándo|cuando|când|\bkur\b|коли|متى|什么时候|何时|哪天/, "quando"],
    [/holiday|vacation|\bleave\b|congé|urlaub|vacaciones|concediu|pushim|відпуст|إجاز|假期|休假/, "ferie"],
    [/severance|indemnité de fin|abfindung|finiquito|indemnizaci|lichidare|dëmshpërblim|вихідн|نهاية الخدمة|离职金|遣散/, "tfr"],
    [/future pension|retraite future|künftige rente|pensión futura|pensie viitoare|pension e ardhshme|майбутн|المستقبل|未来/, "futuro"],
    [/\btax|impôt|impot|steuer|impuesto|impozit|tatim|податк|ضريب|税/, "tasse"],
    [/\bwhy\b|pourquoi|warum|por qué|porque|de ce|\bpse\b|чому|لماذا|为什么|为何/, "perché"],
    [/strange|wrong|bizarre|faux|falsch|seltsam|extraño|\braro\b|ciudat|greșit|gabim|дивн|помилк|غريب|خطأ|奇怪|错误|异常/, "strano"],
    [/how much|combien|wie viel|wieviel|cuánto|cuanto|\bcât\b|\bsa\b|скільки|\bكم\b|多少/, "quanto"],
    [/scam|fraud|arnaque|betrug|estafa|înșelăt|mashtrim|шахрай|احتيال|诈骗/, "truffa"],
    [/payslip|pay slip|salary|wage|paie|salaire|gehalt|lohn|nómina|sueldo|salariu|rrog|\bpag[ëe]\b|зарплат|راتب|工资|薪/, "stipendio"],
    [/retraite|\brente\b|pensión|pensie|\bpension\b|пенсі|معاش|养老金|退休金/, "pensione"]];
  function rispondi(domanda) {
    let q = " " + String(domanda || "").toLowerCase() + " ";
    // Domande in altre lingue: aggiungo le parole chiave italiane corrispondenti
    for (const [re, it] of SINONIMI) if (re.test(q)) q += " " + it + " ";
    const docs = Arch.aperto() ? Arch.documenti() : [];
    const tipo = tipoUtente();
    const oggi = new Date(); oggi.setHours(0, 0, 0, 0);
    const vuoleBusta = /busta|stipendio|lavor/.test(q), vuolePens = /pension/.test(q) && !/futur|avrò|prender[oò] di pensione/.test(q);
    const ultimo = docs.find(d => vuoleBusta ? d.tipoDoc === "busta" : vuolePens ? d.tipoDoc === "pensione" : true);
    const serve = "Per rispondere mi serve almeno un documento salvato. Caricalo con il pulsante più in basso.";
    if (/truff|sms|messaggio strano|link/.test(q)) { setTimeout(() => mostraScudo(""), 1200); return "Ti apro lo scudo anti-truffa: copia lì il messaggio sospetto."; }
    if (/tredicesim/.test(q)) {
      const t = prossimaTredicesima(oggi);
      if (t && t.importo) return "Mancano " + t.giorni + " giorni alla tredicesima, il " + dataLunga(t.data) + ". Dovrebbe essere circa " + Motore.euro(t.importo) + " netti.";
      const d = docs.find(x => x.mese === 12);
      return d ? "A dicembre " + d.anno + " hai ricevuto in tutto " + Motore.euro(d.netto) + ", tredicesima compresa." : "La tredicesima arriva a dicembre, insieme alla busta o alla pensione del mese. " + (docs.length ? "" : serve);
    }
    if (/quando|che giorno|arriva|accredit/.test(q)) {
      const p = promemoria().filter(x => /Prossim|Oggi/.test(x.testo));
      return p.length ? p.map(x => x.testo).join(" ") : "Imposta in Altro come ricevi la pensione o il giorno dello stipendio, e te lo dirò.";
    }
    if (!docs.length) return serve;
    if (/ferie|permess|rol/.test(q)) {
      const b = docs.find(d => d.tipoDoc === "busta" && d.extra && d.extra.ferie);
      if (!b) return "Nella busta paga non trovo il riquadro di ferie e permessi.";
      const F = b.extra.ferie, parti = [];
      const sotto = [];
      for (const [k, n] of [["ferie", "ferie"], ["rol", "permessi"], ["exfest", "ex festività"]]) if (F[k] && residuo(F[k]) != null) {
        const r = residuo(F[k]);
        if (r >= 0) parti.push(fmt(r) + " ore di " + n); else sotto.push(fmt(-r) + " ore di " + n);
      }
      return "Secondo la busta di " + b.periodo + (parti.length ? " ti restano " + parti.join(", ") + "." : "") +
        (sotto.length ? (parti.length ? " Invece sei" : " sei") + " in anticipo, cioè le hai già usate prima di maturarle, di " + sotto.join(", ") + "." : "");
    }
    if (/tfr|liquidazion|buonuscit/.test(q)) {
      const r = Motore.riepilogoAnni(docs.filter(d => d.tipoDoc === "busta"));
      return r.length && r[0].tfr ? "Nel " + r[0].anno + " hai messo da parte circa " + Motore.euro(r[0].tfr) + " di TFR, con le buste che ho." : "Non trovo dati sul TFR nelle buste salvate.";
    }
    if (/futur|avrò di pensione|prender[oò] di pensione|contribut/.test(q)) {
      const b = docs.find(d => d.tipoDoc === "busta"), pf = b && Motore.pensioneFutura(b);
      return pf ? "Nella busta di " + b.periodo + " sono stati versati " + Motore.euro(pf.versati) + " per la tua pensione. Quel solo mese vale circa " + Motore.euro(pf.pensioneMese) + " di pensione al mese, a 67 anni." : "Per questo mi serve una busta paga.";
    }
    if (/tasse|irpef|trattenut|stato|liberazion/.test(q)) {
      const l = Motore.giornoLiberazione(ultimo);
      return l ? "A " + ultimo.periodo + " tasse e contributi sono stati " + Motore.euro(l.tasseContributi) + ", il " + Math.round(l.quota * 100) + " per cento del lordo. È come lavorare fino " + (l.giorno === 8 || l.giorno === 11 ? "all'" : "al ") + l.giorno + " del mese per lo Stato." : "Non riesco a calcolarlo per questo documento.";
    }
    if (/perch|cambiat|di meno|di più|diminuit|aumentat|differenz/.test(q)) {
      const p = precedenteDi(ultimo);
      if (!p) return "Non ho il documento del mese prima di " + ultimo.periodo + " per confrontarli.";
      const conf = Motore.confronta(p, ultimo);
      return conf.riepilogo + " " + conf.variazioni.slice(0, 3).map(v => v.messaggio).join(" ");
    }
    if (/strano|anomal|controll|giusto|sbagli/.test(q)) {
      const an = Motore.anomalie(ultimo, storicoPrima(ultimo));
      return an.length ? "Nel documento di " + ultimo.periodo + " ho trovato: " + an.map(a => a.testo).join(" ") : "Nel documento di " + ultimo.periodo + " non vedo niente di strano.";
    }
    if (/quanto|netto|prendo|ricev|stipendio|pension|soldi/.test(q))
      return "A " + ultimo.periodo + " " + (ultimo.tipoDoc === "busta" ? "lo stipendio netto è stato " : "la pensione netta è stata ") + Motore.euro(ultimo.netto) + ".";
    return "Non ho capito bene. Puoi chiedermi per esempio: quanto prendo, perché è cambiato, quando arriva, quante ferie ho, quanto vale la tredicesima.";
  }
  const ESEMPI_DOMANDE = ["Quanto prendo questo mese?", "Perché è cambiato?", "Quando arriva?", "Quante ferie ho?", "Quanto sarà la tredicesima?", "C'è qualcosa di strano?"];
  let chatStoria = [];   // solo in memoria: si svuota quando l'app va in pausa
  function mostraDomande() {
    conArchivio(() => {
      $("pagina-titolo").textContent = "Fai una domanda";
      $("pagina-corpo").innerHTML = `
        <div class="chat" id="chat" aria-live="polite"></div>
        <div class="scorri-chip" id="dom-esempi">${ESEMPI_DOMANDE.map(e => `<button class="chip" data-es="${esc(e)}">${esc(e)}</button>`).join("")}</div>
        <div class="barra-chat">
          <input id="dom-testo" type="text" enterkeyhint="send" autocomplete="off" placeholder="Scrivi una domanda" aria-label="Domanda">
          <button class="secondario nascosto" id="dom-invia" aria-label="Invia">➤</button>
          <button class="primario" id="dom-mic">🎤 Parla con il microfono</button>
        </div>`;
      const chat = $("chat");
      const disegna = () => {
        chat.innerHTML = (chatStoria.length ? "" : `<div class="bolla app">Ciao! Chiedimi qualcosa sui tuoi documenti: quanto prendi, perché è cambiato, quando arriva, quante ferie hai… Rispondo qui sul telefono, senza internet.</div>`)
          + chatStoria.map((m, i) => m.io ? `<div class="bolla io">${esc(m.t)}</div>`
            : `<div class="bolla app">${esc(m.t)}<div class="azioni"><button class="ascolta" data-ascolta="${i}">🔊 Ascolta</button></div></div>`).join("");
        for (const b of chat.querySelectorAll("[data-ascolta]")) b.onclick = () => leggi(chatStoria[+b.dataset.ascolta].t);
        const ultimo = chat.lastElementChild;
        if (ultimo) ultimo.scrollIntoView({ behavior: "smooth", block: "end" });
      };
      const chiedi = t => {
        if (!t || !t.trim()) return;
        const r = rispondi(t);
        chatStoria.push({ io: true, t: t.trim() }, { io: false, t: r });
        if (chatStoria.length > 40) chatStoria = chatStoria.slice(-40);
        $("dom-testo").value = ""; aggiornaTasti();
        disegna();
        leggi(r);
      };
      const aggiornaTasti = () => {
        const pieno = !!$("dom-testo").value.trim();
        $("dom-invia").classList.toggle("nascosto", !pieno);
      };
      domandaInCorso = chiedi;
      $("dom-testo").oninput = aggiornaTasti;
      $("dom-invia").onclick = () => chiedi($("dom-testo").value);
      $("dom-testo").onkeydown = e => { if (e.key === "Enter") chiedi($("dom-testo").value); };
      for (const b of $("pagina-corpo").querySelectorAll("[data-es]")) b.onclick = () => chiedi(b.dataset.es);
      $("dom-mic").onclick = () => {
        fermaLettura();
        if (Android && Android.ascolta) Android.ascolta();
        else { const R = window.SpeechRecognition || window.webkitSpeechRecognition;
          if (!R) { $("dom-testo").focus(); avviso("Scrivi la domanda: qui la voce non è disponibile"); return; }
          const r = new R(); r.lang = window.LINGUA_VOCE || "it-IT"; r.onresult = e => window.risultatoVoce(e.results[0][0].transcript); r.onerror = () => window.risultatoVoce(null); r.start(); }
      };
      $("pagina-indietro").onclick = tornaAllaScheda;
      mostra("pagina");
      disegna();
    }, tornaAllaScheda);
  }
  let domandaInCorso = null;
  window.risultatoVoce = function (testo, errore) {
    if (!domandaInCorso || schermata !== "pagina") return;
    if (errore === "nessuna") { avviso("Questo telefono non ha la dettatura vocale: scrivi la domanda"); $("dom-testo").focus(); return; }
    if (!testo) { avviso("Non ho sentito: riprova o scrivi la domanda"); return; }
    domandaInCorso(testo);
  };

  // ---------- Pagina del documento: riepilogo, schede a segmenti, avvisi ----------
  function riepilogoDocumento(c) {
    const voce = cat => (c.voci.find(v => v.cat === cat) || {}).importo;
    const lordo = voce("TotaleLordo") || c.totaleCompetenze;
    const tratt = voce("TotaleTrattenute") != null ? voce("TotaleTrattenute")
      : c.voci.filter(v => v.tipo === "Trattenuta").reduce((t, v) => t + v.importo, 0);
    const righe = [];
    if (lordo) righe.push(["💶", "", c.tipoDoc === "busta" ? "Lordo (competenze)" : "Pensione lorda", Motore.euro(lordo)]);
    if (tratt) righe.push(["🧾", "t-rosso", "Trattenute", "− " + Motore.euro(tratt)]);
    righe.push(["✅", "t-verde", "Netto", Motore.euro(c.netto)]);
    if (c.tipoDoc === "pensione" && c.dataPagamento) righe.push(["📅", "t-giallo", "Pagamento", dataBella(c.dataPagamento)]);
    $("r-riepilogo").innerHTML = `<div class="lista riepilogo-righe">${righe.map(([i, t, l, v]) =>
      `<div class="riga"><span class="tondo ${t}">${i}</span><span class="testi"><span class="t1">${esc(l)}</span></span><span class="valore">${esc(v)}</span></div>`).join("")}</div>`;
  }
  function scegliScheda(id) {
    for (const b of $("r-segmenti").children) {
      const si = b.dataset.pannello === id;
      b.setAttribute("aria-selected", si);
      $(b.dataset.pannello).classList.toggle("nascosto", !si);
    }
  }
  function aggiornaSchedeDocumento() {
    const confronti = !$("blocco-confronto").classList.contains("nascosto") || $("r-minimi").innerHTML.trim() || $("r-confronti-piu").innerHTML.trim();
    const stime = !!$("r-stime").innerHTML.trim();
    $("confronti-vuoto").classList.toggle("nascosto", !!confronti);
    $("tab-stime").classList.toggle("nascosto", !stime);
    $("r-segmenti").style.gridTemplateColumns = stime ? "" : "repeat(2, 1fr)";
    scegliScheda("p-dettaglio");
    // avvisi: quanti e quanto gravi
    const n = $("velo-avvisi").querySelectorAll(".conta").length;
    const grave = $("velo-avvisi").querySelectorAll(".conta.t-rosso").length > 0;
    $("r-avvisi-num").textContent = n;
    $("r-avvisi-num").classList.toggle("nascosto", !n);
    $("r-avvisi-txt").textContent = n ? (n === 1 ? "1 avviso" : "Avvisi") : "Nessun avviso";
    $("r-avvisi-btn").classList.toggle("allarme", grave);
    $("r-avvisi-btn").setAttribute("aria-label", n ? n + (n === 1 ? " avviso da leggere" : " avvisi da leggere") : "Nessun avviso: apri i controlli");
    const vuoto = !$("av-anomalie").innerHTML.trim() && !n;
    if (vuoto) $("av-anomalie").innerHTML = `<div class="avv t-verde"><span class="tondo">✅</span><div><div class="t1">Nessun avviso</div><div class="t2">Salva altri documenti: potrò confrontarli e segnalarti trattenute nuove o cali sospetti.</div></div></div>`;
  }
  for (const b of $("r-segmenti").children) b.onclick = () => scegliScheda(b.dataset.pannello);
  $("r-segmenti").onkeydown = e => {
    const tabs = [...$("r-segmenti").children].filter(b => !b.classList.contains("nascosto"));
    const i = tabs.indexOf(document.activeElement); if (i < 0) return;
    const j = e.key === "ArrowRight" ? (i + 1) % tabs.length : e.key === "ArrowLeft" ? (i - 1 + tabs.length) % tabs.length : -1;
    if (j >= 0) { tabs[j].focus(); tabs[j].click(); }
  };
  $("campanella-app").onclick = () => { disegnaPromemoria(); $("velo-notifiche").classList.remove("nascosto"); $("notifiche-chiudi").focus(); };
  $("notifiche-chiudi").onclick = () => $("velo-notifiche").classList.add("nascosto");
  $("velo-notifiche").onclick = e => { if (e.target === $("velo-notifiche")) $("notifiche-chiudi").click(); };
  $("r-avvisi-btn").onclick = () => { $("velo-avvisi").classList.remove("nascosto"); $("av-chiudi").focus(); };
  $("av-chiudi").onclick = () => $("velo-avvisi").classList.add("nascosto");
  $("velo-avvisi").onclick = e => {
    if (e.target === $("velo-avvisi")) $("av-chiudi").click();
    const t = e.target.closest("[data-vai-tab]");
    if (t) { $("av-chiudi").click(); scegliScheda(t.dataset.vaiTab);
      scrollTo({ top: $("r-segmenti").getBoundingClientRect().top + scrollY - (document.querySelector("header").offsetHeight + 8), behavior: "smooth" }); }
  };
  const misuraTesta = () => document.documentElement.style.setProperty("--altezza-testa", (document.querySelector("header") || {}).offsetHeight + "px");
  addEventListener("resize", misuraTesta); setTimeout(misuraTesta, 0);
  $("r-qr").onclick = () => { if (attuale) mostraQr(attuale); };
  $("imp-privacy").onclick = mostraPrivacy;
  $("imp-facile").onclick = () => { scegliFacile(!facile()); mostraImpostazioni(); avviso(facile() ? "Modalità facile attiva" : "Modalità completa"); };
  $("imp-scatti").onclick = () => mostraScatti();
  // In Altro restano in vista le voci più usate; le altre sotto «Altre opzioni»
  (function () {
    const segna = el => el && el.classList.add("avanzata");
    for (const id of ["imp-cu", "imp-leggi-qr", "imp-excel", "imp-contrasto", "imp-nascondi", "imp-impronta", "imp-ripristina"]) segna($(id));
    segna($("imp-tema") && $("imp-tema").closest(".dentro"));
    for (const t of $("impostazioni").querySelectorAll(".sezione-titolo"))
      if (/^(Cosa vuoi controllare|Promemoria)$/.test(t.textContent.trim())) { segna(t); segna(t.nextElementSibling); }
    const ultima = $("cancella").closest(".lista"); segna(ultima);
    ultima.insertAdjacentHTML("beforebegin", `<button class="secondario" id="imp-altre" style="margin-top:18px">Altre opzioni</button>`);
    $("imp-altre").onclick = () => {
      const tutte = $("impostazioni").classList.toggle("tutte");
      $("imp-altre").textContent = tutte ? "Meno opzioni" : "Altre opzioni";
      if (tutte) setTimeout(() => $("imp-altre").scrollIntoView({ block: "start", behavior: "smooth" }), 50);
    };
  })();
  $("imp-guida").onclick = () => { mostraHome(); setTimeout(() => apriGuida(GUIDA_INIZIO), 250); };
  $("imp-lingua").onclick = mostraLingue;
  $("imp-stranieri").onclick = mostraStranieri;
  $("vai-stranieri").onclick = mostraStranieri;
  $("vai-stranieri").classList.toggle("nascosto", window.LINGUA === "it");
  $("imp-diario").onclick = () => { meseDiario = null; mostraDiario(); };
  $("imp-scudo").onclick = () => mostraScudo("");
  $("imp-leggi-qr").onclick = leggiQrCamera;
  $("imp-domande").onclick = mostraDomande;
  $("vai-domande").onclick = mostraDomande;

  // =====================================================================
  // Altri pulsanti
  // =====================================================================
  // Dal documento si torna alla scheda da cui lo si era aperto (Inizio o Documenti)
  $("indietro").onclick = tornaAllaScheda;
  // Menu ⋮: le azioni meno usate della schermata, in un foglio dal basso
  $("azione-condividi").onclick = () => $("r-condividi").click();
  $("menu-app").onclick = () => {
    const voci = schermata === "risultato" ? [
      ...(senzaInternet() ? [] : [["🤖", "Chiedi all'assistente AI", "Unica funzione che usa internet: vedi prima cosa invii", "r-ai"]]),
      ["📲", "Mostralo a un familiare", "Con un QR cifrato", "r-qr"],
      ...(!$("r-togli").classList.contains("nascosto") ? [["🗑️", "Togli dai documenti salvati", "", "r-togli", "pericolo"]] : [])]
      : [["📤", "Condividi uno o più documenti", "PDF o testo", "condividi-scegli"],
        ["📊", "Esporta tutto per Excel", "Un file con tutti i documenti", "imp-excel"],
        ["🔒", "Blocca l'archivio", "Servirà il PIN per riaprirlo", "blocca"]];
    $("menu-voci").innerHTML = voci.map(([i, t1, t2, id, cl]) => `<button class="riga ${cl || ""}" data-fai="${id}"><span class="tondo">${i}</span>
      <span class="testi"><span class="t1">${t1}</span>${t2 ? `<span class="t2">${t2}</span>` : ""}</span></button>`).join("");
    for (const b of $("menu-voci").querySelectorAll("[data-fai]")) b.onclick = () => { $("menu-chiudi").click(); $(b.dataset.fai).click(); };
    $("velo-menu").classList.remove("nascosto");
  };
  $("menu-chiudi").onclick = () => $("velo-menu").classList.add("nascosto");
  $("velo-menu").onclick = e => { if (e.target === $("velo-menu")) $("menu-chiudi").click(); };
  $("sblocca").onclick = () => chiediPin("apri", mostraDocumenti, mostraDocumenti);
  $("blocca").onclick = () => { Arch.blocca(); mostraDocumenti(); avviso("Archivio bloccato"); };
  $("cancella").onclick = () => {
    if (confirm("Vuoi davvero cancellare tutti i cedolini salvati su questo telefono? Non si potranno recuperare.")) {
      Arch.cancella();
      mostraHome();
    }
  };
  $("esempio").onclick = () => { chiudiAggiungi(); mostraEsempio(); };
  function mostraEsempio() {
    // Due mesi inventati, confrontati tra loro senza toccare l'archivio vero.
    mostraRisultato(Motore.leggi(ESEMPIO_DICEMBRE), { salvare: false, precedente: Motore.leggi(ESEMPIO_NOVEMBRE) });
  }

  const ESEMPIO_NOVEMBRE = [
    "Cedolino della pensione (esempio inventato)", "Mese di novembre 2026",
    "Rata di pensione 1.650,00", "Totale lordo 1.650,00", "IRPEF 245,80", "Addizionale regionale 18,40",
    "Addizionale comunale 7,10", "Acconto addizionale comunale 3,20", "Trattenuta sindacale 8,25",
    "Totale trattenute 282,75", "Netto da pagare 1.367,25"];
  const ESEMPIO_DICEMBRE = [
    "Cedolino della pensione (esempio inventato)", "Mese di dicembre 2026",
    "Rata di pensione 1.650,00", "Tredicesima mensilità 1.650,00", "Totale lordo 3.300,00",
    "IRPEF 491,60", "Conguaglio fiscale 42,30", "Trattenuta sindacale 8,25",
    "Totale trattenute 542,15", "Netto da pagare 2.757,85"];

  // =====================================================================
  // Utilità
  // =====================================================================
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function maiuscola(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function dataBella(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    return m ? parseInt(m[3], 10) + " " + Motore.nomeMese(parseInt(m[2], 10)) + " " + m[1] : (iso || "");
  }
  let timerAvviso = null;
  function avviso(t) {
    const el = $("toast"); el.textContent = t; el.classList.remove("nascosto");
    clearTimeout(timerAvviso); timerAvviso = setTimeout(() => el.classList.add("nascosto"), 3500);
  }


  // =====================================================================
  // Guida con Nuvi, la nuvoletta (nuvi.js): visite guidate alle funzioni
  // =====================================================================
  const tab = t => '#nav [data-tab="' + t + '"]';
  const GUIDA_INIZIO = "inizio3";
  const GUIDE = {
    // All'apertura: solo la pagina iniziale. Le altre funzioni si spiegano la prima volta che si aprono.
    [GUIDA_INIZIO]: () => [
      { titolo: "Ciao, sono Nuvi!", testo: "Sono la nuvoletta di Cedolino Chiaro. Ora ti spiego questa pagina. Poi, la prima volta che apri una funzione, arrivo io a spiegartela.", bottone: "Fammi vedere" },
      { dove: "#card-principale", titolo: "Il tuo documento", testo: "Da qui aggiungi la busta paga o il cedolino della pensione: apri il PDF o fai una foto al foglio. Te lo spiego voce per voce, in parole semplici." },
      { titolo: "La tua privacy", testo: "I tuoi dati restano solo sul telefono. Gli importi nella pagina iniziale sono nascosti: tocca l'occhio per vederli. E l'app funziona anche senza internet." },
      { dove: "#nuvi-home", titolo: "Buon lavoro!", testo: "La prima volta che tocchi un pulsante, ti spiego a cosa serve. Se ti servo, tocca la nuvoletta qui in alto." }
    ],
    aggiungi: () => [
      { dove: '#velo-aggiungi label[for="file"]', titolo: "Il PDF", testo: "È il modo più preciso: apri il PDF della busta paga o il cedolino scaricato dall'INPS. Anche tanti mesi in un solo file." },
      { dove: "#apri-camera", titolo: "La foto", testo: "Hai solo il foglio di carta? Fotografalo: leggo io i numeri." }
    ],
    documento: () => [
      { dove: "#r-netto", titolo: "Il netto", testo: "Questa è la cifra che ti arriva davvero sul conto." },
      { dove: "#leggi", titolo: "Te lo leggo io", testo: "Tocca qui e ti leggo la spiegazione ad alta voce." },
      { dove: "#r-segmenti", titolo: "Dettaglio, confronti, stime", testo: "Nelle schede trovi tutte le voci, cosa è cambiato rispetto ai mesi prima e le stime." },
      { dove: "#r-voci", titolo: "Le voci", testo: "Tocca una voce per capire cos'è. Se ho letto male un importo, puoi correggerlo tu o aggiungere una voce che manca." },
      { dove: "#vai-cartellino", titolo: "Non ti convince?", testo: "Confronta la busta con il cartellino delle ore: ti dico se manca qualcosa e quanto vale in euro.", umore: "pensa" }
    ],
    cartellino: () => [
      { titolo: "Non ti convince la busta?", testo: "Inserisci il cartellino o le timbrature con una foto, un PDF o a mano. Io calcolo ore, ferie, permessi e malattia e li confronto con la busta paga, voce per voce, in euro.", umore: "pensa" },
      { dove: "#dia-entra", titolo: "Le timbrature", testo: "Tocca qui quando entri e quando esci dal lavoro: segno io l'orario." },
      { dove: '#pagina-corpo label[for="file-cartellino"]', titolo: "Importa il cartellino", testo: "Hai il cartellino in PDF o su carta? Importalo con una foto: riempio io i giorni." },
      { dove: "#pagina-corpo .giornata", titolo: "Ogni giorno", testo: "Tocca un giorno per segnare ferie, permesso, malattia, infortunio, festività o riposo." },
      { titolo: "I calcoli del mese", testo: "In fondo trovi le ore lavorate, gli straordinari, le ferie e i permessi. Se hai salvato la busta paga dello stesso mese, li confronto voce per voce, in euro." }
    ],
    documenti: () => [
      { titolo: "I tuoi documenti", testo: "Qui trovi i documenti salvati. Salvo solo i dati, non i PDF, e li chiudo a chiave con il tuo PIN. Se ho letto male un importo, puoi correggerlo." },
      { dove: "#sblocca", titolo: "Apri i documenti", testo: "I documenti sono chiusi a chiave: inserisci il PIN per vederli." },
      { dove: "#doc-cerca", titolo: "Cerca", testo: "Scrivi un mese, un anno o il nome di una voce per trovare subito un documento." },
      { dove: "#nav-aggiungi", titolo: "Aggiungi", testo: "Con questo pulsante aggiungi altre buste o cedolini." }
    ],
    "sezione-novita": () => [
      { titolo: "Novità e regole", testo: "Qui trovi le novità dell'anno: aumenti, tasse, date di pagamento della pensione." },
      { dove: "#vai-regole", titolo: "Le regole dell'anno", testo: "Qui trovi tasse, aumenti, minimi e date di pagamento, spiegati in modo semplice." }
    ],
    impostazioni3: () => [
      { titolo: "Tanti strumenti", testo: "In Altro trovi gli strumenti, le impostazioni e il backup. La prima volta che tocchi una voce, ti spiego a cosa serve." }
    ],
    regole: () => [{ titolo: "Le regole", testo: "Sono le regole di quest'anno. Si aggiornano da internet quando serve, ma non viene mai inviato nulla di tuo." }],
    camera: () => [{ dove: "#scatta", titolo: "Fotografa il foglio", testo: "Appoggia il foglio su un tavolo con buona luce, tieni il telefono dritto e tocca Scatta. La foto non viene salvata." }],
    pacchetto: () => [
      { titolo: "Ho trovato più documenti", testo: "Nel file c'erano più buste o cedolini. Controlla l'elenco: poi li salvi tutti insieme." },
      { dove: "#pacchetto-salva", titolo: "Salva tutto", testo: "Tocca qui per salvarli tutti nell'archivio protetto." }
    ],
    domande: () => [
      { dove: "#dom-testo", titolo: "Scrivi o parla", testo: "Scrivi qui la tua domanda, oppure tocca il microfono e parla." },
      { dove: "#dom-esempi", titolo: "Esempi", testo: "Non sai cosa chiedere? Tocca uno di questi esempi." }
    ],
    stranieri: () => [{ titolo: "Lavori in Italia da un altro paese?", testo: "Qui trovi le parole della busta tradotte, colf e badanti, permesso di soggiorno, contributi e aiuto gratuito." }],
    parole: () => [{ titolo: "Le parole della busta paga", testo: "Ogni parola è in italiano e nella tua lingua. Tocca l'altoparlante per sentire come si pronuncia." }],
    chiedi: () => [{ dove: "#ch-motivo", titolo: "Chiedi spiegazioni", testo: "Scegli cosa non ti torna: preparo io un messaggio in italiano da mandare al datore di lavoro o al consulente." }],
    domestico: () => [{ titolo: "Colf, badanti e baby-sitter", testo: "Inserisci livello, ore e paga: ti dico se rispetta il minimo del contratto nazionale." }],
    permesso: () => [{ titolo: "Reddito per il permesso", testo: "Inserisci il reddito e le persone della famiglia: ti dico se basta per il permesso di soggiorno o per il ricongiungimento." }],
    familiari: () => [{ titolo: "Figli e familiari", testo: "Qui trovi l'assegno unico e gli aiuti per la famiglia, e cosa serve per chiederli." }],
    ritorno: () => [{ titolo: "Se torni nel tuo paese", testo: "Cosa succede ai contributi e alla pensione se lasci l'Italia, e a chi chiedere." }],
    aiuto: () => [{ titolo: "Dove chiedere aiuto gratis", testo: "Patronati, sindacati e numeri utili dove ti aiutano gratis." }],
    simulatore: () => [{ titolo: "Cosa succede se…", testo: "Prova a cambiare stipendio, straordinari o part-time: ti mostro quanto cambia il netto." }],
    cu: () => [{ titolo: "Certificazione Unica", testo: "Confronto la CU con le buste paga salvate dello stesso anno e ti dico se i totali tornano." }],
    truffa: () => [{ dove: "#scudo-testo", titolo: "È una truffa?", testo: "Incolla qui il messaggio sospetto: ti dico se ha i segnali tipici delle truffe." }],
    qr: () => [{ titolo: "Documento di un familiare", testo: "Inquadra il QR che ti mostra un familiare: vedi il suo documento cifrato, senza passare da internet." }],
    persone: () => [{ titolo: "Persone e profili", testo: "Puoi tenere i documenti di più persone, per esempio di un genitore. Ognuna ha il suo archivio separato." }],
    correggi: () => [{ titolo: "Correggi la voce", testo: "Scrivi l'importo giusto come lo vedi sul foglio: ricalcolo io il resto." }],
    scatti: () => [{ titolo: "Scatti di anzianità", testo: "Ogni due, tre o quattro anni nella stessa azienda la paga aumenta un po'. Dimmi quando è arrivato l'ultimo scatto: ti dico quando arriva il prossimo e te lo ricordo." }],
    "importa-cartellino": () => [{ titolo: "Importa il cartellino", testo: "Controlla gli orari che ho letto e il mese giusto, poi salva." }]
  };
  // Pagina aperta → visita guidata. Le pagine generiche si riconoscono dal titolo (ancora in italiano)
  const GUIDA_SCHERMATA = { documenti: "documenti", "sezione-novita": "sezione-novita", impostazioni: "impostazioni3",
    regole: "regole", camera: "camera", pacchetto: "pacchetto", risultato: "documento" };
  const GUIDA_TITOLO = { "Cartellino e timbrature": "cartellino", "Fai una domanda": "domande", "Lavori in Italia da un altro paese?": "stranieri",
    "Le parole della busta paga": "parole", "Chiedi spiegazioni": "chiedi", "Colf, badanti e baby-sitter": "domestico",
    "Reddito per il permesso": "permesso", "Figli e familiari": "familiari", "Se torni nel tuo paese": "ritorno",
    "Dove chiedere aiuto gratis": "aiuto", "Cosa succede se…": "simulatore", "Certificazione Unica": "cu", "È una truffa?": "truffa",
    "Documento di un familiare": "qr", "Persone": "persone", "Correggi la voce": "correggi", "Aggiungi una voce": "correggi",
    "Importa il cartellino": "importa-cartellino", "Scatti di anzianità": "scatti" };
  function guidaSchermata(id) {
    if (!window.Nuvi) return;
    if (id === "home") { guidaPrimaVolta(GUIDA_INIZIO, () => schermata === "home"); return; }
    if (id !== "pagina") { if (GUIDA_SCHERMATA[id]) guidaPrimaVolta(GUIDA_SCHERMATA[id], () => schermata === id); return; }
    const titolo = $("pagina-titolo").textContent.replace(/^[^\p{L}]+/u, "").replace(/ \(.*$/, "").trim();
    const nome = GUIDA_TITOLO[titolo];
    if (nome) guidaPrimaVolta(nome, () => schermata === "pagina" && $("pagina-titolo").dataset.guida === nome);
    $("pagina-titolo").dataset.guida = nome || "";
  }
  function apriGuida(nome) { if (window.Nuvi) Nuvi.avvia(nome, GUIDE[nome]()); }
  // La prima volta che si apre una funzione: Nuvi la spiega (poco dopo, se si è ancora lì)
  function guidaPrimaVolta(nome, ancoraLi) {
    if (!window.Nuvi || !GUIDE[nome] || Nuvi.vista(nome) || Nuvi.attivo()) return;
    setTimeout(() => {
      if ((!ancoraLi || ancoraLi()) && !Nuvi.attivo() && !(schermata === "attesa" || schermata === "pin")) Nuvi.primaVolta(nome, GUIDE[nome]());
    }, 700);
  }

  // Voci che fanno subito qualcosa (interruttori, scelte, file): la prima volta che si toccano
  // Nuvi spiega a cosa servono; con «Ho capito» l'azione parte. Col tasto Indietro no.
  const AL_PRIMO_TOCCO = [
    ["#imp-facile", "facile", "Modalità facile", "Scritte più grandi, meno pulsanti e lettura automatica dei documenti. Per chi vuole solo l'essenziale."],
    ["#campanella-app", "campanella", "I promemoria", "La campanella ti avvisa delle cose da fare: una busta che manca, la tredicesima in arrivo, le scadenze."],
    ["#occhio-app", "occhio", "Importi nascosti", "Tocca l'occhio per vedere o nascondere le cifre. Le copro per la tua privacy."],
    ["#chip-profilo", "profilo", "Persone e profili", "Puoi tenere i documenti di più persone, per esempio di un genitore. Ognuna ha il suo archivio separato."],
    ["#imp-cu", "cu", "Certificazione Unica", "Apri il PDF della CU: la confronto con le buste paga salvate dello stesso anno e ti dico se i totali tornano."],
    ["#imp-leggi-qr", "qr", "Documento di un familiare", "Inquadra il QR che ti mostra un familiare: vedi il suo documento cifrato, senza passare da internet."],
    ["#imp-excel", "excel", "Esporta per Excel", "Crea un file con tutti i tuoi documenti, da aprire con Excel o da dare al commercialista."],
    ["#imp-tipo", "tipo", "Cosa vuoi controllare", "Qui cambi la scelta tra busta paga, pensione o entrambe: così vedi solo i servizi che ti servono."],
    ["#imp-tema", "tema", "Tema", "Scegli i colori dell'app: chiari, scuri o come il telefono."],
    ["#imp-caratteri", "caratteri", "Caratteri più grandi", "Se leggi a fatica, ingrandisci le scritte."],
    ["#imp-lingua", "lingua", "Lingua", "Qui cambi la lingua dell'app. Le buste paga restano in italiano, ma te le spiego nella tua lingua."],
    ["#imp-contrasto", "contrasto", "Alto contrasto", "Colori più decisi, per leggere meglio anche con poca vista o sotto il sole."],
    ["#imp-privacy", "privacy", "La tua privacy", "Qui vedi dove stanno i tuoi dati e quando l'app usa internet. Puoi anche dirle di non usarlo mai."],
    ["#imp-nascondi", "nascondi", "Importi nascosti", "Scegli se coprire le cifre nella pagina iniziale, così chi ti sta vicino non le vede."],
    ["#imp-impronta", "impronta", "Impronta digitale", "Apri l'archivio con il dito, senza scrivere il PIN."],
    ["#imp-backup", "backup", "Il backup", "Se cambi telefono, crea un backup protetto da una password: così non perdi i tuoi documenti."],
    ["#imp-ripristina", "ripristina", "Ripristina", "Sul telefono nuovo apri qui il file di backup e scrivi la password: ritrovi tutti i documenti."],
    ["#imp-pagamento", "pagamento", "Quando arriva la pensione", "Dimmi se la prendi in banca o alla Posta: la data di pagamento cambia e ti avviso il giorno giusto."],
    ["#imp-giorno-paga", "giorno-paga", "Quando arriva lo stipendio", "Scegli il giorno del mese in cui ti pagano: così ti ricordo di controllare la busta."],
    ["#cancella", "cancella", "Cancella", "Cancella tutti i documenti di questa persona. Attenzione: poi non si possono più recuperare."]
  ];
  for (const [sel, nome, titolo, testo] of AL_PRIMO_TOCCO) {
    const el = document.querySelector(sel);
    if (!el) continue;
    const scelta = el.tagName === "SELECT";
    const intercetta = e => {
      if (!window.Nuvi || Nuvi.vista(nome) || Nuvi.attivo()) return;
      const tocco = scelta ? el : (e.target.closest("button, label") || el);
      if (!el.contains(tocco)) return;
      if (el.classList.contains("chip-gruppo") && tocco === el) return;   // tocco tra i pulsanti
      e.preventDefault(); e.stopImmediatePropagation();
      Nuvi.avvia(nome, [{ dove: sel, titolo, testo, umore: nome === "cancella" ? "pensa" : "", bottone: "Ho capito" }], {
        fine: motivo => {
          if (motivo === "indietro" || motivo === "sostituita") return;
          if (scelta) { el.focus(); try { if (el.showPicker) el.showPicker(); } catch (x) { } }
          else tocco.click();
        }
      });
    };
    if (scelta) { el.addEventListener("pointerdown", intercetta, true); el.addEventListener("mousedown", intercetta, true); }
    el.addEventListener("click", intercetta, true);
  }
  if (window.Nuvi) {
    Nuvi.parla = t => leggi(t);
    Nuvi.ferma = () => fermaLettura();
    const t = document.querySelector("#imp-guida .nuvi-tondo"); if (t) t.innerHTML = Nuvi.disegno();
  }

  // =====================================================================
  // Avvio
  // =====================================================================
  if (Arch.esiste()) chiediPin("apri", mostraHome, mostraHome);
  else mostraHome();
  setTimeout(() => controllaAggiornamenti(false), 1500);
})();
