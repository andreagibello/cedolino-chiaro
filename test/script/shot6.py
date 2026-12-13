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
        await pg.click("#scelta-tipo [data-t=entrambi]")
        await pg.set_input_files("#file","/tmp/buste-2025.pdf"); await pg.wait_for_selector("#pacchetto:not(.nascosto)",timeout=60000)
        await pg.click("#pacchetto-salva"); await pin(pg,"1234"); await pin(pg,"1234"); await pg.wait_for_timeout(800)
        await pg.click("#nav button[data-tab=home]"); await pg.wait_for_timeout(300)
        n=0
        async def f(nome):
            nonlocal n; n+=1; await pg.screenshot(path=f"/tmp/o_{TEMA}_{n}.png")
        await f("home"); await pg.evaluate("scrollTo(0,700)"); await f("home2"); await pg.evaluate("scrollTo(0,1500)"); await f("home3")
        await pg.click("#campanella-app"); await pg.wait_for_timeout(300); await f("notifiche"); await pg.click("#notifiche-chiudi")
        await pg.click("#nav button[data-tab=documenti]"); await pg.wait_for_timeout(300); await f("doc")
        await pg.click("#doc-segmenti [data-pannello=doc-anni]"); await pg.wait_for_timeout(300); await f("anni")
        await pg.click("#nav button[data-tab=sezione-novita]"); await pg.wait_for_timeout(300); await f("novita")
        await pg.click("#nav button[data-tab=impostazioni]"); await pg.wait_for_timeout(300); await f("altro")
        print(TEMA, log); await b.close()
asyncio.run(main())
