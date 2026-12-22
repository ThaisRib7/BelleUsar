/* Belle Usar — atendimento automático no WhatsApp (Cloud API, número em coexistência com o app WhatsApp Business).
   Guia a cliente pelo estoque publicado no site (mesmo catálogo e mesma coleção "estoque" que a Gestão atualiza)
   e entrega o link do site com a sacola pronta. Lá ela preenche a entrega e paga no Mercado Pago.

   Segurança:
   - Toda chamada da Meta é conferida pela assinatura X-Hub-Signature-256 (segredo do app). Sem assinatura válida, nada acontece.
   - Tokens só no Secret Manager (WA_TOKEN, WA_APP_SECRET, WA_VERIFY_TOKEN). Nada sensível no código nem no site.
   - O bot não pede nem guarda CPF, endereço ou nome. A sessão guarda só a sacola e a etapa, com chave = hash do número, e expira.
   - Quando alguém da loja responde pelo app, o bot sai daquela conversa por 12 horas. */
const crypto = require('crypto');

const SITE = 'https://belleusar.com.br';
const SIZES = ['P', 'M', 'G', 'GG', 'G1', 'G2', 'G3'];
const CATS = ['Babydolls', 'Pijamas', 'Camisolas', 'Lingerie'];
const SESSAO_H = 24, HUMANO_H = 12, MAX_ITENS = 10, LEMBRETE_H = 2;

const corta = (s, n) => { s = String(s == null ? '' : s).trim(); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };
const brl = v => 'R$ ' + Number(v).toFixed(2).replace('.', ',');
const hojeSP = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
const hashTel = t => crypto.createHash('sha256').update('bu:' + t).digest('hex').slice(0, 40);
const foto = f => !f ? '' : /^https:\/\//.test(f) ? f : SITE + '/' + String(f).replace(/^\/+/, '');

// ---------- catálogo + estoque (mesma regra do site: js/dados.js) ----------
function montaCatalogo(D, ESTQ) {
  const hoje = hojeSP();
  return (D.produtos || []).filter(p => p.ativo !== false && (p.n || '').trim() && p.id).map(p => {
    const preco = Number(p.p) || 0, promo = Number(p.promo) || 0;
    const emPromo = promo > 0 && promo < preco && (!p.promoAte || hoje <= p.promoAte);
    const e = ESTQ[p.id] && ESTQ[p.id].cores;
    const cores = (p.cores && p.cores.length ? p.cores : [['Única', '', '', []]]).map(c => {
      const nome = c[0] || 'Única', pronta = SIZES.filter(s => (c[3] || []).includes(s));
      // com estoque cadastrado, vale a quantidade; sem estoque cadastrado, vale a marcação "pronta entrega" da Gestão
      const tams = pronta.map(s => ({ t: s, q: e && e[nome] ? (Number(e[nome][s]) || 0) : null })).filter(x => x.q === null || x.q > 0);
      return { nome, foto: foto(c[2]), tams };
    }).filter(c => c.tams.length);
    return { id: p.id, n: p.n, c: p.c || 'Outros', d: p.d || '', preco: emPromo ? promo : preco, de: emPromo ? preco : 0, liq: !!(emPromo && p.liquida), novo: !!p.novo, cores, foto: foto((p.cores || []).map(c => c[2]).find(Boolean) || (p.fotos || [])[0]) };
  }).filter(x => x.cores.length); // só peças com algo a pronta entrega
}

// ---------- reconhece a peça citada (anúncio clicado ou mensagem da cliente) ----------
const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const GENERICAS = new Set(['baby', 'doll', 'babydoll', 'camisola', 'conjunto', 'pijama', 'lingerie', 'de', 'da', 'do', 'e', 'com', 'a', 'o']);
function achaPeca(texto, C) {
  const t = ' ' + norm(texto) + ' ';
  let melhor = null, tam = 0;
  for (const x of C) {
    const chaves = norm(x.n).split(' ').filter(w => w && !GENERICAS.has(w));
    if (!chaves.length || !chaves.every(w => t.includes(' ' + w + ' '))) continue;
    const n = chaves.join(' ').length; if (n > tam) { melhor = x; tam = n; } // a mais específica vence (ex.: "Pijama Americano Especial de Natal")
  }
  if (!melhor) return null;
  const k = melhor.cores.findIndex(c => t.includes(' ' + norm(c.nome) + ' ')); // cor citada no cartão do carrossel, se houver
  return { x: melhor, k };
}

