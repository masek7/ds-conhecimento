# DS Conhecimento — Plataforma Corporativa de Manuais & Procedimentos

> Plataforma interna, autônoma e auto-hospedada (*self-hosted*) para centralização, edição visual/Markdown, ciclo editorial, exportação institucional em PDF e consulta controlada de manuais e POPs (Procedimentos Operacionais Padrão).

---

## Visão Geral e Funcionalidades

- **Frontend Moderno (SPA React 19 + TypeScript):**
  - Shell responsivo com barra lateral retrátil (`Sidebar`), cabeçalho contextual (`TopBar`), breadcrumbs e alternância nativa de temas **Light** e **Dark (grafite neutro estilo VS Code)** com persistência em `localStorage`.
  - **Catálogo em Duas Visões:** alternância entre *Slite* (agrupamento por seção) e *Linear* (lista tabular de alta densidade), com busca estabilizada por *debounce* (250 ms), filtros reais e títulos amigáveis da árvore de navegação.
  - **Busca Global (Spotlight — `Ctrl + K`):** pesquisa full-text com TanStack Query, cancelamento via `AbortSignal`, filtros por departamento/status, navegação completa por teclado (`role="listbox"` / `aria-activedescendant`) e renderizador seguro de `<mark>` sem `dangerouslySetInnerHTML`.
  - **Editor Rich-Text Tiptap 3:** modos **Visual (WYSIWYG)**, **Markdown** e **Lado a Lado**, conversão canônica via `@tiptap/markdown`, bloqueio otimista (`expected_version`) e controle de edição por RBAC (`can_edit` / `can_publish`).
  - **Leitor Institucional e Drawers:** sumário automático (ToC) com desambiguação de âncoras, histórico imutável de versões, comentários colaborativos e notificações institucionais via *Toast* (`useToast`).
  - **Importação DOCX e Exportação PDF:** pipeline de upload, prévia e criação de rascunho a partir de `.docx` preservando o arquivo original, além de exportação direta de PDF oficial diagramado.
  - **Governança & Auditoria:** gestão administrativa de usuários (criação, edição, ativação/desativação com trava anti-lockout), simulador rápido de perfis de homologação, trilha de auditoria e exportação CSV (RFC 4180 com BOM UTF-8).

- **Backend REST (FastAPI + SQLAlchemy 2.0):**
  - Autenticação própria sem dependência externa (Argon2id + tokens JWT HS256 em cabeçalho `Bearer` e cookie `ds_auth_token` `HttpOnly`, `SameSite=Lax`).
  - Proteção anti-CSRF (`Origin` + `X-Requested-With: XMLHttpRequest`) em mutações `/api/*`.
  - Autorização *Deny-by-default* baseada em papéis globais, departamentais e exceções por documento (ADR-005).
  - Persistência SQLite padrão para desenvolvimento/containerização (portável para PostgreSQL via SQLAlchemy) e armazenamento local isolado de anexos e originais.

---

## Stack Tecnológica

| Camada | Tecnologias |
| :--- | :--- |
| **Backend** | Python (>= 3.11), FastAPI, SQLAlchemy 2.0, Pydantic, Argon2-cffi, HMAC-SHA256 JWT, ReportLab, Pillow, Mammoth, python-docx |
| **Frontend** | React 19, TypeScript (~5.9), Vite 8, Tailwind CSS 3.4, TanStack Query v5, React Router 7, Tiptap 3 (`@tiptap/markdown`), Radix UI, Lucide |
| **Testes** | **110 testes** frontend (`Vitest 5` + Testing Library + jsdom em 16 arquivos) + **56 testes** backend (`Pytest` em 10 arquivos) |
| **Infraestrutura** | Docker multi-stage (`Node 22-alpine` + `Python 3.12-slim`), Docker Compose, Uvicorn, `uv` |

---

## Como Executar

### 1. Desenvolvimento Local (Backend + Frontend Vite)

**Pré-requisitos:** Python `>= 3.11` (`uv` ou `.venv`) e Node.js `>= 20.19` / `>= 22.12`.

1. **Configurar variáveis de ambiente (opcional em desenvolvimento):**
   ```powershell
   Copy-Item .env.example .env
   ```

2. **Subir o Backend FastAPI (`:8000`):**
   ```powershell
   cd backend
   .venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
   ```
   - Swagger UI: `http://127.0.0.1:8000/docs`
   - Healthcheck: `http://127.0.0.1:8000/api/health`

3. **Subir o Frontend React (`:5173` com proxy `/api` → `:8000`):**
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```
   - Aplicação em dev: `http://127.0.0.1:5173`

