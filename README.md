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

Dica: nos links do Instagram use `belleusar.com.br/?origem=instagram` para medir as visitas que vêm de lá.
