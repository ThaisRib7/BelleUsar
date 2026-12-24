/* Belle Usar — aba Divulgações da Gestão.
   Cada divulgação (grupo, status, mensagem, anúncio) fica na coleção `divulgacoes`, que só a administração lê e grava.
   Retorno = visitas do link (metricas/orig_*), conversas anotadas pela loja e vendas ligadas à divulgação.
   Não guarda nome nem telefone de cliente. */
import { c2, ymd } from './gestao-vendas.js?v=202612240930';

export const CANAIS = ['Grupo de WhatsApp', 'Mensagem no WhatsApp', 'Status do WhatsApp', 'Grupo do Facebook', 'Página do Facebook', 'Instagram', 'Anúncio da Meta', 'Parceria ou indicação', 'Outro'];
const CURTO = { 'Grupo de WhatsApp': 'zap', 'Mensagem no WhatsApp': 'msg', 'Status do WhatsApp': 'status', 'Grupo do Facebook': 'fb', 'Página do Facebook': 'pagina', 'Instagram': 'insta', 'Anúncio da Meta': 'anuncio', 'Parceria ou indicação': 'parceria', 'Outro': 'outro' };
const SIT = { publicada: 'Publicada', pendente: 'Aguardando aprovação', recusada: 'Recusada' };
const br = s => String(s || '').split('-').reverse().join('/');
const n0 = v => Math.max(0, Math.round(Number(v) || 0));
export const codigo = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40).replace(/-$/, '');
export const maisDias = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const segunda = d => maisDias(d, -((new Date(d + 'T12:00:00Z').getUTCDay() + 6) % 7));
const chave = c => 'orig_' + codigo(c).replace(/-/g, '_');

// visitas de cada link, contadas a partir da primeira divulgação que usou o código
export function visitasPorCodigo(L, metricas) {
  const ini = {}; L.forEach(d => { if (d.codigo && (!ini[d.codigo] || d.data < ini[d.codigo])) ini[d.codigo] = d.data; });
  const v = {}; for (const c in ini) v[c] = Object.entries(metricas).reduce((a, [dia, x]) => a + (dia >= ini[c] ? Number(x[chave(c)]) || 0 : 0), 0);
  return v;
}
// soma os resultados de um conjunto de divulgações; link repetido em várias conta as visitas uma vez só
export function soma(L, vis, vendas) {
  const ids = new Set(L.map(d => d.id)), V = vendas.filter(v => !v.fora && ids.has(v.divulgacao)), cods = [...new Set(L.map(d => d.codigo).filter(Boolean))];
  const r = { n: L.filter(d => (d.status || 'publicada') === 'publicada').length, alcance: L.reduce((a, d) => a + n0(d.alcance), 0), temLink: cods.length > 0, visitas: cods.reduce((a, c) => a + (vis[c] || 0), 0), conversas: L.reduce((a, d) => a + n0(d.conversas), 0),
    vendas: V.length, faturado: c2(V.reduce((a, v) => a + v.total, 0)), custo: c2(L.reduce((a, d) => a + (Number(d.custo) || 0), 0)), semCusto: V.some(v => v.semCusto) };
  r.sobra = c2(V.reduce((a, v) => a + v.lucro, 0) - r.custo); r.retorno = r.custo > 0 ? r.faturado / r.custo : null;
  return r;
}
export function agrupaPor(L, por, vis, vendas) {
  const f = { estrategia: d => d.estrategia || 'Sem estratégia', canal: d => d.canal, onde: d => d.onde || d.canal, semana: d => segunda(d.data) }[por], G = {};
  L.forEach(d => (G[f(d)] = G[f(d)] || []).push(d));
  const o = Object.entries(G).map(([k, l]) => [k, soma(l, vis, vendas)]);
  return por === 'semana' ? o.sort((a, b) => a[0] < b[0] ? 1 : -1) : o.sort((a, b) => b[1].faturado - a[1].faturado || b[1].conversas - a[1].conversas || b[1].visitas - a[1].visitas || b[1].n - a[1].n);
}
// próxima vez de divulgar em cada lugar: última divulgação + intervalo escolhido
export function agenda(L, hoje) {
  const U = {}; [...L].sort((a, b) => (a.data + (a.hora || '')) < (b.data + (b.hora || '')) ? -1 : 1).forEach(d => { if (d.status !== 'recusada') U[d.canal + '|' + (d.onde || '')] = d; });
  return Object.values(U).filter(d => n0(d.repetir)).map(d => { const p = maisDias(d.data, n0(d.repetir)); return { d, proxima: p, faltam: Math.round((Date.parse(p) - Date.parse(hoje)) / 864e5) }; }).sort((a, b) => a.faltam - b.faltam);
}

