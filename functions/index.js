/* Belle Usar — checkout com Mercado Pago (Checkout Pro).
   - checkout: recebe a sacola, recalcula preço e frete pelo catálogo publicado, grava o pedido e cria o pagamento.
   - mpWebhook: recebe o aviso do Mercado Pago, confere o pagamento direto na API e atualiza o pedido.
   O token do Mercado Pago vem do Secret Manager (variável MP_TOKEN). Nada sensível fica no código. */
const ff = require('@google-cloud/functions-framework');
const { Firestore, FieldValue } = require('@google-cloud/firestore');

const db = new Firestore({ databaseId: 'belleusar' });
const SITE = 'https://belleusar.com.br';
const ORIGENS = [SITE, 'https://www.belleusar.com.br'];
const SIZES = ['P', 'M', 'G', 'GG', 'G1', 'G2', 'G3'];
const MAX_PARCELAS = 3;
const MP = 'https://api.mercadopago.com';

function cpfOk(c) { c = String(c || '').replace(/\D/g, ''); if (c.length !== 11 || /^(\d)\1{10}$/.test(c)) return ''; const dv = n => { let t = 0; for (let i = 0; i < n; i++) t += +c[i] * (n + 1 - i); const r = (t * 10) % 11; return r === 10 ? 0 : r; }; return dv(9) === +c[9] && dv(10) === +c[10] ? c : ''; }
const ORIGEM = { cep: '74485070', cidade: 'Goiânia', uf: 'GO' };
const PECA = { peso: 0.3, alt: 4, larg: 16, comp: 20 }; // 1 peça embalada (kg, cm), mesma base usada na cotação do frete
const cents = v => Math.round(Number(v) * 100) / 100;
const txt = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f<>]/g, ' ').trim().slice(0, n);
const hojeSP = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());

function regiao(cep) {
  const n = +cep.slice(0, 5);
  if (n >= 74000 && n <= 74999) return 'local';
  if ((n >= 72800 && n <= 72999) || (n >= 73700 && n <= 76799)) return 'go';
  if (n < 40000) return 'se'; if (n < 66000) return 'ne'; if (n < 70000) return 'no';
  if (n < 73700) return 'co'; if (n < 78000) return 'no'; if (n < 80000) return 'co'; return 'su';
}
const FRETE_PADRAO = {
  local: { nome: 'Goiânia e região', ops: [['Motoboy / Uber Flash', 12, 'no mesmo dia'], ['Retirada combinada', 0, 'a combinar']] }
};

// catálogo publicado pela Gestão (o mesmo que o site mostra)
let cache = null, cacheEm = 0;
async function catalogo() {
  if (cache && Date.now() - cacheEm < 60000) return cache;
  const s = await db.doc('publicado/site').get();
  if (!s.exists) throw new Error('catalogo_indisponivel');
  cache = JSON.parse(s.get('json')); cacheEm = Date.now(); return cache;
}
function precoDe(p) {
  const preco = Number(p.p) || 0, promo = Number(p.promo) || 0;
  const em = promo > 0 && promo < preco && (!p.promoAte || hojeSP() <= p.promoAte);
  return em ? promo : preco;
}
function opcoesFrete(D, cep, qtd) {
  const F = D.frete || FRETE_PADRAO; const extra = D.extra != null ? Number(D.extra) || 0 : 4.5;
  const r = F[regiao(cep)]; if (!r) return [];
  return r.ops.filter(o => !(o[0] === 'Mini Envios' && qtd > 1))
    .map(o => ({ nome: o[0], valor: /PAC|SEDEX/.test(o[0]) ? cents(Number(o[1]) + (qtd - 1) * extra) : cents(o[1]), prazo: o[2] }));
}

function cors(req, res) {
  const o = req.get('origin') || '';
  if (ORIGENS.includes(o)) { res.set('Access-Control-Allow-Origin', o); res.set('Vary', 'Origin'); }
  res.set('Access-Control-Allow-Methods', 'POST, OPTIONS'); res.set('Access-Control-Allow-Headers', 'Content-Type');
  res.set('Access-Control-Max-Age', '3600');
  if (req.method === 'OPTIONS') { res.status(204).send(''); return true; }
  if (req.method !== 'POST' || !ORIGENS.includes(o)) { res.status(403).json({ erro: 'origem' }); return true; }
  return false;
}
const falha = (res, cod, msg) => res.status(cod).json({ erro: msg });

