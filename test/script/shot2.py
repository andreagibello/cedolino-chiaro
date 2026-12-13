import asyncio
from playwright.async_api import async_playwright
async def pin(pg, cifre):
    for c in cifre: await pg.click(f"#tastierino button:text-is('{c}')")
    await pg.click("#tastierino button.ok")
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":390,"height":844},device_scale_factor=1.5, color_scheme="dark")
        pg=await ctx.new_page(); log=[]; pg.on("pageerror",lambda e:log.append(str(e)))
        await pg.goto("http://127.0.0.1:8765/index.html")
        await pg.screenshot(path="/tmp/n_primo.png")
        await pg.click("#nav-aggiungi"); await pg.wait_for_timeout(300); await pg.screenshot(path="/tmp/n_agg.png"); await pg.keyboard.press("Escape")
        await pg.evaluate("indietro()")
        await pg.set_input_files("#file","/tmp/busta-nov2025.pdf"); await pg.wait_for_selector("#risultato:not(.nascosto)")
        await pg.screenshot(path="/tmp/n_ris.png")
        await pg.click("#p-crea"); await pin(pg,"1234"); await pin(pg,"1234"); await pg.wait_for_timeout(600)
        await pg.click("#nav button[data-tab=documenti]"); await pg.wait_for_timeout(300); await pg.screenshot(path="/tmp/n_doc.png")
        await pg.click("#nav button[data-tab=sezione-novita]"); await pg.wait_for_timeout(300); await pg.screenshot(path="/tmp/n_nov.png")
        print(log); await b.close()
asyncio.run(main())
