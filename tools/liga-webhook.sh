#!/usr/bin/env bash
# Liga (ou religa) o webhook do bot na Meta, sem mostrar nenhuma chave.
set -euo pipefail
gcloud config set project belleusar-96bde >/dev/null
# liga o webhook na Meta direto daqui (sem ninguém copiar o token de verificação)
APP_ID=1861381565181493; R=southamerica-east1
URL=$(gcloud functions describe whatsapp --gen2 --region=$R --format='value(serviceConfig.uri)')
echo ">> Ligando o webhook na Meta..."
RESP=$(curl -sS -X POST "https://graph.facebook.com/v23.0/$APP_ID/subscriptions" \
  --data-urlencode "object=whatsapp_business_account" --data-urlencode "callback_url=$URL" \
  --data-urlencode "fields=messages,smb_message_echoes" \
  --data-urlencode "verify_token=$(gcloud secrets versions access latest --secret=wa-verify-token)" \
  --data-urlencode "access_token=$APP_ID|$(gcloud secrets versions access latest --secret=wa-app-secret)")
if echo "$RESP" | grep -q '"success":true'; then echo "   ok: webhook ligado"; else echo "   aviso: a Meta respondeu: $RESP"; fi
echo INSTALACAO_OK
