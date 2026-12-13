import asyncio, base64
from playwright.async_api import async_playwright
async def pin(pg, cifre):
    for c in cifre: await pg.click(f"#tastierino button:text-is('{c}')")
    await pg.click("#tastierino button.ok")
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":390,"height":844})
        pg=await ctx.new_page(); log=[]
        pg.on("pageerror",lambda e:log.append("ERR "+str(e))); pg.on("dialog",lambda d:(log.append("DIALOG "+d.message[:80]),asyncio.ensure_future(d.accept())))
        await pg.goto("http://127.0.0.1:8765/index.html")
        await pg.set_input_files("#file","/tmp/busta-dic2024.pdf"); await pg.wait_for_selector("#risultato:not(.nascosto)")
        await pg.click("#p-crea"); await pin(pg,"1234"); await pin(pg,"1234"); await pg.wait_for_timeout(500)
        # app riaperta: archivio chiuso, schermata PIN all'avvio
        await pg.reload(); await pg.wait_for_selector("#pin:not(.nascosto)"); print("avvio: PIN visibile")
        # arriva un documento condiviso (indirizzo usa-e-getta) + l'archivio viene richiuso a metà
        await pg.evaluate("riceviInizio(1); archivioBloccato(); riceviFileAndroid('busta.pdf','application/pdf','ricevuti/0123456789abcdef0123456789abcdef',0,1)")
        await pg.wait_for_selector("#pin:not(.nascosto)", timeout=30000); await pg.wait_for_timeout(300)
        print("dopo lettura:", await pg.inner_text("#pin-msg"))
        await pin(pg,"1234"); await pg.wait_for_selector("#risultato:not(.nascosto)")
        print("risultato:", await pg.inner_text("#r-mese"), "| diff:", await pg.inner_text("#r-diff"), "| proposta:", repr((await pg.inner_text("#r-proposta"))[:40]))
        # secondo caso: annullo il PIN → vedo il documento senza salvarlo
        await pg.click("#nav button[data-tab=documenti]"); await pg.evaluate("document.getElementById('blocca').click()")
        pdf=base64.b64encode(open('/tmp/coop-mar2026-ok.pdf','rb').read()).decode()
        await pg.evaluate("b => { riceviInizio(1); riceviFileAndroid('coop.pdf','application/pdf',b,0,1) }", pdf)
        await pg.wait_for_selector("#pin:not(.nascosto)", timeout=30000); await pg.click("#pin-annulla")
        await pg.wait_for_selector("#risultato:not(.nascosto)")
        print("annullato:", await pg.inner_text("#r-mese"), "| proposta:", (await pg.inner_text("#r-proposta"))[:60])
        await pg.click("#nav button[data-tab=documenti]"); await pg.click("#sblocca"); await pin(pg,"1234"); await pg.wait_for_timeout(400)
        print("archivio:", (await pg.inner_text("#documenti"))[:300].replace("\n"," | "))
        print("LOG", log); await b.close()
asyncio.run(main())