// ---------- mensagens da Cloud API ----------
const texto = body => ({ type: 'text', text: { body: corta(body, 4096), preview_url: true } });
const botoes = (body, bts, cab) => ({ type: 'interactive', interactive: { type: 'button', ...(cab ? { header: cab } : {}), body: { text: corta(body, 1024) }, action: { buttons: bts.slice(0, 3).map(([id, t]) => ({ type: 'reply', reply: { id, title: corta(t, 20) } })) } } });
const lista = (body, botao, secoes) => ({ type: 'interactive', interactive: { type: 'list', body: { text: corta(body, 1024) }, action: { button: corta(botao, 20), sections: secoes.filter(s => s.rows.length).map(s => ({ title: corta(s.title, 24), rows: s.rows.slice(0, 10).map(([id, t, d]) => ({ id, title: corta(t, 24), ...(d ? { description: corta(d, 72) } : {}) })) })) } } });
const linkBtn = (body, txt, url) => ({ type: 'interactive', interactive: { type: 'cta_url', body: { text: corta(body, 1024) }, action: { name: 'cta_url', parameters: { display_text: corta(txt, 20), url } } } });
const imagem = (url, legenda) => ({ type: 'image', image: { link: url, caption: corta(legenda, 1024) } });

const precoTxt = x => (x.de ? `~${brl(x.de)}~ ` : '') + brl(x.preco) + (x.liq ? ' · Liquida' : x.de ? ` · ${Math.round((1 - x.preco / x.de) * 100)}% off` : '');

function sacolaLink(sac) {
  const s = sac.map(i => [i.id, i.cor, i.tam, i.q].join('~')).join('|');
  return `${SITE}/checkout.html?sacola=${Buffer.from(s, 'utf8').toString('base64url')}`;
}
const resumo = (sac, C) => sac.map(i => { const x = C.find(p => p.id === i.id); return `• ${i.q}x ${x ? x.n : i.id} – ${i.cor}, ${i.tam}${x ? ' – ' + brl(x.preco * i.q) : ''}`; }).join('\n');
const totalSac = (sac, C) => sac.reduce((a, i) => { const x = C.find(p => p.id === i.id); return a + (x ? x.preco * i.q : 0); }, 0);

