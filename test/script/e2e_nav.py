import asyncio, time
from playwright.async_api import async_playwright
async def attendi(pg, sel, t=60):
    t0=time.time()
    while time.time()-t0<t:
        if await pg.is_visible(sel): return True
        await pg.wait_for_timeout(200)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":390,"height":844},device_scale_factor=2)
        pg=await ctx.new_page(); log=[]
        pg.on("pageerror",lambda e:log.append("ERR "+str(e))); pg.on("dialog",lambda d: asyncio.ensure_future(d.accept()))
        await pg.goto("http://127.0.0.1:8765/index.html")
        await pg.click("#scelta-tipo [data-t=lavoratore]")
        print("home: indietro in alto visibile?", await pg.is_visible("#su-indietro"), "| barra:", await pg.is_visible("#nav"))
        await pg.click("#nav-aggiungi"); await pg.click("#esempio"); await attendi(pg,"#risultato")
        print("documento: indietro in alto?", await pg.is_visible("#su-indietro"), "| titolo:", await pg.inner_text("#titolo-app"), "| barra:", await pg.is_visible("#nav"))
        await pg.mouse.wheel(0, 3000); await pg.wait_for_timeout(300)
        await pg.screenshot(path="/tmp/n1.png")
        box = await pg.locator("#nav").bounding_box(); print("barra in fondo allo schermo:", round(box["y"]+box["height"]), "/ 844")
        hdr = await pg.locator("header").bounding_box(); print("intestazione dopo lo scorrimento, y =", round(hdr["y"]))
        await pg.click("#su-indietro"); await pg.wait_for_timeout(200); print("dopo ← in alto:", "home" if await pg.is_visible("#home") else "?")
        # simulatore: titolo e ritorno
        await pg.click("#nav button[data-tab=impostazioni]"); await pg.click("#imp-simulatore"); await attendi(pg,"#pagina")
        print("simulatore titolo:", await pg.inner_text("#titolo-app"))
        r = await pg.evaluate("indietro()"); print("tasto Indietro del telefono →", r, "| ora:", "impostazioni" if await pg.is_visible("#impostazioni") else "?")
        # pannello aperto: il tasto Indietro lo chiude
        await pg.click("#nav-aggiungi"); await pg.evaluate("indietro()"); print("pannello chiuso col tasto Indietro:", not await pg.is_visible("#velo-aggiungi"))
        # barra cliccabile da un documento aperto
        await pg.click("#nav-aggiungi"); await pg.click("#esempio"); await attendi(pg,"#risultato")
        await pg.click("#nav button[data-tab=documenti]"); print("dalla barra dentro un documento → documenti:", await pg.is_visible("#documenti"))
        print("LOG", log)
        await b.close()
asyncio.run(main())
