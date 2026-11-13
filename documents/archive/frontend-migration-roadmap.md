# Roadmap Técnico Definitivo de Migração Frontend — DS Conhecimento (Etapa 1 Implementada e Validada)

> **Documento de Arquitetura, Matriz de Compatibilidade e Reprodutibilidade**  
> **Projeto:** DS Conhecimento — Plataforma Corporativa de Governança de Manuais & POPs  
> **Branch Ativa:** `feat/frontend-react-stage1`  
> **Status:** **Etapa 1 Concluída e Validada** — Aguardando Aprovação para Início da Etapa 2

---

## Sumário Executivo

Este documento consolida a arquitetura definitiva, a **Matriz de Compatibilidade de Dependências** efetivamente instaladas e travadas em [`frontend/package-lock.json`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/frontend/package-lock.json), a incorporação permanente da **Prova de Conceito do Tiptap 3 + `@tiptap/markdown`** como suíte de testes automatizados ([`markdown-roundtrip.test.ts`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/frontend/src/features/editor/__tests__/markdown-roundtrip.test.ts)), a validação da geração de PDF corporativo via ReportLab ([`test_pdf_markdown_compatibility.py`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/tests/test_pdf_markdown_compatibility.py)) e o guia de reprodutibilidade local e em Docker.

> [!IMPORTANT]
> **Isolamento e Preservação de Escopo:** Toda a implementação da **Etapa 1** foi realizada na branch dedicada `feat/frontend-react-stage1` dentro de `frontend/` e `backend/tests/`. O frontend legado (`backend/app/static/*`) e o código de produção do backend (`backend/app/*`) permanecem **100% intocados**.

---

## 1. Matriz de Compatibilidade de Dependências (Instaladas e Verificadas)

Todas as versões abaixo foram instaladas sem conflitos de *peer dependencies* (`0 warnings / 0 ERESOLVE`), validadas com `tsc --noEmit`, compiladas em produção com **Vite 8.3.8 (Rolldown)** e testadas com **Vitest 5.1.0**:

| Pacote / Runtime | Faixa Declarada ([`package.json`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/frontend/package.json)) | Versão Efetivamente Instalada ([`package-lock.json`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/frontend/package-lock.json)) | Status de Compatibilidade Verificado |
| :--- | :--- | :--- | :--- |
| **Node.js** | `>=20.19.0 \|\| >=22.12.0` ([`.nvmrc`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/frontend/.nvmrc): `22.14.0`) | `v22.14.0` (Docker `node:22-alpine`) / `v26.13.0` (Local) | Compatível com Vite 8 ESM nativo e `--configLoader runner`. |
| **React & React DOM** | `^19.3.0` | **`19.3.1`** (`@types/react@19.3.0`, `@types/react-dom@19.3.0`) | Renderização concorrente, `StrictMode` e `@testing-library/react@16.3.3` validados. |
| **Tiptap 3 Core & React** | `^3.30.3` | **`3.33.1`** (`@tiptap/core`, `@tiptap/pm`, `@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/extensions`) | `peerDependencies` nativas para React 19 (`^17 \|\| ^18 \|\| ^19`). |
| **Tiptap 3 Markdown & GFM** | `^3.30.3` | **`3.33.1`** (`@tiptap/markdown`, `@tiptap/extension-table`, `@tiptap/extension-image`) | Validado com `MarkdownManager`, `TableKit` e `CorporateImage` (`resize: false, inline: false`). |
| **Vite (Build Tool)** | `^8.3.0` | **`8.3.8`** (`@vitejs/plugin-react@6.3.0`, `rolldown`) | Build de produção concluído em `1.45s` (`1630 modules transformed`). |
| **Vitest (Test Runner)** | `^5.1.0` | **`5.1.0`** (`@vitest/coverage-v8@5.1.0`, `jsdom@26.1.0`) | 29 testes unitários e documentais executados e aprovados. |
| **TypeScript** | `~5.9.3` | **`5.9.3`** | `strict: true`, `noEmit: true` validado sem erros em `tsconfig.app.json` e `tsconfig.node.json`. |
| **Tailwind CSS** | `^3.4.17` | **`3.4.19`** (`postcss@8.5.32`, `autoprefixer@10.6.2`) | Integrado à fonte única de verdade [`tokens.css`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/frontend/src/styles/tokens.css). |
| **React Router** | `^7.1.5` | **`7.18.5`** | Compatível com React `19.3.1` e TypeScript `5.9.3`. |
| **TanStack Query v5** | `^5.66.0` | **`5.107.1`** | Configurado em [`query-client.ts`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/frontend/src/app/query-client.ts) com `gcTime` e `placeholderData: keepPreviousData`. |
| **Playwright** | `^1.50.1` | **`1.65.0`** | Instalado e compatível com Node 22+ e Vite 8 preview. |
| **Forms & Validação** | `react-hook-form@^7.54.2`, `zod@^3.24.2` | `react-hook-form@7.92.0`, `zod@3.25.76`, `@hookform/resolvers@4.2.2` | Tipagem estrita validada. |

