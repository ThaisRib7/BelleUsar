/**
 * Alerta de tentativas de acesso à Gestão Belle Usar.
 *
 * Roda no Google Apps Script, na conta Google dona do projeto Firebase.
 * A cada 5 minutos, procura novas tentativas negadas (coleção "tentativas")
 * e manda um e-mail para a própria conta. Não guarda senha nem chave:
 * usa o login da própria conta Google que instalou o script.
 *
 * Instalação (uma vez):
 *  1. script.google.com > Novo projeto > cole este arquivo em Código.gs.
 *  2. Configurações do projeto > marque "Mostrar arquivo appsscript.json"
 *     e substitua o conteúdo dele pelo bloco APPSSCRIPT_JSON no fim deste arquivo.
 *  3. Selecione a função "instalar" e clique em Executar. Autorize.
 *  4. Para testar: selecione "testarAlerta" e execute (chega um e-mail de teste).
 */

const PROJETO = 'belleusar-96bde';
const BANCO = 'belleusar';
const COLECAO = 'tentativas';

function instalar() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('verificar').timeBased().everyMinutes(5).create();
  PropertiesService.getScriptProperties().setProperty('ultimo', new Date().toISOString());
  verificar();
}

function verificar() {
  const props = PropertiesService.getScriptProperties();
  const ultimo = props.getProperty('ultimo') || new Date(Date.now() - 3600e3).toISOString();
  const url = `https://firestore.googleapis.com/v1/projects/${PROJETO}/databases/${BANCO}/documents:runQuery`;
  const corpo = {
    structuredQuery: {
      from: [{ collectionId: COLECAO }],
      where: { fieldFilter: { field: { fieldPath: 'em' }, op: 'GREATER_THAN', value: { timestampValue: ultimo } } },
      orderBy: [{ field: { fieldPath: 'em' }, direction: 'ASCENDING' }],
      limit: 50
    }
  };
  const r = UrlFetchApp.fetch(url, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify(corpo), muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'x-goog-user-project': PROJETO }
  });
  if (r.getResponseCode() !== 200) throw new Error('Firestore respondeu ' + r.getResponseCode() + ': ' + r.getContentText().slice(0, 300));
  const novas = JSON.parse(r.getContentText()).filter(x => x.document).map(x => {
    const f = x.document.fields || {};
    return { email: (f.email || {}).stringValue || '(sem e-mail)', em: (f.em || {}).timestampValue, aparelho: (f.aparelho || {}).stringValue || '' };
  });
  if (!novas.length) return;
  const fmt = t => Utilities.formatDate(new Date(t), 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm');
  const linhas = novas.map(n => `• ${fmt(n.em)} — ${n.email} (${/Mobi|Android|iPhone/i.test(n.aparelho) ? 'celular' : 'computador'})`).join('\n');
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(),
    `Belle Usar: ${novas.length} tentativa(s) de acesso negada(s) à Gestão`,
    `Alguém tentou entrar na Gestão do site sem permissão:\n\n${linhas}\n\n` +
    `O acesso foi negado. Se não reconhecer o e-mail, desative a conta em Firebase > Authentication > Users.\n` +
    `Lista completa: belleusar.com.br/gestao.html > Configurações.`);
  props.setProperty('ultimo', novas[novas.length - 1].em);
}

function testarAlerta() {
  MailApp.sendEmail(Session.getEffectiveUser().getEmail(), 'Belle Usar: teste do alerta de acesso',
    'O alerta de tentativas de acesso à Gestão está funcionando.');
  verificar();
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
