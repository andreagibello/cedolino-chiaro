import json,re,sys
D='/tmp/npmw/node_modules/@tabler/icons/icons/outline/'
p='/home/claude/CedolinoApp/assets/icone.js'; s=open(p).read()
for arg in sys.argv[1:]:
    emoji,nome=arg.split('=')
    i=s.index('const SPRITE = ')+len('const SPRITE = '); j=s.index(';\n',i); sprite=json.loads(s[i:j])
    if f'id="i-{nome}"' not in sprite:
        c=open(D+nome+'.svg').read()
        corpo=re.sub(r'^.*?<svg[^>]*>','',c,flags=re.S).replace('</svg>','')
        corpo=re.sub(r'<path stroke="none" d="M0 0h24v24H0z" fill="none"\s*/>','',corpo)
        sprite=sprite.replace('</svg>',f'<symbol id="i-{nome}" viewBox="0 0 24 24">{re.sub(r"\s+"," ",corpo).strip()}</symbol></svg>')
        s=s[:i]+json.dumps(sprite,ensure_ascii=False)+s[j:]
    i=s.index('const MAPPA = ')+len('const MAPPA = '); j=s.index(';\n',i)
    M=json.loads(s[i:j]); M[emoji]=nome; s=s[:i]+json.dumps(M,ensure_ascii=False)+s[j:]
open(p,'w').write(s)
