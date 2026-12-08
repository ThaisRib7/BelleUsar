"""Sincroniza a Gestão Belle Usar (banco do artifact) com este catálogo.

Uso:
  python3 tools/sync.py faltando produtos.json      -> lista fotoIds sem arquivo em fotos/
  python3 tools/sync.py foto <fotoId> <arquivo.jpg> -> recorta bordas e salva fotos/<fotoId>.jpg
  python3 tools/sync.py gerar produtos.json         -> reescreve js/produtos.js (lista de produtos)
produtos.json = lista de documentos da coleção "produtos" ({"id":..., "data":{...}, "updatedAt":...}).
Imprime SEM_MUDANCAS quando nada mudou desde a última sincronização.
"""
import json,re,sys,os,unicodedata,hashlib
RAIZ=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SIZES=['P','M','G','GG']
K={'Pijamas':'pij','Babydolls':'baby','Camisolas':'cami','Lingerie':'conj'}
FIX_HEX={'verde':'#1f5a34','preto':'#1b1b1b','marinho':'#1f2a5c','branco':'#f7f7f7','rosa':'#f2b8c6','vinho':'#700011','nude':'#d9b8a0','bege':'#e8d8c3','vermelho':'#b0172b','azul':'#2b4a8b'}
DEFAULT_HEX={'#e3a5ae','#0000ff'}
DESC_PADRAO={'Pijama Americano Especial de Natal':'Short doll de botões com estampa natalina e debrum vinho.'}
COR_PADRAO={'Baby Doll Beatrice':'Rosa'}

def docs(p):
    d=json.load(open(p,encoding='utf-8'))
    return [x for x in d if isinstance(x,dict) and 'data' in x]
def slug(s):return re.sub(r'[^a-z0-9]+','-',unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower()).strip('-')
def nome(n):
    n=re.sub(r'\s+',' ',n.replace('*','')).strip()
    return ' '.join(w if w.isupper() else (w.lower() if (w.lower() in('de','da','do','e','com') and i) else w[0].upper()+w[1:]) for i,w in enumerate(n.split()))
def foto_path(fid):return os.path.join(RAIZ,'fotos',fid+'.jpg')

def faltando(p):
    ids=sorted({x['data'].get('fotoId') for x in docs(p) if x['data'].get('fotoId') and x['data'].get('ativo',True)!=False})
    print('\n'.join(i for i in ids if not os.path.exists(foto_path(i))))

def foto(fid,src):
    from PIL import Image
    import numpy as np
    im=Image.open(src).convert('RGB');a=np.asarray(im.convert('L')).astype(float);h=a.shape[0]
    esc=((a<60).mean(axis=1)>0.85)
    ok=lambda r0,r1:(~esc[max(0,r0):r1]).mean()>0.95  # trecho com foto de verdade
    t=0
    while t<h*0.3 and not ok(t,t+40):t+=1
    b=h-1
    while b>h*0.7 and not ok(b-39,b+1):b-=1
    if t>3 or b<h-4:im=im.crop((0,t,im.width,b+1))
    if max(im.size)>1400:im.thumbnail((1400,1400))
    im.save(foto_path(fid),'JPEG',quality=86);print('ok',fid,im.size)

def gerar(p):
    D=docs(p)
    assinatura=hashlib.sha1(json.dumps(sorted([(x['id'],x.get('updatedAt',''),x['data'].get('ativo',True)) for x in D]),ensure_ascii=False).encode()).hexdigest()
    marca=os.path.join(RAIZ,'tools','ultimo-sync.txt')
    if os.path.exists(marca) and open(marca).read().strip()==assinatura:print('SEM_MUDANCAS');return
    prods={}
    for x in D:
        r=x['data']
        if r.get('ativo',True)==False:continue
        n=nome(r.get('nome',''))
        if not n:continue
        key=slug(n);fid=r.get('fotoId','')
        foto=('fotos/'+fid+'.jpg') if fid and os.path.exists(foto_path(fid)) else ''
        cs=[c for c in (r.get('cores') or []) if c.get('nome','').strip()] or [{'nome':COR_PADRAO.get(n,'Única'),'hex':'#f2b8c6'}]
        est=[s for s in SIZES if s in (r.get('estoque') or [])]
        pr=prods.setdefault(key,{'id':key,'n':n,'c':r.get('categoria') or 'Outros','p':float(r.get('preco') or 0),'d':(r.get('descricao') or '').replace('\n',' ').strip() or DESC_PADRAO.get(n,''),'k':K.get(r.get('categoria'),'cami'),'cores':[],'estoque':set(),'novo':False,'ordem':r.get('ordem',10)})
        for c in cs:
            cn=c['nome'].strip();cn=cn[0].upper()+cn[1:]
            hx=(c.get('hex') or '#cccccc').lower()
            if hx in DEFAULT_HEX:hx=FIX_HEX.get(slug(cn).split('-')[0],hx)
            pr['cores'].append([cn,hx,foto,est])
        pr['estoque']|=set(est);pr['novo']|=bool(r.get('novo'));pr['ordem']=min(pr['ordem'],r.get('ordem',10))
    js=lambda v:json.dumps(v,ensure_ascii=False).replace('<','\\u003c')
    L=sorted(prods.values(),key=lambda x:(x['ordem'],x['n']))
    linhas=['{id:%s,n:%s,c:%s,p:%s,d:%s,k:%s,cores:%s,estoque:%s%s},'%(js(x['id']),js(x['n']),js(x['c']),round(x['p'],2),js(x['d']),js(x['k']),js(x['cores']),js([s for s in SIZES if s in x['estoque']]),',novo:1' if x['novo'] else '') for x in L]
    f=os.path.join(RAIZ,'js','produtos.js');s=open(f,encoding='utf-8').read()
    s,k=re.subn(r"const P=\[\n.*?\n\];",lambda m:'const P=[\n'+'\n'.join(linhas)+'\n];',s,count=1,flags=re.S);assert k==1
    open(f,'w',encoding='utf-8').write(s);open(marca,'w').write(assinatura+'\n')
    print('ATUALIZADO',len(L),'peças:',', '.join(x['n'] for x in L))

if __name__=='__main__':
    c=sys.argv[1]
    {'faltando':lambda:faltando(sys.argv[2]),'foto':lambda:foto(sys.argv[2],sys.argv[3]),'gerar':lambda:gerar(sys.argv[2])}[c]()
