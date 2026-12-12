/**
 * E-mails automáticos para as clientes da Belle Usar.
 *
 * A cada 5 minutos, confere os pedidos do site e manda um e-mail em cada etapa:
 *   1. Pagamento aprovado (resumo do pedido)
 *   2. Saiu para entrega (com rastreio) ou Pronto para retirada
 *   3. Entregue (com link para avaliar a peça)
 * Cada e-mail é enviado uma vez só: o pedido fica marcado (emailPago, emailEnviado, emailEntregue).
 * Só pedidos feitos depois da instalação recebem e-mail.
 *
 * Roda no Google Apps Script, na conta Google que vai aparecer como remetente (de preferência o Gmail da loja).
 * Não guarda senha nem chave: usa o login dessa conta, que precisa ter acesso ao projeto Firebase
 * (Google Cloud > IAM > Conceder acesso > papel "Usuário do Cloud Datastore").
 *
 * Instalação (uma vez):
 *  1. script.google.com > Novo projeto > cole este arquivo em Código.gs.
 *  2. Configurações do projeto > marque "Mostrar arquivo appsscript.json"
 *     e substitua o conteúdo dele pelo bloco APPSSCRIPT_JSON no fim deste arquivo.
 *  3. Selecione a função "instalar" e clique em Executar. Autorize.
 *  4. Para ver um exemplo, selecione "testarModelo" e execute (chega um e-mail de exemplo na própria conta).
 */

const PROJETO = 'belleusar-96bde';
const BANCO = 'belleusar';
const SITE = 'https://belleusar.com.br';
const WHATS = '5562992316145';
const RESPONDER_PARA = ''; // opcional: e-mail para onde vão as respostas das clientes

function instalar() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('verificar').timeBased().everyMinutes(5).create();
  PropertiesService.getScriptProperties().setProperty('desde', new Date().toISOString());
}

function api_(metodo, caminho, corpo) {
  const r = UrlFetchApp.fetch(`https://firestore.googleapis.com/v1/projects/${PROJETO}/databases/${BANCO}/documents${caminho}`, {
    method: metodo, contentType: 'application/json', payload: corpo ? JSON.stringify(corpo) : undefined, muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'x-goog-user-project': PROJETO }
  });
  if (r.getResponseCode() !== 200) throw new Error('Firestore respondeu ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 300));
  return JSON.parse(r.getContentText());
}
// converte o formato do Firestore em objeto simples
function val_(v) {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue; if ('integerValue' in v) return Number(v.integerValue); if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue; if ('timestampValue' in v) return v.timestampValue; if ('nullValue' in v) return null;
  if ('mapValue' in v) { const o = {}; const f = v.mapValue.fields || {}; for (const k in f) o[k] = val_(f[k]); return o; }
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(val_);
  return null;
}

function verificar() {
  const desde = PropertiesService.getScriptProperties().getProperty('desde') || new Date().toISOString();
  const L = api_('post', ':runQuery', { structuredQuery: {
    from: [{ collectionId: 'pedidos' }],
    where: { fieldFilter: { field: { fieldPath: 'criadoEm' }, op: 'GREATER_THAN', value: { timestampValue: desde } } },
    orderBy: [{ field: { fieldPath: 'criadoEm' }, direction: 'DESCENDING' }], limit: 200 } });
  L.filter(x => x.document).forEach(x => {
    const nome = x.document.name, f = x.document.fields || {}, p = {};
    for (const k in f) p[k] = val_(f[k]);
    const id = nome.split('/').pop();
    const envia = (campo, assunto, html) => {
      if (p[campo]) return;
      const email = (p.cliente || {}).email; if (!email) return;
      const op = { name: 'Belle Usar', htmlBody: html }; if (RESPONDER_PARA) op.replyTo = RESPONDER_PARA;
      MailApp.sendEmail(email, assunto, 'Abra este e-mail em um aplicativo que mostre HTML.', op);
      api_('patch', `/pedidos/${id}?updateMask.fieldPaths=${campo}`, { fields: { [campo]: { booleanValue: true } } });
      p[campo] = true;
    };
    const pago = ['pago', 'conferir_valor', 'enviado', 'entregue'].includes(p.status);
    if (pago) envia('emailPago', `Pedido ${p.numero} confirmado 💗`, modelo_('pago', p, id));
    if (['enviado', 'entregue'].includes(p.status)) envia('emailEnviado', p.endereco ? `Seu pedido ${p.numero} saiu para entrega` : `Seu pedido ${p.numero} está pronto para retirada`, modelo_('enviado', p, id));
    if (p.status === 'entregue') envia('emailEntregue', `Pedido ${p.numero} entregue: conta pra gente?`, modelo_('entregue', p, id));
  });
}

const esc_ = t => String(t == null ? '' : t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const brl_ = v => 'R$ ' + Number(v || 0).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '.');

