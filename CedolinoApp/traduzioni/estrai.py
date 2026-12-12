import re, json, sys, html
from html.parser import HTMLParser
MESI="gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre".split()
RE_NUM=re.compile(r"(?<![\p{L}])\d[\d.,']*\d|(?<![A-Za-zÀ-ÿ])\d") if False else re.compile(r"\d(?:[\d.,']*\d)?")
RE_MESE=re.compile(r"\b("+"|".join(MESI)+r")\b",re.I)
def chiave(t):
    t=re.sub(r"[ \t\r\n]+"," ",t).strip()
    # prefisso non alfanumerico (emoji, simboli)
    m=re.match(r"^[^0-9A-Za-zÀ-ÿ€«(\"'¿]*",t); t=t[m.end():]
    t=RE_MESE.sub("§",t); t=RE_NUM.sub("#",t)
    return t.strip()
def utile(k):
    return len(re.findall(r"[A-Za-zÀ-ÿ]",k))>=2 and not re.fullmatch(r"[a-z0-9_\-]+",k) and " " in k or (len(k)>=3 and re.fullmatch(r"[A-ZÀ-Ý][a-zà-ÿ']+[.:?!]?",k) is not None)
out=set()
class P(HTMLParser):
    def __init__(s): super().__init__(); s.skip=0
    def handle_starttag(s,tag,a):
        if tag in("script","style"): s.skip+=1
        for k,v in a:
            if k in("placeholder","aria-label","title","alt") and v: out.add(chiave(v))
    def handle_endtag(s,tag):
        if tag in("script","style"): s.skip-=1
    def handle_data(s,d):
        if not s.skip and d.strip(): out.add(chiave(d))
def daHtml(h):
    p=P(); p.feed(h)
P().feed(open(sys.argv[1]).read()) if False else daHtml(open(sys.argv[1]).read())
# letterali JS
def letterali(src):
    i=0;n=len(src)
    while i<n:
        c=src[i]
        if c=='/' and src[i+1:i+2]=='/': j=src.find('\n',i); i=n if j<0 else j; continue
        if c=='/' and src[i+1:i+2]=='*': j=src.find('*/',i+2); i=n if j<0 else j+2; continue
        if c in "\"'`":
            j=i+1;buf=[];depth=0
            while j<n:
                d=src[j]
                if d=='\\': buf.append(src[j:j+2]); j+=2; continue
                if c=='`' and d=='$' and src[j+1:j+2]=='{':
                    # salta espressione bilanciata, ma estrai i letterali dentro ricorsivamente
                    k=j+2;lv=1;st=k
                    while k<n and lv:
                        if src[k]=='{': lv+=1
                        elif src[k]=='}': lv-=1
                        elif src[k] in "\"'`":
                            q=src[k];k+=1
                            while k<n and src[k]!=q:
                                if src[k]=='\\': k+=1
                                k+=1
                        k+=1
                    yield from letterali(src[st:k-1]); buf.append("\x00"); j=k; continue
                if d==c: break
                buf.append(d); j+=1
            yield "".join(buf); i=j+1; continue
        i+=1
for f in sys.argv[2:]:
    for s in letterali(open(f).read()):
        s=s.replace("\\n","\n").replace("\\'","'").replace('\\"','"')
        if "<" in s and ">" in s:
            daHtml(s)
            parti=[]
        else: parti=re.split(r"[\x00\n]",s)
        for p in parti: out.add(chiave(p.replace("\x00"," ")))
        for m in re.finditer(r'(?:placeholder|aria-label|title)="([^"]+)"',s): out.add(chiave(m.group(1)))
res=sorted(re.sub(r"\s+"," ",re.sub(r"(\s*\x00\s*)+"," * ",k)).strip(" ") for k in out)
res=[re.sub(r"^\*\s*|\s*\*$","",k).strip() for k in res]
res=sorted(set(res))
res=[k for k in res if k and utile(k.replace("*","")) and not re.search(r"[{}();=]|=>|&&|\|\||\.js|https?:|^\.|#i-|var\(--|\\[sdw]|^[a-z]+-[a-z-]+$",k) and len(k.replace("*","").strip())>1]
json.dump(res,open('/home/claude/i18n/chiavi.json','w'),ensure_ascii=False,indent=0)
print(len(res), sum(len(k) for k in res))
