# Percorre l'app in una lingua straniera e raccoglie i testi non tradotti
import asyncio, json, sys, time
from playwright.async_api import async_playwright
LING = sys.argv[1] if len(sys.argv) > 1 else "en"
OUT = sys.argv[2] if len(sys.argv) > 2 else "/tmp/mancanti.json"
PERICOLO = ("cancella","togli","elimina","blocca","esci","reset","chiudi-app","imp-cancella","condividi","imp-lingua")
async def pin(pg, c):
    for x in c: await pg.click(f"#tastierino button:text-is('{x}')")
    await pg.click("#tastierino button.ok")
async def vis(pg, sel, t=40):
    t0=time.time()
    while time.time()-t0<t:
        if await pg.is_visible(sel): return True
        await pg.wait_for_timeout(200)
    return False
async def clic_tutti(pg, contenitore, livello, visti):
    sel = f"{contenitore} button, {contenitore} .riga, {contenitore} [data-k], {contenitore} summary"
    n = await pg.locator(sel).count()
    for i in range(min(n, 40)):
        loc = pg.locator(sel).nth(i)
        try:
            if not await loc.is_visible(): continue
            ident = await loc.evaluate("e => e.id || e.dataset.k || e.dataset.v || e.textContent.trim().slice(0,30)")
        except Exception: continue
        if any(p in (ident or "").lower() for p in PERICOLO) or (contenitore, ident) in visti: continue
        visti.add((contenitore, ident))
        try:
            await loc.click(timeout=1500); await pg.wait_for_timeout(350)
            if livello < 1 and await pg.is_visible("#pagina"):
                await clic_tutti(pg, "#pagina-corpo", livello + 1, visti)
        except Exception: pass
        await pg.evaluate("document.querySelectorAll('.velo:not(.nascosto)').forEach(v=>v.click&&0)")
        await pg.keyboard.press("Escape")
        try: await pg.evaluate("window.indietro && window.indietro()")
        except Exception: pass
        await pg.wait_for_timeout(150)
        return_tab = contenitore
        try:
            if contenitore.startswith("#") and contenitore != "#pagina-corpo":
                await pg.evaluate(f"document.querySelector('#nav button[data-tab={contenitore[1:]}]')?.click()")
        except Exception: pass
async def giro(pg, visti):
    for tab in ["home","documenti","sezione-novita","impostazioni"]:
        await pg.evaluate(f"document.querySelector('#nav button[data-tab={tab}]').click()"); await pg.wait_for_timeout(300)
        await clic_tutti(pg, "#"+tab, 0, visti)
    for b in ["menu-app","campanella-app","chip-profilo","nav-aggiungi","occhio-app"]:
        await pg.evaluate(f"document.querySelector('#nav button[data-tab=home]').click()")
        try: await pg.click("#"+b, timeout=1000); await pg.wait_for_timeout(300)
        except Exception: pass
        await pg.keyboard.press("Escape"); await pg.evaluate("window.indietro && window.indietro()")
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":390,"height":844})
        await ctx.add_init_script(f"localStorage.setItem('pref.lingua','{LING}'); window.__mancanti=new Set();")
        pg=await ctx.new_page(); err=[]
        pg.on("pageerror",lambda e:err.append(str(e)))
        msgs=[]
        pg.on("dialog",lambda d:(msgs.append(d.message),asyncio.ensure_future(d.accept() if d.type=="alert" else d.dismiss())))
        await pg.goto("http://127.0.0.1:8765/index.html"); await pg.wait_for_timeout(500)
        # primo avvio
        await clic_tutti(pg, "#home", 1, set())
        primi = await pg.evaluate("[...window.__mancanti]")
        await pg.evaluate(f"localStorage.clear(); localStorage.setItem('pref.lingua','{LING}'); indexedDB.databases && indexedDB.databases().then(d=>d.forEach(x=>indexedDB.deleteDatabase(x.name)))")
        await pg.wait_for_timeout(300)
        await pg.goto("http://127.0.0.1:8765/index.html"); await pg.wait_for_timeout(300)
        await pg.click("#scelta-tipo [data-t=entrambi]"); await pg.wait_for_timeout(200)
        await pg.set_input_files("#file","/tmp/buste-2025.pdf"); await vis(pg,"#pacchetto",60)
        await pg.click("#pacchetto-salva"); await pin(pg,"1234"); await pin(pg,"1234"); await pg.wait_for_timeout(800)
        for f in ["/tmp/coop-apr2026-sotto.pdf","/tmp/cu-2025.pdf","/tmp/busta-nov2025.pdf"]:
            await pg.set_input_files("#file",f); await vis(pg,"#risultato",60); await pg.wait_for_timeout(500)
            for t in ["r-avvisi-btn"]:
                try: await pg.click("#"+t, timeout=1000); await pg.wait_for_timeout(300); await pg.keyboard.press("Escape"); await pg.evaluate("window.indietro && window.indietro()")
                except Exception: pass
            n=await pg.locator("#r-segmenti button").count()
            for i in range(n):
                await pg.evaluate(f"document.querySelectorAll('#r-segmenti button')[{i}].click()"); await pg.wait_for_timeout(300)
                await pg.evaluate("document.querySelectorAll('#risultato details').forEach(d=>d.open=true)")
            await pg.evaluate("document.getElementById('menu-app').click()"); await pg.wait_for_timeout(300)
            await pg.keyboard.press("Escape"); await pg.evaluate("window.indietro && window.indietro()")
        visti=set()
        await giro(pg, visti)
        # esempio pensione
        await pg.evaluate("localStorage.setItem('pref.raccogli','1')")
        mancanti = sorted(set(primi) | set(await pg.evaluate("[...window.__mancanti]")))
        json.dump({"mancanti":mancanti,"dialoghi":msgs,"errori":err}, open(OUT,"w"), ensure_ascii=False, indent=0)
        print(len(mancanti), "mancanti;", len(msgs), "dialoghi;", "errori:", err[:5])
        await b.close()
asyncio.run(main())