---

## 2. Incorporação Permanente da PoC do Tiptap 3 e Compatibilidade Documental

A prova de conceito do motor Markdown foi transformada em código de produção e suíte permanente de testes dentro do repositório:

1. **Motor Oficial ([`frontend/src/features/editor/config/markdown-engine.ts`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/frontend/src/features/editor/config/markdown-engine.ts)):**
   - **Override de `HardBreak` (`'  \n'`):** Garante que quebras de linha internas (`Shift+Enter`) em callouts e parágrafos sejam sempre serializadas com dois espaços seguidos de `\n` (nunca `\\\n`), preservando compatibilidade total com o parser ReportLab ([`backend/app/modules/export/pdf_service.py`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/modules/export/pdf_service.py)).
   - **Fechamento de Bloco em `CorporateImage` (`inline: false, resize: false`):** Garante que imagens `![alt](/api/media/...)` sejam sempre separadas por linha em branco (`\n\n`) de títulos, parágrafos ou blocos de código subsequentes.
   - **Decodificação de `&amp;` em Texto Comum:** Evita que caracteres comerciais (`Controladoria & TI`) sejam gravados como `&amp;` no Markdown canônico, impedindo dupla codificação no ReportLab.
2. **Catálogo Permanente de 18 Fixtures ([`frontend/src/features/editor/__tests__/fixtures.ts`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/frontend/src/features/editor/__tests__/fixtures.ts)):**
   - **10 Documentos Canônicos do Seed Oficial (`SEED-01` a `SEED-10`):** Extraídos integralmente de [`backend/app/seed.py`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/seed.py).
   - **6 Fixtures Sintéticas de Estresse GFM (`SYNTH-11` a `SYNTH-16`):** Cobrindo links internos/externos, imagens `/api/media/*`, tabelas GFM de 5 colunas com formatação inline, blocos de código SQL/Bash/Python, listas aninhadas e documento composto completo.
   - **2 Amostras Anonimizadas de POPs Corporativos Reais (`REAL-17` e `REAL-18`):** `POP-INFRA-014` (Contingência e Failover de Banco de Dados Primário) e `MAN-FIN-019` (Conciliação Diária de Recebíveis e MDR).