// ---------- conversa ----------
function menu(C, sac) {
  const rows = CATS.map(c => [c, C.filter(x => x.c === c)]).filter(([, l]) => l.length).map(([c, l]) => ['cat:' + c, c, `${l.length} peça${l.length > 1 ? 's' : ''} a pronta entrega`]);
  const extra = [];
  if (C.some(x => x.liq)) extra.push(['liq', 'Liquida', 'Peças com desconto. Quando acabar, não repomos']);
  if (C.some(x => x.de && !x.liq)) extra.push(['promo', 'Promoções', 'Peças com preço especial']);
  if (C.some(x => x.novo)) extra.push(['novo', 'Novidades', 'O que acabou de chegar']);
  const fim = [['humano', 'Falar com a loja', 'Encomendas, dúvidas e pedidos']];
  if (sac.length) fim.unshift(['sac', 'Ver minha sacola', `${sac.reduce((a, i) => a + i.q, 0)} peça(s)`]);
  return lista('Oi! Sou a assistente virtual da Belle Usar 💗\nTe mostro o que temos a pronta entrega agora. É só escolher (se quiser falar com a equipe, toque em "Falar com a loja"):', 'Ver opções',
    [{ title: 'Catálogo', rows }, { title: 'Destaques', rows: extra }, { title: 'Atendimento', rows: fim }]);
}
function listaPecas(titulo, L, pag) {
  const ini = pag * 9, fatia = L.slice(ini, ini + 9);
  const rows = fatia.map(x => ['p:' + x.id, x.n, precoTxt(x).replace(/~/g, '') + ' · ' + x.cores.map(c => c.nome).join(', ')]);
  if (L.length > ini + 9) rows.push([`mais:${titulo}:${pag + 1}`, 'Ver mais peças', `Mais ${L.length - ini - 9}`]);
  return lista(`${titulo}: escolha uma peça para ver fotos, cores e tamanhos.`, 'Ver peças', [{ title: titulo, rows }]);
}
function filtro(chave, C) {
  if (chave === 'liq') return ['Liquida', C.filter(x => x.liq)];
  if (chave === 'promo') return ['Promoções', C.filter(x => x.de && !x.liq)];
  if (chave === 'novo') return ['Novidades', C.filter(x => x.novo)];
  return [chave, C.filter(x => x.c === chave)];
}
// cada mensagem enviada pela API é cobrada pela Meta (desde 01/10/2026): foto e botões vão juntos sempre que possível
function verPeca(x, abre = '') {
  const disp = x.cores.map(c => `${c.nome}: ${c.tams.map(t => t.t).join(', ')}`).join('\n');
  const corpo = `${abre}*${x.n}*\n${precoTxt(x)}\n\n${corta(x.d, 450)}\n\nDisponível agora:\n${disp}\n\nQual cor?`;
  if (x.cores.length <= 3) return [botoes(corpo, x.cores.map((c, k) => [`c:${x.id}:${k}`, c.nome]), x.foto ? { type: 'image', image: { link: x.foto } } : null)];
  const out = x.foto ? [imagem(x.foto, `*${x.n}*`)] : [];
  out.push(lista(corpo, 'Escolher cor', [{ title: 'Cores', rows: x.cores.map((c, k) => [`c:${x.id}:${k}`, c.nome, c.tams.map(t => t.t).join(' · ')]) }]));
  return out;
}
// tabela da loja (medidas do corpo, js/tamanho.js) traduzida para manequim e sutiã: CONFERIR com a loja antes de ligar
const AJUDA_TAM = [['P', 'Veste 36 ou 38', 'Sutiã 40 · busto 84 a 88 cm'], ['M', 'Veste 40 ou 42', 'Sutiã 42 · busto 89 a 94 cm'], ['G', 'Veste 44 ou 46', 'Sutiã 44 · busto 95 a 100 cm'], ['GG', 'Veste 48 ou 50', 'Sutiã 46 · busto 101 a 106 cm']];
function escolheTam(x, k, abre = '') {
  const c = x.cores[k]; const out = []; const fotoCor = c.foto && c.foto !== x.foto ? { type: 'image', image: { link: c.foto } } : null;
  const pouco = c.tams.filter(t => t.q !== null && t.q <= 2).map(t => `${t.t}: últimas ${t.q}`);
  const body = `${abre ? abre + 'Cor: ' + c.nome : x.n + ' – ' + c.nome}\nQual tamanho?${pouco.length ? '\n\n⏳ ' + pouco.join(' · ') : ''}`;
  const ajuda = [`aj:${x.id}:${k}`, 'Me ajuda no tamanho', 'Pelo manequim ou sutiã'];
  if (c.tams.length <= 2) out.push(botoes(body, [...c.tams.map(t => [`t:${x.id}:${k}:${t.t}`, t.t]), ajuda], fotoCor));
  else { if (fotoCor) out.push(imagem(c.foto, `${x.n} – ${c.nome}`)); out.push(lista(body, 'Escolher tamanho', [{ title: 'Tamanhos', rows: c.tams.map(t => [`t:${x.id}:${k}:${t.t}`, t.t, t.q !== null && t.q <= 2 ? `últimas ${t.q}` : '']) }, { title: 'Dúvida', rows: [ajuda] }])); }
  return out;
}
function ajudaTam(x, k) {
  return [lista(`Vamos achar o tamanho certo 💗\nQual destes combina com quem vai usar?`, 'Escolher', [{ title: 'Manequim ou sutiã', rows: AJUDA_TAM.map(([t, a, b]) => [`am:${x.id}:${k}:${t}`, a, b]) }, { title: 'Outros', rows: [[`ap:${x.id}:${k}`, 'É presente, não sei', 'Te dou uma dica'], ['humano', 'Falar com a loja', 'A equipe confere a peça']] }])];
}
function indicaTam(x, k, tam) {
  const c = x.cores[k]; const t = c.tams.find(z => z.t === tam);
  if (t) return [botoes(`Pelo que você me contou, o ideal é o *${tam}* 💗\nNo cetim, se ficar entre dois tamanhos, vale o maior.\n\nTemos ${x.n} – ${c.nome} no ${tam}.`, [[`t:${x.id}:${k}:${tam}`, `Quero o ${tam}`], [`c:${x.id}:${k}`, 'Ver outros tamanhos'], ['humano', 'Falar com a loja']])];
  const outras = x.cores.map((z, i) => [z, i]).filter(([z]) => z.tams.some(w => w.t === tam));
  if (outras.length) return [lista(`O ideal para você é o *${tam}*, mas ele acabou no ${c.nome} 😕\nTemos o ${tam} nestas cores:`, 'Ver cores', [{ title: `Tamanho ${tam}`, rows: outras.slice(0, 10).map(([z, i]) => [`t:${x.id}:${i}:${tam}`, z.nome, '']) }])];
  return [botoes(`O ideal para você é o *${tam}*, mas ${x.n} acabou nesse tamanho 😕 A equipe pode ver se dá para encomendar.`, [['humano', 'Falar com a loja'], ['menu', 'Ver outras peças']])];
}

