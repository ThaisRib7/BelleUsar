#!/usr/bin/env bash
# Registra o número de TESTE da Meta na API (o número da loja, por coexistência, não usa isto).
# O PIN de 6 dígitos é criado aleatoriamente e guardado no Secret Manager (wa-pin-teste).
set -euo pipefail
gcloud config set project belleusar-96bde >/dev/null 2>&1
PID=${1:?PHONE_NUMBER_ID}
gcloud secrets describe wa-pin-teste >/dev/null 2>&1 || printf %06d $((RANDOM*31 % 1000000)) | gcloud secrets create wa-pin-teste --replication-policy=automatic --data-file=- >/dev/null
TK=$(gcloud secrets versions access latest --secret=wa-token); PIN=$(gcloud secrets versions access latest --secret=wa-pin-teste)
curl -sS -X POST "https://graph.facebook.com/v23.0/$PID/register" -H "Authorization: Bearer $TK" -H 'Content-Type: application/json' \
  -d "{\"messaging_product\":\"whatsapp\",\"pin\":\"$PIN\"}"; echo
unset TK PIN
