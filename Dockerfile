# =============================================================================
# DS Conhecimento — Di-Santinni S/A
# Dockerfile Corporativo de Produção (Python 3.12-slim)
# =============================================================================
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    PORT=8000 \
    DATABASE_URL="sqlite:////app/data/manuais.db" \
    STORAGE_PATH="/app/data/storage"

WORKDIR /app

# Instala curl para healthcheck
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Copia arquivo de dependências
COPY backend/pyproject.toml /app/pyproject.toml

# Instala uv e instala todas as dependências
RUN pip install --no-cache-dir uv && \
    python -c "import tomllib; data = tomllib.load(open('pyproject.toml', 'rb')); open('requirements.txt', 'w').write('\n'.join(data['project']['dependencies']))" && \
    uv pip install --system --no-cache -r requirements.txt && \
    rm requirements.txt

# Copia código-fonte da aplicação
COPY backend/app /app/app

# Cria diretórios de dados persistentes e usuário não-root por segurança corporativa
RUN mkdir -p /app/data/storage/temp \
             /app/data/storage/originals \
             /app/data/storage/media && \
    useradd -u 1001 -m -s /bin/bash appuser && \
    chown -R appuser:appuser /app

USER appuser

VOLUME ["/app/data"]

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD curl -f http://localhost:8000/api/health || exit 1

CMD ["python", "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
