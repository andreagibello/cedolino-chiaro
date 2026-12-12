// =====================================================================
// Nuvi, la nuvoletta che fa da guida.
// Visite guidate a passi: evidenzia un elemento e lo spiega in un fumetto.
// I testi passano dal traduttore (lingua.js) come il resto della pagina.
// =====================================================================
(function () {
  "use strict";

  // La mascotte: una nuvoletta disegnata qui (nessuna immagine esterna)
  function disegno(umore) {
    const occhi = umore === "occhiolino"
      ? `<ellipse cx="42" cy="50" rx="5" ry="6.5" fill="#24324a"/><circle cx="43.8" cy="47.6" r="1.8" fill="#fff"/>
         <path d="M70 51 q6 -6 12 0" stroke="#24324a" stroke-width="3.2" fill="none" stroke-linecap="round"/>`
      : `<g class="nuvi-occhi"><ellipse cx="42" cy="50" rx="5" ry="6.5" fill="#24324a"/><ellipse cx="76" cy="50" rx="5" ry="6.5" fill="#24324a"/>
         <circle cx="43.8" cy="47.6" r="1.8" fill="#fff"/><circle cx="77.8" cy="47.6" r="1.8" fill="#fff"/></g>`;
    const bocca = umore === "pensa"
      ? `<path d="M52 66 q7 3 14 0" stroke="#24324a" stroke-width="3" fill="none" stroke-linecap="round"/>`
      : `<path d="M49 62 q10 11 20 0" stroke="#24324a" stroke-width="3.2" fill="#ff8f8f" stroke-linecap="round" stroke-linejoin="round"/>`;
    return `<svg viewBox="0 0 120 96" class="nuvi-svg" aria-hidden="true">
      <ellipse cx="60" cy="90" rx="34" ry="4" fill="rgba(0,0,0,.12)" class="nuvi-ombra"/>
      <g class="nuvi-corpo">
        <path d="M24 78 C8 78 4 58 18 52 C14 34 34 24 46 32 C52 16 78 14 86 30 C102 26 114 42 106 54 C118 62 110 80 96 78 Z"
          fill="#ffffff" stroke="#9cc3ea" stroke-width="3" stroke-linejoin="round"/>
        <path d="M30 72 C24 70 22 64 26 60" stroke="#e3effa" stroke-width="4" fill="none" stroke-linecap="round"/>
        ${occhi}
        <ellipse cx="33" cy="61" rx="6" ry="3.6" fill="#ffc2cf"/><ellipse cx="86" cy="61" rx="6" ry="3.6" fill="#ffc2cf"/>
        ${bocca}
      </g></svg>`;
  }

  let corrente = null;   // { passi, i, nome, finito }
  let parlando = false;

  function visibile(el) {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      if (e.classList && e.classList.contains("nascosto")) return false;
      if (getComputedStyle(e).display === "none") return false;
    }
    return true;
  }
  function bersaglio(p) {
    if (!p.dove) return null;
    const el = typeof p.dove === "function" ? p.dove() : document.querySelector(p.dove);
    return visibile(el) ? el : null;
  }
  // Passi da mostrare: quelli senza bersaglio e quelli il cui bersaglio è visibile
  function utili(passi) {
    return passi.filter(p => !p.dove || bersaglio(p) || p.ancheSenza);
  }

  function crea() {
    let v = document.getElementById("nuvi-velo");
    if (v) return v;
    v = document.createElement("div");
    v.id = "nuvi-velo";
    v.className = "nuvi-velo nascosto";
    v.innerHTML = `<div class="nuvi-buco" id="nuvi-buco"></div>
      <div class="nuvi-fumetto" id="nuvi-fumetto" role="dialog" aria-modal="true" aria-labelledby="nuvi-titolo" aria-describedby="nuvi-testo">
        <button class="nuvi-chiudi" id="nuvi-salta" aria-label="Chiudi la guida">✕</button>
        <div class="nuvi-testa"><div class="nuvi-mascotte" id="nuvi-mascotte"></div><div class="nuvi-titolo" id="nuvi-titolo"></div></div>
        <div class="nuvi-testo" id="nuvi-testo" aria-live="polite"></div>
        <div class="nuvi-piede">
          <button class="nuvi-voce" id="nuvi-voce" aria-label="Leggimelo ad alta voce">🔊</button>
          <div class="nuvi-puntini" id="nuvi-puntini" aria-hidden="true"></div>
          <button class="nuvi-btn leggero" id="nuvi-prima">Indietro</button>
          <button class="nuvi-btn primario" id="nuvi-dopo">Avanti</button>
        </div>
      </div>`;
    document.body.appendChild(v);
    document.getElementById("nuvi-salta").onclick = () => chiudi("salta");
    document.getElementById("nuvi-prima").onclick = () => vai(-1);
    document.getElementById("nuvi-dopo").onclick = () => vai(+1);
    document.getElementById("nuvi-voce").onclick = () => {
      if (parlando) { ferma(); return; }
      const p = corrente && corrente.passi[corrente.i];
      if (p && Nuvi.parla) { Nuvi.parla((p.titolo ? p.titolo + ". " : "") + p.testo); parlando = true; }
    };
    window.addEventListener("resize", () => { if (corrente) posiziona(); });
    // se la pagina o un foglio scorre o si muove (animazioni), il fumetto segue l'elemento
    let inAttesa = false;
    document.addEventListener("scroll", () => {
      if (!corrente || inAttesa) return;
      inAttesa = true; requestAnimationFrame(() => { inAttesa = false; if (corrente) posiziona(); });
    }, true);
    return v;
  }
  function ferma() { parlando = false; if (Nuvi.ferma) try { Nuvi.ferma(); } catch (e) { } }

  function posiziona() {
    const p = corrente.passi[corrente.i];
    const buco = document.getElementById("nuvi-buco"), f = document.getElementById("nuvi-fumetto");
    const el = bersaglio(p);
    const H = window.innerHeight, W = window.innerWidth;
    f.classList.remove("sotto", "sopra", "centro", "basso", "compatto");
    if (!el) {
      buco.classList.add("nascosto"); document.getElementById("nuvi-velo").classList.add("vuoto-velo");
      document.getElementById("nuvi-velo").classList.add("scuro");
      f.classList.add("centro");
      f.style.top = Math.max(16, (H - f.offsetHeight) / 2) + "px";
      return;
    }
    const m = 6, SU = 72, SPAZIO = 18;   // SU: sotto la testata dell'app
    buco.classList.remove("nascosto"); document.getElementById("nuvi-velo").classList.remove("vuoto-velo");
    f.classList.remove("compatto");
    let alto = f.offsetHeight, serve = alto + SPAZIO + 10;
    let r = el.getBoundingClientRect();
    const sottoCi = () => r.bottom + serve < H - 4, sopraCi = () => r.top - serve > 2;
    // Il fumetto non deve mai coprire l'elemento spiegato: se non c'è posto, scorre la pagina
    if (!sottoCi() && !sopraCi()) {
      el.scrollIntoView({ block: "start" });   // scorre anche i fogli che si aprono dal basso
      r = el.getBoundingClientRect();
      if (r.top < SU) { window.scrollBy(0, r.top - SU); r = el.getBoundingClientRect(); }
    }
    // ancora niente posto (per esempio un foglio fisso): fumetto più piccolo
    if (!sottoCi() && !sopraCi()) {
      f.classList.add("compatto");
      alto = f.offsetHeight; serve = alto + SPAZIO + 10;
    }
    let alto0 = r.top, basso0 = r.bottom;
    if (sottoCi() && (r.top + r.height / 2 < H / 2 || !sopraCi())) {
      f.classList.add("sotto"); f.style.top = (r.bottom + SPAZIO) + "px";
    } else if (sopraCi()) {
      f.classList.add("sopra"); f.style.top = (r.top - SPAZIO - alto) + "px";
    } else {
      // elemento più alto dello schermo: si evidenzia solo la parte visibile sopra il fumetto
      const top = H - alto - 8;
      f.classList.add("sotto"); f.style.top = top + "px";
      basso0 = Math.max(alto0 + 40, top - SPAZIO - m);
    }
    alto0 = Math.max(alto0, 4);
    buco.style.left = (r.left - m) + "px"; buco.style.top = (alto0 - m) + "px";
    buco.style.width = (r.width + 2 * m) + "px"; buco.style.height = (basso0 - alto0 + 2 * m) + "px";
    const x = Math.min(Math.max(r.left + r.width / 2, 34), W - 34);
    f.style.setProperty("--freccia", (x - f.getBoundingClientRect().left) + "px");
  }

  function disegna() {
    const c = corrente, p = c.passi[c.i];
    ferma();
    document.getElementById("nuvi-mascotte").innerHTML = disegno(p.umore || (c.i === c.passi.length - 1 ? "occhiolino" : ""));
    document.getElementById("nuvi-titolo").textContent = p.titolo || "";
    document.getElementById("nuvi-titolo").classList.toggle("nascosto", !p.titolo);
    document.getElementById("nuvi-testo").textContent = p.testo;
    document.getElementById("nuvi-puntini").innerHTML = c.passi.length > 1 ? c.passi.map((_, k) => `<i class="${k === c.i ? "on" : ""}"></i>`).join("") : "";
    document.getElementById("nuvi-prima").classList.toggle("nascosto", c.i === 0);
    const ultimo = c.i === c.passi.length - 1;
    document.getElementById("nuvi-dopo").textContent = p.bottone || (ultimo ? "Ho capito" : "Avanti");
    document.getElementById("nuvi-voce").classList.toggle("nascosto", !Nuvi.parla);
    const el = bersaglio(p);
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.top < 70 || r.bottom > window.innerHeight - 90) el.scrollIntoView({ block: "center" });
    }
    // aspetta traduzione e scorrimento prima di misurare
    requestAnimationFrame(() => requestAnimationFrame(posiziona));
    setTimeout(() => { if (corrente) posiziona(); }, 120);
    setTimeout(() => { if (corrente) posiziona(); }, 450);
    document.getElementById("nuvi-dopo").focus({ preventScroll: true });
  }

  function vai(d) {
    if (!corrente) return;
    const n = corrente.i + d;
    if (n < 0) return;
    if (n >= corrente.passi.length) { chiudi("fatto"); return; }
    corrente.i = n;
    disegna();
  }

  function chiudi(motivo) {   // motivo: "fatto", "salta", "indietro", "sostituita"
    if (!corrente) return;
    ferma();
    const c = corrente; corrente = null;
    document.getElementById("nuvi-velo").classList.add("nascosto");
    document.documentElement.classList.remove("nuvi-attivo");
    if (c.fine) try { c.fine(motivo); } catch (e) { }
  }

  // Avvia una visita guidata. passi: [{ dove, titolo, testo, umore, bottone }]
  function avvia(nome, passi, opz) {
    opz = opz || {};
    if (corrente) chiudi("sostituita");
    const lista = utili(passi);
    if (!lista.length) return false;
    if (nome) segna(nome);
    crea().classList.remove("nascosto");
    document.documentElement.classList.add("nuvi-attivo");
    corrente = { nome, passi: lista, i: 0, fine: opz.fine };
    disegna();
    return true;
  }
  // Le visite già viste non ripartono da sole
  function vista(nome) { try { return localStorage.getItem("nuvi." + nome) === "si"; } catch (e) { return true; } }
  function segna(nome) { try { localStorage.setItem("nuvi." + nome, "si"); } catch (e) { } }
  function azzera() { try { Object.keys(localStorage).filter(k => k.indexOf("nuvi.") === 0).forEach(k => localStorage.removeItem(k)); } catch (e) { } }
  // La prima volta: avvia la visita solo se non è già stata vista
  function primaVolta(nome, passi, opz) {
    if (vista(nome) || corrente) return false;
    return avvia(nome, passi, opz);
  }

  const Nuvi = window.Nuvi = {
    avvia, primaVolta, chiudi: () => chiudi("indietro"), attivo: () => !!corrente, vista, azzera, disegno,
    parla: null, ferma: null,
    letturaFinita: () => { parlando = false; }
  };
})();