function criaBot({ db, enviar, log = console }) {
  let cache = null, cacheEm = 0;
  async function catalogo() {
    if (cache && Date.now() - cacheEm < 60000) return cache;
    const s = await db.doc('publicado/site').get();
    if (!s.exists) throw new Error('catalogo_indisponivel');
    const D = JSON.parse(s.get('json'));
    const ESTQ = {}; (await db.collection('estoque').get()).docs.forEach(d => { ESTQ[d.id] = d.data(); });
    cache = montaCatalogo(D, ESTQ); cacheEm = Date.now(); return cache;
  }

  // mensagem recebida da cliente
  async function recebe(tel, msg) {
    const ref = db.doc('bot_sessoes/' + hashTel(tel));
    const s0 = await ref.get(); const agora = Date.now();
    let S = s0.exists ? s0.data() : {};
    if (S.humanoAte && S.humanoAte > agora) return; // a loja está atendendo essa conversa
    if (!S.em || agora - S.em > SESSAO_H * 3600e3) S = { sac: [] };
    S.sac = S.sac || [];
    const C = await catalogo();
    const id = msg.type === 'interactive' ? ((msg.interactive.list_reply || msg.interactive.button_reply || {}).id || '') : msg.type === 'button' ? (msg.button.payload || '') : '';
    const txt = msg.type === 'text' ? (msg.text.body || '').trim().toLowerCase() : '';
    let out = [], humano = false;
    const peca = pid => C.find(x => x.id === pid);

    // veio de anúncio (Clique para o WhatsApp): a Meta manda o anúncio junto da 1ª mensagem
    const anuncio = msg.referral && msg.referral.source_type === 'ad' ? [msg.referral.headline, msg.referral.body].join(' ') : '';
    const citada = !id && !/atend|pessoa|humano|encomend|falar com|pedido|entrega|troca|rastre/.test(txt) ? achaPeca(anuncio + ' ' + txt, C) : null;
    if (anuncio) S.origem = 'anuncio';

    if (citada) {
      // a cliente já sabe o que quer: vai direto para a peça (e para a cor, se o cartão do carrossel disser qual)
      const { x, k } = citada; const oi = 'Oi! Sou a assistente virtual da Belle Usar 💗 Que bom que você gostou:\n\n';
      out = k >= 0 ? escolheTam(x, k, oi + `*${x.n}* · ${precoTxt(x)}\n\n`) : verPeca(x, oi);
    } else if (anuncio && !id && !/atend|pessoa|humano|encomend|falar com|pedido|entrega|troca|rastre/.test(txt)) {
      // anúncio de peça que esgotou (ou não reconhecida): mostra o que tem da mesma linha
      const viz = C.filter(x => norm(anuncio).includes(norm(x.c).replace(/s$/, '')));
      out = viz.length ? [listaPecas('Oi! Sou a assistente virtual da Belle Usar 💗 A peça do anúncio esgotou, mas olha o que temos parecido', viz, 0)] : [menu(C, S.sac)];
    } else if (!id) {
      // texto livre: se pedir atendente, passa; qualquer outra coisa abre o menu
      if (/atend|pessoa|humano|encomend|falar com|pedido|entrega|troca|rastre/.test(txt)) { out = [texto('Já chamei a equipe da Belle Usar 💗 Em instantes alguém te responde por aqui.')]; humano = true; }
      else if (/sacola|carrinho|finalizar|pagar/.test(txt) && S.sac.length) out = [verSacola()];
      else out = [menu(C, S.sac)];
    } else if (id === 'menu') out = [menu(C, S.sac)];
    else if (id === 'humano') { out = [texto('Já chamei a equipe da Belle Usar 💗 Em instantes alguém te responde por aqui.')]; humano = true; }
    else if (id === 'sac') out = [verSacola()];
    else if (id === 'limpar') { S.sac = []; out = [texto('Sacola esvaziada.'), menu(C, S.sac)]; }
    else if (id === 'fim') out = fecha();
    else if (id.startsWith('sug:')) { const x = peca(id.slice(4)); const ja = new Set(S.sac.map(i => i.id)); const L = C.filter(z => !ja.has(z.id) && x && (z.c === x.c || z.liq)); out = L.length ? [listaPecas(x ? `Parecidas com ${x.n}` : 'Sugestões', L, 0)] : [texto('Por enquanto é só isso a pronta entrega 💗'), verSacola()]; }
    else if (/^(cat:|liq$|promo$|novo$)/.test(id)) { const [t, L] = filtro(id.replace(/^cat:/, ''), C); out = L.length ? [listaPecas(t, L, 0)] : [texto('Essa seção esgotou agora.'), menu(C, S.sac)]; }
    else if (id.startsWith('mais:')) { const [, t, p] = id.split(':'); const ch = { Liquida: 'liq', 'Promoções': 'promo', Novidades: 'novo' }[t] || t; const [tt, L] = filtro(ch, C); out = [listaPecas(tt, L, +p || 0)]; }
    else if (id.startsWith('p:')) { const x = peca(id.slice(2)); out = x ? verPeca(x) : [texto('Essa peça acabou de esgotar 😕'), menu(C, S.sac)]; }
    else if (id.startsWith('c:')) { const [, pid, k] = id.split(':'); const x = peca(pid); out = x && x.cores[+k] ? escolheTam(x, +k) : [texto('Essa cor acabou de esgotar 😕'), menu(C, S.sac)]; }
    else if (id.startsWith('aj:')) { const [, pid, k] = id.split(':'); const x = peca(pid); out = x && x.cores[+k] ? ajudaTam(x, +k) : [menu(C, S.sac)]; }
    else if (id.startsWith('am:')) { const [, pid, k, tam] = id.split(':'); const x = peca(pid); out = x && x.cores[+k] ? indicaTam(x, +k, tam) : [menu(C, S.sac)]; }
    else if (id.startsWith('ap:')) { const [, pid, k] = id.split(':'); const x = peca(pid); out = x && x.cores[+k] ? [botoes('Dica de presente 💗 Veja o tamanho de uma blusa ou do sutiã dela, ou pergunte a alguém próximo. E fica tranquila: a troca de tamanho é grátis em até 7 dias (peça sem uso e com etiqueta; o frete da troca a gente combina com você).', [[`aj:${pid}:${k}`, 'Escolher pela tabela'], [`c:${pid}:${k}`, 'Ver tamanhos'], ['humano', 'Falar com a loja']])] : [menu(C, S.sac)]; }
    else if (id.startsWith('t:')) {
      const [, pid, k, tam] = id.split(':'); const x = peca(pid); const c = x && x.cores[+k]; const t = c && c.tams.find(z => z.t === tam);
      if (!t) out = [texto('Esse tamanho acabou de esgotar 😕'), ...(x ? verPeca(x) : [menu(C, S.sac)])];
      else {
        const max = Math.min(3, t.q === null ? 3 : t.q);
        out = max <= 1 ? adiciona(x, c, tam, 1) : [botoes(`${x.n} – ${c.nome}, ${tam}\nQuantas peças?`, Array.from({ length: max }, (_, i) => [`q:${pid}:${k}:${tam}:${i + 1}`, String(i + 1)]))];
      }
    } else if (id.startsWith('q:')) {
      const [, pid, k, tam, n] = id.split(':'); const x = peca(pid); const c = x && x.cores[+k]; const t = c && c.tams.find(z => z.t === tam);
      out = t ? adiciona(x, c, tam, Math.max(1, Math.min(3, +n || 1))) : [texto('Esse tamanho acabou de esgotar 😕'), menu(C, S.sac)];
    } else out = [menu(C, S.sac)];

    function adiciona(x, c, tam, q) {
      const ja = S.sac.find(i => i.id === x.id && i.cor === c.nome && i.tam === tam);
      const t = c.tams.find(z => z.t === tam); const lim = Math.min(5, t.q === null ? 5 : t.q);
      S.linkEm = null;
      if (ja) ja.q = Math.min(lim, ja.q + q); else if (S.sac.length < MAX_ITENS) S.sac.push({ id: x.id, cor: c.nome, tam, q: Math.min(lim, q) });
      return [botoes(`Adicionado ✓\n${x.n} – ${c.nome}, ${tam}\n\nSua sacola:\n${resumo(S.sac, C)}\nTotal das peças: ${brl(totalSac(S.sac, C))}`, [['fim', 'Finalizar compra'], [`sug:${x.id}`, 'Ver algo parecido'], ['menu', 'Continuar olhando']])];
    }
    function verSacola() {
      if (!S.sac.length) return menu(C, S.sac);
      return botoes(`Sua sacola:\n${resumo(S.sac, C)}\nTotal das peças: ${brl(totalSac(S.sac, C))}`, [['fim', 'Finalizar compra'], ['menu', 'Continuar olhando'], ['limpar', 'Esvaziar sacola']]);
    }
    function fecha() {
      // confere de novo com o estoque atual antes de gerar o link
      const ok = S.sac.filter(i => { const x = peca(i.id); const c = x && x.cores.find(z => z.nome === i.cor); const t = c && c.tams.find(z => z.t === i.tam); if (t && t.q !== null) i.q = Math.min(i.q, t.q); return !!t; });
      const saiu = S.sac.length - ok.length; S.sac = ok;
      if (!ok.length) return [texto('As peças da sua sacola esgotaram enquanto conversávamos 😕'), menu(C, S.sac)];
      return [linkBtn(`${saiu ? 'Uma peça esgotou e saiu da sacola.\n\n' : ''}Prontinho! 💗\n${resumo(ok, C)}\nTotal das peças: ${brl(totalSac(ok, C))}\n\nNo link você escolhe a entrega (motoboy em Goiânia, retirada grátis ou envio) e paga com Pix ou cartão em até 3x pelo Mercado Pago. O frete aparece lá.\n\nPrefere finalizar com a gente? É só escrever "atendente".`, 'Pagar no site', sacolaLink(ok))];
    }

    S.em = agora;
    if (humano) S.humanoAte = agora + HUMANO_H * 3600e3;
    // lembrete único 2h depois, só se parou no meio (sacola com peça, sem link enviado, sem atendente)
    if (id === 'fim' && S.sac.length) S.linkEm = agora;
    const aberta = S.sac.length && !S.linkEm && !humano && !S.lembrou;
    S.lembrarEm = aberta ? agora + LEMBRETE_H * 3600e3 : null;
    S.tel = aberta ? tel : null; // número só fica guardado enquanto o lembrete pode ser enviado
    S.expira = new Date(agora + SESSAO_H * 3600e3); // política de TTL do Firestore apaga a sessão inteira
    await ref.set(S);
    for (const m of out) await enviar(tel, m);
  }

  // alguém da loja respondeu pelo app (eco da coexistência): o bot sai dessa conversa
  async function lojaRespondeu(tel) {
    await db.doc('bot_sessoes/' + hashTel(tel)).set({ humanoAte: Date.now() + HUMANO_H * 3600e3, em: Date.now() }, { merge: true });
  }

  // chamado a cada 15 min pelo Cloud Scheduler: manda o lembrete único para quem parou há 2h (dentro da janela de 24h)
  async function lembretes() {
    const agora = Date.now(); const C = await catalogo(); let n = 0;
    const q = await db.collection('bot_sessoes').where('lembrarEm', '<=', agora).limit(50).get();
    for (const d of q.docs) {
      const S = d.data();
      const ok = S.tel && S.sac && S.sac.length && !S.linkEm && !S.lembrou && !(S.humanoAte > agora) && agora - S.em < 23 * 3600e3;
      await d.ref.set({ lembrarEm: null, lembrou: true, tel: null }, { merge: true });
      if (!ok) continue;
      await enviar(S.tel, botoes(`Oi! Sua sacola ainda está separada 💗\n${resumo(S.sac, C)}\nTotal das peças: ${brl(totalSac(S.sac, C))}\n\nQuer finalizar?`, [['fim', 'Finalizar compra'], ['humano', 'Falar com a loja']]));
      n++;
    }
    return n;
  }

  return { recebe, lojaRespondeu, lembretes, _montaCatalogo: montaCatalogo, _sacolaLink: sacolaLink };
}

