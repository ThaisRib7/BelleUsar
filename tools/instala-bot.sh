#!/usr/bin/env bash
# Instalação do bot do WhatsApp, passo a passo, no Cloud Shell do projeto.
# Uso: bash tools/instala-bot.sh <PHONE_NUMBER_ID>
# As chaves são coladas aqui (sem aparecer na tela) e vão direto para o Secret Manager.
set -euo pipefail
P=belleusar-96bde
gcloud config set project $P >/dev/null
echo ">> Ativando serviços do Google Cloud (pode levar 1 minuto)..."
gcloud services enable secretmanager.googleapis.com cloudfunctions.googleapis.com run.googleapis.com \
  cloudbuild.googleapis.com artifactregistry.googleapis.com cloudscheduler.googleapis.com --quiet

guarda() { # nome, valor (lido sem eco)
  if gcloud secrets describe "$1" >/dev/null 2>&1; then printf %s "$2" | gcloud secrets versions add "$1" --data-file=- >/dev/null
  else printf %s "$2" | gcloud secrets create "$1" --replication-policy=automatic --data-file=- >/dev/null; fi
  echo "   ok: $1 guardado no Secret Manager"
}

if ! gcloud secrets describe wa-verify-token >/dev/null 2>&1; then
  guarda wa-verify-token "$(openssl rand -hex 32)"
fi

if [ "${PULAR_CHAVES:-}" != 1 ]; then
  echo
  echo ">> Cole a CHAVE SECRETA DO APP da Meta e aperte Enter (não aparece na tela):"
  read -rs V; echo; V=$(printf %s "$V" | tr -d "[:space:]"); [ -n "$V" ] && guarda wa-app-secret "$V"; unset V
  echo ">> Cole o TOKEN DE ACESSO do WhatsApp e aperte Enter (não aparece na tela):"
  read -rs V; echo; V=$(printf %s "$V" | tr -d "[:space:]"); [ -n "$V" ] && guarda wa-token "$V"; unset V
fi

bash "$(dirname "$0")/deploy-whatsapp.sh" "${1:?informe o PHONE_NUMBER_ID}"

bash "$(dirname "$0")/liga-webhook.sh"
