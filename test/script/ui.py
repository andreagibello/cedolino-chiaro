import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        pg=await b.new_page(viewport={"width":390,"height":844},device_scale_factor=2)
        logs=[]; pg.on("console",lambda m:logs.append(m.text)); pg.on("pageerror",lambda e:logs.append("ERR "+str(e)))
        pg.on("dialog",lambda d:(logs.append("ALERT "+d.message),asyncio.ensure_future(d.accept())))
        await pg.goto("file:///home/claude/CedolinoApp/assets/index.html")
        await pg.screenshot(path="/tmp/s1.png")
        await pg.set_input_files("#file","/tmp/ott.pdf"); await pg.wait_for_selector("#risultato:not(.nascosto)",timeout=15000)
        await pg.click("#indietro")
        await pg.set_input_files("#file","/tmp/nov.pdf"); await pg.wait_for_selector("#risultato:not(.nascosto)",timeout=15000)
        await pg.screenshot(path="/tmp/s2.png",full_page=True)
        await pg.click("#indietro"); await pg.screenshot(path="/tmp/s3.png")
        print(await pg.inner_text("#archivio"))
        print("\n".join(logs))
        await b.close()
asyncio.run(main())