// assinatura da Meta (X-Hub-Signature-256) sobre o corpo bruto
function assinaturaOk(raw, header, segredo) {
  if (!raw || !header || !segredo) return false;
  const esp = 'sha256=' + crypto.createHmac('sha256', segredo).update(raw).digest('hex');
  const a = Buffer.from(esp), b = Buffer.from(String(header));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// envio pela Cloud API
// celular brasileiro que chega sem o nono dígito (55 + DDD + 8 dígitos): forma com o 9, usada se a Meta recusar a primeira
const comNove = t => /^55\d{2}[6-9]\d{7}$/.test(t) ? t.slice(0, 4) + '9' + t.slice(4) : null;
function criaEnvio({ token, phoneId, versao = 'v23.0', log = console }) {
  const manda = (to, msg) => fetch(`https://graph.facebook.com/${versao}/${phoneId}/messages`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to, ...msg }) });
  return async (tel, msg) => {
    let r = await manda(tel, msg);
    let j = r.ok ? null : await r.json().catch(() => ({}));
    if (!r.ok && j && j.error && j.error.code === 131030 && comNove(tel)) { r = await manda(comNove(tel), msg); j = r.ok ? null : await r.json().catch(() => ({})); }
    if (!r.ok) log.error('wa_envio', r.status, j && j.error && j.error.message); else log.log('wa_enviado', msg.type);
  };
}

