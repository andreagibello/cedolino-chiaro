import asyncio, sys
from playwright.async_api import async_playwright
TEMA=sys.argv[1]
async def pin(pg, cifre):
    for c in cifre: await pg.click(f"#tastierino button:text-is('{c}')")
    await pg.click("#tastierino button.ok")
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":390,"height":844},device_scale_factor=2, color_scheme=TEMA)
        pg=await ctx.new_page(); log=[]; pg.on("pageerror",lambda e:log.append(str(e))); pg.on("dialog",lambda d:asyncio.ensure_future(d.accept()))
        await pg.goto("http://127.0.0.1:8765/index.html"); await pg.add_style_tag(content=".toast{display:none!important}")
        await pg.click("#scelta-tipo [data-t=lavoratore]")
        await pg.set_input_files("#file","/tmp/buste-2025.pdf"); await pg.wait_for_selector("#pacchetto:not(.nascosto)",timeout=60000)
        await pg.click("#pacchetto-salva"); await pin(pg,"1234"); await pin(pg,"1234"); await pg.wait_for_timeout(800)
        await pg.set_input_files("#file","/tmp/busta-nov2025.pdf"); await pg.wait_for_selector("#risultato:not(.nascosto)"); await pg.wait_for_timeout(400)
        await pg.screenshot(path=f"/tmp/d_{TEMA}_1.png")
        await pg.evaluate("scrollTo(0,600)"); await pg.wait_for_timeout(200); await pg.screenshot(path=f"/tmp/d_{TEMA}_2.png")
        await pg.click("#tab-confronti"); await pg.wait_for_timeout(200); await pg.evaluate("document.getElementById('r-segmenti').scrollIntoView()"); await pg.screenshot(path=f"/tmp/d_{TEMA}_3.png")
        await pg.click("#tab-stime"); await pg.wait_for_timeout(200); await pg.locator("#r-stime [data-t]").first.click(); await pg.screenshot(path=f"/tmp/d_{TEMA}_4.png")
        await pg.evaluate("scrollTo(0,0)"); await pg.click("#r-avvisi-btn"); await pg.wait_for_timeout(300); await pg.screenshot(path=f"/tmp/d_{TEMA}_5.png"); await pg.click("#av-chiudi")
        await pg.set_input_files("#file","/tmp/coop-apr2026-sotto.pdf"); await pg.wait_for_selector("#risultato:not(.nascosto)"); await pg.wait_for_timeout(400)
        print("coop badge:", await pg.inner_text("#r-avvisi-btn"))
        await pg.screenshot(path=f"/tmp/d_{TEMA}_6.png")
        await pg.click("#r-avvisi-btn"); await pg.wait_for_timeout(300); await pg.screenshot(path=f"/tmp/d_{TEMA}_7.png")
        await pg.click("[data-vai-tab]"); await pg.wait_for_timeout(500); await pg.screenshot(path=f"/tmp/d_{TEMA}_8.png")
        print(TEMA, log); await b.close()
asyncio.run(main())
