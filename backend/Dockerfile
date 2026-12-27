FROM python:3.12-slim AS builder
WORKDIR /app
ENV UV_COMPILE_BYTECODE=1 UV_LINK_MODE=copy UV_PYTHON_DOWNLOADS=never
COPY --from=ghcr.io/astral-sh/uv:0.12.15 /uv /usr/local/bin/uv
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev --no-install-project
COPY src ./src
RUN uv sync --locked --no-dev

FROM python:3.12-slim AS runner
WORKDIR /app
ENV AMBIENTE=producao PATH=/app/.venv/bin:$PATH PYTHONUNBUFFERED=1
# O projeto é instalado em modo editável: o `migrar` procura `migracoes` ao lado de `src`.
COPY --from=builder /app/.venv ./.venv
COPY --from=builder /app/src ./src
COPY migracoes ./migracoes
# UID 1000 é o dono do volume de chaves já em uso. Um volume novo herda o dono e a permissão desta pasta.
RUN useradd --uid 1000 --no-create-home criarce && install -d -o criarce -g criarce -m 700 data/chaves
USER criarce
EXPOSE 8000
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=2)"]
# No SIGTERM, os pedidos em curso têm 5 s para terminar: o `docker stop` mata o processo em 10 s.
CMD ["uvicorn", "criarce.app:criar_app", "--factory", "--host", "0.0.0.0", "--port", "8000", "--no-access-log", "--timeout-graceful-shutdown", "5"]
