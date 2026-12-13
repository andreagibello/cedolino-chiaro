import asyncio, base64, subprocess
from playwright.async_api import async_playwright
async def pin(pg, cifre):
    for c in cifre: await pg.click(f"#tastierino button:text-is('{c}')")
    await pg.click("#tastierino button.ok")
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":390,"height":844},device_scale_factor=2, accept_downloads=True, permissions=["clipboard-read","clipboard-write"])
        pg=await ctx.new_page(); log=[]
        pg.on("pageerror",lambda e:log.append("ERR "+str(e))); pg.on("dialog",lambda d:(log.append("DIALOG "+d.message[:80]),asyncio.ensure_future(d.accept())))
        await pg.goto("http://127.0.0.1:8765/index.html")
        await pg.set_input_files("#file","/tmp/buste-2025.pdf"); await pg.wait_for_selector("#pacchetto:not(.nascosto)", timeout=60000)
        print((await pg.inner_text("#pacchetto-corpo"))[:700].replace("\n"," | "))
        await pg.screenshot(path="/tmp/pacco.png", full_page=True)
        await pg.click("#pacchetto-salva"); await pin(pg,"1234"); await pin(pg,"1234")
        await pg.wait_for_selector("#risultato:not(.nascosto)"); print("dopo salva:", await pg.inner_text("#r-mese"), "|", await pg.inner_text("#r-diff"))
        await pg.click("#indietro")
        print("archivio:", (await pg.inner_text("#archivio")).replace("\n"," | ")[:600])
        # scelta multipla e condivisione PDF
        await pg.click("#condividi-scegli")
        voci = pg.locator("#archivio .archivio-voce")
        for i in (0,1,2): await voci.nth(i).click()
        print("bottone:", await pg.inner_text("#condividi-scelti"))
        await pg.click("#condividi-scelti")
        async with pg.expect_download() as dl: await pg.click("#cond-pdf")
        d = await dl.value; await d.save_as("/tmp/condiviso.pdf"); print("PDF scaricato:", d.suggested_filename)
        # testo
        await pg.click("#condividi-scelti"); await pg.click("#cond-testo")
        print("TESTO:\n" + (await pg.evaluate("navigator.clipboard.readText()"))[:900])
        # risalvo un mese singolo già presente → avviso di aggiornamento
        await pg.click("#scelta-annulla")
        await pg.set_input_files("#file","/tmp/busta-nov2025.pdf"); await pg.wait_for_selector("#risultato:not(.nascosto)")
        await pg.wait_for_timeout(600); print("toast:", await pg.inner_text("#toast"), "| togli visibile:", await pg.is_visible("#r-togli"))
        print("LOG", log)
        await b.close()
asyncio.run(main())
