#!/usr/bin/env bash
# Prepara o Airflow e o MinIO: tabelas de metadados, usuário da tela e bucket dos documentos. Pode ser repetido.
set -euo pipefail

: "${AIRFLOW__API_AUTH__JWT_SECRET:?IA_AIRFLOW_JWT ausente}"
: "${IA_AIRFLOW_USUARIO:?ausente}"
: "${IA_AIRFLOW_SENHA:?ausente}"

airflow db migrate
airflow users create --username "$IA_AIRFLOW_USUARIO" --password "$IA_AIRFLOW_SENHA" \
  --firstname Equipe --lastname CriarCE --role Admin --email airflow@criarce.invalid
# O comando acima não muda a senha de quem já existe.
airflow users reset-password --username "$IA_AIRFLOW_USUARIO" --password "$IA_AIRFLOW_SENHA"

PYTHONPATH=/opt/airflow/plugins python - <<'PY'
from rag_pipeline.config import PipelineConfig
from rag_pipeline.storage import MinIOStorage

cfg = PipelineConfig.from_env()
MinIOStorage(cfg.minio_endpoint, cfg.minio_access_key, cfg.minio_secret_key, cfg.minio_bucket).create_bucket()
PY
echo "Ingestão pronta."
