#!/usr/bin/env python3
"""Coloca descrição, endereço oficial, imagem de prévia e ícone no <head> das páginas. Pode rodar de novo: troca o bloco inteiro."""
import re, json, html
SITE = 'https://belleusar.com.br/'
PAG = {
 'index': ('Belle Usar · Pijamas, babydolls e lingerie em Goiânia', 'Pijamas, babydolls, camisolas e lingerie com delicadeza e elegância. Peças a pronta entrega em Goiânia, com motoboy ou retirada, e envio para todo o Brasil.', ''),
 'catalogo': ('Catálogo de pijamas, babydolls e lingerie · Belle Usar', 'Veja pijamas, babydolls, camisolas e lingerie da Belle Usar. Escolha por categoria e tamanho e compre pelo site ou pelo WhatsApp.', 'catalogo.html'),
 'tamanhos': ('Guia de tamanhos de pijamas e lingerie · Belle Usar', 'Descubra seu tamanho em 1 minuto com a tabela de busto, cintura e quadril da Belle Usar.', 'tamanhos.html'),
 'pagamento': ('Pagamento, entrega e frete · Belle Usar', 'Pix, cartão e dinheiro na entrega em Goiânia. Motoboy ou retirada na cidade e envio para todo o Brasil. Calcule o frete pelo CEP.', 'pagamento.html'),
 'quem-somos': ('Quem somos · Belle Usar, moda íntima em Goiânia', 'A Belle Usar nasceu em 2023, em Goiânia, para oferecer moda íntima que une delicadeza, elegância e confiança.', 'quem-somos.html'),
 'cadastro': ('Cadastre-se · Belle Usar', 'Cadastre-se para receber lançamentos e condições especiais da Belle Usar, moda íntima em Goiânia.', 'cadastro.html'),
 'trocas': ('Trocas, devoluções e privacidade · Belle Usar', 'Como funcionam as trocas, as devoluções e o cuidado com os seus dados na Belle Usar.', 'trocas.html'),
 'produto': ('Belle Usar · Moda íntima', 'Pijamas, babydolls, camisolas e lingerie da Belle Usar, em Goiânia, com envio para todo o Brasil.', None),
}
LOJA = {'@context': 'https://schema.org', '@type': 'OnlineStore', 'name': 'Belle Usar', 'alternateName': 'BelleUsar', 'url': SITE,
 'logo': SITE + 'icone-512.png', 'image': SITE + 'previa.jpg', 'telephone': '+55 62 99231-6145', 'foundingDate': '2023',
 'description': PAG['index'][1], 'areaServed': 'BR', 'address': {'@type': 'PostalAddress', 'addressLocality': 'Goiânia', 'addressRegion': 'GO', 'addressCountry': 'BR'}}
SITE_LD = {'@context': 'https://schema.org', '@type': 'WebSite', 'name': 'Belle Usar', 'alternateName': ['BelleUsar', 'belleusar.com.br'], 'url': SITE}
for p, (tit, desc, cam) in PAG.items():
    f = p + '.html'; s = open(f, encoding='utf-8').read()
    e = lambda t: html.escape(t, quote=True)
    b = ['<!--google-->', f'<meta name="description" content="{e(desc)}">']
    if cam is not None: b.append(f'<link rel="canonical" href="{SITE}{cam}">')
    b += ['<link rel="icon" href="favicon.ico" sizes="48x48">', '<link rel="icon" href="icone-192.png" type="image/png" sizes="192x192">', '<link rel="apple-touch-icon" href="icone-180.png">',
      '<meta property="og:site_name" content="Belle Usar">', '<meta property="og:locale" content="pt_BR">', '<meta property="og:type" content="website">',
      f'<meta property="og:title" content="{e(tit)}">', f'<meta property="og:description" content="{e(desc)}">',
      *([f'<meta property="og:url" content="{SITE}{cam}">'] if cam is not None else []),
      f'<meta property="og:image" content="{SITE}previa.jpg">', '<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="630">',
      '<meta name="twitter:card" content="summary_large_image">']
    if p == 'index': b += ['<script type="application/ld+json">' + json.dumps(x, ensure_ascii=False) + '</script>' for x in (LOJA, SITE_LD)]
    b.append('<!--/google-->')
    s = re.sub(r'<!--google-->.*?<!--/google-->\n?', '', s, flags=re.S)
    s = re.sub(r'<meta name="description"[^>]*>\n?', '', s)
    s, n = re.subn(r'<title>[^<]*</title>', lambda m: f'<title>{e(tit)}</title>\n' + '\n'.join(b), s, count=1)
    assert n == 1, f
    open(f, 'w', encoding='utf-8').write(s)
