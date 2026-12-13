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
      ["🕒", "Ore lavorate e ore pagate", "Segna le ore e controlla la busta", "str-ore"],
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
      <div class="lista">${PAROLE.map(([p, s], i) => `<div class="riga"><button class="tondo-btn" data-p="${i}" aria-label="Pronuncia">🔊</button>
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
    const voci = c ? c.voci.filter(v => v.importo && !/^Totale|^Netto/.test(v.cat || "")).map(v => [v.nome || v.descrizione || v.cat, Motore.euro(v.importo)]) : [];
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

