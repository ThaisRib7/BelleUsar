# Catálogo Belle Usar

Vitrine pública da Belle Usar (belleusar.com.br): pijamas, babydolls, camisolas e lingerie, com compra pelo WhatsApp.

## Como funciona

- **Hospedagem:** GitHub Pages (gratuito), com o domínio `belleusar.com.br` (arquivo `CNAME`).
- **Dados ao vivo:** Firebase (plano gratuito Spark). A página **`/gestao.html`** grava o catálogo no Firebase e o site lê de lá a cada visita. Não depende de sincronização pelo Claude.
- **Fotos:** enviadas pela Gestão para o Firebase Storage (pasta `fotos/`); as fotos antigas continuam na pasta `fotos/` deste repositório.
- **Promoções:** preço promocional por peça (com data de validade opcional) ou desconto em lote na aba Promoções da Gestão. O site mostra preço riscado, selo de %, aba "Promoções" no catálogo e no menu e uma faixa na página inicial.
- **Indicadores:** o site soma, por dia, visitas, páginas, cliques no WhatsApp, sacola, pedidos, cadastros, origem das visitas e interesse por peça. Tudo aparece na aba **Indicadores** da Gestão. O Microsoft Clarity (projeto `zpka8mhp7g`) segue ativo para mapas de calor e gravações.
- **Cadastro de clientes:** a página "Cadastre-se" grava a cliente no Firebase (aba **Clientes** da Gestão, com download em planilha) e continua abrindo o WhatsApp.
- **Segurança de reserva:** se o Firebase não responder, o site mostra a última versão salva no navegador ou os arquivos `js/produtos.js`, `js/campanhas.js` e `js/frete.js`.

- **Divulgações:** a aba **Divulgações** da Gestão guarda cada post, mensagem ou anúncio (coleção `divulgacoes`, só administração), mede as visitas pelo código do link (`?origem=`), liga vendas (campo `divulgacao` em `vendas` e `pedidos`) e mostra o retorno por estratégia, canal, lugar e semana. Não guarda dados de cliente.

## Arquivos

- `gestao.html`: painel com login Google (Peças, Carrossel, Textos, Frete, Clientes, Indicadores, Configurações).
- `js/dados.js`: carrega os dados publicados, aplica nas páginas e conta os indicadores.
- `js/firebase-config.js`: dados do projeto Firebase (vazio = site estático).
- `firestore.rules`: regras de segurança do banco (quem lê e quem grava).
- `dados-iniciais.json`: cópia do catálogo de dez/2026, usada para preencher a Gestão na primeira vez.
- `js/produtos.js`, `js/campanhas.js`, `js/frete.js`: dados de reserva.
- `tools/sync.py`: sincronização antiga com a Gestão do Claude (não é mais necessária).

## Firebase

Projeto `belleusar-96bde`, banco Firestore `belleusar`, Storage `belleusar-96bde.firebasestorage.app`. Login da Gestão: Google (domínio belleusar.com.br autorizado).
Regras de segurança do banco e do Storage ficam só no console do Firebase (não no repositório) (fotos: leitura pública, envio só por e-mails autorizados).
Para dar acesso à sócia: Gestão > Configurações (banco) e incluir o e-mail dela na lista `admin()` das regras do Storage.

## Alerta de tentativas de acesso

Quando uma conta Google sem permissão tenta entrar na Gestão, a página registra a tentativa na coleção `tentativas` (e-mail, data e tipo de aparelho) antes de desconectar a pessoa. A lista aparece em Gestão > Configurações, e o script `tools/alerta-acessos.gs` (Google Apps Script, na conta dona do Firebase) manda um e-mail a cada tentativa nova (confere a cada 5 minutos).

Regra a incluir nas regras do Firestore (dentro de `match /databases/{database}/documents { ... }`), usando a mesma condição de administradora que as outras coleções já usam:

```
match /tentativas/{id} {
  allow create: if request.auth != null
    && request.resource.data.keys().hasOnly(['email', 'uid', 'em', 'aparelho'])
    && request.resource.data.uid == request.auth.uid
    && request.resource.data.email == request.auth.token.email
    && request.resource.data.em == request.time
    && request.resource.data.aparelho is string && request.resource.data.aparelho.size() <= 300;
  allow read: if admin();   // mesma condição usada para config/admins
  allow update, delete: if false;
}
```

Quem não tem acesso só consegue criar o registro da própria tentativa: não lê, não altera e não apaga nada.

Dica: nos links do Instagram use `belleusar.com.br/?origem=instagram` para medir as visitas que vêm de lá.

## Pagamento no site (Mercado Pago)

`checkout.html` envia a sacola para a função `checkout` (pasta `functions/`, Cloud Run functions no projeto do Firebase). A função recalcula preço, promoção e frete pelo catálogo publicado, grava o pedido em `pedidos` e cria o pagamento (Checkout Pro, até 3x, Pix e cartão). A função `mpWebhook` recebe o aviso do Mercado Pago, confere o pagamento direto na API e atualiza o pedido. Os pedidos aparecem em Gestão > Pedidos.

