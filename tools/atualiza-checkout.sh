#!/usr/bin/env bash
# Atualiza só a lista de tamanhos da função checkout (rodar no Cloud Shell).
# Parte do código que já está no ar e troca apenas a linha SIZES; nada mais do repositório vai junto (ex.: bot do WhatsApp).
# Segredos e variáveis que já estão no ar são mantidos.
set -euo pipefail
P=belleusar-96bde; R=southamerica-east1; cd "$(dirname "$0")/../functions"
NOVA=$(grep '^const SIZES = ' index.js); T=$(mktemp -d); mkdir "$T/src"
B=$(gcloud functions describe checkout --gen2 --project=$P --region=$R --format='value(buildConfig.source.storageSource.bucket)')
O=$(gcloud functions describe checkout --gen2 --project=$P --region=$R --format='value(buildConfig.source.storageSource.object)')
gcloud storage cp "gs://$B/$O" "$T/f.zip" --project=$P >/dev/null 2>&1
unzip -qo "$T/f.zip" -d "$T/src"; cp "$T/src/index.js" "$T/antes.js"
sed -i "s|^const SIZES = .*|$NOVA|" "$T/src/index.js"; node --check "$T/src/index.js"
DIF=$(diff "$T/antes.js" "$T/src/index.js" || true); echo "$DIF"
N=$(echo "$DIF" | grep -c '^[<>]' || true)
[ "$N" -eq 0 ] && { echo JA_ATUALIZADO; exit 0; }
[ "$N" -ne 2 ] && { echo PAREI; exit 1; }
gcloud functions deploy checkout --project=$P --gen2 --region=$R --runtime=nodejs22 --entry-point=checkout --source="$T/src" --trigger-http --memory=256Mi --max-instances=5 --quiet >"$T/log" 2>&1 || { grep -i error "$T/log" | head -5; echo FALHOU; exit 1; }
gcloud functions describe checkout --gen2 --project=$P --region=$R --format='value(state,updateTime)'
echo FIM_OK
