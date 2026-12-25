/* Belle Usar: conta ao Google o que é cada peça (nome, preço, estoque, foto). Só usa dados que já aparecem na página. */
BU.pronto(function () {
  const id = new URLSearchParams(location.search).get('p') || '', L = typeof P !== 'undefined' ? P : [], x = L.find(p => p.id === id);
  if (!x) { const r = document.createElement('meta'); r.name = 'robots'; r.content = 'noindex'; document.head.appendChild(r); return; }
  const url = 'https://belleusar.com.br/produto.html?p=' + encodeURIComponent(x.id);
  const cores = x.cores.map(c => c[0]).filter(c => c && c !== 'Única');
  const lista = a => a.length > 1 ? a.slice(0, -1).join(', ') + ' e ' + a[a.length - 1] : (a[0] || '');
  const preco = Number(x.p).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const desc = [(x.d || '').trim().replace(/([^.!?])$/, '$1.') || `${x.n}, ${x.c.toLowerCase()} da Belle Usar.`,
    x.estoque.length ? `Pronta entrega no ${lista(x.estoque)}.` : 'Por encomenda.', cores.length && cores.length < 5 ? `Cor: ${lista(cores)}.` : '', preco + '.', 'Goiânia e todo o Brasil.'].filter(Boolean).join(' ');
  const fotos = [...new Set([...x.cores.map(c => c[2]), ...(x.fotos || [])].filter(Boolean))].map(u => new URL(u, location.href).href);
  const tit = `${x.n} · Belle Usar`;
  const poe = (sel, cria, attr, v) => { let e = document.head.querySelector(sel); if (!e) { e = document.createElement(cria[0]); e.setAttribute(cria[1], cria[2]); document.head.appendChild(e); } e.setAttribute(attr, v); };
  poe('link[rel=canonical]', ['link', 'rel', 'canonical'], 'href', url);
  poe('meta[name=description]', ['meta', 'name', 'description'], 'content', desc.slice(0, 200));
  poe('meta[property="og:title"]', ['meta', 'property', 'og:title'], 'content', tit);
  poe('meta[property="og:url"]', ['meta', 'property', 'og:url'], 'content', url);
  if (fotos[0]) poe('meta[property="og:image"]', ['meta', 'property', 'og:image'], 'content', fotos[0]);
  const J = { '@context': 'https://schema.org', '@type': 'Product', name: x.n, sku: x.id, category: x.c, description: desc, image: fotos.slice(0, 6), brand: { '@type': 'Brand', name: 'Belle Usar' },
    offers: { '@type': 'Offer', url, priceCurrency: 'BRL', price: Number(x.p).toFixed(2), itemCondition: 'https://schema.org/NewCondition',
      availability: 'https://schema.org/' + (x.estoque.length ? 'InStock' : 'BackOrder'), seller: { '@type': 'Organization', name: 'Belle Usar' } } };
  if (x.de && x.ate) J.offers.priceValidUntil = x.ate;
  if (cores.length) J.color = cores.join(', ');
  if (x.nAval) J.aggregateRating = { '@type': 'AggregateRating', ratingValue: x.media, reviewCount: x.nAval };
  const s = document.createElement('script'); s.type = 'application/ld+json'; s.textContent = JSON.stringify(J).replace(/</g, '\\u003c'); document.head.appendChild(s);
});
