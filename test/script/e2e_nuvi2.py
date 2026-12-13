import asyncio
from playwright.async_api import async_playwright
async def pin(pg, c):
    for x in c: await pg.click(f"#tastierino button:text-is('{x}')")
    await pg.click("#tastierino button.ok")
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":390,"height":844})
        pg=await ctx.new_page(); err=[]; pg.on("pageerror",lambda e:err.append(str(e)))
        pg.on("dialog",lambda d:asyncio.ensure_future(d.accept()))
        await pg.goto("http://127.0.0.1:8766/index.html")
        await pg.evaluate("localStorage.setItem('pref.lingua','it');localStorage.setItem('nuvi.inizio','si');localStorage.setItem('nuvi.documento','si')"); await pg.reload()
        await pg.wait_for_timeout(1000); print("velo home:", await pg.locator("#nuvi-velo:not(.nascosto)").count())
        await pg.click("#scelta-tipo [data-t=lavoratore]")
        await pg.set_input_files("#file","/tmp/busta-nov2025.pdf"); await pg.wait_for_selector("#risultato:not(.nascosto)",timeout=60000)
        await pg.click("#p-crea"); await pin(pg,"1234"); await pin(pg,"1234"); await pg.wait_for_timeout(800)
        await pg.evaluate("document.getElementById('vai-cartellino').click()"); await pg.wait_for_timeout(1200)
        n=0
        while await pg.locator("#nuvi-velo:not(.nascosto)").count():
            print("cart:", await pg.inner_text("#nuvi-titolo"))
            if n==2: await pg.screenshot(path="/tmp/nuvi_cart.png")
            await pg.click("#nuvi-dopo"); await pg.wait_for_timeout(400); n+=1
        # riapri da Altro
        await pg.click('#nav [data-tab="impostazioni"]'); await pg.wait_for_timeout(300)
        await pg.click("#imp-guida"); await pg.wait_for_timeout(800)
        print("riapre:", await pg.inner_text("#nuvi-titolo"))
        await pg.evaluate("window.indietro()"); await pg.wait_for_timeout(200)
        print("chiusa col tasto indietro:", await pg.locator("#nuvi-velo:not(.nascosto)").count()==0)
        await pg.screenshot(path="/tmp/nuvi_altro.png")
        print("errori:", err); await b.close()
asyncio.run(main())