function modelo_(etapa, p, id) {
  const c = p.cliente || {}, e = p.endereco, fr = p.frete || {}, primeiro = String(c.nome || '').split(' ')[0];
  const acompanhar = `${SITE}/checkout.html?r=acompanhar&p=${id}`;
  const botao = (href, txt) => `<a href="${href}" style="display:inline-block;background:#2e2a2b;color:#fbf1ef;text-decoration:none;padding:12px 22px;border-radius:999px;font-family:Arial,sans-serif;font-size:15px">${txt}</a>`;
  const itens = `<table role="presentation" width="100%" style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:14px;color:#3a0f1f">${(p.itens || []).map(i => `<tr><td style="padding:6px 0;border-bottom:1px solid #f4dcdb">${esc_(i.nome)} · ${esc_(i.cor)} · tam. ${esc_(i.tam)}${i.q > 1 ? ' ×' + i.q : ''}</td><td style="padding:6px 0;border-bottom:1px solid #f4dcdb;text-align:right">${brl_(i.preco * (i.q || 1))}</td></tr>`).join('')}
    <tr><td style="padding:6px 0">Frete (${esc_(fr.nome)})</td><td style="text-align:right">${fr.valor ? brl_(fr.valor) : 'grátis'}</td></tr><tr><td style="padding:6px 0"><b>Total</b></td><td style="text-align:right"><b>${brl_(p.total)}</b></td></tr></table>`;
  let titulo, texto, extra = '';
  if (etapa === 'pago') {
    titulo = `Obrigada, ${esc_(primeiro)}! Seu pedido ${esc_(p.numero)} está confirmado.`;
    texto = `Recebemos o seu pagamento e já estamos separando as suas peças com todo o carinho.`;
    extra = itens + `<p style="font-family:Arial,sans-serif;font-size:14px;color:#6b4652">${e ? `Entrega em ${esc_(e.cidade)}/${esc_(e.uf)} por ${esc_(fr.nome)} (${esc_(fr.prazo)}).` : 'Retirada combinada em Goiânia: vamos falar com você pelo WhatsApp para combinar dia e horário.'}</p>`;
  } else if (etapa === 'enviado') {
    titulo = e ? `Seu pedido ${esc_(p.numero)} saiu para entrega!` : `Seu pedido ${esc_(p.numero)} está pronto para retirada!`;
    texto = e ? `As suas peças já estão a caminho por ${esc_(fr.nome)}.${p.rastreio ? ` Código de rastreio: <b>${esc_(p.rastreio)}</b>.` : ''}` : 'Vamos combinar pelo WhatsApp o melhor dia e horário para você retirar.';
  } else {
    titulo = `Seu pedido ${esc_(p.numero)} foi entregue 💗`;
    const prim = (p.itens || [])[0] || {};
    texto = `Esperamos que você tenha amado! Se puder, conte como ficou: a sua avaliação ajuda outras mulheres a escolher.`;
    extra = `<p style="margin:18px 0">${botao(`${SITE}/produto.html?p=${encodeURIComponent(prim.id || '')}#avaliar`, 'Avaliar minha peça')}</p>`;
  }
  return `<!DOCTYPE html><html><body style="margin:0;background:#fbf1ef"><table role="presentation" width="100%" style="background:#fbf1ef"><tr><td align="center" style="padding:24px 12px">
  <table role="presentation" width="100%" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden">
  <tr><td style="background:#fac7c6;text-align:center;padding:22px"><div style="font-family:Georgia,serif;font-size:28px;color:#3a0f1f">BelleUsar</div><div style="font-family:Arial,sans-serif;font-size:11px;letter-spacing:3px;color:#7d5560">DESPERTE SUA ESSÊNCIA</div></td></tr>
  <tr><td style="padding:24px 26px"><h1 style="font-family:Georgia,serif;font-weight:400;font-size:22px;color:#3a0f1f;margin:0 0 10px">${titulo}</h1>
  <p style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#3a0f1f">${texto}</p>${extra}
  <p style="margin:20px 0 6px">${botao(acompanhar, 'Acompanhar meu pedido')}</p>
  <p style="font-family:Arial,sans-serif;font-size:13px;color:#7d5560;margin-top:18px">Dúvidas? Fale com a gente no <a href="https://wa.me/${WHATS}" style="color:#3a0f1f">WhatsApp (62) 99231-6145</a>.<br>Trocas e devoluções: <a href="${SITE}/trocas.html" style="color:#3a0f1f">belleusar.com.br/trocas.html</a></p></td></tr>
  </table></td></tr></table></body></html>`;
}

function testarModelo() {
  const p = { numero: 'ABC123', status: 'pago', total: 129.9, cliente: { nome: 'Maria Exemplo', email: Session.getEffectiveUser().getEmail() }, endereco: { cidade: 'São Paulo', uf: 'SP' }, frete: { nome: 'PAC', valor: 23.24, prazo: 'até 7 dias úteis' }, itens: [{ id: 'baby-doll-maria', nome: 'Baby Doll Maria', cor: 'Marinho', tam: 'M', q: 1, preco: 106.66 }], rastreio: 'AA123456789BR' };
  ['pago', 'enviado', 'entregue'].forEach(et => MailApp.sendEmail(p.cliente.email, `[Exemplo] e-mail "${et}"`, 'Exemplo', { name: 'Belle Usar', htmlBody: modelo_(et, p, 'exemplo') }));
}

/* APPSSCRIPT_JSON
{
  "timeZone": "America/Sao_Paulo",
  "runtimeVersion": "V8",
  "exceptionLogging": "STACKDRIVER",
  "oauthScopes": [
    "https://www.googleapis.com/auth/datastore",
    "https://www.googleapis.com/auth/script.external_request",
    "https://www.googleapis.com/auth/script.send_mail",
    "https://www.googleapis.com/auth/script.scriptapp",
    "https://www.googleapis.com/auth/userinfo.email"
  ]
}
*/
