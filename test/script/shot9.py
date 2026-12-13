import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await (await b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,color_scheme="dark")).new_page()
        await pg.goto("http://127.0.0.1:8765/index.html"); await pg.add_style_tag(content=".toast{display:none!important}")
        await pg.click("#scelta-tipo [data-t=pensionato]")
        await pg.evaluate("document.getElementById('esempio').click()"); await pg.wait_for_selector("#risultato:not(.nascosto)")
        y=await pg.evaluate("document.querySelector('.voce.Totale').getBoundingClientRect().top+scrollY-300")
        await pg.evaluate(f"scrollTo(0,{y})"); await pg.wait_for_timeout(300); await pg.screenshot(path="/tmp/tot.png")
        await b.close()
asyncio.run(main())
