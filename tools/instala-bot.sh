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
  read -rs V; echo; [ -n "$V" ] && guarda wa-app-secret "$V"; unset V
  echo ">> Cole o TOKEN DE ACESSO do WhatsApp e aperte Enter (não aparece na tela):"
  read -rs V; echo; [ -n "$V" ] && guarda wa-token "$V"; unset V
fi

bash "$(dirname "$0")/deploy-whatsapp.sh" "${1:?informe o PHONE_NUMBER_ID}"

# liga o webhook na Meta direto daqui (sem ninguém copiar o token de verificação)
APP_ID=1861381565181493; R=southamerica-east1
URL=$(gcloud functions describe whatsapp --gen2 --region=$R --format='value(serviceConfig.uri)')
echo ">> Ligando o webhook na Meta..."
curl -sS -X POST "https://graph.facebook.com/v23.0/$APP_ID/subscriptions" \
  --data-urlencode "object=whatsapp_business_account" --data-urlencode "callback_url=$URL" \
  --data-urlencode "fields=messages,smb_message_echoes" \
  --data-urlencode "verify_token=$(gcloud secrets versions access latest --secret=wa-verify-token)" \
  --data-urlencode "access_token=$APP_ID|$(gcloud secrets versions access latest --secret=wa-app-secret)" | grep -o '"success":true' && echo "   ok: webhook ligado" || echo "   aviso: não consegui ligar o webhook automaticamente"
echo INSTALACAO_OK
