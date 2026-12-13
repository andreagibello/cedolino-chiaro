import asyncio,sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        for L in ["en","ar","zh","uk"]:
            ctx=await b.new_context(viewport={"width":390,"height":844},device_scale_factor=1)
            await ctx.add_init_script(f"localStorage.setItem('pref.lingua','{L}')")
            pg=await ctx.new_page(); err=[]; pg.on("pageerror",lambda e:err.append(str(e)))
            pg.on("dialog",lambda d:asyncio.ensure_future(d.dismiss()))
            await pg.goto("http://127.0.0.1:8765/index.html"); await pg.add_style_tag(content=".toast{display:none!important}")
            await pg.click("#scelta-tipo [data-t=lavoratore]"); await pg.wait_for_timeout(300)
            await pg.screenshot(path=f"/tmp/l_{L}_1.png")
            await pg.click("#card-esempio"); await pg.wait_for_timeout(1500)
            await pg.screenshot(path=f"/tmp/l_{L}_2.png")
            await pg.evaluate("document.querySelector('#nav button[data-tab=impostazioni]').click()"); await pg.wait_for_timeout(300)
            await pg.click("#imp-stranieri"); await pg.wait_for_timeout(300); await pg.click("#str-parole"); await pg.wait_for_timeout(300)
            await pg.screenshot(path=f"/tmp/l_{L}_3.png")
            print(L,err[:3]); await ctx.close()
        await b.close()
asyncio.run(main())
