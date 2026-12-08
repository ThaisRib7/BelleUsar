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
