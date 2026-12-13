import asyncio, time
from playwright.async_api import async_playwright
U="http://127.0.0.1:8765/index.html"
async def attendi_risultato(pg, etichetta):
    t=time.time()
    while time.time()-t < 240:
        if await pg.is_visible("#risultato") or await pg.is_visible("#home"): break
        await pg.wait_for_timeout(500)
    print(f"{etichetta}: {time.time()-t:.1f}s")
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=["--use-fake-ui-for-media-stream","--use-fake-device-for-media-stream","--use-file-for-fake-video-capture=/tmp/cam2.y4m"])
        ctx=await b.new_context(viewport={"width":390,"height":844},device_scale_factor=2, permissions=["camera"])
        pg=await ctx.new_page(); log=[]
        pg.on("pageerror",lambda e:log.append("ERR "+str(e)))
        pg.on("console",lambda m: log.append("CON "+m.text[:150]) if ("Refused" in m.text or "Content Security" in m.text or m.type=="error") else None)
        pg.on("dialog",lambda d:(log.append("DIALOG "+d.message[:120]),asyncio.ensure_future(d.accept())))
        await pg.goto(U)
        # 1) foto dalla galleria: la tua busta originale
        await pg.set_input_files("#foto","/mnt/user-data/uploads/8cd01ad6-image.png")
        await pg.wait_for_selector("#attesa:not(.nascosto)"); await pg.wait_for_timeout(1500)
        await pg.screenshot(path="/tmp/f_attesa.png")
        await attendi_risultato(pg,"foto galleria")
        print("netto:", await pg.inner_text("#r-netto"), "| avvisi:", (await pg.inner_text("#r-avvisi")).replace("\n"," / ")[:400])
        print("voci:", (await pg.locator("#r-voci .voce .titolo").all_inner_texts()))
        await pg.screenshot(path="/tmp/f_ris.png",full_page=True)
        # imposta mese
        if await pg.is_visible("#m-ok"):
            await pg.select_option("#m-mese","12"); await pg.fill("#m-anno","2024"); await pg.click("#m-ok")
            print("dopo mese:", await pg.inner_text("#r-mese"))
        # 2) fotocamera simulata
        await pg.click("#indietro"); await pg.click("#apri-camera")
        await pg.wait_for_selector("#camera:not(.nascosto)"); await pg.wait_for_timeout(1500)
        await pg.screenshot(path="/tmp/f_cam.png")
        print("video:", await pg.evaluate("[document.getElementById('video').videoWidth, document.getElementById('video').videoHeight]"))
        await pg.click("#scatta")
        await attendi_risultato(pg,"fotocamera")
        print("netto:", await pg.inner_text("#r-netto"), "| mese:", await pg.inner_text("#r-mese"))
        print("avvisi:", (await pg.inner_text("#r-avvisi")).replace("\n"," / ")[:300])
        print("voci:", [ (await e.inner_text()).replace("\n"," ") for e in await pg.locator("#r-voci .voce .riga").all()])
        print("LOG", log[:10])
        await b.close()
asyncio.run(main())
