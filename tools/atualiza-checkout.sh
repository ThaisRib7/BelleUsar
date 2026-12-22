#!/usr/bin/env bash
# Atualiza só a função checkout (rodar no Cloud Shell). Mantém segredos e variáveis que já estão no ar.
# Antes, compara com o código no ar e mostra a diferença; mais de 2 linhas diferentes = para e não publica (use FORCA=1 depois de conferir).
set -euo pipefail
P=belleusar-96bde; R=southamerica-east1; cd "$(dirname "$0")/../functions"
T=$(mktemp -d)
B=$(gcloud functions describe checkout --gen2 --project=$P --region=$R --format='value(buildConfig.source.storageSource.bucket)')
O=$(gcloud functions describe checkout --gen2 --project=$P --region=$R --format='value(buildConfig.source.storageSource.object)')
gcloud storage cp "gs://$B/$O" "$T/f.zip" --project=$P >/dev/null 2>&1
unzip -qo "$T/f.zip" index.js package.json -d "$T"
DIF=$(diff "$T/index.js" index.js || true; diff "$T/package.json" package.json || true)
echo "$DIF" | cut -c1-150
N=$(echo "$DIF" | grep -c '^[<>]' || true); echo "LINHAS_DIFERENTES=$N"
[ "$N" -eq 0 ] && { echo JA_ATUALIZADO; exit 0; }
[ "$N" -gt 2 ] && [ "${FORCA:-}" != 1 ] && { echo PAREI_CONFIRA_A_DIFERENCA; exit 1; }
gcloud functions deploy checkout --project=$P --gen2 --region=$R --runtime=nodejs22 --entry-point=checkout --source=. --trigger-http --memory=256Mi --max-instances=5 --quiet 2>&1 | grep -E '^(state|updateTime|ERROR)|ERROR' || true
gcloud functions describe checkout --gen2 --project=$P --region=$R --format='value(state,updateTime)'
echo FIM_OK
