#!/usr/bin/env bash
# Faz o bot reler as chaves do Secret Manager (cria uma revisão nova, sem reinstalar).
gcloud config set project belleusar-96bde >/dev/null 2>&1
for S in whatsapp whatsapplembrete; do
  gcloud run services update $S --region=southamerica-east1 --update-labels=chaves=$(date +%Y%m%d%H%M%S) --quiet >/dev/null && echo "ok: $S reiniciado"
done
