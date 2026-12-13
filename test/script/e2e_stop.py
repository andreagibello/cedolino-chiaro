import asyncio, base64
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await (await b.new_context(viewport={"width":390,"height":844})).new_page(); log=[]
        pg.on("pageerror",lambda e:log.append("ERR "+str(e))); pg.on("dialog",lambda d:(log.append("DIALOG "+d.message[:80]),asyncio.ensure_future(d.accept())))
        await pg.goto("http://127.0.0.1:8765/index.html")
        await pg.set_input_files("#file","/tmp/scan.pdf"); await pg.wait_for_selector("#attesa:not(.nascosto)")
        await pg.wait_for_timeout(9000); print("prima:", await pg.inner_text("#attesa-testo"), "| pulsante:", await pg.is_visible("#attesa-stop"))
        await pg.screenshot(path="/tmp/stop1.png")
        await pg.click("#attesa-stop"); await pg.wait_for_timeout(300)
        print("dopo: home", await pg.is_visible("#home"), "| avviso:", await pg.inner_text("#toast"))
        await pg.wait_for_timeout(25000)
        print("25 s dopo: home", await pg.is_visible("#home"), "pacchetto", await pg.is_visible("#pacchetto"), "attesa", await pg.is_visible("#attesa"))
        # tasto Indietro del telefono durante la ricezione da Condividi
        pdf=base64.b64encode(open('/tmp/busta-nov2025.pdf','rb').read()).decode()
        await pg.evaluate("riceviInizio(1)"); print("indietro →", await pg.evaluate("indietro()"), "home", await pg.is_visible("#home"))
        await pg.evaluate("b => riceviFileAndroid('x.pdf','application/pdf',b,0,1)", pdf); await pg.wait_for_timeout(3000)
        print("file arrivato dopo l'interruzione: risultato?", await pg.is_visible("#risultato"))
        # importazione normale dopo un'interruzione
        await pg.set_input_files("#file","/tmp/busta-nov2025.pdf"); await pg.wait_for_selector("#risultato:not(.nascosto)", timeout=30000)
        print("poi di nuovo:", await pg.inner_text("#r-mese"))
        print("LOG", log); await b.close()
asyncio.run(main())
