/* Belle Usar — ligação do bot com a YCloud (parceira oficial da Meta), número da loja em coexistência com o app.
   O bot é o mesmo (whatsapp.js); aqui só muda por onde as mensagens entram e saem.

   Segurança:
   - Toda chamada é conferida pela assinatura YCloud-Signature (HMAC-SHA256 do corpo bruto) e pelo horário (5 min).
   - Chaves só no Secret Manager (YC_API_KEY, YC_WEBHOOK_SECRET). Nada sensível no código nem nos registros.
   - Modo de teste: com BOT_SO_NUMEROS preenchido, o bot só responde a esses números. Só responde a todos com BOT_SO_NUMEROS=todos;
     vazio = não responde a ninguém (assim um erro de configuração nunca liga o bot para as clientes). */
const crypto = require('crypto');
const so = t => String(t || '').replace(/\D/g, '');
// compara celular brasileiro com ou sem o nono dígito
const semNove = t => { t = so(t); return /^55\d{2}9\d{8}$/.test(t) ? t.slice(0, 4) + t.slice(5) : t; };

function assinaturaOk(raw, header, segredo, agora = Date.now()) {
  if (!raw || !header || !segredo) return false;
  const p = {}; String(header).split(',').forEach(x => { const i = x.indexOf('='); if (i > 0) p[x.slice(0, i).trim()] = x.slice(i + 1).trim(); });
  if (!/^\d+$/.test(p.t || '') || !p.s || Math.abs(agora / 1000 - Number(p.t)) > 300) return false;
  const esp = crypto.createHmac('sha256', segredo).update(p.t + '.').update(raw).digest('hex');
  const a = Buffer.from(esp), b = Buffer.from(p.s);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function liberado(tel, lista) {
  const l = String(lista || '').trim().toLowerCase();
  if (l === 'todos') return true;
  return l.split(/[\s,;]+/).filter(Boolean).some(n => semNove(n) === semNove(tel));
}

function criaEnvioYC({ chave, de, log = console }) {
  return async (tel, msg) => {
    const r = await fetch('https://api.ycloud.com/v2/whatsapp/messages/sendDirectly', { method: 'POST', headers: { 'X-API-Key': chave, 'Content-Type': 'application/json' }, body: JSON.stringify({ from: '+' + so(de), to: '+' + so(tel), ...msg }) });
    if (r.ok) return log.log('yc_enviado', msg.type);
    const j = await r.json().catch(() => ({}));
    log.error('yc_envio', r.status, (j.error && j.error.code) || '');
  };
}

function criaTratador({ bot, segredo, de, lista, log = console }) {
  const vistos = new Set(); // a YCloud reenvia quando demora: não responder duas vezes
  return async (req, res) => {
    if (req.method !== 'POST') return res.status(405).send('');
    if (!assinaturaOk(req.rawBody, req.get('ycloud-signature'), segredo)) return res.status(401).send('');
    try {
      const e = req.body || {};
      if (e.id && vistos.has(e.id)) return res.status(200).send('ok');
      if (e.id) { vistos.add(e.id); if (vistos.size > 500) vistos.delete(vistos.values().next().value); }
      if (e.type === 'whatsapp.smb.message.echoes') {
        const m = e.whatsappMessage || {}; if (m.to && semNove(m.from) === semNove(de)) await bot().lojaRespondeu(so(m.to));
      } else if (e.type === 'whatsapp.inbound_message.received') {
        const m = e.whatsappInboundMessage || {}; const ok = m.from && semNove(m.to) === semNove(de) && !m.groupId;
        log.log('yc_evento', m.type, 'numero_ok', !!ok, 'liberado', liberado(m.from, lista));
        if (ok && liberado(m.from, lista) && ['text', 'interactive', 'button'].includes(m.type)) await bot().recebe(so(m.from), m);
      }
    } catch (err) { log.error('ycloud', err && err.message); }
    res.status(200).send('ok');
  };
}

function registra(ff, db) {
  const { criaBot } = require('./whatsapp');
  let b = null; const bot = () => b || (b = criaBot({ db, enviar: criaEnvioYC({ chave: process.env.YC_API_KEY, de: process.env.YC_NUMERO }) }));
  let t = null;
  ff.http('whatsappYcloud', (req, res) => (t || (t = criaTratador({ bot, segredo: process.env.YC_WEBHOOK_SECRET, de: process.env.YC_NUMERO, lista: process.env.BOT_SO_NUMEROS })))(req, res));
}
module.exports = { registra, assinaturaOk, liberado, criaEnvioYC, criaTratador };
