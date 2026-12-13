import asyncio
from playwright.async_api import async_playwright
U="http://127.0.0.1:8765/index.html"
async def pin(pg, cifre):
    for c in cifre: await pg.click(f"#tastierino button:text-is('{c}')")
    await pg.click("#tastierino button.ok")
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":390,"height":844},device_scale_factor=2)
        pg=await ctx.new_page(); log=[]; csp=[]; pg.on("console", lambda m: csp.append(m.text[:120]) if "Content Security Policy" in m.text or "Refused" in m.text else None)
        pg.on("pageerror",lambda e:log.append("ERR "+str(e)))
        pg.on("dialog",lambda d:(log.append("DIALOG "+d.message[:60]),asyncio.ensure_future(d.accept())))
        await pg.goto(U); await pg.screenshot(path="/tmp/e_home.png",full_page=True)
        print("novita:", await pg.locator("#novita .titolo").all_inner_texts())
        # 1) busta senza archivio -> proposta -> crea PIN
        await pg.set_input_files("#file","/tmp/busta-dic2024.pdf"); await pg.wait_for_selector("#risultato:not(.nascosto)")
        print("proposta:", await pg.locator("#r-proposta").inner_text())
        await pg.click("#p-crea"); await pin(pg,"1234"); await pin(pg,"1234")
        await pg.wait_for_selector("#risultato:not(.nascosto)")
        print("dopo crea, proposta vuota:", (await pg.locator("#r-proposta").inner_text())=="" )
        # apri dettaglio contributi
        await pg.locator(".voce", has_text="Contributi INPS").click()
        print("dettaglio:", (await pg.locator(".voce", has_text="Contributi INPS").locator(".dettaglio").inner_text())[:400])
        await pg.locator(".voce", has_text="Contributi INPS").screenshot(path="/tmp/e_dett.png")
        # 2) seconda busta -> confronto automatico
        await pg.click("#indietro"); await pg.set_input_files("#file","/tmp/busta-nov2025.pdf"); await pg.wait_for_selector("#risultato:not(.nascosto)")
        print("diff:", await pg.inner_text("#r-diff"))
        await pg.click("#indietro"); print("archivio:", await pg.locator("#archivio").inner_text())
        # 3) dati nel localStorage? (in browser c'è la finta cassaforte di prova)
        # 4) riapertura: PIN richiesto
        await pg.reload(); print("schermata pin visibile:", await pg.is_visible("#pin"))
        await pin(pg,"9999"); await pg.wait_for_timeout(200); print("msg sbagliato:", await pg.inner_text("#pin-msg"))
        await pin(pg,"1234"); await pg.wait_for_selector("#home:not(.nascosto)"); print("archivio dopo PIN:", (await pg.locator("#archivio").inner_text()).replace("\n"," | "))
        await pg.screenshot(path="/tmp/e_home2.png",full_page=True)
        # 5) regole
        await pg.click("#vai-regole"); await pg.screenshot(path="/tmp/e_regole.png",full_page=True)
        # 6) blocca
        await pg.click("#regole-indietro"); await pg.click("#blocca"); print("sblocca visibile:", await pg.is_visible("#sblocca"))
        # 7) pensione esempio + pdf pensione (tipo diverso, nessun confronto con buste)
        await pg.click("#esempio"); print("esempio diff:", await pg.inner_text("#r-diff"))
        print("LOG", log); print("CSP", csp)
        await b.close()
asyncio.run(main())
