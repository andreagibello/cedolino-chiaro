import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":390,"height":844})
        pg=await ctx.new_page(); err=[]; pg.on("pageerror",lambda e:err.append(str(e)))
        dlg=[]; pg.on("dialog",lambda d:(dlg.append(d.message[:40]),asyncio.ensure_future(d.dismiss())))
        await pg.goto("http://127.0.0.1:8766/index.html")
        await pg.evaluate("localStorage.setItem('pref.lingua','it');localStorage.setItem('nuvi.inizio2','si')"); await pg.reload(); await pg.wait_for_timeout(800)
        await pg.click("#scelta-tipo [data-t=lavoratore]"); await pg.wait_for_timeout(300)
        await pg.click('#nav [data-tab="impostazioni"]'); await pg.wait_for_selector("#nuvi-velo:not(.nascosto)")
        n=0
        while await pg.locator("#nuvi-velo:not(.nascosto)").count(): await pg.click("#nuvi-dopo"); n+=1; await pg.wait_for_timeout(300)
        print("apertura Altro: passi =",n)
        # contrasto: primo tocco spiega, poi agisce
        prima=await pg.evaluate("document.documentElement.classList.contains('contrasto')")
        await pg.click("#imp-contrasto"); await pg.wait_for_timeout(300)
        print("contrasto: guida =", await pg.inner_text("#nuvi-titolo"), "| cambiato subito?", await pg.evaluate("document.documentElement.classList.contains('contrasto')")!=prima)
        await pg.screenshot(path="/tmp/tocco.png")
        await pg.click("#nuvi-dopo"); await pg.wait_for_timeout(300)
        print("dopo Ho capito, cambiato?", await pg.evaluate("document.documentElement.classList.contains('contrasto')")!=prima)
        await pg.click("#imp-contrasto"); await pg.wait_for_timeout(300)
        print("secondo tocco: guida?", await pg.locator("#nuvi-velo:not(.nascosto)").count(), "| tornato?", await pg.evaluate("document.documentElement.classList.contains('contrasto')")==prima)
        # caratteri: chip
        await pg.click("#imp-caratteri button >> nth=2"); await pg.wait_for_timeout(300)
        print("caratteri:", await pg.inner_text("#nuvi-titolo")); await pg.click("#nuvi-dopo"); await pg.wait_for_timeout(300)
        print("chip scelto:", await pg.evaluate("[...document.querySelectorAll('#imp-caratteri button')].map(b=>b.classList.contains('scelto'))"))
        # lingua: indietro annulla
        await pg.click("#imp-lingua"); await pg.wait_for_timeout(300)
        await pg.evaluate("window.indietro()"); await pg.wait_for_timeout(300)
        print("lingua con Indietro: pagina aperta?", await pg.locator("#pagina:not(.nascosto)").count())
        await pg.click("#imp-lingua"); await pg.wait_for_timeout(300)
        print("lingua secondo tocco: pagina aperta?", await pg.locator("#pagina:not(.nascosto)").count())
        print("errori:", err, dlg); await b.close()
asyncio.run(main())
