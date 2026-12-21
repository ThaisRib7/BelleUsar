#!/usr/bin/env bash
# Instala o bot pela YCloud no Cloud Shell. As chaves são coladas sem aparecer na tela e vão direto para o Secret Manager.
# 1ª vez:  bash tools/instala-ycloud.sh 55DDDNUMERO[,55DDDNUMERO]   (só estes números recebem resposta)
# Liberar: bash tools/instala-ycloud.sh todos
set -euo pipefail
P=belleusar-96bde; R=southamerica-east1; NUM=556292316145; LISTA="${1:?informe os números de teste ou: todos}"
cd "$(dirname "$0")/../functions"; gcloud config set project $P >/dev/null 2>&1
SA=$(gcloud projects describe $P --format='value(projectNumber)')-compute@developer.gserviceaccount.com
guarda() { if gcloud secrets describe "$1" >/dev/null 2>&1; then printf %s "$2" | gcloud secrets versions add "$1" --data-file=- >/dev/null; else printf %s "$2" | gcloud secrets create "$1" --replication-policy=automatic --data-file=- >/dev/null; fi; echo "   ok: $1 guardado"; }
pede() { local V; echo ">> Cole $2 e aperte Enter (não aparece na tela; vazio mantém a atual):"; read -rs V; echo; V=$(printf %s "$V" | tr -d '[:space:]')
  if [ -n "$V" ]; then guarda "$1" "$V"; elif ! gcloud secrets describe "$1" >/dev/null 2>&1; then guarda "$1" "$(openssl rand -hex 32)"; fi; }
pede yc-api-key "a CHAVE DE API da YCloud"
pede yc-webhook-secret "o SEGREDO DO WEBHOOK da YCloud (vazio na 1ª vez)"
for S in yc-api-key yc-webhook-secret; do gcloud secrets add-iam-policy-binding $S --member=serviceAccount:$SA --role=roles/secretmanager.secretAccessor --condition=None >/dev/null; done
gcloud functions deploy whatsappYcloud --entry-point=whatsappYcloud --gen2 --runtime=nodejs22 --region=$R --source=. --trigger-http --allow-unauthenticated \
  --memory=256Mi --max-instances=5 --set-env-vars="^@^YC_NUMERO=$NUM@BOT_SO_NUMEROS=$LISTA" --set-secrets=YC_API_KEY=yc-api-key:latest,YC_WEBHOOK_SECRET=yc-webhook-secret:latest --quiet >/dev/null
# o lembrete de 2h passa a sair pela YCloud (continua sem acesso público)
gcloud functions deploy whatsappLembrete --entry-point=whatsappLembrete --gen2 --runtime=nodejs22 --region=$R --source=. --trigger-http --no-allow-unauthenticated \
  --memory=256Mi --max-instances=1 --set-env-vars=YC_NUMERO=$NUM --set-secrets=YC_API_KEY=yc-api-key:latest --quiet >/dev/null
echo "Endereço do webhook (YCloud > Developers > Webhooks): $(gcloud functions describe whatsappYcloud --gen2 --region=$R --format='value(serviceConfig.uri)')"
echo "Eventos: whatsapp.inbound_message.received e whatsapp.smb.message.echoes"
