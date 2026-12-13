import asyncio, time
from playwright.async_api import async_playwright
async def pin(pg, c):
    for x in c: await pg.click(f"#tastierino button:text-is('{x}')")
    await pg.click("#tastierino button.ok")
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":390,"height":844}); await ctx.add_init_script("for(const k of [\"inizio\",\"inizio2\",\"inizio3\",\"documento\",\"cartellino\",\"aggiungi\",\"impostazioni3\"])localStorage.setItem(\"nuvi.\"+k,\"si\");localStorage.setItem(\"pref.lingua\",\"it\")")
        pg=await ctx.new_page(); err=[]; pg.on("pageerror",lambda e:err.append(str(e)))
        pg.on("dialog",lambda d:asyncio.ensure_future(d.accept()))
        await pg.goto("http://127.0.0.1:8766/index.html")
        await pg.click("#scelta-tipo [data-t=lavoratore]")
        await pg.set_input_files("#file","/tmp/busta-nov2025.pdf"); await pg.wait_for_selector("#risultato:not(.nascosto)",timeout=60000)
        await pg.click("#p-crea"); await pin(pg,"1234"); await pin(pg,"1234"); await pg.wait_for_timeout(800)
        print("netto prima:", await pg.inner_text("#r-netto"))
        n=await pg.locator("#r-voci .voce").count()
        # apri prima trattenuta
        idx=await pg.evaluate("[...document.querySelectorAll('#r-voci .voce')].findIndex(e=>e.classList.contains('Trattenuta'))")
        await pg.locator("#r-voci .voce").nth(idx).click(); await pg.wait_for_timeout(300)
        tit=await pg.locator("#r-voci .voce").nth(idx).locator(".titolo").inner_text(); print("voce:",tit)
        await pg.locator("#r-voci .voce").nth(idx).locator(".correggi-voce").click(); await pg.wait_for_timeout(300)
        print("importo letto:", await pg.input_value("#cv-importo"))
        await pg.fill("#cv-importo","10,00"); await pg.click("#cv-salva"); await pg.wait_for_timeout(500)
        print("netto dopo (stampato invariato):", await pg.inner_text("#r-netto"), "| avvisi:", (await pg.inner_text("#r-avvisi"))[:160].replace("\n"," "))
        print("badge:", await pg.locator("text=Corretta a mano").count())
        await pg.click("#voce-aggiungi"); await pg.fill("#cv-nome","Rimborso km"); await pg.fill("#cv-importo","25"); 
        await pg.click("#cv-tipo [data-v=Competenza]"); await pg.click("#cv-salva"); await pg.wait_for_timeout(500)
        print("voci:", n, "->", await pg.locator("#r-voci .voce").count())
        await pg.screenshot(path="/tmp/corr.png", full_page=False)
        print("errori:", err); await b.close()
asyncio.run(main())
