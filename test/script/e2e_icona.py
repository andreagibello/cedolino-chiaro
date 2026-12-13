import asyncio
from playwright.async_api import async_playwright
async def pin(pg, cifre):
    for c in cifre: await pg.click(f"#tastierino button:text-is('{c}')")
    await pg.click("#tastierino button.ok")
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":390,"height":844},device_scale_factor=2)
        pg=await ctx.new_page(); log=[]
        pg.on("pageerror",lambda e:log.append("ERR "+str(e))); pg.on("dialog",lambda d: asyncio.ensure_future(d.accept()))
        await pg.goto("http://127.0.0.1:8765/index.html")
        await pg.click("#scelta-tipo [data-t=lavoratore]")
        await pg.click("#nav-aggiungi"); await pg.set_input_files("#file","/tmp/busta-nov2025.pdf"); await pg.wait_for_selector("#risultato:not(.nascosto)")
        await pg.click("#p-crea"); await pin(pg,"1234"); await pin(pg,"1234"); await pg.wait_for_timeout(300)
        await pg.click("#nav button[data-tab=home]"); print("chip prima:", await pg.inner_text("#chip-profilo"))
        await pg.click("#chip-profilo"); await pg.click("[data-modifica=io]")
        await pg.fill("#mod-nome","Andrea"); await pg.click("#mod-icona [data-i='🧔']")
        await pg.screenshot(path="/tmp/ic1.png")
        await pg.click("#mod-ok"); await pg.wait_for_timeout(300)
        print("persone:", (await pg.inner_text("#pagina-corpo")).split("Aggiungi")[0].replace("\n"," | ")[:120])
        await pg.click("#nav button[data-tab=home]"); print("chip dopo:", await pg.inner_text("#chip-profilo"), "| saluto:", (await pg.inner_text("#saluto")).split("\n")[0])
        print("LOG", log)
        await b.close()
asyncio.run(main())
