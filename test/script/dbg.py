import asyncio, time, json
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=["--use-fake-ui-for-media-stream","--use-fake-device-for-media-stream","--use-file-for-fake-video-capture=/tmp/cam.y4m"])
        ctx=await b.new_context(viewport={"width":390,"height":844}, permissions=["camera"])
        n=[0]
        async def salva(t):
            n[0]+=1; open(f"/tmp/browser_ocr_{n[0]}.json","w").write(t)
        await ctx.expose_function("__provaOcr", salva)
        pg=await ctx.new_page(); pg.on("dialog",lambda d: asyncio.ensure_future(d.accept()))
        await pg.goto("http://127.0.0.1:8765/index.html")
        await pg.set_input_files("#foto","/mnt/user-data/uploads/8cd01ad6-image.png")
        t=time.time()
        while n[0]<1 and time.time()-t<120: await pg.wait_for_timeout(500)
        await pg.wait_for_timeout(1500)
        if await pg.is_visible("#indietro"): await pg.click("#indietro")
        await pg.click("#apri-camera"); await pg.wait_for_timeout(2000); await pg.click("#scatta")
        t=time.time()
        while n[0]<2 and time.time()-t<120: await pg.wait_for_timeout(500)
        await b.close()
asyncio.run(main())
