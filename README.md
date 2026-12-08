# Catálogo Belle Usar

Vitrine pública da Belle Usar: pijamas, babydolls e camisolas, com compra pelo WhatsApp.

- `index.html`: Início, com carrossel de campanhas e vitrine de novidades.
- `catalogo.html`: catálogo completo (filtros, peças, sacola com frete, zoom).
- `js/produtos.js`: lista de produtos (gerada pela sincronização, não editar à mão).
- `js/campanhas.js`: slides do carrossel do Início (editar à vontade).
- `tamanhos.html`, `pagamento.html`, `quem-somos.html`, `cadastro.html`: páginas do menu.
- `css/site.css`: visual de todas as páginas. `js/comum.js`: menu lateral, WhatsApp e eventos do Clarity. `js/frete.js`: tabela de frete.
- `fotos/`: fotos das peças.

## Como atualizar

As peças são cadastradas na página **Gestão Belle Usar** (no Claude). Depois, é só pedir ao Claude: "atualiza o catálogo". Ele copia as peças e fotos para cá.

## Onde editar no `index.html`

- `js/produtos.js`: lista de produtos.
- `js/campanhas.js`: campanhas do carrossel.
- `js/frete.js`: tabela de frete por região (cotada no Melhor Envio).
- `const PHONE=`: WhatsApp que recebe os pedidos.
- Microsoft Clarity: projeto `zpka8mhp7g`, no `<head>`.

## Sincronização automática

Tudo se edita na página **Gestão Belle Usar** (no Claude): Peças, Carrossel, Textos do site, Tamanhos e Frete.
Uma tarefa agendada lê a Gestão e roda `tools/sync.py` com um arquivo JSON no formato
`{"produtos":[docs], "campanhas":[docs], "site":{conteúdo}}` (docs = `{"id","updatedAt","data"}`):

1. `python3 tools/sync.py faltando gestao.json`: fotos (de peças e de slides) que ainda não estão em `fotos/`.
2. `python3 tools/sync.py foto <fotoId> <arquivo>`: recorta bordas pretas e salva `fotos/<fotoId>.jpg`.
3. `python3 tools/sync.py gerar gestao.json`: reescreve `js/produtos.js`, `js/campanhas.js`, a tabela de `js/frete.js` e os trechos marcados com `<!--c:nome-->` nas páginas. Responde `SEM_MUDANCAS` se nada mudou.

Depois publica aqui (GitHub) e no catálogo do Claude (todos os arquivos do site).
