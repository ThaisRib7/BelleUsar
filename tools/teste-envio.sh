#!/usr/bin/env bash
# Manda o modelo "hello_world" do número configurado no bot para um celular (abre a conversa de teste).
# Uso: bash tools/teste-envio.sh 55DDDNUMERO
set -euo pipefail
gcloud config set project belleusar-96bde >/dev/null 2>&1
PID=$(gcloud functions describe whatsapp --gen2 --region=southamerica-east1 --format='value(serviceConfig.environmentVariables.WA_PHONE_ID)')
TK=$(gcloud secrets versions access latest --secret=wa-token)
curl -sS -X POST "https://graph.facebook.com/v23.0/$PID/messages" -H "Authorization: Bearer $TK" -H 'Content-Type: application/json' \
  -d "{\"messaging_product\":\"whatsapp\",\"to\":\"${1:?numero}\",\"type\":\"template\",\"template\":{\"name\":\"hello_world\",\"language\":{\"code\":\"en_US\"}}}"; echo
unset TK
