/* Início: carrossel de campanhas e vitrine de novidades */
BU.pronto(function(){
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const brl=v=>Number(v).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
// carrossel
const tr=$('trilho'),pts=$('pontos'),C=typeof CAMPANHAS!=='undefined'?CAMPANHAS:[];
// mural da Liquida: primeiro slide, só enquanto houver peça na Liquida com foto; sorteia ao abrir e troca uma foto por vez
const PR0=typeof P!=='undefined'?P:[];
const fotoDe=p=>((p.cores.find(c=>c[2])||[])[2])||p.foto||'';
const qtd=p=>p.cores.reduce((s,c)=>s+Object.values(c[4]||{}).reduce((a,b)=>a+(Number(b)||0),0),0);
const ML=PR0.filter(p=>p.liq&&fotoDe(p));
const peso=p=>{const q=qtd(p);return q>0&&q<=3?3:1};
const sorteia=(L,k)=>{const r=[],pool=L.slice();while(r.length<k&&pool.length){let t=pool.reduce((a,p)=>a+peso(p),0)*Math.random(),j=0;for(;j<pool.length-1;j++){t-=peso(pool[j]);if(t<=0)break}r.push(pool.splice(j,1)[0])}return r};
const NM=innerWidth<=700?4:6;
const mostra=sorteia(ML,NM);
const maxOff=ML.length?Math.max(...ML.map(p=>Number(p.off)||0)):0;
const tile=p=>`<a class="mu-t" href="produto.html?p=${encodeURIComponent(p.id)}" data-id="${esc(p.id)}" aria-label="${esc(p.n)}, de ${brl(p.de||p.p)} por ${brl(p.p)}"><img src="${esc(fotoDe(p))}" alt=""><span class="mu-off">-${p.off}%</span><span class="mu-pr">${p.de?`<s>${brl(p.de)}</s>`:''}<b>${brl(p.p)}</b></span></a>`;
const mural=mostra.length?`<article class="slide mural mu-n${mostra.length}" aria-roledescription="slide" aria-label="1 de ${C.length+1}: Liquida"><div class="mu-grade"><div class="mu-cx"><span class="mu-tit">Liquida</span><span class="mu-tag">${maxOff?'até '+maxOff+'% off':'Belle Usar'}</span><p>Quando acabar, não repomos</p><a class="cta" href="catalogo.html#liquida" data-camp="Mural Liquida">Ver toda a Liquida</a></div>${mostra.map(tile).join('')}</div></article>`:'';
const M1=mural?1:0;
tr.innerHTML=mural+C.map((c,i)=>`<article class="slide ${c.tom==='claro'?'claro':''}" aria-roledescription="slide" aria-label="${i+1+M1} de ${C.length+M1}">
 <img src="${esc(c.foto)}" alt="" style="object-position:${esc(c.posicao||'center')}" ${i?'loading="lazy"':''}>
 <div class="txt"><span class="selo">${esc(c.selo||'')}</span><h2>${esc(c.titulo)}</h2><p>${esc(c.texto||'')}</p>${c.botao?`<a class="cta" href="${esc(c.link||'catalogo.html')}" data-camp="${esc(c.titulo)}">${esc(c.botao)}</a>`:''}</div></article>`).join('');
const n=C.length+M1;
pts.innerHTML=Array.from({length:n},(_,i)=>`<button type="button" aria-label="Ir para o slide ${i+1}"></button>`).join('');let i=0,timer=null;
const ir=k=>{i=(k+n)%n;tr.scrollTo({left:tr.clientWidth*i,behavior:'smooth'})};
const marca=()=>{const k=Math.round(tr.scrollLeft/Math.max(1,tr.clientWidth));i=k;[...pts.children].forEach((b,j)=>b.setAttribute('aria-current',j===k))};
tr.addEventListener('scroll',()=>{clearTimeout(tr._t);tr._t=setTimeout(marca,60)},{passive:true});
pts.onclick=e=>{const b=e.target.closest('button');if(b){ir([...pts.children].indexOf(b));reinicia()}};
document.querySelector('.carr .ant').onclick=()=>{ir(i-1);reinicia()};
document.querySelector('.carr .prox').onclick=()=>{ir(i+1);reinicia()};
const quieto=matchMedia('(prefers-reduced-motion: reduce)').matches;
function reinicia(){clearTimeout(timer);if(!quieto&&n>1)timer=setTimeout(()=>{ir(i+1);reinicia()},M1&&i===0?14000:6000)} /* o mural fica mais tempo na tela */
const carr=document.querySelector('.carr');carr.addEventListener('mouseenter',()=>clearTimeout(timer));carr.addEventListener('mouseleave',reinicia);
carr.addEventListener('touchstart',()=>clearTimeout(timer),{passive:true});carr.addEventListener('touchend',()=>setTimeout(reinicia,4000),{passive:true});
tr.addEventListener('click',e=>{const a=e.target.closest('a[data-camp]');if(a)ev('clique_campanha',{campanha:a.dataset.camp})});
marca();reinicia();
// foto em pé num banner largo: em vez de esticar (fica borrada e corta a cabeça), a foto vai para a direita no tamanho dela
const ajustaFoto=()=>tr.querySelectorAll('.slide:not(.mural)').forEach(sl=>{const im=sl.querySelector('img');if(!im||!im.naturalWidth)return;
 const largo=sl.clientWidth>sl.clientHeight*1.25,emPe=im.naturalWidth/im.naturalHeight<1.1,pouca=im.naturalWidth<sl.clientWidth*Math.min(2,devicePixelRatio||1)*.9;
 sl.classList.toggle('retrato',largo&&(emPe||pouca)&&innerWidth>700)});
tr.querySelectorAll('.slide img').forEach(im=>{if(im.complete)ajustaFoto();else im.addEventListener('load',ajustaFoto)});
addEventListener('resize',()=>{clearTimeout(ajustaFoto._t);ajustaFoto._t=setTimeout(ajustaFoto,200)});
// mural: a cada 4 s troca uma foto por outra peça da Liquida que não está na tela
if(M1&&!quieto&&ML.length>mostra.length){const g=tr.querySelector('.mu-grade');let ult=-1;
 setInterval(()=>{if(document.hidden)return;const ts=[...g.querySelectorAll('.mu-t')],na=new Set(ts.map(t=>t.dataset.id));const fora=ML.filter(p=>!na.has(p.id));if(!fora.length)return;
  let k;do{k=Math.floor(Math.random()*ts.length)}while(ts.length>1&&k===ult);ult=k;const nova=sorteia(fora,1)[0],img=new Image();
  img.onload=()=>{const t=ts[k];t.classList.add('troca');setTimeout(()=>{t.outerHTML=tile(nova);const nt=g.querySelectorAll('.mu-t')[k];nt.classList.add('troca');requestAnimationFrame(()=>requestAnimationFrame(()=>nt.classList.remove('troca')))},450)};img.src=fotoDe(nova)},4000)}
// novidades
const PR=typeof P!=='undefined'?P:[];
const mini=p=>{const f=(p.cores[0]||[])[2]||'';return `<a class="mc" href="produto.html?p=${encodeURIComponent(p.id)}"><div class="mf">${f?`<img src="${esc(f)}" alt="${esc(p.n)}" loading="lazy">`:''}${p.liq?`<span class="tag liq">Liquida -${p.off}%</span>`:p.de?`<span class="tag promo">-${p.off}%</span>`:(p.novo?'<span class="tag">Novidade</span>':'')}</div><div class="mt"><b>${esc(p.n)}</b>${p.liq?(n=>n?`<small class="urg">${n===1?'Última peça!':'Restam '+n+' peças'}</small>`:'')(((t)=>t<=3?t:0)(p.cores.reduce((s,c)=>s+Object.values(c[4]||{}).reduce((a,b)=>a+Number(b||0),0),0))):''}<span>${p.de?`<s class="de">${brl(p.de)}</s>`:''}${brl(p.p)}</span></div></a>`};
// últimas peças: só as da Liquida com até 3 unidades
const LIQ=PR.filter(p=>p.liq&&qtd(p)>0&&qtd(p)<=3).sort((a,b)=>qtd(a)-qtd(b));if(LIQ.length){$('liqs').innerHTML=LIQ.slice(0,8).map(mini).join('');$('liq-sec').hidden=false}
const PRO=PR.filter(p=>p.de&&!p.liq);if(PRO.length){$('promos').innerHTML=PRO.slice(0,8).map(mini).join('');$('promo-sec').hidden=false}let L=PR.filter(p=>p.novo);if(L.length<4)L=L.concat(PR.filter(p=>!p.novo)).slice(0,4);
$('novs').innerHTML=L.slice(0,8).map(mini).join('');
});
