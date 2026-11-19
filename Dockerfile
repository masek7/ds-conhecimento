# =============================================================================
# DS Conhecimento — Di-Santinni S/A
# Dockerfile Multi-Stage de Produção (Node 22 + Python 3.12-slim)
# =============================================================================

# -----------------------------------------------------------------------------
# Stage 1: Build do Frontend Oficial (React 19 + TypeScript + Vite 8)
# -----------------------------------------------------------------------------
FROM node:22-alpine AS frontend-builder

WORKDIR /build/frontend

COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

COPY frontend/ ./
RUN npm run build


# -----------------------------------------------------------------------------
# Stage 2: Runtime Backend FastAPI + Bundle SPA Compilado
# -----------------------------------------------------------------------------
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    PORT=8000 \
    ENVIRONMENT="production" \
    DATABASE_URL="sqlite:////app/data/manuais.db" \
    STORAGE_PATH="/app/data/storage"

WORKDIR /app/backend

# Instala curl para healthcheck
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    && rm -rf /var/lib/apt/lists/*

# Instala dependências Python com uv
COPY backend/pyproject.toml /app/backend/pyproject.toml
RUN pip install --no-cache-dir uv && \
    python -c "import tomllib; data = tomllib.load(open('pyproject.toml', 'rb')); open('requirements.txt', 'w').write('\n'.join(data['project']['dependencies']))" && \
    uv pip install --system --no-cache -r requirements.txt && \
    rm requirements.txt

# Copia backend, entrypoint e bundle compilado da SPA React (resolvido em /app/frontend/dist por backend/app/main.py)
COPY backend/app /app/backend/app
COPY backend/alembic.ini /app/backend/alembic.ini
COPY backend/alembic /app/backend/alembic
COPY backend/docker-entrypoint.sh /app/docker-entrypoint.sh
COPY --from=frontend-builder /build/frontend/dist /app/frontend/dist

# Cria diretórios persistentes e usuário não-root por segurança corporativa
RUN chmod +x /app/docker-entrypoint.sh && \
    mkdir -p /app/data/storage/temp \
             /app/data/storage/originals \
             /app/data/storage/media && \
    useradd -u 1001 -m -s /bin/bash appuser && \
    chown -R appuser:appuser /app

USER appuser

VOLUME ["/app/data"]

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD curl -f http://localhost:8000/api/health || exit 1

CMD ["/app/docker-entrypoint.sh"]
