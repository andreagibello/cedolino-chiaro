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
        for f in ["/tmp/busta-dic2024.pdf","/tmp/coop-mar2026-ok.pdf"]:
            await pg.set_input_files("#file",f); await pg.wait_for_selector("#risultato:not(.nascosto)"); await pg.wait_for_timeout(300)
        await pg.click("#nav button[data-tab=home]"); await pg.wait_for_timeout(300)
        n=0
        async def f():
            nonlocal n; n+=1; await pg.screenshot(path=f"/tmp/q_{TEMA}_{n}.png")
        await f()
        await pg.click("#occhio-app"); await pg.wait_for_timeout(200); await f()
        await pg.click("#nav button[data-tab=documenti]"); await pg.wait_for_timeout(300); await f()
        await pg.click("#archivio .anno-testa >> nth=1"); await pg.wait_for_timeout(200); await f()
        await pg.fill("#doc-cerca","tredicesima"); await pg.wait_for_timeout(200); await f()
        print("ricerca tredicesima:", await pg.inner_text("#doc-risultati"))
        await pg.fill("#doc-cerca","marzo 2026"); await pg.wait_for_timeout(200); print("marzo 2026:", await pg.inner_text("#doc-risultati"))
        await pg.fill("#doc-cerca","straordinari"); await pg.wait_for_timeout(200); print("straordinari:", await pg.inner_text("#doc-risultati"))
        await pg.fill("#doc-cerca",""); await pg.click("#doc-segmenti [data-pannello=doc-anni]"); await pg.wait_for_timeout(200); await f()
        await pg.click("#occhio-app"); await pg.wait_for_timeout(200); await f()
        print(TEMA, log); await b.close()
asyncio.run(main())
