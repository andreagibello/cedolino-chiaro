import asyncio
from playwright.async_api import async_playwright
async def pin(pg, cifre):
    for c in cifre: await pg.click(f"#tastierino button:text-is('{c}')")
    await pg.click("#tastierino button.ok")
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":390,"height":844},device_scale_factor=2)
        pg=await ctx.new_page(); log=[]
        pg.on("pageerror",lambda e:log.append("ERR "+str(e))); pg.on("dialog",lambda d:(log.append("DIALOG "+d.message[:80]),asyncio.ensure_future(d.accept())))
        await pg.goto("http://127.0.0.1:8765/index.html")
        await pg.set_input_files("#file","/tmp/busta-nov2025.pdf"); await pg.wait_for_selector("#risultato:not(.nascosto)")
        await pg.click("#p-crea"); await pin(pg,"1234"); await pin(pg,"1234"); await pg.wait_for_selector("#risultato:not(.nascosto)")
        print((await pg.inner_text("#r-dipendente"))[:1500])
        await pg.locator("#r-dipendente").screenshot(path="/tmp/dip1.png")
        for _ in range(5): await pg.click("#sim-piu")
        await pg.select_option("#sim-quando","6")
        print("SIM:", await pg.inner_text("#sim-esito"))
        await pg.click("#ore-giorno .chip >> text=7 ore"); print("ore/giorno 7:", (await pg.inner_text("#r-dipendente .grande")))
        await pg.click("#indietro"); await pg.set_input_files("#file","/tmp/busta-dic2024.pdf"); await pg.wait_for_selector("#risultato:not(.nascosto)")
        print("--- dic 2024:", (await pg.inner_text("#r-dipendente"))[:900])
        print("LOG", log)
        await b.close()
asyncio.run(main())