ff.http('checkout', async (req, res) => {
  if (cors(req, res)) return;
  try {
    const b = req.body || {};
    const D = await catalogo();
    const prods = (D.produtos || []).filter(p => p.ativo !== false);
    const itensIn = Array.isArray(b.itens) ? b.itens.slice(0, 20) : [];
    if (!itensIn.length) return falha(res, 400, 'Sacola vazia.');

    const itens = [];
    for (const it of itensIn) {
      const p = prods.find(x => x.id === it.id);
      if (!p) return falha(res, 409, 'Uma peça da sacola saiu do catálogo. Atualize a página.');
      const cores = p.cores && p.cores.length ? p.cores : [['Única', '', '', []]];
      const c = cores.find(k => (k[0] || 'Única') === it.cor) || (cores.length === 1 ? cores[0] : null);
      if (!c) return falha(res, 409, `Cor indisponível em ${p.n}.`);
      if (!SIZES.includes(it.tam)) return falha(res, 400, 'Tamanho inválido.');
      if (!(c[3] || []).includes(it.tam)) return falha(res, 409, `${p.n} tam. ${it.tam} é por encomenda: finalize esse pelo WhatsApp.`);
      const q = Math.max(1, Math.min(5, parseInt(it.q) || 1));
      const est = await db.doc('estoque/' + p.id).get();
      const eq = est.exists && est.get('cores') && est.get('cores')[c[0] || 'Única'];
      if (eq && (Number(eq[it.tam]) || 0) < q) return falha(res, 409, `${p.n} ${c[0] || ''} tam. ${it.tam} acabou de esgotar. Escolha outro tamanho ou encomende pelo WhatsApp.`);
      itens.push({ id: p.id, nome: p.n, cor: c[0] || 'Única', tam: it.tam, q, preco: cents(precoDe(p)) });
    }
    // junta repetidos
    const junt = [];
    itens.forEach(i => { const j = junt.find(x => x.id === i.id && x.cor === i.cor && x.tam === i.tam); j ? j.q = Math.min(5, j.q + i.q) : junt.push(i); });
    const qtd = junt.reduce((a, i) => a + i.q, 0);

    const cep = String(b.cep || '').replace(/\D/g, '');
    if (cep.length !== 8) return falha(res, 400, 'CEP inválido.');
    const ops = opcoesFrete(D, cep, qtd);
    const fr = ops.find(o => o.nome === b.frete);
    if (!fr) return falha(res, 400, 'Escolha uma opção de frete.');

    const c = b.cliente || {};
    const cli = { nome: txt(c.nome, 80), email: txt(c.email, 120).toLowerCase(), whatsapp: String(c.whatsapp || '').replace(/\D/g, '').slice(0, 13), cpf: cpfOk(c.cpf) };
    if (!cli.cpf) return falha(res, 400, 'Confira o CPF: ele é necessário para a nota fiscal.');
    if (cli.nome.length < 3 || !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/.test(cli.email) || cli.whatsapp.length < 10) return falha(res, 400, 'Confira nome, e-mail e WhatsApp.');
    const retirada = fr.valor === 0 && /Retirada/i.test(fr.nome);
    const e = b.endereco || {};
    const end = retirada ? null : { cep, rua: txt(e.rua, 120), numero: txt(e.numero, 15), complemento: txt(e.complemento, 60), bairro: txt(e.bairro, 60), cidade: txt(e.cidade, 60), uf: txt(e.uf, 2).toUpperCase() };
    if (end && (!end.rua || !end.numero || !end.bairro || !end.cidade || end.uf.length !== 2)) return falha(res, 400, 'Confira o endereço de entrega.');
    if (b.consentimento !== true) return falha(res, 400, 'É preciso aceitar o uso dos dados para a entrega.');

    const subtotal = cents(junt.reduce((a, i) => a + i.preco * i.q, 0));
    const total = cents(subtotal + fr.valor);
    const ref = db.collection('pedidos').doc();
    const pedido = {
      numero: ref.id.slice(0, 6).toUpperCase(), status: 'aguardando_pagamento', itens: junt,
      frete: { nome: fr.nome, valor: fr.valor, prazo: fr.prazo, cep, regiao: regiao(cep), origem: ORIGEM, pacote: { pecas: qtd, pesoKg: cents(PECA.peso * qtd), altCm: PECA.alt * Math.min(qtd, 4), largCm: PECA.larg, compCm: PECA.comp }, valorDeclarado: subtotal }, subtotal, total,
      cliente: cli, endereco: end, criadoEm: FieldValue.serverTimestamp()
    };

    const pref = {
      items: junt.map(i => ({ id: i.id, title: `${i.nome} – ${i.cor}, ${i.tam}`.slice(0, 250), quantity: i.q, unit_price: i.preco, currency_id: 'BRL', category_id: 'fashion' })),
      shipments: { cost: fr.valor, mode: 'not_specified' },
      payer: { name: cli.nome.split(' ')[0], surname: cli.nome.split(' ').slice(1).join(' '), email: cli.email, identification: { type: 'CPF', number: cli.cpf } },
      external_reference: ref.id,
      payment_methods: { installments: MAX_PARCELAS, excluded_payment_types: [{ id: 'ticket' }] },
      back_urls: { success: `${SITE}/checkout.html?r=ok&p=${ref.id}`, pending: `${SITE}/checkout.html?r=pendente&p=${ref.id}`, failure: `${SITE}/checkout.html?r=erro&p=${ref.id}` },
      auto_return: 'approved', statement_descriptor: 'BELLEUSAR',
      notification_url: `${process.env.WEBHOOK_URL}?p=${ref.id}`,
      expires: true, date_of_expiration: new Date(Date.now() + 48 * 3600e3).toISOString()
    };
    const r = await fetch(`${MP}/checkout/preferences`, { method: 'POST', headers: { Authorization: `Bearer ${process.env.MP_TOKEN}`, 'Content-Type': 'application/json', 'X-Idempotency-Key': ref.id }, body: JSON.stringify(pref) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.init_point) { console.error('mp_preferencia', r.status, j && j.message); return falha(res, 502, 'Não foi possível abrir o pagamento agora. Tente de novo ou finalize pelo WhatsApp.'); }
    pedido.mpPreferencia = j.id;
    await ref.set(pedido);
    res.json({ url: j.init_point, numero: pedido.numero, total, pedido: ref.id });
  } catch (err) {
    console.error('checkout', err && err.message);
    falha(res, 500, 'Erro ao processar o pedido. Tente de novo ou finalize pelo WhatsApp.');
  }
});

const STATUS = { approved: 'pago', authorized: 'pago', in_process: 'em_analise', pending: 'aguardando_pagamento', rejected: 'recusado', cancelled: 'cancelado', refunded: 'devolvido', charged_back: 'contestado' };

// atualiza o pedido a partir de um pagamento consultado no Mercado Pago (fonte da verdade).
// Na primeira aprovação, baixa o estoque (coleção estoque) e, se algum tamanho zerar, tira ele da pronta entrega no site.
async function aplicaPagamento(ref, p) {
  let resultado = null;
  await db.runTransaction(async t => {
    const s = await t.get(ref); if (!s.exists) return;
    const ped = s.data();
    const valorOk = Math.abs(Number(p.transaction_amount) - Number(ped.total)) < 0.02;
    let st = STATUS[p.status] || 'aguardando_pagamento';
    if (st === 'pago' && !valorOk) st = 'conferir_valor';
    const travado = ['enviado', 'entregue'].includes(ped.status);
    const up = { status: travado ? ped.status : st, mpPagamento: String(p.id), mpStatus: String(p.status), metodo: String(p.payment_type_id || ''), parcelas: Number(p.installments) || 1, valorPago: Number(p.transaction_amount) || 0, atualizadoEm: FieldValue.serverTimestamp() };
    const pagoAgora = (st === 'pago' || st === 'conferir_valor') && !ped.estoqueBaixado;
    // leituras (todas antes das gravações)
    let estDocs = {}, site = null;
    if (pagoAgora) {
      const ids = [...new Set((ped.itens || []).map(i => i.id))];
      for (const id of ids) { const e = await t.get(db.doc('estoque/' + id)); if (e.exists) estDocs[id] = e.data(); }
      if (Object.keys(estDocs).length) site = await t.get(db.doc('publicado/site'));
    }
    // gravações
    if (pagoAgora) {
      const falta = [], zerou = [];
      for (const i of ped.itens || []) {
        const e = estDocs[i.id]; const q = e && e.cores && e.cores[i.cor]; if (!q) continue;
        const tem = Number(q[i.tam]) || 0;
        if (tem < i.q) falta.push(`${i.nome} ${i.cor} ${i.tam} (tinha ${tem})`);
        q[i.tam] = Math.max(0, tem - i.q); if (q[i.tam] === 0) zerou.push(i);
      }
      for (const id of Object.keys(estDocs)) t.set(db.doc('estoque/' + id), { cores: estDocs[id].cores, atualizadoEm: FieldValue.serverTimestamp() }, { merge: true });
      if (zerou.length && site && site.exists) {
        const D = JSON.parse(site.get('json'));
        zerou.forEach(i => { const pr = (D.produtos || []).find(x => x.id === i.id); const c = pr && (pr.cores || []).find(k => (k[0] || 'Única') === i.cor); if (c) c[3] = (c[3] || []).filter(tm => tm !== i.tam); });
        t.update(db.doc('publicado/site'), { json: JSON.stringify(D), atualizadoEm: FieldValue.serverTimestamp(), por: 'baixa automática de estoque' });
      }
      up.estoqueBaixado = true; if (falta.length) up.faltouEstoque = falta.join('; ');
    }
    if (st === 'pago' && !ped.pagoEm) up.pagoEm = FieldValue.serverTimestamp();
    t.update(ref, up); resultado = up.status;
  });
  return resultado;
}

// aviso do Mercado Pago: nunca confia no corpo da mensagem, consulta o pagamento direto na API
ff.http('mpWebhook', async (req, res) => {
  try {
    const tipo = req.query.type || req.query.topic || (req.body && (req.body.type || req.body.topic));
    const id = String((req.body && req.body.data && req.body.data.id) || req.query['data.id'] || req.query.id || '').replace(/\D/g, '');
    if (!/payment/.test(String(tipo)) || !id) return res.status(200).send('ok');
    const r = await fetch(`${MP}/v1/payments/${id}`, { headers: { Authorization: `Bearer ${process.env.MP_TOKEN}` } });
    if (!r.ok) { console.error('mp_pagamento', r.status); return res.status(200).send('ok'); }
    const p = await r.json();
    const pid = String(p.external_reference || '');
    if (!/^[A-Za-z0-9]{20}$/.test(pid)) return res.status(200).send('ok');
    await aplicaPagamento(db.collection('pedidos').doc(pid), p);
    res.status(200).send('ok');
  } catch (err) { console.error('webhook', err && err.message); res.status(500).send('erro'); }
});

// status de um pedido para a cliente acompanhar: só número, etapa, datas e rastreio (nada pessoal).
// Se ainda consta como não pago, confere direto no Mercado Pago (caso o aviso tenha atrasado).
async function confereNoMP(ref, ped) {
  const r = await fetch(`${MP}/v1/payments/search?external_reference=${ref.id}&sort=date_created&criteria=desc&limit=5`, { headers: { Authorization: `Bearer ${process.env.MP_TOKEN}` } });
  if (!r.ok) return ped.status;
  const L = ((await r.json()).results || []);
  const p = L.find(x => x.status === 'approved') || L[0]; if (!p) return ped.status;
  return (await aplicaPagamento(ref, p)) || ped.status;
}
const iso = t => t && t.toDate ? t.toDate().toISOString() : null;
ff.http('status', async (req, res) => {
  const o = req.get('origin') || '';
  if (ORIGENS.includes(o)) { res.set('Access-Control-Allow-Origin', o); res.set('Vary', 'Origin'); }
  res.set('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') { res.set('Access-Control-Allow-Methods', 'GET'); return res.status(204).send(''); }
  try {
    const id = String(req.query.p || '');
    if (!/^[A-Za-z0-9]{20}$/.test(id)) return res.status(400).json({ erro: 'pedido' });
    const ref = db.collection('pedidos').doc(id); let s = await ref.get();
    if (!s.exists) return res.status(404).json({ erro: 'pedido' });
    let ped = s.data();
    const criado = ped.criadoEm && ped.criadoEm.toMillis ? ped.criadoEm.toMillis() : 0;
    if (['aguardando_pagamento', 'em_analise', 'expirado'].includes(ped.status) && Date.now() - criado < 3 * 864e5) { await confereNoMP(ref, ped); s = await ref.get(); ped = s.data(); }
    const st = ped.status;
    const pub = { aguardando_pagamento: 'aguardando', em_analise: 'aguardando', pago: 'aprovado', conferir_valor: 'aprovado', enviado: 'enviado', entregue: 'entregue' }[st] || 'nao_aprovado';
    res.json({ numero: ped.numero, status: pub, retirada: !ped.endereco, modalidade: (ped.frete || {}).nome || '', prazo: (ped.frete || {}).prazo || '', rastreio: ped.rastreio || '', datas: { pedido: iso(ped.criadoEm), pago: iso(ped.pagoEm), enviado: iso(ped.enviadoEm), entregue: iso(ped.entregueEm) } });
  } catch (err) { console.error('status', err && err.message); res.status(500).json({ erro: 'tente_de_novo' }); }
});

// atendimento automático no WhatsApp (functions/whatsapp.js)
require('./whatsapp').registra(ff, db);
require('./whatsapp').registraLembrete(ff, db);
// mesma conversa, pela parceira YCloud (functions/ycloud.js)
require('./ycloud').registra(ff, db);
