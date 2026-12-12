# Unisce i dizionari /home/claude/i18n/<lingua>.tsv (numero \t traduzione) con chiavi.json in assets/lingue/tutte.js
import json,os,re
K=json.load(open('/home/claude/i18n/tutte_chiavi.json'))
out=["// Generato: dizionari delle lingue (chiave italiana -> traduzione)."]
for L in "en fr de es ro sq uk ar zh".split():
    f=f'/home/claude/i18n/{L}.tsv'; d={}
    if os.path.exists(f):
        for riga in open(f):
            riga=riga.rstrip("\n")
            if not riga.strip() or "\t" not in riga: continue
            n,t=riga.split("\t",1)
            try: d[K[int(n)]]=t
            except (ValueError,IndexError): pass
    out.append(f"window.TRAD_{L} = "+json.dumps(d,ensure_ascii=False,separators=(",",":"))+";")
    print(L,len(d),"/",len(K))
open('/home/claude/CedolinoApp/assets/lingue/tutte.js','w').write("\n".join(out)+"\n")
