import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=["--use-fake-ui-for-media-stream","--use-fake-device-for-media-stream","--use-file-for-fake-video-capture=/tmp/qrcam.y4m"])
        ctx=await b.new_context(viewport={"width":390,"height":844}, permissions=["camera"])
        pg=await ctx.new_page(); log=[]
        pg.on("pageerror",lambda e:log.append("ERR "+str(e))); pg.on("console",lambda m: log.append(m.type+" "+m.text[:150]))
        pg.on("dialog",lambda d:(log.append("DIALOG "+d.message[:80]),asyncio.ensure_future(d.accept())))
        await pg.goto("http://127.0.0.1:8765/index.html")
        await pg.click("#scelta-tipo [data-t=pensionato]")
        await pg.click("#nav button[data-tab=impostazioni]"); await pg.click("#imp-leggi-qr"); await pg.wait_for_timeout(3000)
        print(await pg.evaluate("""() => { const v=document.getElementById('video'); const c=document.createElement('canvas'); c.width=v.videoWidth;c.height=v.videoHeight; const x=c.getContext('2d'); x.drawImage(v,0,0); const d=x.getImageData(0,0,c.width,c.height); const r=jsQR(d.data,d.width,d.height); let s=0; for(let i=0;i<d.data.length;i+=4000) s+=d.data[i]; return [v.videoWidth,v.videoHeight, !document.getElementById('camera').classList.contains('nascosto'), !!r, s]; }"""))
        await pg.screenshot(path="/tmp/dbg.png")
        print(log); await b.close()
asyncio.run(main())
