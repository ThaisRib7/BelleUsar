#!/usr/bin/env bash
# Publica a versão nova do código do bot (mantém número e chaves já configurados).
set -euo pipefail
cd "$(dirname "$0")/../functions"
gcloud config set project belleusar-96bde >/dev/null 2>&1
PID=$(gcloud functions describe whatsapp --gen2 --region=southamerica-east1 --format='value(serviceConfig.environmentVariables.WA_PHONE_ID)')
gcloud functions deploy whatsapp --entry-point=whatsapp --gen2 --runtime=nodejs22 --region=southamerica-east1 --source=. --trigger-http --allow-unauthenticated \
  --memory=256Mi --max-instances=5 --set-env-vars=WA_PHONE_ID=$PID \
  --set-secrets=WA_TOKEN=wa-token:latest,WA_APP_SECRET=wa-app-secret:latest,WA_VERIFY_TOKEN=wa-verify-token:latest --quiet >/dev/null && echo "ok: bot atualizado"
