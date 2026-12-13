import asyncio
from playwright.async_api import async_playwright
async def pin(pg, c):
    for x in c: await pg.click(f"#tastierino button:text-is('{x}')")
    await pg.click("#tastierino button.ok")
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":390,"height":844},locale="it-IT")
        await ctx.add_init_script("localStorage.setItem('pref.lingua','it')")
        pg=await ctx.new_page(); err=[]; pg.on("pageerror",lambda e:err.append(str(e)))
        pg.on("dialog",lambda d:asyncio.ensure_future(d.accept()))
        await pg.goto("http://127.0.0.1:8765/index.html")
        await pg.click("#scelta-tipo [data-t=lavoratore]")
        await pg.set_input_files("#file","/tmp/busta-nov2025.pdf"); await pg.wait_for_selector("#risultato:not(.nascosto)",timeout=60000)
        await pg.click("#p-crea"); await pin(pg,"1234"); await pin(pg,"1234"); await pg.wait_for_timeout(800)
        await pg.evaluate("document.getElementById('occhio-app').click()"); await pg.wait_for_timeout(200)
        await pg.evaluate("document.getElementById('vai-cartellino').click()"); await pg.wait_for_timeout(500)
        # importo cartellino testuale come righe
        r = await pg.evaluate("""() => { const righe = %s; return Motore.leggiTimbrature(righe, 2025, 11); }""" % repr(open('/tmp/cart2.txt').read().strip().split("\n")))
        print("parser:", {k:v for k,v in r['giorni'].items()})
        await pg.set_input_files("#file-cartellino","/tmp/cartellino2.pdf"); await pg.wait_for_selector("#ct-salva",timeout=60000)
        await pg.screenshot(path="/tmp/c0.png")
        await pg.click("#ct-salva"); await pg.wait_for_timeout(600)
        await pg.screenshot(path="/tmp/c1.png", full_page=True)
        print((await pg.inner_text("#pagina-corpo"))[:2500].replace("\n"," | "))
        print(err); await b.close()
asyncio.run(main())
