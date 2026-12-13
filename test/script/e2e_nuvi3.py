import asyncio, sys
from playwright.async_api import async_playwright
L=sys.argv[1] if len(sys.argv)>1 else "it"
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":390,"height":844})
        pg=await ctx.new_page(); err=[]; pg.on("pageerror",lambda e:err.append(str(e)))
        pg.on("dialog",lambda d:asyncio.ensure_future(d.accept()))
        await pg.goto("http://127.0.0.1:8766/index.html")
        await pg.evaluate(f"localStorage.setItem('pref.lingua','{L}')"); await pg.reload()
        async def giro(nome, foto=None):
            try: await pg.wait_for_selector("#nuvi-velo:not(.nascosto)",timeout=2500)
            except Exception: print(nome,": (nessuna guida)"); return
            t=[]; i=0
            while await pg.locator("#nuvi-velo:not(.nascosto)").count():
                await pg.wait_for_timeout(350); t.append(await pg.inner_text("#nuvi-titolo"))
                if foto is not None and i==foto: await pg.screenshot(path=f"/tmp/n3_{L}_{nome}.png")
                await pg.click("#nuvi-dopo"); i+=1
            print(nome,":"," / ".join(t))
        await giro("inizio",1)
        await pg.click("#scelta-tipo [data-t=lavoratore]"); await pg.wait_for_timeout(300)
        for tab in ["documenti","sezione-novita","impostazioni"]:
            await pg.click(f'#nav [data-tab="{tab}"]'); await giro(tab,0)
        await pg.click("#imp-simulatore"); await giro("simulatore",0)
        await pg.evaluate("window.indietro()"); await pg.wait_for_timeout(300)
        await pg.click("#imp-stranieri"); await giro("stranieri")
        await pg.click('#nav [data-tab="documenti"]'); await giro("documenti di nuovo")
        await pg.click('#nav [data-tab="home"]'); await pg.wait_for_timeout(300)
        await pg.click("#card-aggiungi"); await giro("aggiungi",0)
        await pg.click("#agg-annulla")
        await pg.set_input_files("#file","/tmp/busta-nov2025.pdf"); await pg.wait_for_selector("#risultato:not(.nascosto)",timeout=60000)
        await giro("documento")
        print("errori:", err); await b.close()
asyncio.run(main())
