import asyncio, time
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=["--use-fake-ui-for-media-stream","--use-fake-device-for-media-stream","--use-file-for-fake-video-capture=/tmp/qrcam.y4m"])
        ctx=await b.new_context(viewport={"width":390,"height":844},device_scale_factor=2, permissions=["camera"])
        pg=await ctx.new_page(); log=[]
        pg.on("pageerror",lambda e:log.append("ERR "+str(e)))
        pg.on("dialog",lambda d:(log.append("DIALOG "+d.message[:80]),asyncio.ensure_future(d.accept())))
        await pg.goto("http://127.0.0.1:8765/index.html")
        await pg.click("#scelta-tipo [data-t=pensionato]")
        await pg.click("#nav button[data-tab=impostazioni]"); await pg.click("#imp-leggi-qr")
        t0=time.time()
        while time.time()-t0<20 and not await pg.is_visible("#velo-password"): await pg.wait_for_timeout(200)
        print("QR riconosciuto in", round(time.time()-t0,1), "s; titolo:", await pg.inner_text("#pw-titolo"))
        await pg.fill("#pw-1","000000"); await pg.click("#pw-ok"); await pg.wait_for_timeout(1500)
        print("codice sbagliato →", await pg.inner_text("#pw-errore"))
        await pg.fill("#pw-1", open("/tmp/qr.code").read()); await pg.click("#pw-ok")
        t0=time.time()
        while time.time()-t0<10 and not await pg.is_visible("#pagina"): await pg.wait_for_timeout(200)
        await pg.wait_for_timeout(2000); print("RIEPILOGO:", await pg.is_visible("#pagina"), await pg.is_visible("#velo-password"), (await pg.inner_text("#pagina-corpo"))[:300].replace("\n"," | "))
        await pg.screenshot(path="/tmp/a7.png", full_page=True)
        print("LOG", log); await b.close()
asyncio.run(main())
