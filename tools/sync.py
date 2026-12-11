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

def carregar(p):
    d=json.load(open(p,encoding='utf-8'))
    if isinstance(d,list):d={'produtos':d}
    lim=lambda L:[x for x in (L or []) if isinstance(x,dict) and 'data' in x]
    site=d.get('site')
    if isinstance(site,dict) and 'data' in site:site=site['data']
    return lim(d.get('produtos')),lim(d.get('campanhas')),site or None
def docs(p):return carregar(p)[0]
def slug(s):return re.sub(r'[^a-z0-9]+','-',unicodedata.normalize('NFKD',s).encode('ascii','ignore').decode().lower()).strip('-')
def nome(n):
    n=re.sub(r'\s+',' ',n.replace('*','')).strip()
    return ' '.join(w if w.isupper() else (w.lower() if (w.lower() in('de','da','do','e','com') and i) else w[0].upper()+w[1:]) for i,w in enumerate(n.split()))
def foto_path(fid):return os.path.join(RAIZ,'fotos',fid+'.jpg')

def faltando(p):
    pr,ca,_=carregar(p)
    ids=sorted({x['data'].get('fotoId') for x in pr+ca if x['data'].get('fotoId') and x['data'].get('ativo',True)!=False})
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
    D,CA,SITE=carregar(p)
    assinatura=hashlib.sha1(json.dumps([sorted([(x['id'],x.get('updatedAt',''),x['data'].get('ativo',True)) for x in D]),sorted([(x['id'],x.get('updatedAt','')) for x in CA]),SITE],ensure_ascii=False,sort_keys=True).encode()).hexdigest()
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
    s,k=re.subn(r"(?:const|var) P=\[\n.*?\n\];",lambda m:'var P=[\n'+'\n'.join(linhas)+'\n];',s,count=1,flags=re.S);assert k==1
    open(f,'w',encoding='utf-8').write(s)
    extra=[]
    if CA:extra.append(gerar_campanhas(CA))
    if SITE:extra+=gerar_site(SITE)
    open(marca,'w').write(assinatura+'\n')
    print('ATUALIZADO',len(L),'peças:',', '.join(x['n'] for x in L))
    for e in extra:
        if e:print(e)

def esc(t):return (str(t if t is not None else '')).replace('&','&amp;').replace('<','&lt;').replace('>','&gt;').replace('"','&quot;')
LINKS={'catalogo':'catalogo.html','pagamento':'pagamento.html','frete':'pagamento.html#frete','tamanhos':'tamanhos.html','quem-somos':'quem-somos.html','cadastro':'cadastro.html'}
def link_ok(l):
    l=(l or '').strip()
    if l in LINKS:return LINKS[l]
    if l=='whatsapp':return 'https://wa.me/5562992316145?text='+'Ol%C3%A1%2C%20Belle%20Usar!%20Vim%20pelo%20site.'
    if re.fullmatch(r'(https://[^\s"<>]+|[a-z0-9-]+\.html(#[a-z0-9-]+)?)',l):return l
    return 'catalogo.html'
def gerar_campanhas(CA):
    js=lambda v:json.dumps(v,ensure_ascii=False).replace('<','\\u003c')
    itens=[]
    for x in sorted(CA,key=lambda x:(x['data'].get('ordem',10),x['data'].get('titulo',''))):
        r=x['data']
        if r.get('ativo',True)==False or not (r.get('titulo') or '').strip():continue
        fid=r.get('fotoId','');foto=('fotos/'+fid+'.jpg') if fid and os.path.exists(foto_path(fid)) else ''
        pos={'topo':'center 20%','centro':'center 50%','baixo':'center 80%'}.get(r.get('posicao','centro'),'center 40%')
        itens.append({'selo':r.get('selo',''),'titulo':r['titulo'].strip(),'texto':r.get('texto',''),'foto':foto,'posicao':pos,'botao':r.get('botao',''),'link':link_ok(r.get('link')),'tom':'claro' if r.get('tom')=='claro' else 'escuro'})
    if not itens:return 'CAMPANHAS: nenhuma ativa; mantive as atuais'
    f=os.path.join(RAIZ,'js','campanhas.js')
    open(f,'w',encoding='utf-8').write('/* Slides do carrossel do Início — gerado por tools/sync.py a partir da Gestão (aba Carrossel). */\nconst CAMPANHAS='+js(itens).replace('},{','},\n{')+';\n')
    return 'CAMPANHAS: '+str(len(itens))
