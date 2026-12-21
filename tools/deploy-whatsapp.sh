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
# lembrete único 2h depois (função SEM acesso público; só o Cloud Scheduler chama, com identidade própria)
gcloud functions deploy whatsappLembrete --entry-point=whatsappLembrete --gen2 --runtime=nodejs22 --region=$R --source=. --trigger-http --no-allow-unauthenticated \
  --memory=256Mi --max-instances=1 --set-env-vars=WA_PHONE_ID=$PHONE_ID --set-secrets=WA_TOKEN=wa-token:latest --quiet
gcloud services enable cloudscheduler.googleapis.com
SAS=bot-lembrete@$P.iam.gserviceaccount.com
gcloud iam service-accounts describe $SAS >/dev/null 2>&1 || gcloud iam service-accounts create bot-lembrete --display-name="Lembrete do bot WhatsApp"
gcloud functions add-invoker-policy-binding whatsappLembrete --region=$R --member=serviceAccount:$SAS >/dev/null
LU=$(gcloud functions describe whatsappLembrete --gen2 --region=$R --format='value(serviceConfig.uri)')
gcloud scheduler jobs describe bot-lembrete --location=$R >/dev/null 2>&1 && gcloud scheduler jobs delete bot-lembrete --location=$R --quiet
gcloud scheduler jobs create http bot-lembrete --location=$R --schedule="*/15 * * * *" --time-zone="America/Sao_Paulo" --uri="$LU" --http-method=POST --oidc-service-account-email=$SAS --oidc-token-audience="$LU"
# sessões do bot (sacola e, no máximo, o número enquanto o lembrete pode sair) somem sozinhas 24h depois
gcloud firestore fields ttls update expira --collection-group=bot_sessoes --database=belleusar --enable-ttl --async --quiet || echo "Aviso: ative o TTL do campo expira em bot_sessoes pelo console do Firestore"
echo "URL do webhook (colar na Meta): $(gcloud functions describe whatsapp --gen2 --region=$R --format='value(serviceConfig.uri)')"
echo FIM_OK
