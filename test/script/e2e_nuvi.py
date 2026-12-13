import asyncio, sys
from playwright.async_api import async_playwright
L=sys.argv[1] if len(sys.argv)>1 else "it"
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":390,"height":844})
        pg=await ctx.new_page(); err=[]; pg.on("pageerror",lambda e:err.append(str(e)))
        pg.on("dialog",lambda d:asyncio.ensure_future(d.accept()))
        await pg.goto("http://127.0.0.1:8766/index.html")
        await pg.evaluate(f"localStorage.setItem('pref.lingua','{L}')"); await pg.reload()
        await pg.wait_for_selector("#nuvi-velo:not(.nascosto)",timeout=5000)
        i=0
        while await pg.locator("#nuvi-velo:not(.nascosto)").count():
            await pg.wait_for_timeout(450)
            t=await pg.inner_text("#nuvi-titolo"); print(i,t,"|",(await pg.inner_text("#nuvi-testo"))[:60])
            if i in (0,1,2,5,8): await pg.screenshot(path=f"/tmp/nuvi_{L}_{i}.png")
            await pg.click("#nuvi-dopo"); i+=1
            if i>15: break
        await pg.click("#scelta-tipo [data-t=lavoratore]")
        await pg.set_input_files("#file","/tmp/busta-nov2025.pdf"); await pg.wait_for_selector("#risultato:not(.nascosto)",timeout=60000)
        await pg.wait_for_selector("#nuvi-velo:not(.nascosto)",timeout=5000)
        await pg.wait_for_timeout(500); await pg.screenshot(path=f"/tmp/nuvi_{L}_doc.png")
        print("doc:",await pg.inner_text("#nuvi-titolo"))
        await pg.click("#nuvi-salta")
        print("errori:", err); await b.close()
asyncio.run(main())