4. **Servir o bundle de produção direto pelo FastAPI (`:8000`):**
   ```powershell
   npm --prefix frontend run build
   ```
   Quando `frontend/dist` está compilado, o FastAPI entrega automaticamente a SPA React na porta `8000` (mantendo `backend/app/static/` apenas como fallback legado).

---

### 2. Execução com Docker Compose (Produção Multi-Stage)

O `Dockerfile` compila o frontend React com Node 22 e empacota junto ao runtime Python 3.12-slim + Uvicorn em usuário não-root:

```powershell
docker compose up -d --build
```

- Verificar saúde do serviço: `curl http://127.0.0.1:8000/api/health`
- Encerrar containers: `docker compose down`

> **Importante:** Em produção, defina `SECRET_KEY` forte via variável de ambiente/`.env` e configure `ENVIRONMENT=production` (ativa `COOKIE_SECURE=true` por padrão para HTTPS).

---

## Perfis de Demonstração (Seed Inicial)

Quando `TESTING` não é `1`, o banco inicializa com perfis corporativos padrão (atualmente com senha padrão de homologação `Demo1234!`):

| Perfil | Usuário | E-mail | Escopo |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin` | `carlos.silva@empresa.com` | Administrador Geral, Auditoria e Simulação |
| **TI** | `mariana.costa` | `mariana.costa@empresa.com` | Gestora de Tecnologia da Informação |
| **RH** | `fernanda.souza` | `fernanda.souza@empresa.com` | Gestora de Recursos Humanos |
| **Editor** | `lucas.mendes` | `lucas.mendes@empresa.com` | Editor em Tecnologia da Informação |
| **Revisor** | `renata.alves` | `renata.alves@empresa.com` | Revisora em Recursos Humanos |
| **Leitor** | `joao.santos` | `joao.santos@empresa.com` | Leitor Geral (somente documentos publicados) |

---

## Suítes de Testes Automatizados

- **Frontend (`16` arquivos / `110` testes):**
  ```powershell
  npm --prefix frontend test -- --run
  npm --prefix frontend run build
  ```
- **Backend (`10` arquivos / `56` testes):**
  ```powershell
  backend\.venv\Scripts\pytest.exe -p no:cacheprovider backend\tests\
  ```

---

## Estrutura do Repositório

```text
manuais-procedimentos/
├── backend/
│   ├── app/
│   │   ├── core/            # Configurações, banco SQLAlchemy e segurança (Argon2id + JWT HS256)
│   │   ├── models/          # Entidades ORM (User, Department, Document, DocumentVersion, AuditLog...)
│   │   ├── modules/         # Serviços de domínio (admin, export PDF, importer DOCX, permissions, search)
│   │   ├── static/          # Fallback legado em Vanilla JS preservado para coexistência
│   │   ├── api.py           # Rotas REST (/api/*)
│   │   ├── main.py          # App FastAPI, middleware anti-CSRF/Origin e entrega de frontend/dist
│   │   └── seed.py          # Carga inicial de departamentos, papéis e usuários de homologação
│   ├── tests/               # Suíte Pytest (10 módulos / 56 testes)
│   ├── pyproject.toml       # Dependências Python e configuração Pytest
│   └── README.md            # Documentação detalhada da API e testes backend
├── frontend/
│   ├── public/brand/        # Ativos SVG oficiais da marca DS Conhecimento
│   ├── src/
│   │   ├── app/             # Router e QueryClient (TanStack Query v5)
│   │   ├── components/      # Shell (Sidebar, TopBar, Breadcrumbs) e UI primitivos (Button, Dialog, Toast...)
│   │   ├── features/        # Módulos por domínio (auth, catalog, documents, editor, governance, imports, navigation, search, theme)
│   │   ├── lib/             # Cliente HTTP (`apiRequest`, cabeçalho anti-CSRF, tratamento de erros)
│   │   └── styles/          # Tokens Light/Dark (`tokens.css`), estilos globais e tipografia editorial (`prose.css`)
│   ├── package.json         # Dependências e scripts Vite/Vitest/TypeScript
│   └── README.md            # Guia técnico do frontend
├── documents/               # Especificações funcionais, ADRs e arquivo histórico da migração
├── .env.example             # Modelo de variáveis de ambiente
├── .dockerignore
├── .gitignore
├── context.md               # Contexto arquitetural e diretrizes para engenharia e agentes
├── docker-compose.yml       # Orquestração local com volume persistente
└── Dockerfile               # Build multi-stage (Node 22 + Python 3.12)
```
