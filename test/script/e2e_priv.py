import asyncio, time
from playwright.async_api import async_playwright
async def pin(pg, cifre):
    for c in cifre: await pg.click(f"#tastierino button:text-is('{c}')")
    await pg.click("#tastierino button.ok")
async def attendi(pg, sel, t=60):
    t0=time.time()
    while time.time()-t0<t:
        if await pg.is_visible(sel): return True
        await pg.wait_for_timeout(200)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":390,"height":844},device_scale_factor=2)
        pg=await ctx.new_page(); log=[]
        pg.on("pageerror",lambda e:log.append("ERR "+str(e))); pg.on("dialog",lambda d: asyncio.ensure_future(d.accept()))
        await pg.goto("http://127.0.0.1:8765/index.html")
        await pg.click("#scelta-tipo [data-t=lavoratore]")
        await pg.click("#nav-aggiungi"); await pg.set_input_files("#file","/tmp/buste-2025.pdf"); await attendi(pg,"#pacchetto")
        await pg.click("#pacchetto-salva"); await pin(pg,"1234"); await pin(pg,"1234"); await attendi(pg,"#risultato")
        print("dentro il documento visibile:", await pg.inner_text("#r-netto"))
        await pg.click("#indietro"); await attendi(pg,"#home"); await pg.wait_for_timeout(200)
        testo = await pg.inner_text("#home")
        print("HOME nascosta: euro visibili =", any(ch.isdigit() and "€" in riga for riga in testo.split("\n") for ch in riga if "•" not in riga))
        print("card:", (await pg.inner_text("#card-principale")).replace("\n"," | "))
        await pg.screenshot(path="/tmp/p1.png")
        await pg.click("#saluto [data-occhio]"); await pg.wait_for_timeout(200)
        print("dopo Mostra:", (await pg.inner_text("#card-principale")).replace("\n"," | "))
        print("riquadri:", (await pg.inner_text("#servizi")).replace("\n"," | ")[:260])
        await pg.click("#nav button[data-tab=documenti]")
        print("documenti (stato condiviso):", (await pg.inner_text("#riepilogo-anno")).replace("\n"," | ")[:160])
        await pg.evaluate("appInPausa()")   # come quando si esce dall'app
        print("dopo uscita:", (await pg.inner_text("#riepilogo-anno")).replace("\n"," | ")[:120], "| lista:", (await pg.inner_text("#archivio")).split("\n")[1:3])
        await pg.click("#nav button[data-tab=impostazioni]"); print("impostazione:", await pg.inner_text("#imp-nascondi"))
        await pg.click("#imp-nascondi"); await pg.click("#nav button[data-tab=home]"); await pg.wait_for_timeout(200)
        print("disattivato → card:", (await pg.inner_text("#card-principale")).split("\n")[1], "| occhio presente:", await pg.locator("#saluto [data-occhio]").count())
        print("LOG", log)
        await b.close()
asyncio.run(main())
