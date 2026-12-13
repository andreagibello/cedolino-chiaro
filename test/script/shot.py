import asyncio, time
from playwright.async_api import async_playwright
async def pin(pg, cifre):
    for c in cifre: await pg.click(f"#tastierino button:text-is('{c}')")
    await pg.click("#tastierino button.ok")
import sys
TEMA=sys.argv[1]
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":390,"height":844},device_scale_factor=1.5, locale="it-IT", color_scheme=TEMA)
        log=[]
        pg=await ctx.new_page()
        pg.on("dialog",lambda d:asyncio.ensure_future(d.accept())); pg.on("pageerror",lambda e:log.append(str(e)))
        await pg.goto("http://127.0.0.1:8765/index.html")
        await pg.click("#scelta-tipo [data-t=lavoratore]")
        await pg.set_input_files("#file","/tmp/buste-2025.pdf"); await pg.wait_for_selector("#pacchetto:not(.nascosto)",timeout=60000)
        await pg.click("#pacchetto-salva"); await pin(pg,"1234"); await pin(pg,"1234"); await pg.wait_for_timeout(800)
        await pg.click("#nav button[data-tab=home]"); await pg.wait_for_timeout(300)
        await pg.screenshot(path=f"/tmp/{TEMA}_home.png", full_page=True)
        await pg.set_input_files("#file","/tmp/busta-nov2025.pdf"); await pg.wait_for_selector("#risultato:not(.nascosto)")
        await pg.wait_for_timeout(500); await pg.locator(".tessera").first.click(); await pg.wait_for_timeout(300); await pg.locator("#r-analisi").screenshot(path=f"/tmp/{TEMA}_analisi.png")
        await pg.screenshot(path=f"/tmp/{TEMA}_ris_top.png")
        await pg.click("#r-qr"); await pg.wait_for_timeout(500); await pg.screenshot(path=f"/tmp/{TEMA}_qr.png"); await pg.click("#qr-chiudi")
        await pg.click("#nav button[data-tab=impostazioni]"); await pg.wait_for_timeout(300); await pg.screenshot(path=f"/tmp/{TEMA}_altro.png", full_page=True)
        await pg.click("#imp-scudo"); await pg.fill("#scudo-testo","INPS: il tuo pagamento è sospeso. Aggiorna i tuoi dati entro 24 ore su https://inps-rimborsi.top/accedi"); await pg.click("#scudo-ok"); await pg.wait_for_timeout(400)
        await pg.evaluate("scrollTo(0,0)"); await pg.screenshot(path=f"/tmp/{TEMA}_scudo.png", full_page=True)
        await pg.click("#nav button[data-tab=impostazioni]"); await pg.click("#imp-diario"); await pg.wait_for_timeout(300); await pg.screenshot(path=f"/tmp/{TEMA}_diario.png")
        await pg.click("#nav button[data-tab=home]"); await pg.click("#vai-domande"); await pg.click("[data-es]"); await pg.fill("#dom-testo","Quante ferie ho?"); await pg.click("#dom-invia"); await pg.wait_for_timeout(300)
        await pg.screenshot(path=f"/tmp/{TEMA}_domande.png", full_page=True)
        await pg.click("#nav button[data-tab=impostazioni]"); await pg.click("#imp-diario"); await pg.click("#dia-entra"); await pg.wait_for_timeout(300); await pg.screenshot(path=f"/tmp/{TEMA}_diario2.png", full_page=True)
        print("LOG",log); await b.close()
asyncio.run(main())
