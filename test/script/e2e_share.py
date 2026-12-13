import asyncio, base64, time
from playwright.async_api import async_playwright
def b64(p): return base64.b64encode(open(p,"rb").read()).decode()
async def invia(pg, files):
    n=len(files)
    await pg.evaluate("n => riceviInizio(n)", n)
    for i,(nome,mime,path) in enumerate(files):
        await pg.evaluate("([nome,mime,dati,i,n]) => riceviFileAndroid(nome,mime,dati,i,n)", [nome,mime,b64(path),i,n])
async def attendi(pg, sel, t=240):
    t0=time.time()
    while time.time()-t0<t:
        for s in sel:
            if await pg.is_visible(s): return s, round(time.time()-t0,1)
        await pg.wait_for_timeout(400)
    return None, t
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":390,"height":844})
        pg=await ctx.new_page(); log=[]
        pg.on("pageerror",lambda e:log.append("ERR "+str(e))); pg.on("dialog",lambda d:(log.append("DIALOG "+d.message.replace("\n"," / ")[:220]),asyncio.ensure_future(d.accept())))
        await pg.goto("http://127.0.0.1:8765/index.html")
        # 1) un PDF
        await invia(pg,[("Busta novembre.pdf","application/pdf","/tmp/busta-nov2025.pdf")])
        print("1 PDF ->", await attendi(pg,["#risultato","#pacchetto"]), await pg.inner_text("#r-mese"))
        await pg.click("#indietro")
        # 2) due PDF + una foto, con tipo generico per uno dei PDF
        await invia(pg,[("dic.pdf","application/octet-stream","/tmp/busta-dic2024.pdf"),("nov.pdf","application/pdf","/tmp/busta-nov2025.pdf"),("foto.png","image/png","/mnt/user-data/uploads/8cd01ad6-image.png")])
        print("2 misti ->", await attendi(pg,["#pacchetto","#risultato"]))
        print((await pg.inner_text("#pacchetto-corpo")).replace("\n"," | ")[:500])
        await pg.click("#pacchetto-indietro")
        # 3) file non validi
        open("/tmp/note.bin","wb").write(b"\x00\x01ciao")
        await invia(pg,[("note.bin","application/octet-stream","/tmp/note.bin"),("foto.heic","image/heic","/tmp/finto.heic")])
        await pg.wait_for_timeout(1500)
        print("LOG", log)
        await b.close()
asyncio.run(main())