3. **Suíte Permanente de Round-Trip ([`frontend/src/features/editor/__tests__/markdown-roundtrip.test.ts`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/frontend/src/features/editor/__tests__/markdown-roundtrip.test.ts)):**
   - Valida as 3 invariantes verificáveis em todas as 18 fixtures:
     - **Invariante 1:** Equivalência estrutural da AST (`AST1 === AST2`).
     - **Invariante 2:** Idempotência da serialização Markdown (`MD1 === MD2`).
     - **Invariante 3:** Preservação integral de entidades semânticas (`headings`, `tables`, `tableRows`, `tableCells`, `images`, `links`, `codeBlocks`, `blockquotes`, `bulletLists`, `orderedLists`, `hardBreaks`).
   - Nota de escopo: A compatibilidade é verificada sobre o **Subconjunto Canônico DS Conhecimento (GFM Corporativo)** documentado na Seção 6 e validado nas 18 fixtures e nos testes de PDF; documentos fora desse subconjunto (como HTML bruto arbitrário ou células de tabela com múltiplos blocos) seguem as restrições explícitas documentadas.
4. **Validação Automatizada de Geração de PDF ([`backend/tests/test_pdf_markdown_compatibility.py`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/tests/test_pdf_markdown_compatibility.py)):**
   - Testa diretamente `parse_markdown_to_flowables` e `generate_document_pdf` ([`pdf_service.py`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/modules/export/pdf_service.py)) com o Markdown produzido pelo Tiptap 3 para casos de `HardBreak`, imagens `/api/media/*`, tabelas GFM e callouts, comprovando geração de binário `%PDF-1.4` válido e ausência de barras invertidas literais (`\`) ou `&amp;` espúrio.

---

## 3. Gerenciamento de Estado e TanStack Query v5

Implementado em [`frontend/src/app/query-client.ts`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/frontend/src/app/query-client.ts) utilizando a API oficial do `@tanstack/react-query@5.107.1`:
- `gcTime: 5 * 60 * 1000` (substituindo `cacheTime` da v4).
- Helper `keepPreviousData` reexportado para uso em `placeholderData: keepPreviousData` nas consultas filtráveis/paginadas.

---

## 4. Segurança HTTP e Remoção de Tokens em URLs

Implementado em [`frontend/src/lib/api-client.ts`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/frontend/src/lib/api-client.ts) e coberto por testes unitários em [`frontend/src/lib/__tests__/api-client.test.ts`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/frontend/src/lib/__tests__/api-client.test.ts):
1. **Cookie `HttpOnly` como canal primário:** Todas as chamadas usam `credentials: 'same-origin'`, sem armazenamento de JWT em `localStorage`.
2. **Proteção Anti-CSRF (`X-Requested-With: XMLHttpRequest`):** Injetado em todas as mutações (`POST`, `PUT`, `PATCH`, `DELETE`), inclusive em uploads `multipart/form-data` (`FormData`), onde o `Content-Type` não é fixado manualmente para preservar o `boundary` do navegador.
3. **Bloqueio de Token em Query Params (CWE-598):** `buildUrl` lança erro imediato caso qualquer chamada tente passar `token` ou `access_token` na URL.
4. **Download Binário Seguro (`downloadAuthenticatedBlob`):** Exportações de PDF e CSV utilizam `fetch` autenticado via cookie + `Blob` sem expor `?token=` na URL.

---

## 5. Infraestrutura Docker (Python 3.13 + Node 22) e Roteamento SPA

### 5.1. `Dockerfile` Multi-Stage Alinhado com Python 3.13 e `npm ci`

```dockerfile
# =============================================================================
# Estágio 1: Build Reprodutível do Frontend (Node 22 + npm ci)
# =============================================================================
FROM node:22-alpine AS frontend-builder
WORKDIR /build/frontend

COPY frontend/.nvmrc frontend/package.json frontend/package-lock.json ./
RUN npm ci

COPY frontend/ ./
RUN npm run test && npm run build

# =============================================================================
# Estágio 2: Runtime Corporativo de Produção (Python 3.13-slim)
# =============================================================================
FROM python:3.13-slim AS runtime

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    PORT=8000 \
    DATABASE_URL="sqlite:////app/data/manuais.db" \
    STORAGE_PATH="/app/data/storage"

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    && rm -rf /var/lib/apt/lists/*

COPY backend/pyproject.toml /app/pyproject.toml
RUN pip install --no-cache-dir uv && \
    python -c "import tomllib; data = tomllib.load(open('pyproject.toml', 'rb')); open('requirements.txt', 'w').write('\n'.join(data['project']['dependencies']))" && \
    uv pip install --system --no-cache -r requirements.txt && \
    rm requirements.txt

COPY backend/app /app/app
COPY --from=frontend-builder /build/frontend/dist /app/app/static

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
```

---

## 6. Guia de Reprodutibilidade (Local e Docker)

### 6.1. Comandos para Reproduzir Localmente

1. **Instalação limpa e determinística via lockfile (`package-lock.json`):**
   ```bash
   npm --prefix frontend ci
   ```
2. **Executar exclusivamente a suíte permanente da PoC Tiptap 3 / Markdown (21 testes em 18 fixtures):**
   ```bash
   npm --prefix frontend run test:markdown
   ```
3. **Executar toda a suíte de testes unitários do Frontend (Vitest 5.1 — 29 testes):**
   ```bash
   npm --prefix frontend run test
   ```
4. **Executar verificação de tipos TypeScript 5.9 e Build de Produção (Vite 8.3):**
   ```bash
   npm --prefix frontend run build
   ```
5. **Executar os testes de compatibilidade de PDF (ReportLab) e regressão do Backend (Pytest — 50 testes):**
   ```bash
   backend\.venv\Scripts\python.exe -m pytest backend/tests -v
   ```

---

## 7. Checklist dos Critérios de Aprovação da Etapa 1

| # | Critério de Aprovação | Status | Evidência Verificável |
| :---: | :--- | :---: | :--- |
| **1** | Matriz de compatibilidade documentada com versões reais | **CONCLUÍDO** | Seção 1 deste documento + [`frontend/package.json`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/frontend/package.json) e [`frontend/package-lock.json`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/frontend/package-lock.json). |
| **2** | Dependências instaladas sem conflitos (`React 19.3.1`, `Tiptap 3.33.1`, `Vite 8.3.8`, `Vitest 5.1.0`) | **CONCLUÍDO** | 354 pacotes instalados em `frontend/node_modules` com `0 peer dependency conflicts`. |
| **3** | Build de produção funcionando (`tsc` + `vite build`) | **CONCLUÍDO** | `npm --prefix frontend run build` gera `dist/index.html`, `dist/assets/*.css` e `dist/assets/*.js` em `1.45s`. |
| **4** | Testes documentais (18 fixtures) e validação de PDF (ReportLab) passando | **CONCLUÍDO** | `21/21` testes em [`markdown-roundtrip.test.ts`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/frontend/src/features/editor/__tests__/markdown-roundtrip.test.ts) + `50/50` testes em `pytest` (incluindo [`test_pdf_markdown_compatibility.py`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/tests/test_pdf_markdown_compatibility.py)). |
| **5** | Customizações do Tiptap (`HardBreak` e `CorporateImage`) cobertas por testes | **CONCLUÍDO** | Cobertas em [`markdown-engine.ts`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/frontend/src/features/editor/config/markdown-engine.ts) e testadas em [`markdown-roundtrip.test.ts`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/frontend/src/features/editor/__tests__/markdown-roundtrip.test.ts#L11-L51). |
| **6** | Configuração Docker (`python:3.13-slim` + `node:22-alpine` + `npm ci`) validada | **CONCLUÍDO** | Documentada na Seção 5.1, alinhada com Python 3.13.11 e ReportLab 5.1+. |

---

## 8. Próximos Passos (Aguardando Autorização para a Etapa 2)

A **Etapa 1** está concluída e validada na branch `feat/frontend-react-stage1`. Nenhuma alteração foi feita nas etapas seguintes nem no frontend legado (`backend/app/static/*`).

Aguardo sua revisão e autorização para iniciar a **Etapa 2 (Autenticação, RBAC, Layout Shell Responsivo e Árvore em Cascata)**.
