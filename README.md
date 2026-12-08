# Catálogo Belle Usar

Vitrine pública da Belle Usar: pijamas, babydolls e camisolas, com compra pelo WhatsApp.

- `index.html`: a página inteira (estilos, produtos, frete e cadastro).
- `fotos/`: fotos das peças.

## Como atualizar

As peças são cadastradas na página **Gestão Belle Usar** (no Claude). Depois, é só pedir ao Claude: "atualiza o catálogo". Ele copia as peças e fotos para cá.

## Onde editar no `index.html`

- `const P=[...]`: lista de produtos.
- `const FRETE={...}`: tabela de frete por região (cotada no Melhor Envio).
- `const PHONE=`: WhatsApp que recebe os pedidos.
- Microsoft Clarity: projeto `zpka8mhp7g`, no `<head>`.

## Sincronização automática

Uma tarefa agendada no Claude lê a Gestão e roda `tools/sync.py`:

1. `python3 tools/sync.py faltando produtos.json`: fotos novas que ainda não estão em `fotos/`.
2. `python3 tools/sync.py foto <fotoId> <arquivo>`: recorta bordas pretas e salva `fotos/<fotoId>.jpg`.
3. `python3 tools/sync.py gerar produtos.json`: reescreve a lista de produtos do `index.html`. Responde `SEM_MUDANCAS` se nada mudou.

Depois publica aqui (GitHub) e no catálogo do Claude.
