import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await (await b.new_context(viewport={"width":360,"height":640})).new_page()
        await pg.goto("http://127.0.0.1:8766/index.html")
        await pg.evaluate("localStorage.setItem('pref.lingua','de');for(const k of ['inizio2'])localStorage.setItem('nuvi.'+k,'si')"); await pg.reload()
        await pg.wait_for_timeout(800)
        await pg.click("#scelta-tipo [data-t=lavoratore]"); await pg.wait_for_timeout(300)
        await pg.click("#card-aggiungi")
        for t in [900,200,400,1000]:
            await pg.wait_for_timeout(t)
            print(await pg.evaluate("""()=>{const l=document.querySelector('#velo-aggiungi label[for=file]').getBoundingClientRect();const f=document.getElementById("nuvi-fumetto")||{className:"-",style:{}};return [Math.round(l.top),Math.round(l.bottom),f.className,f.style.top,f.offsetHeight,document.querySelector('#velo-aggiungi .foglio').scrollTop]}"""))
        await b.close()
asyncio.run(main())
