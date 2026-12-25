#!/usr/bin/env python3
"""Gera sitemap.xml (mapa do site) e google-produtos.xml (lista para o Google Merchant Center)
a partir do catálogo publicado pela Gestão. Roda sozinho todo dia (.github/workflows/google.yml).
Lê só o documento público que o próprio site lê: nada de custo, fornecedor, estoque em número ou cliente."""
import datetime, html, json, re, sys, unicodedata, urllib.parse, urllib.request
SITE = 'https://belleusar.com.br/'
PAGINAS = ['', 'catalogo.html', 'tamanhos.html', 'pagamento.html', 'quem-somos.html', 'trocas.html']
SIZES = ['P', 'M', 'G', 'GG', 'G1', 'G2', 'G3']
# o Google restringe lingerie com apelo sensual: a lista começa só com pijamas e babydolls
CATEGORIAS = {'Pijamas', 'Babydolls'}
FORA = ('ondinha', 'mickey', 'stitch', 'minnie', 'disney', 'netflix')  # estampas de personagens e marcas ficam de fora
FORA_ID = {'pijama-americano-especial-liquida', 'pijama-sofi'}  # têm fotos com personagens ou logotipos

def slug(s):
    s = unicodedata.normalize('NFD', str(s or '').lower()); s = ''.join(c for c in s if not unicodedata.combining(c))
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')[:60]

def busca():
    if len(sys.argv) > 1: return json.load(open(sys.argv[1], encoding='utf-8'))
    cfg = open('js/firebase-config.js', encoding='utf-8').read(); v = lambda k: re.search(k + r':\s*"([^"]+)"', cfg).group(1)
    u = f"https://firestore.googleapis.com/v1/projects/{v('projectId')}/databases/{v('databaseId')}/documents/publicado/site?key={v('apiKey')}"
    j = json.load(urllib.request.urlopen(urllib.request.Request(u, headers={'Referer': SITE}), timeout=30))
    return json.loads(j['fields']['json']['stringValue'])

def pecas(D, hoje):  # mesmas regras de js/dados.js
    for p in D.get('produtos') or []:
        if p.get('ativo') is False or not (p.get('n') or '').strip(): continue
        preco, promo, ate = float(p.get('p') or 0), float(p.get('promo') or 0), p.get('promoAte') or ''
        em = 0 < promo < preco and (not ate or hoje <= ate)
        so = bool(p.get('soEstoque') or (em and p.get('liquida')))
        cores = [(list(c) + ['', '', '', []])[:4] for c in (p.get('cores') or [])]
        cores = [(c[0] or '', c[2] or '', [s for s in SIZES if s in (c[3] or [])]) for c in cores]
        if so: cores = [c for c in cores if c[2]]
        if so and not cores: continue
        yield dict(id=p.get('id') or slug(p['n']), n=p['n'].strip(), c=p.get('c') or 'Outros', d=(p.get('d') or '').strip(), preco=preco, promo=promo if em else 0, cores=cores, fotos=[f for f in p.get('fotos') or [] if f])

def main():
    hoje = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=3)).date().isoformat()
    L = list(pecas(busca(), hoje))
    if len(L) < 5: sys.exit('Catálogo vazio ou incompleto: nada foi alterado.')
    e = lambda t: html.escape(str(t), quote=True)
    url = lambda x: SITE + 'produto.html?p=' + urllib.parse.quote(x['id'])
    locs = [SITE + p for p in PAGINAS] + [url(x) for x in L]
    open('sitemap.xml', 'w', encoding='utf-8').write('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + ''.join(f'<url><loc>{e(u)}</loc></url>\n' for u in locs) + '</urlset>\n')
    itens = []
    for x in L:
        if x['c'] not in CATEGORIAS or x['id'] in FORA_ID or x['preco'] <= 0 or any(f in slug(x['n'] + ' ' + x['d'] + ' ' + ' '.join(c[0] for c in x['cores'])) for f in FORA): continue
        for cor, foto, tams in x['cores']:
            if not foto: continue
            for t in tams:  # só o que está a pronta entrega
                g = {'id': '-'.join([slug(x['id'])[:28], slug(cor)[:12] or 'unica', t.lower()])[:50], 'item_group_id': slug(x['id'])[:50],
                  'title': f"{x['n']} {cor} {t}".replace('  ', ' ')[:150], 'description': x['d'] or f"{x['n']} da Belle Usar, tamanho {t}{', cor ' + cor if cor else ''}. Peça nova, a pronta entrega em Goiânia, com envio para todo o Brasil.",
                  'link': url(x), 'image_link': urllib.parse.urljoin(SITE, foto), 'availability': 'in_stock', 'condition': 'new', 'price': f"{x['preco']:.2f} BRL",
                  'brand': 'Belle Usar', 'identifier_exists': 'no', 'color': cor, 'size': t, 'gender': 'female', 'age_group': 'adult',
                  'google_product_category': 'Apparel & Accessories > Clothing > Sleepwear & Loungewear', 'product_type': x['c']}
                if x['promo']: g['sale_price'] = f"{x['promo']:.2f} BRL"
                itens.append('<item>' + ''.join(f'<g:{k}>{e(v)}</g:{k}>' for k, v in g.items() if v) + '</item>')
    open('google-produtos.xml', 'w', encoding='utf-8').write('<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel><title>Belle Usar</title><link>' + SITE + '</link><description>Pijamas e babydolls a pronta entrega</description>\n' + '\n'.join(itens) + '\n</channel></rss>\n')
    print(len(L), 'peças no mapa do site;', len(itens), 'variações na lista do Google')
main()
