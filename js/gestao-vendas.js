/* Belle Usar — Vendas e Financeiro da Gestão.
   Tudo aqui é privado: coleções vendas, despesas e financeiro só são lidas pelas sócias (regras do banco).
   Custos e lucro NUNCA vão para publicado/site, que é o arquivo que o site mostra para todo mundo. */
export const SIZES = ['P', 'M', 'G', 'GG', 'G1', 'G2', 'G3'];
export const c2 = v => Math.round((Number(v) || 0) * 100) / 100;
export const PAGOS = ['pago', 'conferir_valor', 'enviado', 'entregue'];
export const CATDESP = ['Anúncios', 'Embalagens', 'Compra de mercadoria', 'Transporte', 'Site e sistemas', 'Custos fixos', 'Impostos', 'Retirada das sócias', 'Outros'];
const FORA_DO_LUCRO = ['Compra de mercadoria', 'Retirada das sócias'];
export const ymd = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d);
const br = s => String(s || '').split('-').reverse().join('/');
const corN = c => c[0] || 'Única';

// ---------- contas ----------
const custoItem = (i, fin) => { const v = i.custo != null ? i.custo : (fin.custos || {})[i.id]; return v == null || v === '' ? null : Number(v); };
export function linhaVenda(x, tipo, fin) {
  const site = tipo === 'site', itens = x.itens || [];
  const itensC = itens.map((i, k) => ({ ...i, q: i.q || 1, custo: custoItem(site && x.custoItens ? { ...i, custo: x.custoItens[k] } : i, fin) }));
  const produtos = c2(itensC.reduce((a, i) => a + i.preco * i.q, 0)) - c2(x.desconto);
  const frete = c2(site ? (x.frete || {}).valor : x.freteCobrado), total = c2(produtos + frete);
  const custo = c2(itensC.reduce((a, i) => a + (i.custo || 0) * i.q, 0));
  const tx = fin.taxas || {}, pct = { bank_transfer: tx.pix, credit_card: tx.credito, debit_card: tx.debito }[x.metodo] || 0;
  const taxa = site ? c2(total * pct / 100) : c2(x.taxa);
  const fretePago = c2(x.fretePago != null ? x.fretePago : frete), embalagem = c2(fin.embalagem);
  const dt = site ? (x.pagoEm || x.criadoEm) : null;
  return { id: x.id, tipo, numero: site ? x.numero : 'V-' + String(x.id).slice(0, 5).toUpperCase(), data: site ? (dt && dt.toDate ? ymd(dt.toDate()) : '') : x.data,
    canal: site ? 'Site' : x.canal, metodo: site ? ({ bank_transfer: 'Pix', credit_card: 'Crédito', debit_card: 'Débito' }[x.metodo] || '') : x.metodo, itens: itensC, pecas: itensC.reduce((a, i) => a + i.q, 0),
    produtos: c2(produtos), frete, total, custo, semCusto: itensC.some(i => i.custo == null), taxa, fretePago, embalagem, lucro: c2(total - custo - taxa - fretePago - embalagem),
    entregue: x.status === 'entregue', fora: !!x.naoContar, divulgacao: x.divulgacao || '' };
}
// ---------- preço sugerido ----------
// preço = (custo da peça + embalagem + anúncio por venda + parte dos fixos) ÷ (1 − taxa% − imposto% − lucro desejado%)
export function base(fin) {
  const P = fin.precos || {}, t = fin.taxas || {}, fixos = c2((fin.fixos || []).reduce((a, f) => a + (Number(f.valor) || 0), 0)), pm = Number(P.pecasMes) || 0;
  return { fixos, pecasMes: pm, fixoPeca: pm ? c2(fixos / pm) : 0, taxa: Math.max(0, Number(t.pix) || 0, Number(t.credito) || 0, Number(t.debito) || 0), imposto: Number(P.imposto) || 0, anuncio: Number(P.anuncio) || 0, lucro: P.lucro == null ? 20 : Number(P.lucro), embalagem: Number(fin.embalagem) || 0 };
}
export function precifica(custo, preco, fin) {
  const b = base(fin), v = (b.taxa + b.imposto) / 100, soma = Number(custo) + b.embalagem + b.anuncio + b.fixoPeca, div = 1 - v - b.lucro / 100;
  const minimo = v < 1 ? Math.ceil(c2(soma) / (1 - v) * 100 - 1e-6) / 100 : null, conta = div > 0 ? soma / div : null;
  const sobra = c2(preco * (1 - v) - soma);
  return { minimo, sugerido: conta == null ? null : c2(Math.max(0, Math.ceil(conta - 0.9 - 1e-9)) + 0.9), sobra, margem: preco > 0 ? sobra / preco : 0, markup: custo > 0 ? preco / custo : null, markupSug: conta != null && custo > 0 ? conta / custo : null };
}
export function resumo(linhas, despesas) {
  const L = linhas.filter(l => !l.fora), s = k => c2(L.reduce((a, l) => a + l[k], 0));
  const dg = c2(despesas.filter(d => !FORA_DO_LUCRO.includes(d.categoria)).reduce((a, d) => a + Number(d.valor), 0));
  const soma = cat => c2(despesas.filter(d => d.categoria === cat).reduce((a, d) => a + Number(d.valor), 0));
  const r = { vendas: L.length, pecas: s('pecas'), faturamento: s('total'), produtos: s('produtos'), custo: s('custo'), taxas: s('taxa'), fretePago: s('fretePago'), embalagem: s('embalagem'), despesas: dg, compras: soma('Compra de mercadoria'), retiradas: soma('Retirada das sócias'), semCusto: L.filter(l => l.semCusto).length };
  r.lucro = c2(r.faturamento - r.custo - r.taxas - r.fretePago - r.embalagem - r.despesas);
  r.margem = r.faturamento ? r.lucro / r.faturamento : 0; r.ticket = r.vendas ? c2(r.faturamento / r.vendas) : 0;
  return r;
}
// soma por peça, canal, fornecedor e data (dia ou mês)
export function agrupa(linhas, fin, porMes) {
  const G = { peca: {}, canal: {}, forn: {}, tempo: {} }, L = linhas.filter(l => !l.fora);
  const add = (o, n, v) => { const x = o[n] || (o[n] = { pecas: 0, valor: 0, lucro: 0, vendas: 0, semCusto: false }); for (const c in v) c === 'semCusto' ? x.semCusto = x.semCusto || v[c] : x[c] = c2(x[c] + v[c]); };
  L.forEach(l => {
    add(G.canal, l.canal, { pecas: l.pecas, valor: l.total, vendas: 1 }); add(G.tempo, porMes ? l.data.slice(0, 7) : l.data, { pecas: l.pecas, valor: l.total, vendas: 1 });
    const bruto = l.itens.reduce((a, i) => a + i.preco * i.q, 0), f = bruto ? l.produtos / bruto : 0; // desconto dividido entre as peças
    l.itens.forEach(i => { const valor = c2(i.preco * i.q * f), v = { pecas: i.q, valor, lucro: c2(valor - (i.custo || 0) * i.q), semCusto: i.custo == null }; add(G.peca, i.nome, v); add(G.forn, ((fin.fornecedores || {})[i.id] || {}).nome || 'Sem fornecedor', v); });
  });
  const ord = o => Object.entries(o).sort((a, b) => b[1].valor - a[1].valor);
  return { peca: ord(G.peca), canal: ord(G.canal), forn: ord(G.forn), tempo: Object.entries(G.tempo).sort((a, b) => a[0] < b[0] ? -1 : 1) };
}
// Passa a quantidade do estoque para o que o site anuncia. soReduz: nunca aumenta sozinho (aumento só com Publicar ou venda desfeita).
export function estoqueNoSite(D, est, emPromo, soReduz) {
  let mudou = false;
  (D.produtos || []).forEach(p => {
    const e = est[p.id]; if (!e || !e.cores) return;
    (p.cores || []).forEach(c => {
      const q = e.cores[corN(c)]; if (!q) return; const antes = JSON.stringify([c[3], c[4]]);
      const n = t => Math.max(0, Number(q[t]) || 0);
      c[3] = SIZES.filter(t => n(t) > 0 && (!soReduz || (c[3] || []).includes(t)));
      if (c[4] || (!soReduz && p.liquida && emPromo(p))) c[4] = Object.fromEntries(c[3].map(t => [t, soReduz && c[4] && c[4][t] != null ? Math.min(n(t), Number(c[4][t])) : n(t)]));
      if (JSON.stringify([c[3], c[4]]) !== antes) mudou = true;
    });
  });
  return mudou;
}
// soma (sinal +1) ou tira (-1) itens do estoque; devolve o que faltou e o que mexeu
export function mexeEstoque(est, itens, sinal) {
  const falta = [], baixas = [];
  itens.forEach(i => {
    const q = est[i.id] && est[i.id].cores && est[i.id].cores[i.cor]; if (!q) return; // peça sem quantidade cadastrada
    const tem = Number(q[i.tam]) || 0;
    if (sinal < 0 && tem < i.q) { falta.push(`${i.nome} · ${i.cor} · ${i.tam}: ${tem ? 'só tem ' + tem : 'não tem'} no estoque`); return; }
    q[i.tam] = tem + sinal * i.q; baixas.push({ id: i.id, nome: i.nome, cor: i.cor, tam: i.tam, q: i.q });
  });
  return { falta, baixas };
}

