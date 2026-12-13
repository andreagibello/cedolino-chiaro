import asyncio, sys
from playwright.async_api import async_playwright
TEMA=sys.argv[1]
async def pin(pg, cifre):
    for c in cifre: await pg.click(f"#tastierino button:text-is('{c}')")
    await pg.click("#tastierino button.ok")
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":390,"height":844},device_scale_factor=2, color_scheme=TEMA, locale="it-IT")
        pg=await ctx.new_page(); log=[]; pg.on("pageerror",lambda e:log.append(str(e))); pg.on("dialog",lambda d:asyncio.ensure_future(d.accept()))
        await pg.goto("http://127.0.0.1:8765/index.html"); await pg.add_style_tag(content=".toast{display:none!important}")
        n=0
        async def f():
            nonlocal n; n+=1; await pg.screenshot(path=f"/tmp/m_{TEMA}_{n}.png")
        await f()
        await pg.click("#scelta-tipo [data-t=lavoratore]")
        await pg.click("#card-principale button.primario") if await pg.locator("#card-principale button.primario").count() else None
        await pg.wait_for_timeout(300); await pg.keyboard.press("Escape"); await pg.evaluate("indietro()")
        await pg.set_input_files("#file","/tmp/buste-2025.pdf"); await pg.wait_for_selector("#pacchetto:not(.nascosto)",timeout=60000)
        await pg.click("#pacchetto-salva"); await pin(pg,"1234"); await pin(pg,"1234"); await pg.wait_for_timeout(800)
        await pg.click("#nav button[data-tab=home]"); await pg.wait_for_timeout(300); await f()
        await pg.click("#modifica-preferiti"); await pg.wait_for_timeout(200); await f()
        await pg.click("#pagina-corpo [data-k=simula]"); await pg.click("#pagina-corpo [data-k=tfr]"); await pg.click("#pagina-corpo [data-k=simula]") 
        await pg.click("#pref-ok"); await pg.wait_for_timeout(200); print("preferiti:", (await pg.inner_text(".gruppo-servizi")).replace("\n"," | ")[:200])
        await pg.click("#nav button[data-tab=documenti]"); await pg.wait_for_timeout(200); await f()
        await pg.click("#menu-app"); await pg.wait_for_timeout(200); await f(); await pg.click("#menu-chiudi")
        await pg.click("#archivio .riga >> nth=0"); await pg.wait_for_timeout(300); await f()
        await pg.click("#menu-app"); await pg.wait_for_timeout(200); await f()
        await pg.click("[data-fai=r-qr]"); await pg.wait_for_timeout(400); print("QR aperto:", await pg.is_visible("#velo-qr")); await pg.click("#qr-chiudi")
        print(TEMA, log); await b.close()
asyncio.run(main())
