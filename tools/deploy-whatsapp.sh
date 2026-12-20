#!/usr/bin/env bash
# Instala/atualiza o atendimento automático do WhatsApp (rodar no Cloud Shell do projeto, depois da conexão do número na Meta).
# Antes, crie os 3 segredos no Secret Manager (nunca no código):
#   wa-token         token de acesso permanente (usuário do sistema do portfólio BelleUsar, permissão whatsapp_business_messaging)
#   wa-app-secret    chave secreta do app da Meta (Configurações > Básico)
#   wa-verify-token  uma frase aleatória longa inventada por você (a mesma vai no campo "Verificar token" do webhook)
# Uso: bash tools/deploy-whatsapp.sh <PHONE_NUMBER_ID>
set -euo pipefail
P=belleusar-96bde; R=southamerica-east1; PHONE_ID="${1:?informe o PHONE_NUMBER_ID do 62 9231-6145}"
cd "$(dirname "$0")/../functions"
gcloud config set project $P >/dev/null
PN=$(gcloud projects describe $P --format='value(projectNumber)'); SA=$PN-compute@developer.gserviceaccount.com
for S in wa-token wa-app-secret wa-verify-token; do
  gcloud secrets describe $S --format='value(name)' >/dev/null
  gcloud secrets add-iam-policy-binding $S --member=serviceAccount:$SA --role=roles/secretmanager.secretAccessor --condition=None >/dev/null
done
gcloud functions deploy whatsapp --entry-point=whatsapp --gen2 --runtime=nodejs22 --region=$R --source=. --trigger-http --allow-unauthenticated \
  --memory=256Mi --max-instances=5 --set-env-vars=WA_PHONE_ID=$PHONE_ID \
  --set-secrets=WA_TOKEN=wa-token:latest,WA_APP_SECRET=wa-app-secret:latest,WA_VERIFY_TOKEN=wa-verify-token:latest --quiet
echo "URL do webhook (colar na Meta): $(gcloud functions describe whatsapp --gen2 --region=$R --format='value(serviceConfig.uri)')"
echo FIM_OK
