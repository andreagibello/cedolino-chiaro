# Unisce i file cNN.tsv (indice relativo alla lista indicata nella prima riga "#LISTA nome") nel dizionario master trad.json
import json,sys,glob,os
L="en fr de es ro sq uk ar zh".split()
master=json.load(open('trad.json')) if os.path.exists('trad.json') else {}
for f in sys.argv[2:]:
    K=json.load(open(sys.argv[1]))
    for riga in open(f):
        riga=riga.rstrip("\n")
        if not riga.strip(): continue
        p=riga.split("\t")
        if len(p)!=10: print("RIGA ERRATA",f,p[0],len(p)); continue
        master[K[int(p[0])]]=dict(zip(L,p[1:]))
json.dump(master,open('trad.json','w'),ensure_ascii=False,indent=0)
print(len(master))
