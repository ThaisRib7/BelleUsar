/* Comum a todas as páginas: menu lateral, eventos do Clarity, WhatsApp */
(function(){
const PHONE='5562992316145';
window.wa=window.wa||(t=>'https://wa.me/'+PHONE+'?text='+encodeURIComponent(t));
window.ev=window.ev||((n,tags)=>{try{if(!window.clarity)return;for(const k in tags||{})clarity('set',k,String(tags[k]));clarity('event',n)}catch(_){}});
try{const q=new URLSearchParams(location.search);const o=q.get('origem')||q.get('utm_source');if(o)ev('origem_'+o.replace(/\W/g,'').slice(0,20),{origem:o})}catch(_){}
const pag=(location.pathname.split('/').pop()||'index.html').replace(/\.html$/,'')||'index';
const itens=[['index.html','Início','index'],['catalogo.html','Catálogo','catalogo'],['tamanhos.html','Guia de tamanhos','tamanhos'],['pagamento.html','Pagamento e entrega','pagamento'],['quem-somos.html','Quem somos','quem-somos'],['cadastro.html','Cadastre-se','cadastro']];
document.body.insertAdjacentHTML('afterbegin',`<button class="menu-btn" type="button" aria-expanded="false" aria-controls="menu"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>Menu</button>
<div class="menu-fundo" aria-hidden="true"></div>
<nav class="menu" id="menu" aria-label="Menu"><div class="topo"><b>BelleUsar</b><button class="fechar" type="button" aria-label="Fechar menu">✕</button></div>
${itens.map(([h,t,k])=>`<a href="${h}"${k===pag?' class="on" aria-current="page"':''}>${t}</a>`).join('')}
<a class="mz" href="${wa('Olá, Belle Usar! Vim pelo site.')}" target="_blank" rel="noopener">WhatsApp</a></nav>`);
const btn=document.querySelector('.menu-btn'),abre=o=>{document.body.classList.toggle('menu-on',o);btn.setAttribute('aria-expanded',o);if(o){document.querySelector('.menu .fechar').focus();ev('abriu_menu')}};
btn.onclick=()=>abre(!document.body.classList.contains('menu-on'));
document.querySelector('.menu .fechar').onclick=()=>abre(false);document.querySelector('.menu-fundo').onclick=()=>abre(false);
document.querySelectorAll('.menu a').forEach(l=>l.addEventListener('click',()=>abre(false)));
document.querySelector('.menu .mz').addEventListener('click',()=>ev('clique_whatsapp_menu'));
document.addEventListener('keydown',e=>{if(e.key==='Escape')abre(false)});
})();
