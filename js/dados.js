/* Belle Usar — dados ao vivo e indicadores.
   Lê o catálogo publicado pela página de Gestão (Firebase) e conta os indicadores do site.
   Sem Firebase configurado, o site segue com js/produtos.js, js/campanhas.js e js/frete.js. */
(function () {
  const CFG = window.BU_FB || {};
  const ON = !!(CFG.projectId && CFG.apiKey);
  const DB = CFG.databaseId || '(default)';
  const BASE = ON ? `https://firestore.googleapis.com/v1/projects/${CFG.projectId}/databases/${DB}/documents` : '';
  const fila = []; let pronto = false;
  const BU = window.BU = {
    pronto(fn) { pronto ? fn() : fila.push(fn); },
    ligado: ON
  };
  const libera = () => { if (pronto) return; pronto = true; fila.splice(0).forEach(f => { try { f(); } catch (e) { console.error(e); } }); };

  const esc = t => String(t ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const slug = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 60);
  const SIZES = ['P', 'M', 'G', 'GG', 'G1', 'G2', 'G3'];
  const K = { Pijamas: 'pij', Babydolls: 'baby', Camisolas: 'cami', Lingerie: 'conj' };
  const LINKS = { liquida: 'catalogo.html#liquida', promocoes: 'catalogo.html#promocoes', catalogo: 'catalogo.html', pagamento: 'pagamento.html', frete: 'pagamento.html#frete', tamanhos: 'tamanhos.html', 'quem-somos': 'quem-somos.html', cadastro: 'cadastro.html' };
  const link = l => { l = (l || '').trim(); if (LINKS[l]) return LINKS[l]; if (l === 'whatsapp') return 'https://wa.me/5562992316145?text=' + encodeURIComponent('Olá, Belle Usar! Vim pelo site.'); return /^(https:\/\/[^\s"<>]+|[a-z0-9-]+\.html(#[a-z0-9-]+)?)$/.test(l) ? l : 'catalogo.html'; };
  // bolinha da cor: cor (#hex) ou recorte da foto da estampa (est:x:y:zoom, gravado pela Gestão)
  const amostra = c => {
    const v = String(c[1] || ''), m = /^est:(\d{1,3}):(\d{1,3}):(\d{2,4})$/.exec(v), f = String(c[2] || '');
    if (m && f) {
      const u = f.replace(/[^A-Za-z0-9\-._~:/?#@!$&*+,;=%]/g, ch => ch.charCodeAt(0) < 128 ? '%' + ch.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0') : encodeURIComponent(ch)); // nada que feche o url() ou o atributo
      return `url(${u}) ${Math.min(100, +m[1])}% ${Math.min(100, +m[2])}% / ${Math.max(100, Math.min(1200, +m[3]))}% no-repeat #eee`;
    }
    return /^#[0-9a-f]{3,8}$/i.test(v) ? v : '#cccccc';
  };
  const POS = { topo: 'center 20%', centro: 'center 50%', baixo: 'center 80%' };

  // ---------- aplica os dados publicados ----------
  function troca(nome, html) {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_COMMENT);
    let ini = null, fim = null, n;
    while ((n = w.nextNode())) { if (n.nodeValue === 'c:' + nome) ini = n; else if (n.nodeValue === '/c:' + nome) { fim = n; break; } }
    if (!ini || !fim) return;
    while (ini.nextSibling && ini.nextSibling !== fim) ini.parentNode.removeChild(ini.nextSibling);
    const r = document.createRange(); r.setStartAfter(ini); r.collapse(true);
    ini.parentNode.insertBefore(r.createContextualFragment(html), fim);
  }
  const pares = L => (L || []).filter(x => (x.titulo || '').trim());
  function textos(T) {
    if (!T) return;
    if ((T.apresentacao || '').trim()) troca('apresentacao', '<p>' + esc(T.apresentacao) + '</p>');
    if (pares(T.destaques).length) troca('destaques', '<ul class="facts">' + pares(T.destaques).map(x => `<li><b>${esc(x.titulo)}</b>${esc(x.texto)}</li>`).join('') + '</ul>');
    if ((T.tamanhos_nota || '').trim()) troca('tamanhos_nota', '<p class="sub">' + esc(T.tamanhos_nota) + '</p>');
    const tt = (T.tamanhos || []).filter(t => (t.tamanho || '').trim());
    if (tt.length) troca('tamanhos_tabela', '<tbody>' + tt.map(t => `<tr><td>${esc(t.tamanho)}</td><td>${esc(t.busto)}</td><td>${esc(t.cintura)}</td><td>${esc(t.quadril)}</td></tr>`).join('') + '</tbody>');
    if (pares(T.pagamentos).length) troca('pagamentos', '<div class="pags">' + pares(T.pagamentos).map(x => `<div class="cartao"><div class="ic" aria-hidden="true">✦</div><h3>${esc(x.titulo)}</h3><p>${esc(x.texto)}</p></div>`).join('') + '</div>');
    if (pares(T.entrega).length) troca('entrega', '<div class="pags" style="margin-top:14px">' + pares(T.entrega).map(x => `<div class="cartao"><h3>${esc(x.titulo)}</h3><p>${esc(x.texto)}</p></div>`).join('') + '</div>');
    const q = (T.quem_texto || []).filter(p => (p || '').trim());
    if (q.length) troca('quem_texto', '<div>' + q.map(p => '<p>' + esc(p) + '</p>').join('') + '</div>');
    // dados obrigatórios da loja (Decreto 7.962/2013): nome, CNPJ ou CPF, endereço e contato
    const emp = [T.empresa_nome, T.empresa_doc, T.empresa_endereco, T.empresa_email].map(v => (v || '').trim());
    if (emp.some(Boolean)) {
      const linhas = [emp[0] || 'Belle Usar', emp[1], emp[2], emp[3] ? `<a href="mailto:${esc(emp[3])}">${esc(emp[3])}</a>` : ''].filter(Boolean).map((v, i) => i === 3 || v.startsWith('<a') ? v : esc(v));
      troca('empresa', '<p>' + linhas.join('<br>') + '<br>WhatsApp (62) 99231-6145</p>');
      const f = document.querySelector('footer .f-empresa'); if (f) f.innerHTML = `<b>${esc(emp[0] || 'Belle Usar')}</b>${emp[1] ? '<br>' + esc(emp[1]) : ''}<br>${esc(emp[2] || 'Goiânia – GO')}`;
    }
    if (pares(T.valores).length) troca('valores', '<ul>' + pares(T.valores).map(x => `<li><b>${esc(x.titulo)}</b>${esc(x.texto)}</li>`).join('') + '</ul>');
  }
  function menuLink(href, cls, txt) {
    const m = document.querySelector('.menu'); if (!m || m.querySelector('.' + cls)) return;
    const a = document.createElement('a'); a.href = href; a.className = cls; a.textContent = txt;
    const cat = [...m.querySelectorAll('a')].find(x => /catalogo\.html$/.test(x.getAttribute('href')));
    const ant = m.querySelector('.liq-link');
    if (cls === 'promo-link' && ant) ant.after(a); else if (cat) cat.after(a); else m.appendChild(a);
  }
  // faixa da Liquida no topo de todas as páginas (some quando não há peça na Liquida; a cliente pode fechar)
  function faixaLiq(L) {
    const tb = document.querySelector('.tb'); if (!tb || !L.length) return;
    try { if (sessionStorage.getItem('bu_liq_fechada')) return; } catch (_) { }
    const max = Math.max(...L.map(x => Number(x.off) || 0));
    let f = tb.querySelector('.liq-faixa');
    if (!f) {
      f = document.createElement('div'); f.className = 'liq-faixa';
      f.innerHTML = '<a href="catalogo.html#liquida"><span class="lf-off"></span><span class="lf-txt">Quando acabar, não repomos</span><span class="lf-ver">Ver peças →</span></a><button type="button" aria-label="Fechar aviso da Liquida">✕</button>';
      tb.appendChild(f); document.body.classList.add('com-liq');
      f.querySelector('a').addEventListener('click', () => { if (typeof ev === 'function') ev('clique_faixa_liquida'); });
      f.querySelector('button').addEventListener('click', () => { f.remove(); document.body.classList.remove('com-liq'); try { sessionStorage.setItem('bu_liq_fechada', '1'); } catch (_) { } });
    }
    f.querySelector('.lf-off').textContent = max > 0 ? 'Liquida até ' + max + '% off' : 'Liquida Belle Usar';
  }
  function aplica(D) {
    if (!D || !Array.isArray(D.produtos)) return false;
    const prods = D.produtos.filter(p => p.ativo !== false && (p.n || '').trim()).map(p => {
      let cores = (p.cores && p.cores.length ? p.cores : [['Única', '#f2b8c6', '', []]]).map(c => [c[0] || 'Única', amostra(c), c[2] || '', SIZES.filter(s => (c[3] || []).includes(s)), (c[4] && typeof c[4] === 'object') ? c[4] : null]);
      const preco = Number(p.p) || 0, promo = Number(p.promo) || 0;
      const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
      const emPromo = promo > 0 && promo < preco && (!p.promoAte || hoje <= p.promoAte);
      // "Só estoque" (ou Liquida): vende apenas as combinações estampa × tamanho que existem; estampa sem nenhum tamanho some
      const so = !!(p.soEstoque || (emPromo && p.liquida));
      if (so) cores = cores.filter(c => c[3].length);
      const est = SIZES.filter(s => cores.some(c => c[3].includes(s)));
      const x = { id: p.id || slug(p.n).replace(/_/g, '-'), n: p.n, c: p.c || 'Outros', p: emPromo ? promo : preco, d: p.d || '', k: K[p.c] || 'cami', cores, estoque: est, novo: p.novo ? 1 : 0, fotos: (p.fotos || []).filter(Boolean) };
      if (emPromo) { x.de = preco; x.off = Math.round((1 - promo / preco) * 100); if (p.promoAte) x.ate = p.promoAte; }
      if (so) x.so = 1;
      // Liquida: peça de estoque com desconto; vale só para os tamanhos a pronta entrega
      if (emPromo && p.liquida) x.liq = 1;
      return x;
    }).filter(x => !(x.so && !x.cores.length)); // peça "só estoque" (ou da Liquida) esgotada sai do site
    if (typeof P !== 'undefined') P = prods; else window.P = prods;
    const camps = (D.campanhas || []).filter(c => c.ativo !== false && (c.titulo || '').trim()).map(c => ({ selo: c.selo || '', titulo: c.titulo, texto: c.texto || '', foto: c.foto || '', posicao: POS[c.posicao] || 'center 40%', botao: c.botao || '', link: link(c.link), tom: c.tom === 'claro' ? 'claro' : 'escuro' }));
    if (camps.length) { if (typeof CAMPANHAS !== 'undefined') CAMPANHAS = camps; else window.CAMPANHAS = camps; }
    if (D.frete && typeof FRETE !== 'undefined') { FRETE = D.frete; if (D.extra != null) EXTRA = Number(D.extra) || 0; }
    textos(D.textos);
    if (D.textos && Array.isArray(D.textos.tamanhos) && D.textos.tamanhos.length) window.BU_TAM = D.textos.tamanhos;
    // avaliações aprovadas (só primeiro nome, cidade, nota, texto e foto)
    const A = (D.avaliacoes || []).filter(a => a && a.produto && a.nota >= 1 && a.nota <= 5);
    window.AVAL = A;
    prods.forEach(x => { const l = A.filter(a => a.produto === x.id); if (l.length) { x.nAval = l.length; x.media = Math.round(l.reduce((s, a) => s + Number(a.nota), 0) / l.length * 10) / 10; } });
    if (prods.some(x => x.liq)) { menuLink('catalogo.html#liquida', 'liq-link', 'Liquida'); faixaLiq(prods.filter(x => x.liq)); }
    if (prods.some(x => x.de && !x.liq)) menuLink('catalogo.html#promocoes', 'promo-link', 'Promoções');
    return true;
  }

  // ---------- carrega ----------
  const CK = 'bu_site_v1', TTL = 10 * 60 * 1000;
  const fresco = /[?&]fresco\b/.test(location.search);
  let cache = null; try { cache = JSON.parse(localStorage.getItem(CK) || 'null'); } catch (_) { }
  async function busca() {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 3500);
    try {
      const r = await fetch(`${BASE}/publicado/site?key=${CFG.apiKey}`, { signal: ctl.signal, cache: 'no-store' });
      if (!r.ok) return null;
      const j = await r.json(); const s = j.fields && j.fields.json && j.fields.json.stringValue;
      if (!s) return null;
      try { localStorage.setItem(CK, JSON.stringify({ t: Date.now(), s })); } catch (_) { }
      return JSON.parse(s);
    } catch (_) { return null; } finally { clearTimeout(t); }
  }
  if (!ON) libera();
  // sempre busca a versão publicada (a cópia do navegador só entra se o Firebase não responder), para o que a Gestão publica aparecer na hora
  else busca().then(D => { if (D) aplica(D); else if (cache) { try { aplica(JSON.parse(cache.s)); } catch (_) { } } libera(); });

  // ---------- indicadores ----------
  if (!ON) return;
  const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
  const conta = {};
  const soma = (k, n = 1, cru) => { k = cru ? k : slug(k); if (k) conta[k] = (conta[k] || 0) + n; agenda(); };
  let tm = null;
  const agenda = () => { clearTimeout(tm); tm = setTimeout(envia, 1200); };
  function envia(final) {
    const ks = Object.keys(conta); if (!ks.length) return;
    const tr = ks.map(k => ({ fieldPath: k, increment: { integerValue: String(conta[k]) } })); ks.forEach(k => delete conta[k]);
    const body = JSON.stringify({ writes: [{ update: { name: `projects/${CFG.projectId}/databases/${DB}/documents/metricas/${dia}`, fields: {} }, updateMask: { fieldPaths: [] }, updateTransforms: tr }] });
    try { fetch(`${BASE}:commit?key=${CFG.apiKey}`, { method: 'POST', body, keepalive: !!final, headers: { 'Content-Type': 'application/json' } }).catch(() => { }); } catch (_) { }
  }
  addEventListener('pagehide', () => envia(true));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') envia(true); });

  const pag = (location.pathname.split('/').pop() || 'index.html').replace(/\.html$/, '') || 'index';
  if (pag === 'gestao') return;
  soma('visitas'); soma('pg_' + pag);
  try { if (!sessionStorage.getItem('bu_s')) { sessionStorage.setItem('bu_s', 1); soma('sessoes'); soma(matchMedia('(max-width: 760px)').matches ? 'disp_celular' : 'disp_computador'); } } catch (_) { }
  try {
    const q = new URLSearchParams(location.search); const o = q.get('origem') || q.get('utm_source');
    const ref = document.referrer && !document.referrer.includes(location.host) ? new URL(document.referrer).hostname.replace(/^www\.|^l\.|^lm\./, '') : '';
    if (o) soma('orig_' + o); else if (ref && !sessionStorage.getItem('bu_r')) { sessionStorage.setItem('bu_r', 1); soma('orig_' + ref.split('.')[0]); }
  } catch (_) { }
  const idDe = v => { const L = typeof P !== 'undefined' ? P : []; const x = L.find(p => p.id === v || p.n === v); return x ? x.id : v; };
  const evOrig = window.ev || (() => { });
  window.ev = function (nome, tags) {
    try { evOrig(nome, tags); } catch (_) { }
    soma('ev_' + nome);
    if (tags && tags.produto) soma('prod_' + slug(idDe(tags.produto)) + '__' + slug(nome), 1, true);
  };
  // avaliação enviada pela cliente: entra como pendente e só aparece no site depois de aprovada na Gestão
  BU.enviaAvaliacao = function (v) {
    const S = x => ({ stringValue: String(x || '').slice(0, 1000) });
    const f = { produto: S(v.produto), nome: S(v.nome).stringValue ? { stringValue: String(v.nome).slice(0, 60) } : S(''), nota: { integerValue: String(Math.max(1, Math.min(5, parseInt(v.nota) || 0))) },
      texto: S(v.texto), cidade: { stringValue: String(v.cidade || '').slice(0, 60) }, status: { stringValue: 'pendente' }, consentimento: { booleanValue: true }, criadoEm: { timestampValue: new Date().toISOString() } };
    return fetch(`${BASE}/avaliacoes?key=${CFG.apiKey}`, { method: 'POST', body: JSON.stringify({ fields: f }), headers: { 'Content-Type': 'application/json' } }).then(r => r.ok);
  };
  // cadastro de clientes: guarda no Firebase além de abrir o WhatsApp
  BU.salvaCliente = function (c) {
    const f = {}; for (const k in c) f[k] = typeof c[k] === 'boolean' ? { booleanValue: c[k] } : { stringValue: String(c[k] || '').slice(0, 120) };
    f.criadoEm = { timestampValue: new Date().toISOString() };
    return fetch(`${BASE}/clientes?key=${CFG.apiKey}`, { method: 'POST', body: JSON.stringify({ fields: f }), keepalive: true, headers: { 'Content-Type': 'application/json' } }).catch(() => { });
  };

  // pedido pago no site: se a cliente voltar ao site (de qualquer página), mostra a situação do pagamento
  (function acompanha() {
    if (/checkout\.html$/.test(location.pathname) || !CFG.statusUrl) return;
    let P0; try { P0 = JSON.parse(localStorage.getItem('bu_pedido') || 'null'); } catch (_) { P0 = null; }
    if (!P0 || !/^[A-Za-z0-9]{20}$/.test(P0.p || '') || P0.ok || Date.now() - (P0.em || 0) > 2 * 864e5) return;
    fetch(CFG.statusUrl + '?p=' + P0.p, { cache: 'no-store' }).then(r => r.json()).then(j => {
      if (!j || !['aprovado', 'aguardando'].includes(j.status)) { if (j && j.status) localStorage.removeItem('bu_pedido'); return; }
      const d = document.createElement('div'); d.className = 'bu-ped'; d.setAttribute('role', 'status');
      d.style.background = j.status === 'aprovado' ? '#1d7a3a' : '#7a5a1d';
      d.innerHTML = (j.status === 'aprovado' ? `Pagamento do pedido ${esc(j.numero)} aprovado ✓ ` : `Pedido ${esc(j.numero)} aguardando pagamento · `) + `<a href="checkout.html?r=acompanhar&p=${P0.p}">Ver pedido</a><button type="button" aria-label="Fechar">✕</button>`;
      d.querySelector('button').onclick = () => d.remove();
      document.body.appendChild(d);
      if (j.status === 'aprovado') { try { localStorage.setItem('bu_pedido', JSON.stringify({ ...P0, ok: 1 })); localStorage.setItem('bu_sacola', '[]'); } catch (_) { } }
    }).catch(() => { });
  })();
})();
