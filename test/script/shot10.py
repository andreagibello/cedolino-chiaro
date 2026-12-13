import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":390,"height":844},device_scale_factor=2)
        pg=await ctx.new_page(); log=[]; pg.on("pageerror",lambda e:log.append(str(e)))
        await pg.goto("http://127.0.0.1:8765/index.html"); await pg.add_style_tag(content=".toast{display:none!important}")
        await pg.click("#scelta-tipo [data-t=lavoratore]"); await pg.wait_for_timeout(200)
        await pg.click("#card-privacy"); await pg.wait_for_timeout(300); await pg.screenshot(path="/tmp/p1.png")
        await ctx.set_offline(True); await pg.wait_for_timeout(400); await pg.screenshot(path="/tmp/p2.png")
        print("offline banner:", await pg.inner_text("#prova-aereo"))
        await pg.click("#priv-offline"); await pg.wait_for_timeout(200); print(await pg.inner_text("#priv-offline"))
        await pg.evaluate("scrollTo(0,900)"); await pg.screenshot(path="/tmp/p3.png")
        print(log); await b.close()
asyncio.run(main())