export function criaDivulgacoes(k) {
  const { db, fs, $, esc, brl } = k, { doc, collection, getDocs, setDoc, updateDoc, deleteDoc, query, where, documentId, serverTimestamp } = fs;
  let dias = 30, por = 'estrategia', L = [], X = null;
  const hoje = () => ymd(new Date()), num = v => { const n = parseFloat(String(v ?? '').replace(',', '.')); return isNaN(n) ? 0 : Math.max(0, c2(n)); };
  const erro = e => 'Não salvou (' + ((e && (e.code || e.message)) || 'erro') + '). Confira a internet e tente de novo.';
  const ordem = l => l.sort((a, b) => (a.data + (a.hora || '')) < (b.data + (b.hora || '')) ? 1 : -1);
  const nome = d => `${br(d.data).slice(0, 5)} · ${d.onde || d.canal}${d.oferta ? ' · ' + d.oferta : ''}`;
  async function le() { L = ordem((await getDocs(collection(db, 'divulgacoes'))).docs.map(d => ({ id: d.id, ...d.data() }))); return L; }
  // opções para ligar uma venda à divulgação que trouxe a cliente
  const opcoes = sel => '<option value="">Não sei / nenhuma</option>' + L.filter((d, i) => i < 60 || d.id === sel).map(d => `<option value="${esc(d.id)}" ${d.id === sel ? 'selected' : ''}>${esc(nome(d))}</option>`).join('');

  function link(destino, cod) {
    const o = cod ? 'origem=' + codigo(cod) : '', B = 'https://belleusar.com.br/';
    if (destino === 'liquida') return B + 'catalogo.html' + (o ? '?' + o : '') + '#liquida';
    if (destino === 'catalogo') return B + 'catalogo.html' + (o ? '?' + o : '');
    if (destino && destino.startsWith('p:')) return B + 'produto.html?p=' + encodeURIComponent(destino.slice(2)) + (o ? '&' + o : '');
    return B + (o ? '?' + o : '');
  }
  const copia = async (b, t) => { try { await navigator.clipboard.writeText(t); b.textContent = 'Copiado ✓'; } catch (_) { b.textContent = 'Selecione e copie'; } };

  async function tela() {
    const M = $('#main'); M.innerHTML = '<h2>Divulgações</h2><p>Carregando…</p>';
    const h = hoje();
    try {
      await le(); const ini = dias ? maisDias(h, 1 - dias) : '2020-01-01', S = L.filter(d => d.data >= ini);
      const pri = S.reduce((a, d) => d.data < a ? d.data : a, dias ? ini : h);
      const [m, v] = await Promise.all([getDocs(query(collection(db, 'metricas'), where(documentId(), '>=', L.reduce((a, d) => d.data < a ? d.data : a, pri)), where(documentId(), '<=', h))), k.vendas([pri, '9999-12-31'])]);
      const met = {}; m.docs.forEach(d => met[d.id] = d.data());
      X = { S, vis: visitasPorCodigo(L, met), vendas: v };
    } catch (e) { M.innerHTML = `<h2>Divulgações</h2><p class="erro">Não foi possível carregar (${esc(e.code || e.message)}).</p>`; return; }
    if (!M.textContent.startsWith('Divulgações')) return; // a pessoa já trocou de aba
    desenha();
  }

  const kpi = (v, t) => `<div class="kpi"><b style="font-size:22px">${v}</b><span>${t}</span></div>`;
  const N = v => Number(v).toLocaleString('pt-BR'), ret = r => r.retorno == null ? '<span class="mute">sem gasto</span>' : r.retorno.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + '×';
  function desenha() {
    const { S, vis, vendas } = X, t = soma(S, vis, vendas), A = agenda(L, hoje()), ligada = v => L.some(d => d.id === v.divulgacao), todas = vendas.filter(v => !v.fora).sort((a, b) => ligada(a) - ligada(b));
    const G = agrupaPor(S, por, vis, vendas), POR = { estrategia: 'Estratégia', canal: 'Canal', onde: 'Lugar', semana: 'Semana' };
    const usos = {}; L.forEach(d => { if (d.codigo) usos[d.codigo] = (usos[d.codigo] || 0) + 1; });
    $('#main').innerHTML = `<div id="gdiv"><div class="row" style="margin-bottom:12px"><h2 style="flex:1 1 180px">Divulgações</h2><select id="gper" class="fix" style="width:auto" aria-label="Período">${[[7, 'Últimos 7 dias'], [30, 'Últimos 30 dias'], [90, 'Últimos 90 dias'], [0, 'Desde o início']].map(([v, n]) => `<option value="${v}" ${v === dias ? 'selected' : ''}>${n}</option>`).join('')}</select><button class="pri fix" id="gnova">+ Nova divulgação</button></div>
    <div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(135px,1fr))">${kpi(N(t.n), 'Divulgações')}${kpi(N(t.visitas), 'Visitas pelos links')}${kpi(N(t.conversas), 'Conversas que começaram')}${kpi(N(t.vendas), 'Vendas')}${kpi(brl(t.faturado), 'Faturado')}${kpi(brl(t.custo), 'Gasto')}${kpi(t.vendas || t.custo ? (t.semCusto ? '<span class="mute" style="font-size:15px">falta custo de peça</span>' : brl(t.sobra)) : '–', 'O que sobrou')}</div>
    <div class="card"><h3>Quando divulgar de novo</h3>${A.length ? `<div style="overflow-x:auto"><table>${A.map(({ d, proxima, faltam }) => `<tr><td><b>${esc(d.onde || d.canal)}</b><br><span class="mute">${esc(d.canal)}${d.regra ? ' · ' + esc(d.regra) : ''}<br>última: ${br(d.data).slice(0, 5)}${d.oferta ? ', ' + esc(d.oferta) : ''}</span></td><td style="white-space:nowrap">${faltam < 0 ? `<b class="erro">atrasada ${-faltam} ${faltam === -1 ? 'dia' : 'dias'}</b>` : faltam === 0 ? '<b class="ok">hoje</b>' : faltam === 1 ? 'amanhã' : `${br(proxima).slice(0, 5)}, em ${faltam} dias`}</td><td class="n"><button class="peq" data-rep="${esc(d.id)}">Repetir</button></td></tr>`).join('')}</table></div>` : '<p class="mute">Ao anotar uma divulgação, escolha de quantos em quantos dias repetir. Os lugares aparecem aqui na ordem.</p>'}</div>
    <div class="card"><div class="row"><h3>Retorno</h3><select id="gpor" class="fix" style="width:auto" aria-label="Agrupar por">${Object.entries(POR).map(([v, n]) => `<option value="${v}" ${v === por ? 'selected' : ''}>por ${n.toLowerCase()}</option>`).join('')}</select></div>
     ${G.length ? `<div style="overflow-x:auto"><table><tr><th>${POR[por]}</th>${['Divulgações', 'Visitas', 'Conversas', 'Vendas', 'Faturado', 'Gasto', 'Retorno'].map(c => `<th style="text-align:right">${c}</th>`).join('')}</tr>${G.map(([n, r]) => `<tr><td>${por === 'semana' ? 'Semana de ' + br(n).slice(0, 5) : esc(n)}</td><td class="n">${N(r.n)}</td><td class="n">${r.temLink ? N(r.visitas) : '<span class="mute">sem link</span>'}</td><td class="n">${N(r.conversas)}</td><td class="n">${N(r.vendas)}</td><td class="n">${brl(r.faturado)}</td><td class="n">${brl(r.custo)}</td><td class="n">${ret(r)}</td></tr>`).join('')}</table></div><p class="mute">Retorno é quanto entrou em vendas para cada R$ 1 gasto. As visitas só contam quando a divulgação usa o link próprio dela.</p>` : '<p class="mute">Nenhuma divulgação neste período.</p>'}</div>
    <div class="card"><h3>Divulgações do período</h3><p class="mute">Anote quantas pessoas chamaram por causa de cada uma: o número salva sozinho.</p>${S.length ? `<div style="overflow-x:auto"><table><tr><th>Quando</th><th>Onde</th><th style="text-align:right">Conversas</th><th style="text-align:right">Visitas</th><th style="text-align:right">Vendas</th><th></th></tr>${S.map(d => { const r = soma([d], vis, vendas); return `<tr><td style="white-space:nowrap">${br(d.data).slice(0, 5)}${d.hora ? '<br><span class="mute">' + esc(d.hora) + '</span>' : ''}</td><td><b>${esc(d.onde || d.canal)}</b><br><span class="mute">${d.oferta ? esc(d.oferta) + ' · ' : ''}${esc(d.estrategia || '')}<br>${esc(d.canal)}${n0(d.alcance) ? ` · ${N(n0(d.alcance))} pessoas` : ''}</span>${d.status && d.status !== 'publicada' ? `<br><span class="tag">${esc(SIT[d.status] || d.status)}</span>` : ''}</td><td class="n"><input type="number" min="0" max="9999" step="1" value="${n0(d.conversas)}" data-conv="${esc(d.id)}" aria-label="Conversas de ${esc(nome(d))}" style="width:72px;text-align:right"></td><td class="n">${d.codigo ? N(r.visitas) + (usos[d.codigo] > 1 ? `<br><span class="mute">somadas de ${usos[d.codigo]}</span>` : '') : '<span class="mute">sem link</span>'}</td><td class="n">${r.vendas ? `${r.vendas}<br><span class="mute">${brl(r.faturado)}</span>` : 0}</td><td class="n"><button class="peq" data-ed="${esc(d.id)}">Editar</button></td></tr>`; }).join('')}</table></div>` : '<p class="mute">Nenhuma ainda.</p>'}<p id="gmsg" class="mute" role="status"></p></div>
    <div class="card"><h3>De onde veio cada venda</h3><p class="mute">Se souber qual divulgação trouxe a cliente, escolha aqui. As vendas sem resposta aparecem primeiro.</p>${todas.length ? `<div style="overflow-x:auto"><table>${todas.slice(0, 60).map(v => `<tr><td>${br(v.data).slice(0, 5)}</td><td>${v.itens.map(i => `${i.q}× ${esc(i.nome)}`).join('<br>')}<br><span class="mute">${esc(v.canal)}</span></td><td class="n">${brl(v.total)}</td><td><select data-lig="${esc(v.id)}" data-tipo="${v.tipo}" aria-label="Divulgação da venda ${esc(v.numero)}">${opcoes(v.divulgacao)}</select></td></tr>`).join('')}</table></div>` : '<p class="mute">Nenhuma venda neste período.</p>'}</div></div>`;

    const msg = (t, c) => { const m = $('#gmsg'); if (m) { m.className = c || 'mute'; m.textContent = t; } };
    $('#gper').onchange = e => { dias = +e.target.value; tela(); };
    $('#gpor').onchange = e => { por = e.target.value; desenha(); };
    $('#gnova').onclick = () => edita(null);
    $('#gdiv').onclick = e => { const b = e.target.closest('[data-ed],[data-rep]'); if (!b) return; const d = L.find(x => x.id === (b.dataset.ed || b.dataset.rep)); if (d) edita(d, !!b.dataset.rep); };
    $('#gdiv').onchange = async e => {
      const c = e.target.closest('[data-conv]'), v = e.target.closest('[data-lig]');
      if (c) { const d = L.find(x => x.id === c.dataset.conv), q = Math.min(9999, n0(c.value)); try { await updateDoc(doc(db, 'divulgacoes', d.id), { conversas: q, atualizadoEm: serverTimestamp() }); d.conversas = q; if ($('#gper')) desenha(); msg('Salvo ✓', 'ok'); } catch (er) { msg(erro(er), 'erro'); } }
      if (v) { v.disabled = true; try { await updateDoc(doc(db, v.dataset.tipo === 'site' ? 'pedidos' : 'vendas', v.dataset.lig), { divulgacao: v.value }); X.vendas.find(x => x.id === v.dataset.lig).divulgacao = v.value; if ($('#gper')) desenha(); } catch (er) { v.disabled = false; msg(erro(er), 'erro'); } }
    };
  }

  // cadastro; `repete` abre uma nova já preenchida com o lugar e a estratégia da anterior
  function edita(d0, repete) {
    const novo = !d0 || repete, agora = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).format(new Date());
    const d = novo ? { canal: CANAIS[0], repetir: 0, ...(d0 ? { canal: d0.canal, onde: d0.onde, estrategia: d0.estrategia, alcance: d0.alcance, repetir: d0.repetir, regra: d0.regra } : {}), data: hoje(), hora: agora, status: 'publicada', destino: 'catalogo' } : { ...d0 };
    const P = k.D().produtos.filter(p => p.ativo !== false && (p.n || '').trim()).sort((a, b) => a.n.localeCompare(b.n, 'pt-BR')), un = c => [...new Set(L.map(x => x[c]).filter(Boolean))];
    const m = document.createElement('div'); m.className = 'modal'; const q = s => m.querySelector(s);
    m.innerHTML = `<div class="card" role="dialog" aria-modal="true" aria-label="Divulgação"><div class="row"><h2>${novo ? 'Nova divulgação' : 'Editar divulgação'}</h2><button class="fix" data-x>Fechar</button></div>
     <div class="row"><div style="flex:1 1 190px"><label for="xc">Canal</label><select id="xc">${CANAIS.map(c => `<option ${c === d.canal ? 'selected' : ''}>${c}</option>`).join('')}</select></div><div style="flex:2 1 220px"><label for="xo">Lugar <span class="mute">(nome do grupo ou da página)</span></label><input id="xo" maxlength="80" list="xoL" autocomplete="off" value="${esc(d.onde || '')}"><datalist id="xoL">${un('onde').map(v => `<option value="${esc(v)}">`).join('')}</datalist></div></div>
     <div class="row"><div style="flex:1 1 220px"><label for="xe">Estratégia <span class="mute">(use o mesmo nome para comparar)</span></label><input id="xe" maxlength="80" list="xeL" autocomplete="off" placeholder="ex.: Foto produzida em grupo" value="${esc(d.estrategia || '')}"><datalist id="xeL">${un('estrategia').map(v => `<option value="${esc(v)}">`).join('')}</datalist></div><div style="flex:1 1 220px"><label for="xq">O que foi divulgado</label><input id="xq" maxlength="80" placeholder="ex.: Camisola Íris" value="${esc(d.oferta || '')}"></div></div>
     <div class="row"><div style="flex:1 1 130px"><label for="xd">Data</label><input id="xd" type="date" value="${esc(d.data)}"></div><div style="flex:1 1 100px"><label for="xh">Hora</label><input id="xh" type="time" value="${esc(d.hora || '')}"></div><div style="flex:1 1 150px"><label for="xs">Situação</label><select id="xs">${Object.entries(SIT).map(([v, t]) => `<option value="${v}" ${v === (d.status || 'publicada') ? 'selected' : ''}>${t}</option>`).join('')}</select></div></div>
     <div class="row"><div style="flex:1 1 130px"><label for="xa">Pessoas no lugar</label><input id="xa" type="number" min="0" step="1" value="${d.alcance == null ? '' : n0(d.alcance)}"></div><div style="flex:1 1 130px"><label for="xg">Gasto (R$)</label><input id="xg" type="number" min="0" step="0.01" value="${d.custo || ''}"></div><div style="flex:1 1 130px"><label for="xv">Conversas</label><input id="xv" type="number" min="0" step="1" value="${n0(d.conversas)}"></div><div style="flex:1 1 170px"><label for="xr">Repetir a cada (dias)</label><input id="xr" type="number" min="0" max="365" step="1" placeholder="vazio = não repetir" value="${n0(d.repetir) || ''}"></div></div>
     <label for="xn">Regras do lugar <span class="mute">(não escreva nome nem telefone de cliente)</span></label><input id="xn" maxlength="160" placeholder="ex.: não aceita link; não repetir no mesmo dia" value="${esc(d.regra || '')}">
     <div class="cor"><label for="xl" style="margin-top:0">Link que mede as visitas</label><div class="row"><select id="xl" style="flex:1 1 200px"><option value="catalogo">Catálogo</option><option value="inicio">Página inicial</option><option value="liquida">Liquida</option>${P.map(p => `<option value="p:${esc(p.id)}">${esc(p.n)}</option>`).join('')}</select><input id="xk" maxlength="40" style="flex:1 1 180px" aria-label="Código do link" placeholder="sem link" value="${esc(d.codigo || '')}"></div><p class="mute" id="xu" style="word-break:break-all;margin:8px 0"></p><button type="button" class="peq" id="xcp">Copiar link</button> <span class="mute">Use este link no post. Sem código, as visitas não são contadas.</span></div>
     <p class="erro" id="xm" role="alert"></p>
     <div class="row pe">${novo ? '' : '<button class="perigo fix" data-del>Excluir</button>'}<span></span><button class="pri fix" data-ok>Salvar</button></div></div>`;
    document.body.appendChild(m);
    let mexeu = !novo; const sug = () => codigo([CURTO[q('#xc').value], q('#xo').value.slice(0, 22), q('#xd').value.slice(8) + q('#xd').value.slice(5, 7)].join(' '));
    const url = () => { if (!mexeu) q('#xk').value = sug(); const c = codigo(q('#xk').value); q('#xu').textContent = c ? link(q('#xl').value, c) : 'Sem código: nenhum link medido.'; q('#xcp').disabled = !c; q('#xcp').textContent = 'Copiar link'; };
    if (d.destino && [...q('#xl').options].some(o => o.value === d.destino)) q('#xl').value = d.destino;
    q('#xk').oninput = () => { mexeu = true; url(); }; ['#xc', '#xo', '#xd', '#xl'].forEach(s => q(s).addEventListener('input', url)); url();
    q('#xcp').onclick = e => copia(e.target, link(q('#xl').value, q('#xk').value));
    const fecha = () => m.remove(); q('[data-x]').onclick = fecha; m.onkeydown = e => { if (e.key === 'Escape') fecha(); }; q('#xo').focus();
    if (q('[data-del]')) q('[data-del]').onclick = async e => { const b = e.target; if (!b.dataset.conf) { b.dataset.conf = 1; b.textContent = 'Confirmar exclusão'; return; } b.disabled = true; try { await deleteDoc(doc(db, 'divulgacoes', d.id)); fecha(); tela(); } catch (er) { b.disabled = false; q('#xm').textContent = erro(er); } };
    q('[data-ok]').onclick = async e => {
      const b = e.target; if (!q('#xd').value) { q('#xm').textContent = 'Informe a data.'; return; }
      if (!q('#xe').value.trim()) { q('#xm').textContent = 'Dê um nome à estratégia, para comparar depois.'; q('#xe').focus(); return; }
      b.disabled = true; q('#xm').textContent = '';
      const cod = codigo(q('#xk').value), v = { canal: q('#xc').value, onde: q('#xo').value.trim(), estrategia: q('#xe').value.trim(), oferta: q('#xq').value.trim(), data: q('#xd').value, hora: q('#xh').value, status: q('#xs').value, alcance: q('#xa').value === '' ? null : n0(q('#xa').value), custo: num(q('#xg').value), conversas: Math.min(9999, n0(q('#xv').value)), repetir: Math.min(365, n0(q('#xr').value)), regra: q('#xn').value.trim(), codigo: cod, destino: q('#xl').value, atualizadoEm: serverTimestamp(), por: k.usuario() };
      try { const r = novo ? doc(collection(db, 'divulgacoes')) : doc(db, 'divulgacoes', d.id); await setDoc(r, novo ? { ...v, criadoEm: serverTimestamp() } : v, { merge: true }); fecha(); tela(); } catch (er) { b.disabled = false; q('#xm').textContent = erro(er); }
    };
  }
  return { tela, le, opcoes };
}