// o que o pedido do site realmente tirou do estoque (se faltou peça na hora, tirou menos do que a quantidade pedida)
export function baixadoDoPedido(x) {
  if (!x.estoqueBaixado) return [];
  const f = String(x.faltouEstoque || '');
  return (x.itens || []).map(i => {
    const q = i.q || 1, a = `${i.nome} ${i.cor} ${i.tam} (tinha `, k = f.indexOf(a);
    if (f.includes(`${i.nome} · ${i.cor} · ${i.tam}:`)) return { ...i, q: 0 };
    return { ...i, q: k < 0 ? q : Math.min(q, Math.max(0, parseInt(f.slice(k + a.length)) || 0)) };
  }).filter(i => i.q > 0);
}

// ---------- planilha .xlsx (sem biblioteca externa) ----------
const X = t => String(t ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const col = n => { let s = ''; for (n++; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; };
// célula: texto | número | {v, s: 'rs'|'pc'|'t'|'d', f: fórmula}
function folha(linhas, larg, congela) {
  const E = { n: 0, t: 1, rs: 2, pc: 3, d: 4, b: 5, brs: 6 };
  const cel = (v, r, c) => { if (v == null || v === '') return ''; const o = typeof v === 'object' ? v : { v }; const ref = col(c) + (r + 1), st = E[o.s] || 0;
    return typeof o.v === 'number' ? `<c r="${ref}" s="${st}">${o.f ? `<f>${X(o.f)}</f>` : ''}<v>${o.v}</v></c>` : `<c r="${ref}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${X(o.v)}</t></is></c>`; };
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0">${congela ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' : ''}</sheetView></sheetViews><cols>${larg.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${linhas.map((l, r) => `<row r="${r + 1}">${l.map((v, c) => cel(v, r, c)).join('')}</row>`).join('')}</sheetData></worksheet>`;
}
function zip(arqs) {
  const T = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = b => { let c = ~0; for (const x of b) c = T[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
  const en = new TextEncoder(), pts = [], cen = []; let pos = 0;
  const cab = (n, f) => { const b = new Uint8Array(n); f(new DataView(b.buffer)); return b; };
  arqs.forEach(([nome, txt]) => {
    const n = en.encode(nome), d = en.encode(txt), k = crc(d), off = pos;
    const l = cab(30, v => { v.setUint32(0, 0x04034b50, true); v.setUint16(4, 20, true); v.setUint16(6, 0x800, true); v.setUint16(12, 0x21, true); v.setUint32(14, k, true); v.setUint32(18, d.length, true); v.setUint32(22, d.length, true); v.setUint16(26, n.length, true); });
    pts.push(l, n, d); pos += 30 + n.length + d.length;
    cen.push(cab(46, v => { v.setUint32(0, 0x02014b50, true); v.setUint16(4, 20, true); v.setUint16(6, 20, true); v.setUint16(8, 0x800, true); v.setUint16(14, 0x21, true); v.setUint32(16, k, true); v.setUint32(20, d.length, true); v.setUint32(24, d.length, true); v.setUint16(28, n.length, true); v.setUint32(42, off, true); }), n);
  });
  const tam = cen.reduce((a, b) => a + b.length, 0);
  return new Blob([...pts, ...cen, cab(22, v => { v.setUint32(0, 0x06054b50, true); v.setUint16(8, arqs.length, true); v.setUint16(10, arqs.length, true); v.setUint32(12, tam, true); v.setUint32(16, pos, true); })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
export function planilha({ linhas, despesas, r, estoque, periodo, precos = [] }) {
  const rs = v => ({ v: c2(v), s: 'rs' }), t = v => ({ v, s: 't' });
  const V = linhas.filter(l => !l.fora), nv = Math.max(2, V.length + 1), nd = Math.max(2, despesas.length + 1);
  const S = (c, v, s) => ({ v, s: s || 'rs', f: `SUM(Vendas!${c}2:${c}${nv})` });
  const desp = (cat, v) => ({ v, s: 'rs', f: `SUMIF(Despesas!B2:B${nd},"${cat}",Despesas!D2:D${nd})` });
  const Rs = [[{ v: 'Belle Usar: resumo financeiro', s: 'b' }], ['Período', periodo], [],
    ['Vendas', { v: r.vendas, f: `COUNTA(Vendas!A2:A${nv})` }], ['Peças vendidas', S('G', r.pecas, 'n')], [],
    ['Faturamento (com frete)', S('J', r.faturamento)], ['Custo das peças', S('K', r.custo)], ['Taxas de pagamento', S('L', r.taxas)], ['Frete pago', S('M', r.fretePago)], ['Embalagem', S('N', r.embalagem)],
    ['Despesas do período', { v: r.despesas, s: 'rs', f: `SUM(Despesas!D2:D${nd})-B15-B16` }], [{ v: 'Lucro', s: 'b' }, { v: r.lucro, s: 'brs', f: 'B7-B8-B9-B10-B11-B12' }], ['Margem', { v: r.margem, s: 'pc', f: 'IF(B7=0,0,B13/B7)' }],
    ['Compra de mercadoria (não entra no lucro)', desp('Compra de mercadoria', r.compras)], ['Retirada das sócias (não entra no lucro)', desp('Retirada das sócias', r.retiradas)],
    ...(r.semCusto ? [[], [`Atenção: ${r.semCusto} venda(s) têm peça sem custo cadastrado, então o lucro real é menor.`]] : [])];
  const Vs = [['Data', 'Número', 'Canal', 'Pagamento', 'Situação', 'Itens', 'Peças', 'Produtos', 'Frete cobrado', 'Total', 'Custo', 'Taxa', 'Frete pago', 'Embalagem', 'Lucro'].map(t),
    ...V.map((l, i) => [br(l.data), l.numero, l.canal, l.metodo, l.entregue ? 'Entregue' : 'A entregar', l.itens.map(x => `${x.q}x ${x.nome} (${x.cor}, ${x.tam})`).join('; '), l.pecas, rs(l.produtos), rs(l.frete), { v: l.total, s: 'rs', f: `H${i + 2}+I${i + 2}` }, rs(l.custo), rs(l.taxa), rs(l.fretePago), rs(l.embalagem), { v: l.lucro, s: 'rs', f: `J${i + 2}-K${i + 2}-L${i + 2}-M${i + 2}-N${i + 2}` }])];
  const Ds = [['Data', 'Categoria', 'Descrição', 'Valor'].map(t), ...despesas.map(d => [br(d.data), d.categoria, d.descricao, rs(d.valor)])];
  // colunas depois dos tamanhos mudam de letra conforme a quantidade de tamanhos
  const cT = col(1 + SIZES.length), cTot = col(2 + SIZES.length), cCusto = col(3 + SIZES.length), cPreco = col(4 + SIZES.length);
  const Es = [['Peça', 'Cor', ...SIZES, 'Total', 'Custo unit.', 'Preço atual', 'Total a custo', 'Total a preço de venda', 'Fornecedor', 'Localização'].map(t),
    ...estoque.map((e, i) => [e.nome, e.cor, ...SIZES.map(s => e.q[s] || 0), { v: e.total, f: `SUM(C${i + 2}:${cT}${i + 2})` }, e.custo == null ? '' : rs(e.custo), rs(e.preco), { v: c2(e.total * (e.custo || 0)), s: 'rs', f: `${cTot}${i + 2}*N(${cCusto}${i + 2})` }, { v: c2(e.total * e.preco), s: 'rs', f: `${cTot}${i + 2}*${cPreco}${i + 2}` }, e.fornecedor, e.local])];
  const Ps = [['Peça', 'Custo', 'Preço atual', 'Preço mínimo', 'Preço sugerido', 'Sobra por peça', 'Margem', 'Markup'].map(t), ...precos.map((e, i) => { const x = e.x; return x ? [e.nome, rs(e.custo), rs(e.preco), rs(x.minimo), x.sugerido == null ? '' : rs(x.sugerido), rs(x.sobra), { v: x.margem, s: 'pc', f: `IF(C${i + 2}=0,0,F${i + 2}/C${i + 2})` }, x.markup == null ? '' : { v: c2(x.markup), f: `ROUND(C${i + 2}/B${i + 2},2)` }] : [e.nome, 'sem custo', rs(e.preco)]; })];
  const F = [['Resumo', folha(Rs, [44, 22])], ['Vendas', folha(Vs, [12, 11, 13, 12, 12, 55, 8, 13, 13, 13, 13, 11, 12, 12, 13], 1)], ['Despesas', folha(Ds, [12, 24, 44, 14], 1)], ['Estoque', folha(Es, [36, 22, ...SIZES.map(() => 6), 8, 13, 13, 15, 22, 24, 26], 1)], ['Preços', folha(Ps, [36, 13, 13, 14, 15, 15, 10, 10], 1)]];
  const N = 'http://schemas.openxmlformats.org', H = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', o = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
  const xf = (n, f, b) => `<xf numFmtId="${n}" fontId="${f}" fillId="${b || 0}" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/>`;
  return zip([['[Content_Types].xml', `${H}<Types xmlns="${N}/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${o}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${o}.styles+xml"/>${F.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${o}.worksheet+xml"/>`).join('')}</Types>`],
    ['_rels/.rels', `${H}<Relationships xmlns="${N}/package/2006/relationships"><Relationship Id="rId1" Type="${N}/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${H}<workbook xmlns="${N}/spreadsheetml/2006/main" xmlns:r="${N}/officeDocument/2006/relationships"><sheets>${F.map(([n], i) => `<sheet name="${n}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`],
    ['xl/_rels/workbook.xml.rels', `${H}<Relationships xmlns="${N}/package/2006/relationships">${F.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${N}/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId9" Type="${N}/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${H}<styleSheet xmlns="${N}/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="&quot;R$&quot;\\ #,##0.00;[Red]\\-&quot;R$&quot;\\ #,##0.00"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFAC7C6"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="7">${xf(0, 0)}${xf(0, 1, 2)}${xf(164, 0)}${xf(10, 0)}${xf(14, 0)}${xf(0, 1)}${xf(164, 1)}</cellXfs></styleSheet>`],
    ...F.map(([, x], i) => [`xl/worksheets/sheet${i + 1}.xml`, x])]);
}

// ---------- telas ----------
export function criaVendas(k) {
  const { db, fs, $, esc, brl, emPromo } = k;
  const { doc, collection, getDoc, getDocs, query, where, runTransaction, setDoc, addDoc, updateDoc, deleteDoc, serverTimestamp, Timestamp } = fs;
  let FIN = { custos: {}, taxas: {}, embalagem: 0, fornecedores: {}, fixos: [], precos: {} }, per = 'mes', itens = [], ult = null;
  const hoje = () => ymd(new Date()), num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isNaN(n) ? 0 : Math.max(0, c2(n)); };
  const PER = { mes: 'Este mês', ant: 'Mês passado', ano: 'Este ano', tudo: 'Desde o início' };
  function faixa() { const h = hoje(), a = +h.slice(0, 4), m = +h.slice(5, 7); if (per === 'ant') { const A = m === 1 ? a - 1 : a, Me = String(m === 1 ? 12 : m - 1).padStart(2, '0'); return [`${A}-${Me}-01`, `${A}-${Me}-31`]; } return per === 'mes' ? [h.slice(0, 8) + '01', '9999-12-31'] : per === 'ano' ? [`${a}-01-01`, '9999-12-31'] : ['0000-01-01', '9999-12-31']; }
  const erroTxt = e => e && e.humano ? e.message : 'Não salvou (' + ((e && (e.code || e.message)) || 'erro') + '). Confira a internet e tente de novo.';

  // mexe no estoque, no número anunciado e no registro da venda de uma vez só: ou grava tudo, ou nada
  async function comEstoque(lista, sinal, grava, le) {
    const ids = [...new Set(lista.map(i => i.id))]; let est;
    await runTransaction(db, async t => {
      const extra = le ? await le(t) : null; if (le && !extra) return;
      est = {}; for (const id of ids) { const s = await t.get(doc(db, 'estoque', id)); if (s.exists()) est[id] = s.data(); }
      const ps = await t.get(doc(db, 'publicado', 'site'));
      const m = mexeEstoque(est, lista, sinal);
      if (m.falta.length && !(extra && extra.aceitaFalta)) throw Object.assign(new Error(m.falta.join('. ') + '. Se for encomenda, marque "É encomenda".'), { humano: true });
      for (const id of new Set(m.baixas.map(b => b.id))) t.set(doc(db, 'estoque', id), { cores: est[id].cores, atualizadoEm: serverTimestamp() }, { merge: true });
      if (ps.exists()) { const S = JSON.parse(ps.data().json); if (estoqueNoSite(S, est, emPromo, sinal < 0)) t.set(doc(db, 'publicado', 'site'), { json: JSON.stringify(S), atualizadoEm: serverTimestamp(), por: 'baixa automática de estoque' }, { merge: true }); }
      grava(t, m, extra);
    });
    if (est) k.atualizaLocal(D => estoqueNoSite(D, est, emPromo, sinal < 0));
  }
  // confere se o site anuncia mais do que existe (venda paga no site já baixou o estoque)
  async function sincroniza() {
    const s = await getDocs(collection(db, 'estoque')), est = {}; s.docs.forEach(d => est[d.id] = d.data());
    await runTransaction(db, async t => { const r = doc(db, 'publicado', 'site'), p = await t.get(r); if (!p.exists()) return; const S = JSON.parse(p.data().json); if (estoqueNoSite(S, est, emPromo, true)) t.set(r, { json: JSON.stringify(S), atualizadoEm: serverTimestamp(), por: 'baixa automática de estoque' }, { merge: true }); });
    k.atualizaLocal(D => estoqueNoSite(D, est, emPromo, true));
  }
  // pedido do site marcado como entregue: guarda o custo do dia e, se o estoque ainda não tinha baixado, baixa agora (uma vez só)
  async function entrega(x) {
    await lerFin(); const r = doc(db, 'pedidos', x.id);
    const custoItens = (x.itens || []).map(i => custoItem(i, FIN)), base = { status: 'entregue', atualizadoEm: serverTimestamp(), entregueEm: serverTimestamp(), ...(custoItens.every(v => v != null) ? { custoItens } : {}) };
    const s = await getDoc(r);
    if (s.data().estoqueBaixado) return updateDoc(r, base);
    let feito = false;
    await comEstoque((x.itens || []).map(i => ({ ...i, q: i.q || 1 })), -1, (t, m) => { feito = true; t.update(r, { ...base, estoqueBaixado: true, ...(m.falta.length ? { faltouEstoque: m.falta.join('; ') } : {}) }); },
      async t => (await t.get(r)).data().estoqueBaixado ? null : { aceitaFalta: true });
    if (!feito) await updateDoc(r, base);
  }
  // tira o pedido do quadro. O registro fica guardado: se a cliente ainda pagar pelo link, o aviso do Mercado Pago traz o pedido de volta
  async function excluiPedido(x, devolve) {
    const r = doc(db, 'pedidos', x.id), lista = devolve ? baixadoDoPedido(x) : [];
    await comEstoque(lista, 1, t => t.update(r, { status: 'cancelado', excluido: true, statusAntes: x.status, excluidoEm: serverTimestamp(), excluidoPor: k.usuario(), atualizadoEm: serverTimestamp(), ...(devolve && x.estoqueBaixado ? { estoqueBaixado: false, faltouEstoque: '' } : {}) }),
      async t => { const s = await t.get(r), a = s.exists() ? s.data() : null; if (!a || a.status !== x.status || !!a.estoqueBaixado !== !!x.estoqueBaixado) throw Object.assign(new Error('Este pedido acabou de mudar de situação. Feche e confira de novo antes de excluir.'), { humano: true }); return {}; });
  }
  async function lerFin() { const s = await getDoc(doc(db, 'financeiro', 'config')); if (s.exists()) FIN = { custos: {}, taxas: {}, embalagem: 0, fornecedores: {}, fixos: [], precos: {}, ...s.data() }; return FIN; }
  // custo e fornecedor da peça: ficam só em financeiro/config, nunca no catálogo que o site lê
  async function privado(id) { await lerFin(); const nomes = {}; Object.values(FIN.fornecedores).forEach(f => { if (f && f.nome) nomes[f.nome] = f.local || nomes[f.nome] || ''; }); return { custo: FIN.custos[id] ?? null, ...(FIN.fornecedores[id] || {}), compra: (FIN.compras || {})[id] || null, nomes }; }
  // conta do preço para o cadastro da peça (usa os custos da loja do Financeiro)
  const conta = (custo, preco) => ({ b: base(FIN), x: precifica(custo, preco, FIN), falta: [!(FIN.fixos || []).length && 'custos fixos', !(Number(FIN.embalagem) > 0) && 'embalagem', !base(FIN).taxa && 'taxas de pagamento'].filter(Boolean) });
  const gravaPrivado = (id, v) => setDoc(doc(db, 'financeiro', 'config'), { custos: { [id]: v.custo == null ? null : c2(v.custo) }, fornecedores: { [id]: { nome: v.nome.trim().slice(0, 80), local: v.local.trim().slice(0, 120) } }, compras: { [id]: v.compra }, atualizadoEm: serverTimestamp(), por: k.usuario() }, { merge: true });
  async function dados(fx) {
    await lerFin(); const [a, b] = fx || faixa(), ini = new Date((a < '2020' ? '2020-01-01' : a) + 'T00:00:00-03:00');
    const [p, v, d] = await Promise.all([getDocs(query(collection(db, 'pedidos'), where('criadoEm', '>=', Timestamp.fromMillis(ini.getTime() - 7 * 864e5)))), getDocs(query(collection(db, 'vendas'), where('data', '>=', a), where('data', '<=', b))), getDocs(query(collection(db, 'despesas'), where('data', '>=', a), where('data', '<=', b)))]);
    const dentro = l => l.data >= a && l.data <= b, D = s => s.docs.map(x => ({ id: x.id, ...x.data() }));
    const linhas = [...D(p).filter(x => PAGOS.includes(x.status)).map(x => linhaVenda(x, 'site', FIN)), ...D(v).map(x => ({ ...linhaVenda(x, 'fora', FIN), baixas: x.baixas || [] }))].filter(dentro).sort((x, y) => x.data < y.data ? 1 : -1);
    const despesas = D(d).sort((x, y) => x.data < y.data ? 1 : -1);
    if (fx) return { linhas }; return ult = { linhas, despesas, r: resumo(linhas, despesas), periodo: PER[per] };
  }
  async function estoqueAtual() {
    const est = await k.lerEstoque(), L = [];
    k.D().produtos.forEach(p => (p.cores && p.cores.length ? p.cores : [['Única']]).forEach(c => { const q = ((est[p.id] || {}).cores || {})[corN(c)]; if (!q) return; const total = SIZES.reduce((a, t) => a + (Number(q[t]) || 0), 0); L.push({ id: p.id, nome: p.n, cor: corN(c), q, total, custo: FIN.custos[p.id] ?? null, fornecedor: (FIN.fornecedores[p.id] || {}).nome || '', local: (FIN.fornecedores[p.id] || {}).local || '', preco: emPromo(p) ? p.promo : p.p }); }));
    return L;
  }
  const seletor = () => `<select id="vper" class="fix" style="width:auto" aria-label="Período">${Object.entries(PER).map(([v, t]) => `<option value="${v}" ${v === per ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  const kpi = (v, t) => `<div class="kpi"><b style="font-size:22px">${v}</b><span>${t}</span></div>`;
  const confirma = (b, t) => { if (b.dataset.conf) return true; b.dataset.conf = 1; b.textContent = t; return false; };

  // ----- aba Vendas -----
  async function vendas() {
    const M = $('#main'), P = k.D().produtos.filter(p => (p.n || '').trim()).sort((a, b) => a.n.localeCompare(b.n, 'pt-BR'));
    M.innerHTML = `<div class="row" style="margin-bottom:12px"><h2>Vendas</h2>${seletor()}</div>
    <div class="card"><h3>Anotar venda feita fora do site</h3><p class="mute">WhatsApp, Instagram ou pessoalmente. Ao salvar, a peça sai do estoque e do número anunciado no site. As vendas pagas no site entram sozinhas: não anote de novo aqui.</p>
     <div class="row"><div style="flex:2 1 200px"><label for="vp">Peça</label><select id="vp"><option value="">Escolha…</option>${P.map(p => `<option value="${esc(p.id)}">${esc(p.n)}${p.ativo === false ? ' (oculta)' : ''}</option>`).join('')}</select></div><div style="flex:1 1 130px"><label for="vc">Cor</label><select id="vc"></select></div><div style="flex:1 1 120px"><label for="vt">Tamanho</label><select id="vt"></select></div><div style="flex:0 1 80px"><label for="vq">Qtd.</label><input id="vq" type="number" min="1" max="99" value="1"></div><div style="flex:0 1 120px"><label for="vv">Preço unit. (R$)</label><input id="vv" type="number" min="0" step="0.01"></div><button class="fix" id="vadd" style="align-self:end">+ Incluir peça</button></div>
     <div id="vit"></div>
     <div class="row"><div style="flex:1 1 130px"><label for="vd">Data</label><input id="vd" type="date" value="${hoje()}" max="${hoje()}"></div><div style="flex:1 1 130px"><label for="vcan">Canal</label><select id="vcan"><option>WhatsApp</option><option>Instagram</option><option>Pessoalmente</option><option>Outro</option></select></div><div style="flex:1 1 200px"><label for="vdiv">Veio de qual divulgação?</label><select id="vdiv"><option value="">Não sei / nenhuma</option></select></div><div style="flex:1 1 130px"><label for="vm">Pagamento</label><select id="vm"><option>Pix</option><option>Dinheiro</option><option>Crédito</option><option>Débito</option></select></div><div style="flex:1 1 110px"><label for="vdesc">Desconto (R$)</label><input id="vdesc" type="number" min="0" step="0.01"></div><div style="flex:1 1 110px"><label for="vfr">Frete cobrado (R$)</label><input id="vfr" type="number" min="0" step="0.01"></div><div style="flex:1 1 110px"><label for="vtx">Taxa da maquininha (%)</label><input id="vtx" type="number" min="0" max="100" step="0.01" placeholder="ex.: 3,5"><span id="vtxr" class="mute" role="status"></span></div></div>
     <div class="row" style="margin-top:10px"><label class="fix" style="margin:0;color:var(--ink)"><input type="checkbox" id="vent" checked> Já foi entregue</label><label class="fix" style="margin:0;color:var(--ink)"><input type="checkbox" id="venc"> É encomenda (não tira do estoque)</label><span></span><b class="fix" id="vtot"></b><button class="pri fix" id="vsal">Salvar venda</button></div><p id="vmsg" class="mute" role="status"></p></div>
    <div id="vlis">Carregando…</div>`;
    if (k.divulgacoes) k.divulgacoes().then(o => { if ($('#vdiv')) $('#vdiv').innerHTML = o; }).catch(() => { });
    const est = await k.lerEstoque(); if (!$('#vp')) return;
    const prod = () => P.find(p => p.id === $('#vp').value), cores = p => p.cores && p.cores.length ? p.cores : [['Única', '', '', []]];
    const tams = () => { const p = prod(); if (!p) { $('#vt').innerHTML = ''; return; } const q = ((est[p.id] || {}).cores || {})[$('#vc').value]; $('#vt').innerHTML = SIZES.map(t => `<option value="${t}">${t}${q ? ` (${Number(q[t]) || 0})` : ''}</option>`).join(''); const c = q && SIZES.find(t => Number(q[t]) > 0); if (c) $('#vt').value = c; };
    $('#vp').onchange = () => { const p = prod(); $('#vc').innerHTML = p ? cores(p).map(c => `<option>${esc(corN(c))}</option>`).join('') : ''; $('#vv').value = p ? (emPromo(p) ? p.promo : p.p) : ''; tams(); };
    $('#vc').onchange = tams;
    // a taxa é digitada em % do total cobrado (com desconto e frete) e guardada em R$ na venda
    const taxaRs = t => c2(Math.max(0, t) * num($('#vtx').value) / 100);
    const tot = () => { const t = c2(itens.reduce((a, i) => a + i.preco * i.q, 0) - num($('#vdesc').value) + num($('#vfr').value)); $('#vtot').textContent = itens.length ? 'Total ' + brl(t) : ''; const tx = taxaRs(t); $('#vtxr').textContent = itens.length && tx ? '= ' + brl(tx) : ''; return t; };
    const mostraIt = () => { $('#vit').innerHTML = itens.length ? `<table style="margin-top:8px">${itens.map((i, n) => `<tr><td>${esc(i.nome)} · ${esc(i.cor)} · <b>${i.tam}</b></td><td class="n">${i.q} × ${brl(i.preco)}</td><td class="n"><button class="peq" data-ti="${n}">Tirar</button></td></tr>`).join('')}</table>` : ''; tot(); };
    const inclui = () => { const p = prod(); if (!p) return false; const i = { id: p.id, nome: p.n, cor: $('#vc').value, tam: $('#vt').value, q: Math.max(1, Math.min(99, parseInt($('#vq').value) || 1)), preco: num($('#vv').value) }; const j = itens.find(x => x.id === i.id && x.cor === i.cor && x.tam === i.tam && x.preco === i.preco); j ? j.q += i.q : itens.push(i); $('#vp').value = ''; $('#vp').onchange(); $('#vq').value = 1; mostraIt(); return true; };
    $('#vadd').onclick = () => { $('#vmsg').textContent = inclui() ? '' : 'Escolha a peça primeiro.'; };
    $('#vit').onclick = e => { const b = e.target.closest('[data-ti]'); if (b) { itens.splice(+b.dataset.ti, 1); mostraIt(); } };
    $('#vdesc').oninput = $('#vfr').oninput = $('#vtx').oninput = tot; mostraIt();
    $('#vsal').onclick = async () => {
      const b = $('#vsal'), msg = $('#vmsg'); if ($('#vp').value) inclui();
      msg.className = 'erro'; if (!itens.length) { msg.textContent = 'Inclua ao menos uma peça.'; return; } if (!$('#vd').value) { msg.textContent = 'Informe a data.'; return; } if (tot() < 0) { msg.textContent = 'O desconto está maior que a venda.'; return; } if (num($('#vtx').value) > 100) { msg.textContent = 'A taxa da maquininha é em porcentagem: use um número até 100.'; return; }
      b.disabled = true; msg.className = 'mute'; msg.textContent = 'Salvando…';
      try {
        await lerFin(); const enc = $('#venc').checked, ref = doc(collection(db, 'vendas'));
        const v = { data: $('#vd').value, canal: $('#vcan').value, divulgacao: $('#vdiv').value, metodo: $('#vm').value, desconto: num($('#vdesc').value), freteCobrado: num($('#vfr').value), taxa: taxaRs(tot()), status: $('#vent').checked ? 'entregue' : 'a_entregar', encomenda: enc, itens: itens.map(i => ({ ...i, custo: FIN.custos[i.id] ?? null })), criadoEm: serverTimestamp(), por: k.usuario() };
        let sem = 0;
        if (enc) await setDoc(ref, { ...v, baixas: [] }); else await comEstoque(itens, -1, (t, m) => { sem = itens.length - m.baixas.length; t.set(ref, { ...v, baixas: m.baixas }); });
        itens = []; await vendas(); $('#vmsg').className = 'ok'; $('#vmsg').textContent = 'Venda salva ✓' + (enc ? '' : sem ? ` ${sem} peça(s) sem quantidade cadastrada: confira a aba Estoque.` : ' Estoque e site atualizados.');
      } catch (e) { msg.className = 'erro'; msg.textContent = erroTxt(e); b.disabled = false; }
    };
    $('#vper').onchange = e => { per = e.target.value; lista(); }; await lista();
  }
  async function lista() {
    const box = $('#vlis'); let x; try { x = await dados(); } catch (e) { if (box) box.innerHTML = `<p class="erro">Não foi possível carregar as vendas (${esc(e.code || e.message)}).</p>`; return; } if (!$('#vlis')) return;
    const r = x.r;
    $('#vlis').innerHTML = `<div class="kpis">${kpi(brl(r.faturamento), 'Faturamento')}${kpi(r.vendas, 'Vendas')}${kpi(r.pecas, 'Peças vendidas')}${kpi(brl(r.ticket), 'Valor médio por venda')}</div>
    <div class="card" style="overflow-x:auto"><h3>Vendas do período</h3>${x.linhas.length ? `<table><tr><th>Data</th><th>Venda</th><th>Itens</th><th>Situação</th><th style="text-align:right">Total</th><th style="text-align:right">Lucro</th><th></th></tr>${x.linhas.map(l => `<tr${l.fora ? ' style="opacity:.5"' : ''}><td>${br(l.data)}</td><td>${esc(l.numero)}<br><span class="mute">${esc(l.canal)} · ${esc(l.metodo)}</span></td><td>${l.itens.map(i => `${i.q}× ${esc(i.nome)} · ${esc(i.cor)} · ${esc(i.tam)}`).join('<br>')}</td><td>${l.fora ? 'Não conta (teste)' : l.entregue ? '<span class="ok">Entregue</span>' : l.tipo === 'fora' ? `<button class="peq" data-ent="${l.id}">Marcar entregue</button>` : 'Em andamento'}</td><td class="n">${brl(l.total)}</td><td class="n">${l.semCusto ? '<span class="mute">falta custo</span>' : brl(l.lucro)}</td><td class="n">${l.tipo === 'fora' ? `<button class="peq perigo" data-des="${l.id}">Desfazer</button>` : `<button class="peq" data-tes="${l.id}">${l.fora ? 'Voltar a contar' : 'É teste'}</button>`}</td></tr>`).join('')}</table>` : '<p class="mute">Nenhuma venda neste período.</p>'}</div>`;
    $('#vlis').onclick = async e => {
      const b = e.target.closest('button'); if (!b) return; const l = ult.linhas.find(z => z.id === (b.dataset.des || b.dataset.ent || b.dataset.tes)); if (!l) return;
      if (b.dataset.des && !confirma(b, 'Confirmar: devolver ao estoque')) return; b.disabled = true;
      try {
        if (b.dataset.ent) await updateDoc(doc(db, 'vendas', l.id), { status: 'entregue', entregueEm: serverTimestamp() });
        else if (b.dataset.tes) await updateDoc(doc(db, 'pedidos', l.id), { naoContar: !l.fora });
        else { const r = doc(db, 'vendas', l.id); if (l.baixas.length) await comEstoque(l.baixas, 1, t => t.delete(r), async t => (await t.get(r)).exists() ? {} : null); else await deleteDoc(r); await vendas(); return; }
        await lista();
      } catch (err) { b.disabled = false; b.textContent = 'Tentar de novo'; const m = $('#vmsg'); if (m) { m.className = 'erro'; m.textContent = erroTxt(err); } }
    };
  }

  function grafico(T, porMes) {
    if (!T.length) return '<p class="mute">Nenhuma venda neste período.</p>';
    const rot = d => porMes ? d.slice(5) + '/' + d.slice(2, 4) : d.slice(8) + '/' + d.slice(5, 7); let D = T;
    if (!porMes) { const o = Object.fromEntries(T), v0 = { valor: 0, vendas: 0 }, a = +T[0][0].slice(0, 4), m = +T[0][0].slice(5, 7), fim = [ymd(new Date()), T[T.length - 1][0]].sort()[1], ult = new Date(a, m, 0).getDate(); D = []; for (let d = 1; d <= ult; d++) { const x = T[0][0].slice(0, 8) + String(d).padStart(2, '0'); if (x <= fim) D.push([x, o[x] || v0]); } }
    const W = 900, H = 150, mx = Math.max(...D.map(d => d[1].valor), 1), bw = Math.min(70, W / D.length), pulo = Math.ceil(D.length / 16);
    return `<svg viewBox="0 0 ${W} ${H + 40}" style="width:100%;height:auto" role="img" aria-label="Faturamento por ${porMes ? 'mês' : 'dia'}"><text x="0" y="12" font-size="12" fill="#7d5560">máximo ${esc(brl(mx))}</text>${D.map(([d, v], i) => { const h = v.valor / mx * H; return `<rect class="barra" x="${i * bw + 1}" y="${H + 20 - h}" width="${Math.max(2, bw - 3)}" height="${h}" rx="2"><title>${rot(d)}: ${esc(brl(v.valor))} em ${v.vendas} venda(s)</title></rect>${i % pulo ? '' : `<text x="${i * bw + bw / 2}" y="${H + 36}" font-size="11" fill="#7d5560" text-anchor="middle">${rot(d)}</text>`}`; }).join('')}</svg>`;
  }
  // ----- aba Financeiro -----
  async function financeiro() {
    const M = $('#main'); M.innerHTML = '<h2>Financeiro</h2><p>Carregando…</p>';
    let x, E; try { x = await dados(); E = await estoqueAtual(); } catch (e) { M.innerHTML = `<h2>Financeiro</h2><p class="erro">Não foi possível carregar (${esc(e.code || e.message)}).</p>`; return; }
    const porMes = per === 'ano' || per === 'tudo', G = agrupa(x.linhas, FIN, porMes);
    const tab = (t, L, lucro) => `<div class="card" style="overflow-x:auto"><h3>${t}</h3>${L.length ? `<table><tr><th></th><th style="text-align:right">Peças</th><th style="text-align:right">Faturamento</th>${lucro ? '<th style="text-align:right">Ganho</th>' : ''}</tr>${L.slice(0, 10).map(([n, v]) => `<tr><td>${esc(n)}</td><td class="n">${v.pecas}</td><td class="n">${brl(v.valor)}</td>${lucro ? `<td class="n">${v.semCusto ? '<span class="mute">falta custo</span>' : brl(v.lucro)}</td>` : ''}</tr>`).join('')}</table>` : '<p class="mute">Sem vendas no período.</p>'}</div>`;
    const b = base(FIN), r = x.r, porP = {}; E.forEach(e => porP[e.id] = (porP[e.id] || 0) + e.total);
    const pecas = E.reduce((a, e) => a + e.total, 0), aCusto = c2(E.reduce((a, e) => a + e.total * (e.custo || 0), 0)), aVenda = c2(E.reduce((a, e) => a + e.total * e.preco, 0));
    const P = k.D().produtos.filter(p => (p.n || '').trim()), falta = P.filter(p => FIN.custos[p.id] == null).length;
    const lin = (t, v, s) => `<tr><td>${t}</td><td class="n">${s ? '<b>' : ''}${brl(v)}${s ? '</b>' : ''}</td></tr>`;
    M.innerHTML = `<div class="row" style="margin-bottom:12px"><h2>Financeiro</h2>${seletor()}<button class="pri fix" id="fx">Baixar planilha (Excel)</button></div>
    ${r.semCusto || falta ? `<div class="aviso">${falta ? `${falta} peça(s) ainda sem custo cadastrado. ` : ''}${r.semCusto ? `${r.semCusto} venda(s) do período têm peça sem custo, então <b>o lucro real é menor</b> do que o mostrado.` : ''} Preencha no fim desta página.</div>` : ''}
    <div class="kpis">${kpi(brl(r.faturamento), 'Faturamento')}${kpi(brl(c2(r.custo + r.taxas + r.fretePago + r.embalagem + r.despesas)), 'Custos e despesas')}${kpi(brl(r.lucro), 'Lucro')}${kpi((r.margem * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '%', 'Margem')}${kpi(r.vendas, 'Vendas')}${kpi(r.pecas, 'Peças vendidas')}${kpi(brl(r.ticket), 'Valor médio por venda')}${kpi(pecas, 'Peças em estoque')}${kpi(brl(aCusto), 'Estoque a custo')}${kpi(brl(aVenda), 'Estoque a preço de venda')}</div>
    <div class="card"><h3>Faturamento por ${porMes ? 'mês' : 'dia'}</h3>${grafico(G.tempo, porMes)}</div>
    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr))">${tab('Peças que mais faturam', G.peca, 1)}${tab('Por canal de venda', G.canal)}${tab('Por fornecedor', G.forn, 1)}</div>
    <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr))"><div class="card"><h3>Como chegamos no lucro</h3><table>${lin('Faturamento (com frete)', r.faturamento, 1)}${lin('− Custo das peças', r.custo)}${lin('− Taxas de pagamento', r.taxas)}${lin('− Frete pago', r.fretePago)}${lin('− Embalagem', r.embalagem)}${lin('− Despesas', r.despesas)}${lin('= Lucro', r.lucro, 1)}</table><p class="mute">Compra de mercadoria (${brl(r.compras)}) e retirada das sócias (${brl(r.retiradas)}) não entram no lucro: a mercadoria já conta como custo quando a peça é vendida.</p></div>
    <div class="card"><h3>Taxas e embalagem</h3><p class="mute">Taxas do Mercado Pago nas vendas do site, em %. Veja as suas no app do Mercado Pago.</p><div class="row">${[['pix', 'Pix'], ['credito', 'Crédito'], ['debito', 'Débito']].map(([c, t]) => `<div><label for="tx_${c}">${t} (%)</label><input id="tx_${c}" type="number" min="0" max="30" step="0.01" value="${FIN.taxas[c] ?? ''}"></div>`).join('')}</div><label for="femb">Embalagem por venda (R$)</label><input id="femb" type="number" min="0" step="0.01" value="${FIN.embalagem || ''}"><button class="pri" id="ftx" style="margin-top:10px">Salvar</button> <span id="ftm" class="mute" role="status"></span></div></div>
    <div class="card"><h3>Despesas</h3><div class="row"><div style="flex:1 1 130px"><label for="dd">Data</label><input id="dd" type="date" value="${hoje()}"></div><div style="flex:1 1 170px"><label for="dc">Categoria</label><select id="dc">${CATDESP.map(c => `<option>${c}</option>`).join('')}</select></div><div style="flex:2 1 180px"><label for="dn">Descrição</label><input id="dn" maxlength="120"></div><div style="flex:1 1 110px"><label for="dv">Valor (R$)</label><input id="dv" type="number" min="0" step="0.01"></div><button class="pri fix" id="dok" style="align-self:end">Incluir</button></div><p id="dm" class="erro" role="status"></p>
     ${x.despesas.length ? `<div style="overflow-x:auto"><table id="dl">${x.despesas.map(d => `<tr><td>${br(d.data)}</td><td>${esc(d.categoria)}</td><td>${esc(d.descricao)}</td><td class="n">${brl(d.valor)}</td><td class="n"><button class="peq perigo" data-dx="${d.id}">Apagar</button></td></tr>`).join('')}</table></div>` : '<p class="mute">Nenhuma despesa neste período.</p>'}</div>
    <div class="card"><h3>Custos da loja e preço sugerido</h3><p class="mute">Anotem aqui o que a loja gasta todo mês e o que cada venda custa. Com isso a página calcula o preço mínimo e o sugerido de cada peça.</p>
     <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(min(340px,100%),1fr))"><div><b>Custos fixos por mês</b><div id="fxl"></div><button class="peq" id="fxa" style="margin-top:6px">+ Custo fixo</button><p class="mute">Exemplos: domínio, internet, celular, contador, MEI, aluguel, assinaturas. Total: <b id="fxt"></b></p></div>
     <div><b>Para calcular o preço</b><div class="row"><div><label for="pm">Peças vendidas por mês</label><input id="pm" type="number" min="0" step="1" value="${FIN.precos.pecasMes || ''}" placeholder="ex.: 20"></div><div><label for="pl">Lucro desejado (%)</label><input id="pl" type="number" min="0" max="90" step="1" value="${b.lucro}"></div></div><div class="row"><div><label for="pa">Anúncio por venda (R$)</label><input id="pa" type="number" min="0" step="0.01" value="${FIN.precos.anuncio || ''}"></div><div><label for="pi">Imposto sobre a venda (%)</label><input id="pi" type="number" min="0" max="60" step="0.01" value="${FIN.precos.imposto || ''}"></div></div><p class="mute">Se o imposto é um valor fixo por mês, anote em custos fixos e deixe a porcentagem vazia. Taxas e embalagem vêm do quadro acima.</p></div></div>
     <button class="pri" id="fps">Salvar e recalcular</button> <span id="fpm" class="mute" role="status"></span>
     ${b.fixos ? `<p style="margin:12px 0 0"><button class="peq" id="fxd">Lançar os fixos deste mês em Despesas</button> <span id="fxm" class="mute" role="status">Os fixos só entram no lucro do mês depois de lançados. Cada mês é lançado uma vez só.</span></p>` : ''}</div>
    <div class="card" style="overflow-x:auto"><h3>Custo, preço e margem das peças</h3><p class="mute">No custo, somem o frete do fornecedor até vocês. Cada peça já carrega ${brl(b.embalagem)} de embalagem, ${brl(b.anuncio)} de anúncio, ${brl(b.fixoPeca)} dos fixos e ${(b.taxa + b.imposto).toLocaleString('pt-BR')}% de taxa e imposto. <b>Mínimo</b>: sem lucro nem prejuízo. <b>Sugerido</b>: com ${b.lucro.toLocaleString('pt-BR')}% de lucro. Nada disso vai para o site.${b.fixos && !b.pecasMes ? ' <span class="erro">Informe as peças vendidas por mês para dividir os custos fixos.</span>' : ''}</p>
     ${100 - b.taxa - b.imposto - b.lucro <= 0 ? '<p class="erro">Lucro, taxa e imposto somam 100% ou mais: não existe preço que feche essa conta.</p>' : ''}<table><tr><th>Peça</th><th>Fornecedor</th><th style="text-align:right">Estoque</th><th>Custo (R$)</th><th style="text-align:right">Preço atual</th><th style="text-align:right">Mínimo</th><th style="text-align:right">Sugerido</th><th style="text-align:right">Sobra</th><th style="text-align:right">Margem</th><th style="text-align:right">Markup</th></tr>${P.map(p => { const pr = emPromo(p) ? p.promo : p.p, c = FIN.custos[p.id], f = FIN.fornecedores[p.id] || {}, z = c == null ? null : precifica(c, pr, FIN), n = v => v == null ? '–' : v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '×'; return `<tr><td>${esc(p.n)}${p.ativo === false ? ' <span class="mute">(oculta)</span>' : ''}</td><td>${esc(f.nome || '–')}${f.local ? `<br><span class="mute">${esc(f.local)}</span>` : ''}</td><td class="n">${porP[p.id] ?? '–'}</td><td><input type="number" min="0" step="0.01" data-cu="${esc(p.id)}" value="${c ?? ''}" style="width:96px" aria-label="Custo de ${esc(p.n)}"></td><td class="n">${brl(pr)}${emPromo(p) ? `<br><span class="mute">sem promoção ${brl(p.p)}</span>` : ''}</td>${z ? `<td class="n">${z.minimo == null ? '–' : brl(z.minimo)}</td><td class="n"><b>${z.sugerido == null ? '–' : brl(z.sugerido)}</b></td><td class="n"><span class="${z.sobra < 0 ? 'erro' : ''}">${brl(z.sobra)}</span></td><td class="n"><span class="${z.margem < 0 ? 'erro' : z.margem * 100 >= b.lucro ? 'ok' : ''}">${(z.margem * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%</span></td><td class="n">${n(z.markup)}</td>` : '<td class="n" colspan="5"><span class="mute">falta o custo</span></td>'}</tr>`; }).join('')}</table><button class="pri" id="fcu" style="margin-top:10px">Salvar custos</button> <span id="fcm" class="mute" role="status"></span></div>`;
    $('#vper').onchange = e => { per = e.target.value; financeiro(); };
    $('#fx').onclick = () => { const a = document.createElement('a'), u = URL.createObjectURL(planilha({ ...x, estoque: E, precos: P.map(p => { const preco = emPromo(p) ? p.promo : p.p, custo = FIN.custos[p.id]; return { nome: p.n, preco, custo, x: custo == null ? null : precifica(custo, preco, FIN) }; }) })); a.href = u; a.download = `belle-usar-financeiro-${hoje()}.xlsx`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000); };
    const salva = async (parte, m) => { try { await setDoc(doc(db, 'financeiro', 'config'), { ...parte, atualizadoEm: serverTimestamp(), por: k.usuario() }, { merge: true }); await financeiro(); const s = $(m); if (s) s.textContent = 'Salvo ✓'; } catch (e) { $(m).textContent = erroTxt(e); } };
    $('#ftx').onclick = () => salva({ taxas: { pix: num($('#tx_pix').value), credito: num($('#tx_credito').value), debito: num($('#tx_debito').value) }, embalagem: num($('#femb').value) }, '#ftm');
    $('#fcu').onclick = () => { const c = {}; M.querySelectorAll('[data-cu]').forEach(i => c[i.dataset.cu] = i.value === '' ? null : num(i.value)); salva({ custos: c }, '#fcm'); };
    let FX = (FIN.fixos || []).map(f => ({ ...f }));
    const totFx = () => { $('#fxt').textContent = brl(FX.reduce((a, f) => a + num(f.valor), 0)); };
    const desFx = () => { $('#fxl').innerHTML = FX.map((f, i) => `<div class="row" style="margin-top:6px"><input data-fn="${i}" value="${esc(f.nome)}" maxlength="60" placeholder="Nome" aria-label="Nome do custo fixo" style="flex:2"><input data-fv="${i}" type="number" min="0" step="0.01" value="${f.valor || ''}" placeholder="R$" aria-label="Valor por mês"><button class="peq perigo fix" data-fr="${i}" aria-label="Tirar">✕</button></div>`).join('') || '<p class="mute">Nenhum ainda.</p>'; totFx(); };
    $('#fxl').oninput = e => { const d = e.target.dataset; if (d.fn != null) FX[+d.fn].nome = e.target.value; if (d.fv != null) FX[+d.fv].valor = e.target.value; totFx(); };
    $('#fxl').onclick = e => { const q = e.target.closest('[data-fr]'); if (q) { FX.splice(+q.dataset.fr, 1); desFx(); } };
    $('#fxa').onclick = () => { FX.push({ nome: '', valor: '' }); desFx(); const q = M.querySelectorAll('[data-fn]'); q[q.length - 1].focus(); }; desFx();
    $('#fps').onclick = () => { const L = FX.filter(f => String(f.nome).trim() || num(f.valor)); if (L.some(f => !String(f.nome).trim() || !num(f.valor))) { $('#fpm').textContent = 'Cada custo fixo precisa de nome e valor.'; return; }
      salva({ fixos: L.map(f => ({ id: f.id || Math.random().toString(36).slice(2, 10), nome: String(f.nome).trim().slice(0, 60), valor: num(f.valor) })), precos: { pecasMes: Math.round(num($('#pm').value)), lucro: Math.min(90, num($('#pl').value)), anuncio: num($('#pa').value), imposto: Math.min(60, num($('#pi').value)) } }, '#fpm'); };
    // id fixo por mês e custo: clicar de novo não lança duas vezes
    if ($('#fxd')) $('#fxd').onclick = async () => { const q = $('#fxd'), mes = hoje().slice(0, 7); q.disabled = true; let n = 0; try { for (const f of FIN.fixos) { const ref = doc(db, 'despesas', `fixo-${mes}-${f.id}`); if ((await getDoc(ref)).exists()) continue; await setDoc(ref, { data: hoje(), categoria: 'Custos fixos', descricao: f.nome, valor: f.valor, criadoEm: serverTimestamp(), por: k.usuario() }); n++; } await financeiro(); $('#fxm').textContent = n ? `${n} custo(s) lançado(s) ✓` : 'Os fixos deste mês já estavam lançados.'; } catch (e) { q.disabled = false; $('#fxm').textContent = erroTxt(e); } };
    $('#dok').onclick = async () => { const v = num($('#dv').value); if (!v || !$('#dd').value) { $('#dm').textContent = 'Informe a data e o valor.'; return; } $('#dok').disabled = true; try { await addDoc(collection(db, 'despesas'), { data: $('#dd').value, categoria: $('#dc').value, descricao: $('#dn').value.trim().slice(0, 120), valor: v, criadoEm: serverTimestamp(), por: k.usuario() }); financeiro(); } catch (e) { $('#dm').textContent = erroTxt(e); $('#dok').disabled = false; } };
    if ($('#dl')) $('#dl').onclick = async e => { const b = e.target.closest('[data-dx]'); if (!b || !confirma(b, 'Confirmar')) return; await deleteDoc(doc(db, 'despesas', b.dataset.dx)); financeiro(); };
  }
  return { vendas, financeiro, entrega, excluiPedido, erroTxt, sincroniza, privado, gravaPrivado, conta, linhasEntre: async fx => (await dados(fx)).linhas };
}
