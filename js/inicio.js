/* Início: carrossel de campanhas e vitrine de novidades */
BU.pronto(function(){
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const brl=v=>Number(v).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
// carrossel
const tr=$('trilho'),pts=$('pontos'),C=typeof CAMPANHAS!=='undefined'?CAMPANHAS:[];
tr.innerHTML=C.map((c,i)=>`<article class="slide ${c.tom==='claro'?'claro':''}" aria-roledescription="slide" aria-label="${i+1} de ${C.length}">
 <img src="${esc(c.foto)}" alt="" style="object-position:${esc(c.posicao||'center')}" ${i?'loading="lazy"':''}>
 <div class="txt"><span class="selo">${esc(c.selo||'')}</span><h2>${esc(c.titulo)}</h2><p>${esc(c.texto||'')}</p>${c.botao?`<a class="cta" href="${esc(c.link||'catalogo.html')}" data-camp="${esc(c.titulo)}">${esc(c.botao)}</a>`:''}</div></article>`).join('');
pts.innerHTML=C.map((_,i)=>`<button type="button" aria-label="Ir para o slide ${i+1}"></button>`).join('');
const n=C.length;let i=0,timer=null;
const ir=k=>{i=(k+n)%n;tr.scrollTo({left:tr.clientWidth*i,behavior:'smooth'})};
const marca=()=>{const k=Math.round(tr.scrollLeft/Math.max(1,tr.clientWidth));i=k;[...pts.children].forEach((b,j)=>b.setAttribute('aria-current',j===k))};
tr.addEventListener('scroll',()=>{clearTimeout(tr._t);tr._t=setTimeout(marca,60)},{passive:true});
pts.onclick=e=>{const b=e.target.closest('button');if(b){ir([...pts.children].indexOf(b));reinicia()}};
document.querySelector('.carr .ant').onclick=()=>{ir(i-1);reinicia()};
document.querySelector('.carr .prox').onclick=()=>{ir(i+1);reinicia()};
const quieto=matchMedia('(prefers-reduced-motion: reduce)').matches;
function reinicia(){clearInterval(timer);if(!quieto&&n>1)timer=setInterval(()=>ir(i+1),6000)}
const carr=document.querySelector('.carr');carr.addEventListener('mouseenter',()=>clearInterval(timer));carr.addEventListener('mouseleave',reinicia);
carr.addEventListener('touchstart',()=>clearInterval(timer),{passive:true});carr.addEventListener('touchend',()=>setTimeout(reinicia,4000),{passive:true});
tr.addEventListener('click',e=>{const a=e.target.closest('a[data-camp]');if(a)ev('clique_campanha',{campanha:a.dataset.camp})});
marca();reinicia();
// novidades
const PR=typeof P!=='undefined'?P:[];
const mini=p=>{const f=(p.cores[0]||[])[2]||'';return `<a class="mc" href="produto.html?p=${encodeURIComponent(p.id)}"><div class="mf">${f?`<img src="${esc(f)}" alt="${esc(p.n)}" loading="lazy">`:''}${p.liq?`<span class="tag liq">Liquida -${p.off}%</span>`:p.de?`<span class="tag promo">-${p.off}%</span>`:(p.novo?'<span class="tag">Novidade</span>':'')}</div><div class="mt"><b>${esc(p.n)}</b>${p.liq?(n=>n?`<small class="urg">${n===1?'Última peça!':'Restam '+n+' peças'}</small>`:'')(((t)=>t<=3?t:0)(p.cores.reduce((s,c)=>s+Object.values(c[4]||{}).reduce((a,b)=>a+Number(b||0),0),0))):''}<span>${p.de?`<s class="de">${brl(p.de)}</s>`:''}${brl(p.p)}</span></div></a>`};
const LIQ=PR.filter(p=>p.liq);if(LIQ.length){$('liqs').innerHTML=LIQ.slice(0,8).map(mini).join('');$('liq-sec').hidden=false}
const PRO=PR.filter(p=>p.de&&!p.liq);if(PRO.length){$('promos').innerHTML=PRO.slice(0,8).map(mini).join('');$('promo-sec').hidden=false}let L=PR.filter(p=>p.novo);if(L.length<4)L=L.concat(PR.filter(p=>!p.novo)).slice(0,4);
$('novs').innerHTML=L.slice(0,8).map(mini).join('');
});
