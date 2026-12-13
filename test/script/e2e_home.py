import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":390,"height":844})
        pg=await ctx.new_page(); err=[]; pg.on("pageerror",lambda e:err.append(str(e)))
        await pg.goto("http://127.0.0.1:8766/index.html")
        await pg.evaluate("localStorage.setItem('pref.lingua','it');localStorage.setItem('nuvi.inizio2','si')"); await pg.reload()
        await pg.wait_for_selector("#nuvi-velo:not(.nascosto)"); t=[]
        while await pg.locator("#nuvi-velo:not(.nascosto)").count():
            await pg.wait_for_timeout(350); t.append(await pg.inner_text("#nuvi-titolo"))
            if len(t)==4: await pg.screenshot(path="/tmp/home_fine.png")
            await pg.click("#nuvi-dopo")
        print("giro iniziale:", " / ".join(t))
        await pg.click("#campanella-app"); await pg.wait_for_timeout(300)
        print("campanella:", await pg.inner_text("#nuvi-titolo")); await pg.click("#nuvi-dopo"); await pg.wait_for_timeout(400)
        print("pannello promemoria aperto:", await pg.locator("#velo-notifiche:not(.nascosto)").count())
        print("errori:", err); await b.close()
asyncio.run(main())
