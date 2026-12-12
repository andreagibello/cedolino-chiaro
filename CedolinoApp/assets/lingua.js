// Lingue dell'interfaccia: italiano (originale), inglese, francese, tedesco, spagnolo.
// I testi dell'app sono scritti in italiano; qui vengono tradotti al volo mentre compaiono a schermo,
// con dizionari inclusi nell'app (lingue/xx.js): niente internet. I documenti restano in italiano.
(function () {
  "use strict";
  const LINGUE = { it: "Italiano", en: "English", fr: "Français", de: "Deutsch", es: "Español", ro: "Română",
    sq: "Shqip", uk: "Українська", ar: "العربية", zh: "中文" };
  const VOCE = { it: "it-IT", en: "en-GB", fr: "fr-FR", de: "de-DE", es: "es-ES", ro: "ro-RO", sq: "sq-AL", uk: "uk-UA", ar: "ar", zh: "zh-CN" };
  let scelta = "auto";
  try { scelta = localStorage.getItem("pref.lingua") || "auto"; } catch (e) { }
  const sistema = ((navigator.languages && navigator.languages[0]) || navigator.language || "it").slice(0, 2).toLowerCase();
  const L = scelta === "auto" ? (LINGUE[sistema] ? sistema : "it") : (LINGUE[scelta] ? scelta : "it");
  window.LINGUE = LINGUE;
  window.LINGUA = L;
  window.LINGUA_SCELTA = scelta;
  window.LINGUA_VOCE = VOCE[L];
  document.documentElement.lang = L;
  if (L === "ar") document.documentElement.dir = "rtl";
  window.traduci = t => t;
  window.traduciFrasi = t => t;
  if (L === "it") return;

  const MESI = "gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre".split(" ");
  const MESI_L = {
    en: "January February March April May June July August September October November December",
    fr: "janvier février mars avril mai juin juillet août septembre octobre novembre décembre",
    de: "Januar Februar März April Mai Juni Juli August September Oktober November Dezember",
    es: "enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre",
    ro: "ianuarie februarie martie aprilie mai iunie iulie august septembrie octombrie noiembrie decembrie",
    sq: "janar shkurt mars prill maj qershor korrik gusht shtator tetor nëntor dhjetor",
    uk: "січень лютий березень квітень травень червень липень серпень вересень жовтень листопад грудень",
    ar: "يناير فبراير مارس أبريل مايو يونيو يوليو أغسطس سبتمبر أكتوبر نوفمبر ديسمبر",
    zh: "1月 2月 3月 4月 5月 6月 7月 8月 9月 10月 11月 12月"
  }[L].split(" ");
  const D = window["TRAD_" + L] || {};
  const RE_MESE = new RegExp("\\b(" + MESI.join("|") + ")\\b", "gi");
  const RE_NUM = /\d(?:[\d.,']*\d)?/g;
  const NUM = "(\\d(?:[\\d.,']*\\d)?)", MES = "(" + MESI.join("|") + ")";
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

  function mese(m) {
    const t = MESI_L[MESI.indexOf(m.toLowerCase())] || m;
    return m[0] === m[0].toUpperCase() && t[0].toUpperCase ? t[0].toUpperCase() + t.slice(1) : t;
  }
  // Modelli con parti variabili: "*" testo qualsiasi, "#" numero, "§" mese
  const MODELLI = [];
  for (const k in D) {
    if (k.indexOf("*") < 0) continue;
    let r = "", tipi = [];
    for (const pezzo of k.split(/([*#§])/)) {
      if (pezzo === "*") { r += "(.+?)"; tipi.push("*"); }
      else if (pezzo === "#") { r += NUM; tipi.push("#"); }
      else if (pezzo === "§") { r += MES; tipi.push("§"); }
      else r += esc(pezzo).replace(/ /g, "\\s*");
    }
    MODELLI.push({ re: new RegExp("^" + r + "$", "i"), tipi, out: D[k], lung: k.length });
  }
  MODELLI.sort((a, b) => b.lung - a.lung);

  function riempi(out, valori) {
    if (/\{\d\}/.test(out)) return out.replace(/\{(\d)\}/g, (_, n) => valori[n - 1] ?? "");
    let i = 0;
    return out.replace(/[*#§]/g, () => valori[i++] ?? "");
  }
  function cerca(k) {
    if (D[k] != null) return D[k];
    const alt = k[0] === k[0].toUpperCase() ? k[0].toLowerCase() + k.slice(1) : k[0].toUpperCase() + k.slice(1);
    const v = D[alt];
    if (v == null) return null;
    return k[0] === k[0].toUpperCase() ? v[0].toUpperCase() + v.slice(1) : v[0].toLowerCase() + v.slice(1);
  }
  function nucleo(t, profondo) {
    // 1) chiave esatta con numeri e mesi variabili
    const valori = [];
    const k = t.replace(/\d(?:[\d.,']*\d)?|\b(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\b/gi,
      m => { if (/^\d/.test(m)) { valori.push(m); return "#"; } valori.push(mese(m)); return "§"; });
    const v = cerca(k);
    if (v != null) return riempi(v, valori);
    // 2) modelli con parti variabili
    if (profondo < 2) for (const m of MODELLI) {
      const r = m.re.exec(t);
      if (!r) continue;
      const parti = m.tipi.map((tipo, i) => tipo === "§" ? mese(r[i + 1]) : tipo === "*" ? (tradTesto(r[i + 1], profondo + 1) ?? r[i + 1]) : r[i + 1]);
      return riempi(m.out, parti);
    }
    return null;
  }
  // Traduce un testo: conserva spazi, emoji e simboli all'inizio
  function tradTesto(t, profondo) {
    const m = /^([^0-9A-Za-zÀ-ÿ€«(¿"']*)([\s\S]*?)(\s*)$/.exec(t);
    const pre = m[1], corpo = m[2].replace(/\s+/g, " "), dopo = m[3];
    if (!/[A-Za-zÀ-ÿ]{2}/.test(corpo)) return null;
    let r = nucleo(corpo, profondo || 0);
    if (r == null && !profondo) {
      // frase per frase
      const frasi = corpo.split(/(?<=[.!?:;])\s+/);
      if (frasi.length > 1) {
        let fatto = false;
        r = frasi.map(f => { const x = nucleo(f, 1); if (x != null) { fatto = true; return x; } return f; }).join(" ");
        if (!fatto) r = null;
      }
    }
    if (r == null) { if (window.__mancanti) window.__mancanti.add(corpo); return null; }
    return pre + r + dopo;
  }
  window.traduci = t => (t == null ? t : (tradTesto(String(t)) ?? t));
  window.traduciFrasi = t => String(t).split(/\n/).map(r => tradTesto(r) ?? r).join("\n");

  const SALTA = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, INPUT: 1, svg: 1, use: 1 };
  const FATTI = new WeakMap();
  // Termini da tenere in italiano, con la traduzione sotto
  function bilingue(el) {
    if (el.__bil === el.textContent) return;
    const orig = (el.__orig != null && el.textContent.indexOf(el.__orig) === 0) ? el.__orig : el.textContent;
    const tr = tradTesto(orig);
    el.__orig = orig;
    el.textContent = orig;
    if (tr != null && tr.trim() !== orig.trim()) {
      const s = document.createElement("span"); s.className = "trad"; s.textContent = tr.trim(); el.appendChild(s);
    }
    el.__bil = el.textContent;
  }
  function testo(n) {
    const p = n.parentNode;
    if (!p || SALTA[p.nodeName] || (p.closest && p.closest(".no-trad,[contenteditable],.bilingue"))) return;
    const t = n.nodeValue;
    if (FATTI.get(n) === t) return;
    const r = tradTesto(t);
    if (r != null && r !== t) { n.nodeValue = r; FATTI.set(n, r); } else FATTI.set(n, t);
  }
  const ATTR = ["placeholder", "aria-label", "title", "alt"];
  function attributi(el) {
    for (const a of ATTR) {
      const v = el.getAttribute(a);
      if (!v || el["__tr_" + a] === v) continue;
      const r = tradTesto(v);
      el["__tr_" + a] = r ?? v;
      if (r != null) el.setAttribute(a, r);
    }
  }
  function giro(radice) {
    if (radice.nodeType === 3) { testo(radice); return; }
    if (radice.nodeType !== 1 || SALTA[radice.nodeName]) return;
    if (radice.closest && radice.closest(".no-trad")) return;
    attributi(radice);
    radice.querySelectorAll("[placeholder],[aria-label],[title],[alt]").forEach(attributi);
    if (radice.classList && radice.classList.contains("bilingue")) bilingue(radice);
    radice.querySelectorAll(".bilingue").forEach(bilingue);
    const w = document.createTreeWalker(radice, NodeFilter.SHOW_TEXT);
    const lista = []; let n;
    while ((n = w.nextNode())) lista.push(n);
    lista.forEach(testo);
  }
  window.traduciPagina = () => giro(document.body);
  function avvia() {
    giro(document.body);
    document.title = window.traduci(document.title);
    new MutationObserver(ms => { for (const m of ms) {
      if (m.type === "characterData") { const b = m.target.parentNode && m.target.parentNode.closest && m.target.parentNode.closest(".bilingue"); if (b) bilingue(b); else testo(m.target); }
      else if (m.type === "attributes") attributi(m.target);
      else m.addedNodes.forEach(giro);
    } }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTR });
  }
  if (document.body) avvia(); else document.addEventListener("DOMContentLoaded", avvia);

  const a = window.alert.bind(window), c = window.confirm.bind(window), p = window.prompt.bind(window);
  window.alert = m => a(window.traduciFrasi(m));
  window.confirm = m => c(window.traduciFrasi(m));
  window.prompt = (m, d) => p(window.traduciFrasi(m), d);
})();