// registra a função HTTP (Cloud Run functions). Chamado pelo index.js.
function registra(ff, db) {
  let bot = null;
  const getBot = () => bot || (bot = criaBot({ db, enviar: criaEnvio({ token: process.env.WA_TOKEN, phoneId: process.env.WA_PHONE_ID }) }));
  ff.http('whatsapp', async (req, res) => {
    // verificação do webhook (feita uma vez pela Meta ao configurar)
    if (req.method === 'GET') {
      const ok = req.query['hub.mode'] === 'subscribe' && process.env.WA_VERIFY_TOKEN && req.query['hub.verify_token'] === process.env.WA_VERIFY_TOKEN;
      return ok ? res.status(200).send(String(req.query['hub.challenge'] || '')) : res.status(403).send('');
    }
    if (req.method !== 'POST') return res.status(405).send('');
    if (!assinaturaOk(req.rawBody, req.get('x-hub-signature-256'), process.env.WA_APP_SECRET)) return res.status(401).send('');
    try {
      const phoneId = process.env.WA_PHONE_ID;
      for (const e of (req.body && req.body.entry) || []) for (const ch of e.changes || []) {
        const v = ch.value || {};
        console.log('wa_evento', ch.field, 'msgs', (v.messages || []).length, 'tipos', (v.messages || []).map(m => m.type).join(','), 'status', (v.statuses || []).map(x => x.status + (x.errors ? '[' + x.errors.map(e => e.code + ' ' + (e.title || '') + ' ' + ((e.error_data && e.error_data.details) || '')).join(';') + ']' : '')).join(','), 'numero_ok', !(v.metadata && v.metadata.phone_number_id && v.metadata.phone_number_id !== phoneId));
        if (v.metadata && v.metadata.phone_number_id && v.metadata.phone_number_id !== phoneId) continue; // só o número da loja
        if (ch.field === 'smb_message_echoes') { for (const m of v.message_echoes || []) if (m.to) await getBot().lojaRespondeu(m.to); continue; }
        if (ch.field !== 'messages') continue;
        for (const m of v.messages || []) {
          if (!m.from || !['text', 'interactive', 'button'].includes(m.type)) continue; // áudio, foto etc.: fica para a loja responder
          await getBot().recebe(m.from, m);
        }
      }
    } catch (err) { console.error('whatsapp', err && err.message); }
    res.status(200).send('ok'); // sempre 200 para a Meta não reenviar em loop
  });
}

function registraLembrete(ff, db) {
  ff.http('whatsappLembrete', async (req, res) => {
    // função publicada SEM acesso público (--no-allow-unauthenticated): só a conta do Cloud Scheduler consegue chamar
    try { const enviar = process.env.YC_API_KEY ? require('./ycloud').criaEnvioYC({ chave: process.env.YC_API_KEY, de: process.env.YC_NUMERO }) : criaEnvio({ token: process.env.WA_TOKEN, phoneId: process.env.WA_PHONE_ID }); const bot = criaBot({ db, enviar }); const n = await bot.lembretes(); res.status(200).json({ enviados: n }); }
    catch (err) { console.error('lembrete', err && err.message); res.status(500).send('erro'); }
  });
}

module.exports = { registraLembrete, registra, criaBot, assinaturaOk, montaCatalogo };
