/* Belle Usar — "Descubra seu tamanho".
   Usa a tabela de medidas da Gestão (Textos > Guia de tamanhos). O resultado fica só no aparelho da cliente. */
(function () {
  const PADRAO = [
    { tamanho: 'P', busto: '84 a 88', cintura: '64 a 68', quadril: '92 a 96' },
    { tamanho: 'M', busto: '89 a 94', cintura: '69 a 74', quadril: '97 a 102' },
    { tamanho: 'G', busto: '95 a 100', cintura: '75 a 80', quadril: '103 a 108' },
    { tamanho: 'GG', busto: '101 a 106', cintura: '81 a 86', quadril: '109 a 114' },
    { tamanho: 'G1', busto: '107 a 110', cintura: '87 a 101', quadril: '115 a 124' },
    { tamanho: 'G2', busto: '111 a 114', cintura: '102 a 109', quadril: '125 a 132' },
    { tamanho: 'G3', busto: '115 a 118', cintura: '110 a 117', quadril: '133 a 140' }];
  const CK = 'bu_tamanho';
  const faixa = t => { const n = String(t || '').match(/\d+(?:[.,]\d+)?/g); return n && n.length ? [parseFloat(n[0].replace(',', '.')), parseFloat((n[1] || n[0]).replace(',', '.'))] : null; };
  const tabela = () => (window.BU_TAM && window.BU_TAM.length ? window.BU_TAM : PADRAO).filter(t => (t.tamanho || '').trim());

  // tamanho para uma medida: dentro da faixa, ou o maior seguinte se cair entre duas faixas
  function porMedida(campo, cm) {
    const T = tabela(); if (!(cm > 0)) return null;
    for (let i = 0; i < T.length; i++) {
      const f = faixa(T[i][campo]); if (!f) continue;
      if (cm <= f[1]) return { i, t: T[i].tamanho, justo: cm < f[0] && i === 0 ? 'abaixo' : (cm < f[0] ? 'entre' : '') };
    }
    return { i: T.length - 1, t: T[T.length - 1].tamanho, justo: 'acima' };
  }
  function calcula(m) {
    const T = tabela(); const r = {};
    ['busto', 'cintura', 'quadril'].forEach(c => { if (m[c] > 0) r[c] = porMedida(c, m[c]); });
    const base = [r.busto, r.quadril].filter(Boolean); if (!base.length && r.cintura) base.push(r.cintura);
    if (!base.length) return null;
    let i = Math.max(...base.map(x => x.i));
    if (m.ajuste === 'folgado' && i < T.length - 1) i++;
    const acima = base.some(x => x.justo === 'acima');
    return { t: T[i].tamanho, r, acima, entre: base.some(x => x.justo === 'entre') };
  }
  const salvo = () => { try { return JSON.parse(localStorage.getItem(CK) || 'null'); } catch (_) { return null; } };
  const guarda = t => { try { localStorage.setItem(CK, JSON.stringify({ t, em: Date.now() })); } catch (_) { } };
  window.BU_tamanho = () => (salvo() || {}).t || '';

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  let box = null;
  function abre(origem) {
    if (!box) {
      box = document.createElement('div'); box.className = 'tq'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'tq-t');
      document.body.appendChild(box);
      box.addEventListener('click', e => { if (e.target === box || e.target.closest('[data-fecha]')) fecha(); });
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && box.classList.contains('on')) fecha(); });
    }
    const T = tabela();
    box.innerHTML = `<div class="tq-box"><button type="button" class="tq-x" data-fecha aria-label="Fechar">✕</button>
      <h2 id="tq-t">Descubra seu tamanho</h2>
      <p class="tq-sub">Com uma fita métrica, sem apertar. Leva 1 minuto.</p>
      <form class="tq-f">
        <label>Busto <small>na parte mais cheia</small><span><input name="busto" inputmode="decimal" placeholder="ex.: 90"> cm</span></label>
        <label>Quadril <small>na parte mais larga</small><span><input name="quadril" inputmode="decimal" placeholder="ex.: 100"> cm</span></label>
        <label>Cintura <small>opcional</small><span><input name="cintura" inputmode="decimal" placeholder="ex.: 70"> cm</span></label>
        <fieldset><legend>Você prefere</legend>
          <label class="op"><input type="radio" name="ajuste" value="justo" checked> Mais ajustado ao corpo</label>
          <label class="op"><input type="radio" name="ajuste" value="folgado"> Mais soltinho</label></fieldset>
        <button type="submit" class="tq-ok">Ver meu tamanho</button>
        <p class="tq-erro" role="alert"></p>
      </form>
      <div class="tq-alt"><p>Não tem fita métrica? Escolha o tamanho que você costuma usar:</p><div>${T.map(t => `<button type="button" data-t="${esc(t.tamanho)}">${esc(t.tamanho)}</button>`).join('')}</div></div>
      <div class="tq-res" hidden></div></div>`;
    const f = box.querySelector('form'), res = box.querySelector('.tq-res');
    const mostra = (t, detalhe) => {
      guarda(t); res.hidden = false;
      res.innerHTML = `<p class="tq-big">Seu tamanho na Belle Usar: <b>${esc(t)}</b></p>${detalhe || ''}
        <p class="tq-nota">Ficou entre dois tamanhos? Em malha e cetim, escolha o maior. Na dúvida, chame no WhatsApp que a gente confere a peça para você.</p>
        <div class="tq-acts"><a class="tq-ok" href="catalogo.html?tamanho=${encodeURIComponent(t)}">Ver peças no ${esc(t)} a pronta entrega</a><button type="button" data-fecha>Continuar</button></div>`;
      res.scrollIntoView({ block: 'nearest' });
      document.dispatchEvent(new CustomEvent('bu:tamanho', { detail: t }));
      if (window.ev) ev('descobriu_tamanho', { tamanho: t, origem: origem || '' });
    };
    f.onsubmit = e => {
      e.preventDefault(); const n = k => parseFloat(String(f[k].value).replace(',', '.')) || 0;
      const m = { busto: n('busto'), quadril: n('quadril'), cintura: n('cintura'), ajuste: f.ajuste.value };
      const erro = box.querySelector('.tq-erro');
      if (!(m.busto || m.quadril)) { erro.textContent = 'Informe pelo menos o busto ou o quadril.'; return; }
      if ([m.busto, m.quadril, m.cintura].some(v => v && (v < 50 || v > 180))) { erro.textContent = 'Confira as medidas: use centímetros (ex.: 92).'; return; }
      erro.textContent = '';
      const c = calcula(m); if (!c) return;
      const nome = { busto: 'Busto', cintura: 'Cintura', quadril: 'Quadril' };
      const det = '<ul class="tq-det">' + Object.entries(c.r).map(([k, v]) => `<li>${nome[k]} ${m[k]} cm → ${esc(v.t)}</li>`).join('') + '</ul>'
        + (c.acima ? '<p class="tq-nota">Suas medidas passam da nossa tabela. Fale com a gente no WhatsApp: fazemos por encomenda.</p>' : '');
      mostra(c.t, det);
    };
    box.querySelectorAll('[data-t]').forEach(b => b.onclick = () => mostra(b.dataset.t, ''));
    box.classList.add('on'); document.body.style.overflow = 'hidden';
    setTimeout(() => f.busto.focus(), 50);
    if (window.ev) ev('abriu_guia_tamanho', { origem: origem || '' });
  }
  function fecha() { if (box) { box.classList.remove('on'); document.body.style.overflow = ''; } }
  window.BU_abreTamanho = abre;
  document.addEventListener('click', e => { const a = e.target.closest('[data-tamanho-quiz]'); if (a) { e.preventDefault(); abre(a.dataset.tamanhoQuiz); } });
})();
