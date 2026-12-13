import asyncio
from playwright.async_api import async_playwright
async def pin(pg, c):
    for x in c: await pg.click(f"#tastierino button:text-is('{x}')")
    await pg.click("#tastierino button.ok")
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        for f in ["/tmp/misto.pdf","/tmp/misto2.pdf","/tmp/cartellino.pdf","/tmp/buste-2025.pdf"]:
            ctx=await b.new_context(viewport={"width":390,"height":844}); await ctx.add_init_script("for(const k of [\"inizio\",\"inizio2\",\"inizio3\",\"documento\",\"cartellino\",\"aggiungi\",\"impostazioni3\"])localStorage.setItem(\"nuvi.\"+k,\"si\");localStorage.setItem(\"pref.lingua\",\"it\")")
            await ctx.add_init_script("localStorage.setItem('pref.lingua','it')")
            pg=await ctx.new_page(); err=[]; pg.on("pageerror",lambda e:err.append(str(e)))
            pg.on("dialog",lambda d:asyncio.ensure_future(d.accept()))
            await pg.goto("http://127.0.0.1:8766/index.html")
            await pg.click("#scelta-tipo [data-t=lavoratore]")
            await pg.set_input_files("#file",f)
            await pg.wait_for_function("!document.getElementById('attesa').classList.contains('nascosto')===false || true")
            for _ in range(120):
                vis=await pg.evaluate("['risultato','pacchetto','pin','pagina'].find(id=>!document.getElementById(id).classList.contains('nascosto'))")
                if vis: break
                await pg.wait_for_timeout(500)
            print(f, "->", vis)
            if vis=="pin":
                await pin(pg,"1234"); await pin(pg,"1234"); await pg.wait_for_timeout(500)
                print("  dopo pin:", (await pg.inner_text("#pagina-corpo"))[:120].replace("\n"," | "))
            if vis=="risultato":
                await pg.click("#p-crea"); await pin(pg,"1234"); await pin(pg,"1234"); await pg.wait_for_timeout(1500)
                await pg.evaluate("document.getElementById('vai-cartellino').click()"); await pg.wait_for_timeout(500)
                t=await pg.inner_text("#pagina-corpo"); i=t.find("Cartellino e busta")
                print("  diario:", t[:80].replace("\n"," | "), "||", t[i:i+250].replace("\n"," | "))
            if vis=="pacchetto":
                print("  pacchetto:", (await pg.inner_text("#pacchetto"))[:160].replace("\n"," | "))
            print("  err", err); await ctx.close()
        await b.close()
asyncio.run(main())