O token do Mercado Pago fica só no Secret Manager do Google Cloud (segredo `mp-access-token`), nunca no repositório nem no site. Peças por encomenda continuam só pelo WhatsApp. O botão "Pagar no site" só aparece quando `checkoutUrl` está em `js/firebase-config.js`.

## Atendimento automático no WhatsApp

`functions/whatsapp.js` (função `whatsapp`, Cloud Run functions no mesmo projeto). A cliente conversa com o número da loja (62 9231-6145) e o bot mostra só o que está a pronta entrega agora, lendo o mesmo catálogo publicado e a mesma coleção `estoque` da Gestão: categoria → peça (foto, preço, promoção) → cor → tamanho (avisa "últimas N") → quantidade → sacola. Ao finalizar, manda o link `checkout.html?sacola=...`: o site monta a sacola, a cliente escolhe a entrega e paga no Mercado Pago (o fluxo de pagamento de sempre, que confere preço e estoque de novo).

- Número em **coexistência**: o app WhatsApp Business continua funcionando no celular. Quando alguém da loja responde pelo app, o bot sai daquela conversa por 12 horas. A cliente também pode pedir "falar com a loja" a qualquer momento (encomendas, pedidos, trocas).
- O bot se apresenta como **assistente virtual da Belle Usar**. Tem botão "Me ajuda no tamanho" (manequim ou sutiã → tamanho pela tabela da loja; conferir a tabela `AJUDA_TAM` em `functions/whatsapp.js`) e dica para presente (troca de tamanho em 7 dias).
- Depois de adicionar uma peça, mostra o total primeiro; "Ver algo parecido" é opção secundária.
- Lembrete único: se a cliente para no meio (sacola com peça, sem link enviado), a função `whatsappLembrete` (Cloud Scheduler a cada 15 min, sem acesso público) manda um lembrete 2h depois, dentro da janela de 24h. O número fica guardado só enquanto esse lembrete pode sair e é apagado ao enviar; a sessão inteira some em 24h (TTL do campo `expira`).
- Áudio, foto e figurinha não são respondidos pelo bot: ficam para a loja.
- Privacidade: o bot não pede CPF, endereço nem nome. A sessão (coleção `bot_sessoes`, chave = hash do número) guarda a sacola e a etapa (e o número só enquanto o lembrete pode sair) e é apagada depois de 24 horas. Essa coleção só é lida pela função; as regras do Firestore não devem liberar acesso a ela pelo site.
- Segurança: toda chamada da Meta é conferida pela assinatura `X-Hub-Signature-256`. Tokens só no Secret Manager (`wa-token`, `wa-app-secret`, `wa-verify-token`).
- Instalação: `bash tools/deploy-whatsapp.sh <PHONE_NUMBER_ID>` no Cloud Shell, depois colar a URL e o token de verificação no webhook do app da Meta e assinar os campos `messages` e `smb_message_echoes`.

### Ligação pela YCloud (número da loja com o app)

A coexistência só pode ser ativada por parceira oficial da Meta. `functions/ycloud.js` (função `whatsappYcloud`) usa o mesmo bot, recebendo e enviando pela YCloud. Instalação: `bash tools/instala-ycloud.sh <números de teste>` no Cloud Shell. O bot só responde aos números informados; `todos` libera para as clientes, e sem número informado ele não responde a ninguém. Chaves só no Secret Manager (`yc-api-key`, `yc-webhook-secret`).

## Vendas e financeiro

O Financeiro também guarda custos fixos e calcula preço mínimo, sugerido, margem e markup por peça (`precifica`).

Abas **Vendas** e **Financeiro** da Gestão (`js/gestao-vendas.js`). Venda paga no site baixa o estoque no pagamento; venda feita fora do site é anotada na aba Vendas e baixa o estoque ao salvar. Nos dois casos o número anunciado acompanha, e "Entregue" nunca desconta duas vezes (`estoqueBaixado`). Coleções `vendas`, `despesas` e `financeiro/config` (custos, fornecedores e taxas): só as sócias leem. Custos nunca vão para `publicado/site`.

## Google

- `tools/meta.py`: descrição, imagem de prévia (`previa.jpg`) e ícone das páginas. Rode de novo se mudar os textos do arquivo.
- `js/google.js`: dados de cada peça (nome, preço, estoque, foto) para a busca do Google.
- `tools/google.py` + `.github/workflows/google.yml`: todo dia, às 6h17, geram `sitemap.xml` e `google-produtos.xml` (lista para o Merchant Center, só pijamas e babydolls a pronta entrega) a partir do catálogo público. Não usam custo, fornecedor nem dado de cliente.
