import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":390,"height":844})
        pg=await ctx.new_page(); err=[]; pg.on("pageerror",lambda e:err.append(str(e)))
        await pg.goto("http://127.0.0.1:8766/index.html")
        await pg.evaluate("localStorage.setItem('pref.lingua','it');localStorage.setItem('nuvi.inizio','si')"); await pg.reload()
        await pg.wait_for_selector("#nuvi-velo:not(.nascosto)",timeout=4000); print("guida dopo aggiornamento: si")
        await pg.click("#nuvi-salta"); await pg.wait_for_timeout(300)
        await pg.screenshot(path="/tmp/n4_home.png")
        await pg.click("#nuvi-home"); await pg.wait_for_timeout(500)
        print("tocco nuvoletta:", await pg.inner_text("#nuvi-titolo"))
        await pg.click("#nuvi-salta"); await pg.reload(); await pg.wait_for_timeout(1500)
        print("dopo riavvio:", await pg.locator("#nuvi-velo:not(.nascosto)").count())
        print("errori:", err); await b.close()
asyncio.run(main())
