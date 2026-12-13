import asyncio, time
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":390,"height":844})
        pg=await ctx.new_page(); log=[]
        pg.on("pageerror",lambda e:log.append("ERR "+str(e))); pg.on("console",lambda m: m.type in("error","log") and log.append(m.text[:200]))
        pg.on("dialog",lambda d:(log.append("DIALOG "+d.message[:300]),asyncio.ensure_future(d.accept())))
        await pg.goto("http://127.0.0.1:8765/index.html")
        t0=time.time(); await pg.set_input_files("#file","/tmp/scan.pdf"); ultimo=""; await pg.wait_for_selector("#attesa:not(.nascosto)")
        while time.time()-t0<1500:
            if not await pg.is_visible("#attesa"): break
            t=await pg.inner_text("#attesa-testo")
            if t.split("…")[0]!=ultimo: ultimo=t.split("…")[0]; print(round(time.time()-t0), t, flush=True)
            await pg.wait_for_timeout(1000)
        print("fine in", round(time.time()-t0), "s")
        for s in ("#pacchetto","#risultato","#home"):
            if await pg.is_visible(s): print("schermata", s)
        if await pg.is_visible("#pacchetto"): print((await pg.inner_text("#pacchetto-corpo"))[:2500]); await pg.locator("#pacchetto-corpo [data-i]").first.click() if await pg.locator("#pacchetto-corpo [data-i]").count() else None
        if await pg.is_visible("#risultato"): print(await pg.inner_text("#r-mese"), await pg.inner_text("#r-netto"), (await pg.inner_text("#r-voci"))[:1500])
        await pg.screenshot(path="/tmp/scan_ris.png", full_page=True)
        print("LOG", log[:30]); await b.close()
asyncio.run(main())