def troca(arq,nome,html):
    f=os.path.join(RAIZ,arq);s=open(f,encoding='utf-8').read()
    s2,k=re.subn(r'<!--c:%s-->.*?<!--/c:%s-->'%(nome,nome),lambda m:'<!--c:%s-->%s<!--/c:%s-->'%(nome,html,nome),s,flags=re.S)
    if k!=1:return False
    open(f,'w',encoding='utf-8').write(s2);return True
def pares(L,k1='titulo',k2='texto'):return [(esc(x.get(k1,'')),esc(x.get(k2,''))) for x in (L or []) if (x.get(k1) or '').strip()]
def gerar_site(S):
    feito=[]
    if (S.get('apresentacao') or '').strip():troca('index.html','apresentacao','<p>'+esc(S['apresentacao'])+'</p>');feito.append('apresentação')
    if pares(S.get('destaques')):troca('index.html','destaques','<ul class="facts">\n'+''.join(f'      <li><b>{a}</b>{b}</li>\n' for a,b in pares(S['destaques']))+'    </ul>');feito.append('destaques')
    if (S.get('tamanhos_nota') or '').strip():troca('tamanhos.html','tamanhos_nota','<p class="sub">'+esc(S['tamanhos_nota'])+'</p>');feito.append('nota de tamanhos')
    T=[t for t in (S.get('tamanhos') or []) if (t.get('tamanho') or '').strip()]
    if T:troca('tamanhos.html','tamanhos_tabela','<tbody>\n'+''.join(f"<tr><td>{esc(t['tamanho'])}</td><td>{esc(t.get('busto',''))}</td><td>{esc(t.get('cintura',''))}</td><td>{esc(t.get('quadril',''))}</td></tr>\n" for t in T)+'</tbody>');feito.append('tabela de tamanhos')
    if pares(S.get('pagamentos')):troca('pagamento.html','pagamentos','<div class="pags">\n'+''.join(f'<div class="cartao"><div class="ic" aria-hidden="true">✦</div><h3>{a}</h3><p>{b}</p></div>\n' for a,b in pares(S['pagamentos']))+'</div>\n');feito.append('pagamentos')
    if pares(S.get('entrega')):troca('pagamento.html','entrega','<div class="pags" style="margin-top:14px">\n'+''.join(f'<div class="cartao"><h3>{a}</h3><p>{b}</p></div>\n' for a,b in pares(S['entrega']))+'</div>\n');feito.append('entrega')
    Q=[p for p in (S.get('quem_texto') or []) if (p or '').strip()]
    if Q:troca('quem-somos.html','quem_texto','<div>\n'+''.join('<p>'+esc(p)+'</p>\n' for p in Q)+'</div>\n');feito.append('quem somos')
    if pares(S.get('valores')):troca('quem-somos.html','valores','<ul>\n'+''.join(f'<li><b>{a}</b>{b}</li>\n' for a,b in pares(S['valores']))+'</ul>');feito.append('valores')
    F=S.get('frete')
    if isinstance(F,dict) and F:
        ordem=['local','go','co','se','su','ne','no'];linhas=[]
        for k in ordem:
            if k not in F:continue
            r=F[k];ops=[[o.get('modalidade',''),round(float(o.get('preco') or 0),2),o.get('prazo','')] for o in r.get('ops',[]) if (o.get('modalidade') or '').strip()]
            linhas.append(' %s:{nome:%s,ops:%s}'%(k,json.dumps(r.get('nome',k),ensure_ascii=False),json.dumps(ops,ensure_ascii=False)))
        f=os.path.join(RAIZ,'js','frete.js');s=open(f,encoding='utf-8').read()
        s=re.sub(r'/\*c:frete\*/.*?/\*/c:frete\*/',lambda m:'/*c:frete*/const FRETE={\n'+',\n'.join(linhas)+'\n};/*/c:frete*/',s,flags=re.S)
        if S.get('frete_extra') not in (None,''):s=re.sub(r'const EXTRA=[0-9.]+;','const EXTRA=%s;'%float(S['frete_extra']),s)
        open(f,'w',encoding='utf-8').write(s);feito.append('frete')
    return ['SITE: '+', '.join(feito)] if feito else []

if __name__=='__main__':
    c=sys.argv[1]
    {'faltando':lambda:faltando(sys.argv[2]),'foto':lambda:foto(sys.argv[2],sys.argv[3]),'gerar':lambda:gerar(sys.argv[2])}[c]()
