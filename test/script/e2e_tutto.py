import asyncio, time
from playwright.async_api import async_playwright
async def pin(pg, cifre):
    for c in cifre: await pg.click(f"#tastierino button:text-is('{c}')")
    await pg.click("#tastierino button.ok")
async def attendi(pg, sel, t=60):
    t0=time.time()
    while time.time()-t0<t:
        if await pg.is_visible(sel): return True
        await pg.wait_for_timeout(200)
    return False
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":390,"height":844},device_scale_factor=2, accept_downloads=True)
        pg=await ctx.new_page(); log=[]
        pg.on("pageerror",lambda e:log.append("ERR "+str(e))); pg.on("dialog",lambda d:(log.append("DIALOG "+d.message.replace("\n"," ")[:140]),asyncio.ensure_future(d.accept())))
        await pg.goto("http://127.0.0.1:8765/index.html")
        # --- 1) persona "Io": due buste coop 2026 e la busta di dic 2024
        await pg.set_input_files("#file","/tmp/coop-mar2026-ok.pdf"); await attendi(pg,"#risultato")
        print("minimi OK:", (await pg.inner_text("#r-dipendente")).split("Ti pagano il giusto?")[1][:160].replace("\n"," "))
        await pg.click("#p-crea"); await pin(pg,"1234"); await pin(pg,"1234"); await attendi(pg,"#risultato")
        await pg.click("#indietro"); await pg.set_input_files("#file","/tmp/coop-apr2026-sotto.pdf"); await attendi(pg,"#risultato")
        print("minimi SOTTO:", (await pg.inner_text("#r-dipendente")).split("Ti pagano il giusto?")[1][:120].replace("\n"," "))
        await pg.click("#indietro"); await pg.set_input_files("#file","/tmp/busta-dic2024-ct.pdf"); await attendi(pg,"#risultato")
        print("ferie da usare:", "Ferie da usare" in await pg.inner_text("#r-dipendente"))
        # simulatore dalla busta
        await pg.click("#vai-simulatore"); await attendi(pg,"#pagina")
        print("SIM base:", await pg.inner_text("#sim-base")); print("SIM:", (await pg.inner_text("#sim-risultato")).replace("\n"," "))
        await pg.click("#sim-tipo button:text-is('⏳ Part-time')"); print("SIM pt:", (await pg.inner_text("#sim-risultato"))[:140])
        await pg.click("#pagina-indietro"); await pg.click("#indietro")
        # --- 2) promemoria
        await pg.click("#vai-impostazioni"); await pg.click("#imp-pagamento button[data-v=poste]"); await pg.select_option("#imp-giorno-paga","27")
        await pg.click("#imp-caratteri button[data-v=grandi]"); await pg.click("#imp-contrasto")
        print("classi html:", await pg.evaluate("document.documentElement.className"))
        await pg.screenshot(path="/tmp/t_imp.png", full_page=True)
        await pg.click("#imp-indietro"); print("promemoria:", (await pg.inner_text("#promemoria")).replace("\n"," | ")[:500])
        await pg.screenshot(path="/tmp/t_home.png", full_page=True)
        # --- 3) CU
        await pg.click("#vai-impostazioni"); await pg.set_input_files("#file-cu","/tmp/cu-2025.pdf"); await attendi(pg,"#pagina")
        print("CU:", (await pg.inner_text("#pagina-corpo")).replace("\n"," | ")[:420])
        await pg.click("#pagina-indietro")
        # --- 4) Excel
        async with pg.expect_download() as dl: await pg.click("#imp-excel")
        d=await dl.value; await d.save_as("/tmp/t.csv"); print("CSV:", d.suggested_filename, open("/tmp/t.csv",encoding="utf-8-sig").read().count("\n"), "righe")
        # --- 5) backup
        async with pg.expect_download() as dl:
            await pg.click("#imp-backup"); await pg.fill("#pw-1","password-lunga"); await pg.fill("#pw-2","password-lunga"); await pg.click("#pw-ok")
        d=await dl.value; await d.save_as("/tmp/t.cedolino"); print("BACKUP:", d.suggested_filename, open("/tmp/t.cedolino","rb").read()[:5])
        # --- 6) persone: aggiungo Mamma e ripristino lì il backup
        await pg.click("#imp-persone"); await pg.fill("#nuova-nome","Mamma"); await pg.click("#nuova-ok"); await attendi(pg,"#home")
        print("chip:", await pg.inner_text("#chip-profilo"), "| archivio vuoto:", not await pg.is_visible("#blocco-archivio"))
        await pg.click("#vai-impostazioni"); await pg.set_input_files("#file-backup","/tmp/t.cedolino")
        await pg.fill("#pw-1","sbagliata"); await pg.click("#pw-ok"); await pg.wait_for_timeout(1500)
        print("errore pw:", await pg.inner_text("#pw-errore"))
        await pg.fill("#pw-1","password-lunga"); await pg.click("#pw-ok"); await attendi(pg,"#pin")
        await pin(pg,"5555"); await pin(pg,"5555"); await pg.wait_for_timeout(800)
        print("Mamma dopo ripristino:", (await pg.inner_text("#archivio")).replace("\n"," | "))
        # --- 7) cambio persona → PIN di Io
        await pg.click("#chip-profilo"); await pg.click("[data-usa=io]"); await attendi(pg,"#pin")
        print("pin per:", await pg.inner_text("#pin-chi")); await pin(pg,"1234"); await attendi(pg,"#home")
        print("Io:", (await pg.inner_text("#archivio")).replace("\n"," | ")[:200])
        # --- 8) assistente AI
        await pg.locator("#archivio .archivio-voce").first.click(); await attendi(pg,"#risultato")
        await pg.click("#r-ai"); await pg.fill("#ai-domanda","perché ho preso meno?")
        print("AI anteprima:", (await pg.inner_text("#ai-anteprima"))[:300].replace("\n"," / "))
        print("bottone disattivo prima del consenso:", await pg.is_disabled("#ai-apri"))
        await pg.check("#ai-consenso")
        async with ctx.expect_page() as nuova: await pg.click("#ai-apri")
        np_=await nuova.value; print("AI apre:", np_.url[:60])
        print("LOG", log)
        await b.close()
asyncio.run(main())
