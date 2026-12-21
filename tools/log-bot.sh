#!/usr/bin/env bash
# Últimas chamadas recebidas pelo bot (horário, código de resposta) e erros do código. Não mostra mensagens de clientes.
gcloud config set project belleusar-96bde >/dev/null 2>&1
echo ">> Chamadas recebidas (mais recentes primeiro):"
gcloud logging read 'resource.type="cloud_run_revision" AND resource.labels.service_name="whatsapp" AND httpRequest.status>0' \
  --limit=${1:-15} --freshness=2h --format='value(timestamp.date("%H:%M:%S",tz="America/Sao_Paulo"),httpRequest.requestMethod,httpRequest.status)'
echo ">> Avisos e erros do código:"
gcloud logging read 'resource.type="cloud_run_revision" AND resource.labels.service_name="whatsapp" AND severity>=WARNING AND (textPayload:* OR jsonPayload.message:*)' \
  --limit=10 --freshness=2h --format='value(timestamp.date("%H:%M:%S",tz="America/Sao_Paulo"),severity,textPayload,jsonPayload.message)'
echo ">> Eventos (sem conteúdo das mensagens):"
gcloud logging read 'resource.type="cloud_run_revision" AND resource.labels.service_name="whatsapp" AND textPayload:"wa_"' \
  --limit=12 --freshness=2h --format='value(timestamp.date("%H:%M:%S",tz="America/Sao_Paulo"),textPayload)'
