/* Frete compartilhado (catálogo e página de pagamento) */
// ===== FRETE — cotado no Melhor Envio em 07/12/2026, 1 peça (300 g, 20x16x4 cm).
// [modalidade, preço R$, prazo]. Mini Envios só aparece para 1 peça. EXTRA = acréscimo por peça adicional (PAC/SEDEX).
const EXTRA=4.5;
/*c:frete*/const FRETE={
 local:{nome:"Goiânia e região",ops:[["Motoboy / Uber Flash", 12.0, "no mesmo dia"], ["Retirada combinada", 0.0, "a combinar"]]},
 go:{nome:"Interior de Goiás",ops:[["Mini Envios", 13.37, "até 9 dias úteis"], ["PAC", 16.51, "até 6 dias úteis"], ["SEDEX", 20.08, "até 3 dias úteis"]]},
 co:{nome:"Centro-Oeste e DF",ops:[["Mini Envios", 13.37, "até 9 dias úteis"], ["PAC", 16.51, "até 6 dias úteis"], ["SEDEX", 20.08, "até 3 dias úteis"]]},
 se:{nome:"Sudeste",ops:[["Mini Envios", 18.59, "até 10 dias úteis"], ["PAC", 23.24, "até 7 dias úteis"], ["SEDEX", 52.17, "até 3 dias úteis"]]},
 su:{nome:"Sul",ops:[["Mini Envios", 22.16, "até 11 dias úteis"], ["PAC", 27.83, "até 8 dias úteis"], ["SEDEX", 60.83, "até 4 dias úteis"]]},
 ne:{nome:"Nordeste",ops:[["Mini Envios", 22.16, "até 10 dias úteis"], ["PAC", 27.83, "até 7 dias úteis"], ["SEDEX", 60.83, "até 3 dias úteis"]]},
 no:{nome:"Norte",ops:[["Mini Envios", 22.16, "até 22 dias úteis"], ["PAC", 27.83, "até 19 dias úteis"], ["SEDEX", 60.83, "até 3 dias úteis"]]}
};/*/c:frete*/
function regiao(cep){const n=+cep.slice(0,5);
 if(n>=74000&&n<=74999)return 'local';
 if((n>=72800&&n<=72999)||(n>=73700&&n<=76799))return 'go';
 if(n<40000)return 'se'; if(n<66000)return 'ne'; if(n<70000)return 'no';
 if(n<73700)return 'co'; if(n<78000)return 'no'; if(n<80000)return 'co'; return 'su';}
const limpaCep=v=>String(v||'').replace(/\D/g,'').slice(0,8);
const fmtCep=c=>c.length>5?c.slice(0,5)+'-'+c.slice(5):c;
function opcoes(cep,qtd){const r=FRETE[regiao(cep)];const k=Math.max(0,(qtd||1)-1);return {nome:r.nome,ops:r.ops.filter(o=>!(o[0]==='Mini Envios'&&qtd>1)).map(o=>/PAC|SEDEX/.test(o[0])?[o[0],Math.round((o[1]+k*EXTRA)*100)/100,o[2]]:o)}}

function htmlOpsSimples(cep,qtd){const c=limpaCep(cep);if(c.length!==8)return '<p class="hint">Digite os 8 números do CEP.</p>';const o=opcoes(c,qtd);
 const brl=v=>v.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
 return `<span class="reg">${o.nome} · CEP ${fmtCep(c)}</span>`+o.ops.map(x=>`<label class="fop"><span>${x[0]}<small>${x[2]}</small></span><b>${x[1]?brl(x[1]):'Grátis'}</b></label>`).join('')}
