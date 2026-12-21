#!/usr/bin/env bash
# Troca uma chave do bot no Secret Manager (colada sem aparecer na tela).
# Uso: bash tools/troca-chave.sh app   |   bash tools/troca-chave.sh token
set -euo pipefail
gcloud config set project belleusar-96bde >/dev/null 2>&1
case "${1:-}" in app) S=wa-app-secret; N="CHAVE SECRETA DO APP";; token) S=wa-token; N="TOKEN DE ACESSO";; *) echo "use: app ou token"; exit 1;; esac
echo ">> Cole a $N e aperte Enter (não aparece na tela):"
read -rs V; echo; V=$(printf %s "$V" | tr -d '[:space:]')
[ -n "$V" ] || { echo "nada colado"; exit 1; }
printf %s "$V" | gcloud secrets versions add $S --data-file=- >/dev/null && echo "   ok: $S atualizado"; unset V
