import asyncio
from playwright.async_api import async_playwright
async def pin(pg, cifre):
    for c in cifre: await pg.click(f"#tastierino button:text-is('{c}')")
    await pg.click("#tastierino button.ok")
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await (await b.new_context(viewport={"width":390,"height":844})).new_page(); log=[]
        pg.on("pageerror",lambda e:log.append(str(e))); pg.on("dialog",lambda d:(log.append("DIALOG "+d.message[:60]),asyncio.ensure_future(d.accept())))
        await pg.goto("http://127.0.0.1:8765/index.html")
        await pg.click("#nav button[data-tab=impostazioni]"); await pg.click("#imp-diario"); await pg.wait_for_timeout(300)
        print("PIN visibile:", await pg.is_visible("#pin")); await pin(pg,"1234"); await pin(pg,"1234"); await pg.wait_for_timeout(400)
        print("diario aperto:", await pg.is_visible(".mese-barra")); print(log); await b.close()
asyncio.run(main())
