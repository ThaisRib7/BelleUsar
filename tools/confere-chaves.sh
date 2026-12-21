#!/usr/bin/env bash
# Confere o formato das chaves do bot SEM mostrar o conteúdo.
gcloud config set project belleusar-96bde >/dev/null 2>&1
for s in wa-app-secret wa-token wa-verify-token; do
  v=$(gcloud secrets versions access latest --secret=$s 2>/dev/null)
  printf '%s: %s caracteres | 32 hex: %s | começa com EAA: %s | espaço/quebra: %s\n' "$s" "${#v}" \
    "$([[ $v =~ ^[0-9a-f]{32}$ ]] && echo sim || echo não)" "$([[ $v == EAA* ]] && echo sim || echo não)" \
    "$([[ $v =~ [[:space:]] ]] && echo sim || echo não)"
done
