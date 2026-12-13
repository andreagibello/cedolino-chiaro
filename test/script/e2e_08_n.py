import asyncio, time
from playwright.async_api import async_playwright
async def pin(pg, cifre):
    for c in cifre: await pg.click(f"#tastierino button:text-is('{c}')")
    await pg.click("#tastierino button.ok")
async def vis(pg, sel, t=30):
    t0=time.time()
    while time.time()-t0<t:
        if await pg.is_visible(sel): return True
        await pg.wait_for_timeout(200)
    return False
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":390,"height":844},device_scale_factor=2); await ctx.add_init_script("for(const k of [\"inizio\",\"inizio2\",\"inizio3\",\"documento\",\"cartellino\",\"aggiungi\",\"impostazioni3\"])localStorage.setItem(\"nuvi.\"+k,\"si\")")
        pg=await ctx.new_page(); log=[]
        pg.on("pageerror",lambda e:log.append("ERR "+str(e))); pg.on("console",lambda m: m.type=="error" and log.append("CONSOLE "+m.text[:150]))
        pg.on("dialog",lambda d:(log.append("DIALOG "+d.message[:80]),asyncio.ensure_future(d.accept())))
        await pg.goto("http://127.0.0.1:8766/index.html")
        await pg.click("#scelta-tipo [data-t=lavoratore]")
        await pg.set_input_files("#file","/tmp/buste-2025.pdf"); await vis(pg,"#pacchetto",60)
        await pg.click("#pacchetto-salva"); await pin(pg,"1234"); await pin(pg,"1234"); await pg.wait_for_timeout(800)
        # busta di dicembre 2025 dall'archivio
        await pg.set_input_files("#file","/tmp/busta-nov2025.pdf"); await vis(pg,"#risultato")
        print("=== ANALISI nov 2025 ===\n", (await pg.inner_text("#velo-avvisi")) + " ## " + (await pg.inner_text("#r-stime")))
        pass
        # QR
        await pg.evaluate("document.getElementById('r-qr').click()"); await vis(pg,"#velo-qr")
        codice=(await pg.inner_text("#qr-codice")).replace(" ","")
        src=await pg.get_attribute("#qr-immagine img","src"); print("QR codice", codice, "img bytes", len(src))
        await pg.screenshot(path="/tmp/a2.png")
        # decodifica del QR con jsQR dalla stessa immagine, poi apertura con codice
        dati = await pg.evaluate("""async s => { const i=new Image(); i.src=s; await i.decode(); const c=document.createElement('canvas'); c.width=i.width;c.height=i.height; const x=c.getContext('2d'); x.drawImage(i,0,0); const d=x.getImageData(0,0,c.width,c.height); const r=jsQR(d.data,d.width,d.height); return r && r.data; }""", src)
        print("jsQR letto:", (dati or "")[:20], len(dati or ""))
        await pg.click("#qr-chiudi")
        import base64; open("/tmp/qr.png","wb").write(base64.b64decode(src.split(",")[1])); open("/tmp/qr.code","w").write(codice)
        # Altro: scudo
        await pg.click("#nav button[data-tab=impostazioni]"); await pg.click("#imp-scudo"); await vis(pg,"#pagina")
        await pg.fill("#scudo-testo","INPS: il tuo pagamento è sospeso. Aggiorna i tuoi dati entro 24 ore su https://inps-rimborsi.top/accedi"); await pg.click("#scudo-ok")
        print("SCUDO:", (await pg.inner_text("#scudo-esito"))[:300].replace("\n"," | "))
        await pg.screenshot(path="/tmp/a3.png")
        await pg.evaluate("riceviTesto('Ciao, ci vediamo domani alle 10 al bar.')"); await pg.wait_for_timeout(300)
        print("SCUDO condiviso:", (await pg.inner_text("#scudo-esito"))[:120].replace("\n"," | "))
        # Diario
        await pg.click("#nav button[data-tab=impostazioni]"); await pg.click("#imp-diario"); await vis(pg,"#pagina")
        for _ in range(13): await pg.click("#dia-prima")   # novembre 2025
        await pg.click("#dia-tutti")
        print("mese diario:", await pg.inner_text(".mese-barra b"))
        for g in ("03","04"):
            await pg.fill(f"[data-k='2025-11-{g}'] input[data-c=e]","08:00"); await pg.dispatch_event(f"[data-k='2025-11-{g}'] input[data-c=e]","change")
            await pg.fill(f"[data-k='2025-11-{g}'] input[data-c=u]","19:00"); await pg.dispatch_event(f"[data-k='2025-11-{g}'] input[data-c=u]","change")
        print("DIARIO:", (await pg.inner_text("#pagina-corpo"))[:400].replace("\n"," | "))
        await pg.screenshot(path="/tmp/a4.png")
        # Domande
        await pg.click("#nav button[data-tab=home]"); await pg.click("#vai-domande"); await vis(pg,"#pagina")
        for q in ["Quanto prendo questo mese?","Perché è cambiato?","Quante ferie ho?","Quanto sarà la tredicesima?","C'è qualcosa di strano?","quanto avrò di pensione?","quante tasse pago","quando arriva lo stipendio"]:
            await pg.fill("#dom-testo", q); await pg.dispatch_event("#dom-testo","input"); await pg.click("#dom-invia"); print("D:", q, "→", (await pg.locator(".bolla.app").last.inner_text())[:200])
        await pg.evaluate("risultatoVoce('quanto prendo')"); print("voce →", (await pg.locator(".bolla.app").last.inner_text())[:90])
        await pg.screenshot(path="/tmp/a5.png")
        # Promemoria in home
        await pg.click("#su-indietro"); print("PROMEMORIA:", (await pg.inner_text("#promemoria"))[:500].replace("\n"," | "))
        await pg.screenshot(path="/tmp/a6.png", full_page=True)
        await pg.set_input_files("#file","/tmp/coop-apr2026-sotto.pdf"); await vis(pg,"#risultato")
        t=await pg.inner_text("#r-dipendente"); i=t.find("Ti pagano"); print("RINNOVO:", t[i:i+700].replace("\n"," | "))
        print("LOG", log)
        await b.close()
asyncio.run(main())
