import asyncio, sys
from playwright.async_api import async_playwright
L=sys.argv[1]; W=int(sys.argv[2]); H=int(sys.argv[3])
JS="""()=>{const b=document.getElementById('nuvi-buco'),f=document.getElementById('nuvi-fumetto');
if(b.classList.contains('nascosto'))return [0,'centro'];
const r=b.getBoundingClientRect(),q=f.getBoundingClientRect();
const ix=Math.max(0,Math.min(r.right,q.right)-Math.max(r.left,q.left)),iy=Math.max(0,Math.min(r.bottom,q.bottom)-Math.max(r.top,q.top));
const fuori=q.top<0||q.bottom>innerHeight;return [Math.round(ix*iy), (fuori?'FUORI ':'')+Math.round(r.height)+'/'+Math.round(q.top)];}"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":W,"height":H})
        pg=await ctx.new_page(); err=[]; pg.on("pageerror",lambda e:err.append(str(e)))
        pg.on("dialog",lambda d:asyncio.ensure_future(d.accept()))
        await pg.goto("http://127.0.0.1:8766/index.html")
        await pg.evaluate(f"localStorage.setItem('pref.lingua','{L}')"); await pg.reload()
        probl=[]
        async def giro(nome):
            try: await pg.wait_for_selector("#nuvi-velo:not(.nascosto)",timeout=2500)
            except Exception: return
            i=0
            while await pg.locator("#nuvi-velo:not(.nascosto)").count():
                await pg.wait_for_timeout(400)
                ov,info=await pg.evaluate(JS)
                if ov>0 or 'FUORI' in info:
                    probl.append(f"{nome}#{i} {ov} {info}"); await pg.screenshot(path=f"/tmp/sov_{L}_{W}_{nome}_{i}.png")
                await pg.click("#nuvi-dopo"); i+=1
        await giro("inizio")
        await pg.click("#scelta-tipo [data-t=lavoratore]"); await pg.wait_for_timeout(300)
        for tab in ["documenti","sezione-novita","impostazioni"]:
            await pg.click(f'#nav [data-tab="{tab}"]'); await giro(tab)
        await pg.click("#imp-simulatore"); await giro("simulatore")
        await pg.evaluate("window.indietro()"); await pg.wait_for_timeout(300)
        await pg.click("#imp-domande"); await giro("domande")
        await pg.click('#nav [data-tab="home"]'); await pg.wait_for_timeout(300)
        await pg.click("#card-aggiungi"); await giro("aggiungi"); await pg.click("#agg-annulla")
        await pg.set_input_files("#file","/tmp/busta-nov2025.pdf"); await pg.wait_for_selector("#risultato:not(.nascosto)",timeout=60000)
        await giro("documento")
        await pg.evaluate("document.getElementById('vai-cartellino').click()"); await pg.wait_for_timeout(500)
        if await pg.locator("#pin:not(.nascosto)").count():
            for k in range(2):
                for x in "1234": await pg.click(f"#tastierino button:text-is('{x}')")
                await pg.click("#tastierino button.ok"); await pg.wait_for_timeout(300)
        await giro("cartellino")
        print(L,W,H,"problemi:",probl or "nessuno","errori:",err); await b.close()
asyncio.run(main())
