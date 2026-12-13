import asyncio, time
from playwright.async_api import async_playwright
async def pin(pg, cifre):
    for c in cifre: await pg.click(f"#tastierino button:text-is('{c}')")
    await pg.click("#tastierino button.ok")
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":390,"height":844},device_scale_factor=2)
        pg=await ctx.new_page(); log=[]; pg.on("pageerror",lambda e:log.append(str(e))); pg.on("dialog",lambda d:(log.append("DIALOG "+d.message[:100]),asyncio.ensure_future(d.accept())))
        await pg.goto("http://127.0.0.1:8765/index.html"); await pg.add_style_tag(content=".toast{display:none!important}")
        await pg.click("#scelta-tipo [data-t=entrambi]"); await pg.wait_for_timeout(300)
        await pg.screenshot(path="/tmp/c_home.png", full_page=False)
        print("righe carica:", [t for t in (await pg.inner_text("#servizi")).split("\n") if "Carica" in t])
        await pg.set_input_files("#file","/tmp/busta-nov2025.pdf"); await pg.wait_for_selector("#risultato:not(.nascosto)")
        await pg.click("#p-crea"); await pin(pg,"1234"); await pin(pg,"1234"); await pg.wait_for_timeout(500)
        await pg.click("#nav button[data-tab=impostazioni]"); await pg.click("#imp-diario"); await pg.wait_for_timeout(300)
        await pg.screenshot(path="/tmp/c_diario.png")
        for f in ["/tmp/cartellino.pdf","/tmp/cartellino-1.png"]:
            t0=time.time(); await pg.set_input_files("#file-cartellino", f)
            await pg.wait_for_selector("#ct-salva", timeout=180000)
            print(f, round(time.time()-t0), "s:", (await pg.inner_text("#pagina-corpo .banner")).replace("\n"," | "))
            righe=await pg.locator("[data-g]").count(); print("  giorni in anteprima:", righe)
            await pg.screenshot(path=f"/tmp/c_ante_{f[-3:]}.png")
            await pg.click("#ct-salva"); await pg.wait_for_timeout(500)
            print("  diario:", (await pg.inner_text("#pagina-corpo .lista")).replace("\n"," | ")[:200])
        await pg.screenshot(path="/tmp/c_diario2.png")
        print("LOG", log); await b.close()
asyncio.run(main())
