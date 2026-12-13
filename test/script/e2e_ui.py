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
        pg.on("pageerror",lambda e:log.append("ERR "+str(e))); pg.on("dialog",lambda d:(log.append("DIALOG "+d.message[:100]),asyncio.ensure_future(d.accept())))
        await pg.goto("http://127.0.0.1:8765/index.html")
        await pg.screenshot(path="/tmp/u1_primo.png")
        await pg.click("#nav-aggiungi"); await pg.wait_for_timeout(300); await pg.screenshot(path="/tmp/u2_aggiungi.png"); await pg.click("#agg-annulla")
        await pg.click("#scelta-tipo [data-t=entrambi]"); await pg.wait_for_timeout(300); await pg.screenshot(path="/tmp/u3_entrambi.png", full_page=True)
        # carico buste e salvo
        await pg.click("#nav-aggiungi"); await pg.set_input_files("#file","/tmp/buste-2025.pdf"); await attendi(pg,"#pacchetto")
        await pg.click("#pacchetto-salva"); await pin(pg,"1234"); await pin(pg,"1234"); await attendi(pg,"#risultato")
        await pg.click("#indietro"); await attendi(pg,"#home"); await pg.wait_for_timeout(300)
        await pg.screenshot(path="/tmp/u4_lavoro.png", full_page=True)
        print("servizi:", (await pg.inner_text("#servizi")).replace("\n"," | ")[:700])
        await pg.click("#nav button[data-tab=documenti]"); await pg.screenshot(path="/tmp/u5_doc.png")
        await pg.click("#nav button[data-tab=sezione-novita]"); await pg.screenshot(path="/tmp/u6_nov.png")
        print("filtro novità:", await pg.inner_text("#filtro-novita .scelto"))
        await pg.click("#nav button[data-tab=impostazioni]"); await pg.click("#imp-tipo [data-v=pensionato]")
        print("CU nascosta per pensionato:", not await pg.is_visible("#imp-cu"), "| stipendio nascosto:", not await pg.is_visible("#imp-blocco-stipendio"))
        await pg.click("#nav button[data-tab=home]"); await pg.wait_for_timeout(300); await pg.screenshot(path="/tmp/u7_pensione.png", full_page=True)
        print("pensionato:", (await pg.inner_text("#servizi")).replace("\n"," | ")[:400])
        print("LOG", log)
        await b.close()
asyncio.run(main())
