#!/usr/bin/env bash
# Instala/atualiza as funções de pagamento (rodar no Cloud Shell do projeto). O token fica no Secret Manager.
set -euo pipefail
P=belleusar-96bde; R=southamerica-east1; cd "$(dirname "$0")/../functions"
gcloud config set project $P >/dev/null
gcloud services enable cloudfunctions.googleapis.com run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com eventarc.googleapis.com
gcloud secrets describe mp-access-token --format='value(name)' >/dev/null
PN=$(gcloud projects describe $P --format='value(projectNumber)'); SA=$PN-compute@developer.gserviceaccount.com
gcloud secrets add-iam-policy-binding mp-access-token --member=serviceAccount:$SA --role=roles/secretmanager.secretAccessor --condition=None >/dev/null
gcloud projects add-iam-policy-binding $P --member=serviceAccount:$SA --role=roles/datastore.user --condition=None >/dev/null
C="--gen2 --runtime=nodejs22 --region=$R --source=. --trigger-http --allow-unauthenticated --memory=256Mi --max-instances=5 --set-secrets=MP_TOKEN=mp-access-token:latest --quiet"
gcloud functions deploy mpWebhook --entry-point=mpWebhook $C
W=$(gcloud functions describe mpWebhook --gen2 --region=$R --format='value(serviceConfig.uri)')
gcloud functions deploy checkout --entry-point=checkout --set-env-vars=WEBHOOK_URL=$W $C
gcloud functions deploy status --entry-point=status $C
echo "STATUS_URL=$(gcloud functions describe status --gen2 --region=$R --format='value(serviceConfig.uri)')"
echo "CHECKOUT_URL=$(gcloud functions describe checkout --gen2 --region=$R --format='value(serviceConfig.uri)')"
echo "WEBHOOK_URL=$W"
echo FIM_OK
