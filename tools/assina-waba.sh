#!/usr/bin/env bash
# Mostra as contas do WhatsApp que o token do bot enxerga e inscreve o app nelas (para as mensagens chegarem no webhook).
# Uso: bash tools/assina-waba.sh [ID_DA_CONTA]. Não mostra nenhuma chave.
set -euo pipefail
gcloud config set project belleusar-96bde >/dev/null 2>&1
APP_ID=1861381565181493; G=https://graph.facebook.com/v23.0
TK=$(gcloud secrets versions access latest --secret=wa-token)
AT="$APP_ID|$(gcloud secrets versions access latest --secret=wa-app-secret)"
IDS=${1:-}; [ -n "$IDS" ] || IDS=$(curl -sS -G "$G/debug_token" --data-urlencode "input_token=$TK" --data-urlencode "access_token=$AT" \
  | python3 -c 'import sys,json;d=json.load(sys.stdin).get("data",{});print(" ".join(sorted({t for s in d.get("granular_scopes",[]) if s["scope"].startswith("whatsapp") for t in s.get("target_ids",[])})))')
[ -n "$IDS" ] || { echo "nenhuma conta do WhatsApp liberada para o token"; exit 1; }
for W in $IDS; do
  echo ">> Conta do WhatsApp $W"
  curl -sS -G "$G/$W/phone_numbers" --data-urlencode "fields=display_phone_number,verified_name,id" --data-urlencode "access_token=$TK" \
    | python3 -c 'import sys,json;[print("   número",p.get("display_phone_number"),"|",p.get("verified_name"),"| PHONE_NUMBER_ID",p.get("id")) for p in json.load(sys.stdin).get("data",[])]'
  curl -sS -X POST "$G/$W/subscribed_apps" --data-urlencode "access_token=$TK" | grep -q '"success":true' && echo "   ok: app inscrito nesta conta" || echo "   aviso: não consegui inscrever"
done
unset TK AT
