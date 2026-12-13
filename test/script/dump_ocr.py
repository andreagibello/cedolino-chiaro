import asyncio, json, base64
from playwright.async_api import async_playwright
JS = """async ([b64, pagine]) => {
  const bin = atob(b64), u = new Uint8Array(bin.length); for (let i=0;i<bin.length;i++) u[i]=bin.charCodeAt(i);
  const doc = await pdfjsLib.getDocument({data:u, isEvalSupported:false}).promise;
  const w = await Tesseract.createWorker("ita",1,{workerPath:"ocr/worker.min.js",corePath:"ocr",langPath:"ocr",gzip:false,cacheMethod:"none",workerBlobURL:false});
  await w.setParameters({ tessedit_pageseg_mode: "11", preserve_interword_spaces: "1", user_defined_dpi: "300" });
  const out = {};
  for (const n of pagine) {
    const p = await doc.getPage(n); const v1=p.getViewport({scale:1}); const vista=p.getViewport({scale:Math.min(4,2400/Math.min(v1.width,v1.height))});
    const c=document.createElement('canvas'); c.width=Math.round(vista.width); c.height=Math.round(vista.height);
    const g=c.getContext('2d'); g.fillStyle='#fff'; g.fillRect(0,0,c.width,c.height); await p.render({canvasContext:g,viewport:vista}).promise;
    const { data } = await w.recognize(c, { rotateAuto: true }, { blocks: true });
    const parole=[]; (data.blocks||[]).forEach((b,bi)=>b.paragraphs.forEach(pp=>pp.lines.forEach((l,li)=>l.words.forEach(wd=>parole.push({text:wd.text,conf:wd.confidence,bbox:wd.bbox,riga:bi+"-"+li})))));
    out[n] = {larghezza: c.width, parole};
  }
  await w.terminate(); return out;
}"""
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await (await b.new_context()).new_page()
        await pg.goto("http://127.0.0.1:8765/index.html")
        r=await pg.evaluate(JS, [base64.b64encode(open('/tmp/scan.pdf','rb').read()).decode(), [1,2,3,7,9]])
        json.dump(r, open('/tmp/ocr_scan.json','w')); print({k:len(v['parole']) for k,v in r.items()}); await b.close()
asyncio.run(main())
