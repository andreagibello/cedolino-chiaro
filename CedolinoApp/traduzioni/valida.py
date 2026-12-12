import json,re
m=json.load(open('trad.json'))
cnt=lambda s:(s.count('#'),s.count('§'),s.count('*'))
bad=0
for k,v in m.items():
    n=len(re.findall(r'[#§*]',k))
    for L,t in v.items():
        if re.search(r'\{\d\}',t):
            idx=set(int(x) for x in re.findall(r'\{(\d)\}',t))
            if re.search(r'[#§*]',t) or max(idx)>n: print("IDX",L,k[:50],"|",t[:60]); bad+=1
        elif cnt(t)!=cnt(k): print("CNT",L,k[:50],"|",t[:70]); bad+=1
print("problemi",bad)
