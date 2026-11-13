# Backend — DS Conhecimento

Serviço REST em **Python (>= 3.11) + FastAPI + SQLAlchemy 2.0**, com arquitetura modular, persistência relacional, autenticação criptográfica própria, importação de DOCX, exportação corporativa em PDF e trilha de auditoria.

---

## Tecnologias e Bibliotecas Principais

- **FastAPI & Pydantic:** API REST tipada com validação estrita de contratos e schemas.
- **SQLAlchemy 2.0:** ORM declarativo com SQLite padrão no MVP (compatível com PostgreSQL).
- **Argon2-cffi:** Hashing de senhas com Argon2id.
- **Segurança JWT HS256 (`app/core/security.py`):** Emissão e validação nativa com HMAC-SHA256 (sem dependência externa de PyJWT) com suporte a Bearer e cookie `ds_auth_token` (`HttpOnly`, `SameSite=Lax`, `Secure` em produção).
- **Middleware Anti-CSRF (`app/main.py`):** Validação de `Origin` contra `ALLOWED_ORIGINS` e exigência de `X-Requested-With: XMLHttpRequest` em mutações `/api/*`.
- **ReportLab & Pillow:** Motor de exportação PDF corporativo com cabeçalho institucional, marca d'água e paginação em dois passos.
- **Mammoth & python-docx:** Extração estruturada de documentos `.docx` para rascunhos Markdown preservando o arquivo original.
- **Uvicorn:** Servidor ASGI que também entrega o bundle compilado `frontend/dist` (com fallback para `backend/app/static/`).

---

## Execução do Backend

```powershell
# A partir de backend/
.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000

# Ou via uv
uv run uvicorn app.main:app --reload --port 8000
```

---

## Endpoints Reais da API (`backend/app/api.py`)

### 1. Saúde & Infraestrutura
- `GET /api/health` — Status da API e conectividade com o banco de dados.

### 2. Autenticação & Sessão
- `POST /api/auth/login` — Autenticação por e-mail ou username; emite token JWT e cookie `ds_auth_token`.
- `POST /api/auth/logout` — Encerra sessão e registra evento de auditoria.
- `GET /api/auth/current-user` — Dados, papéis globais/departamentais e permissões do usuário autenticado.
- `GET /api/auth/users` — Lista colaboradores disponíveis para simulação (exclusivo Administrador).
- `POST /api/auth/switch-user` — Alterna usuário da sessão para simulação de perfil.

### 3. Navegação, Catálogo & Busca
- `GET /api/navigation/tree` — Árvore hierárquica de departamentos, categorias e procedimentos acessíveis via RBAC.
- `GET /api/departments` — Lista departamentos ativos acessíveis.
- `GET /api/categories` — Lista categorias (filtráveis por departamento).
- `GET /api/search` — Busca full-text com pontuação, total real, `match_locations`, snippets com `<mark>` e filtros (`dept`, `cat`, `status`, `tag`).
- `GET /api/documents` — Listagem filtrada do catálogo documental.

### 4. Documentos, Versões, Comentários & PDF
- `GET /api/documents/lookup/{identifier}` — Busca documento por ID numérico ou slug.
- `GET /api/documents/{dept_slug}/{doc_slug}` — Detalhe completo, versão atual, histórico e permissões (`can_edit`, `can_publish`).
- `GET /api/documents/{doc_id}/version/{version_number}` — Snapshot histórico imutável de uma versão específica.
- `POST /api/documents` — Criação de novo documento em rascunho.
- `PUT /api/documents/{doc_id}/save-draft` — Salvamento de rascunho com trava de concorrência otimista (`expected_version`).
- `POST /api/documents/{doc_id}/transition` — Transição editorial (`target_status`: `draft`, `in_review`, `published`, `archived`) validada por RBAC.
- `POST /api/documents/{doc_id}/comments` — Inclusão de comentário editorial.
- `POST /api/comments/{comment_id}/resolve` — Marcação de comentário como resolvido.
- `GET /api/documents/{dept_slug}/{doc_slug}/export/pdf` — Download do PDF oficial diagramado.
- `GET /api/documents/lookup/{identifier}/export/pdf` — Download do PDF por identificador alternativo.

### 5. Importação DOCX & Mídia
- `POST /api/imports/docx-upload` — Envio do `.docx`, validação e armazenamento do original + geração de token.
- `POST /api/imports/docx-preview` — Prévia convertida para Markdown e lista de avisos/imagens extraídas.
- `POST /api/imports/docx-confirm` — Confirmação e criação do procedimento em rascunho (`draft`).
- `GET /api/media/{media_id}` — Entrega controlada de mídia/anexo autenticada por RBAC.

### 6. Administração, Governança & Auditoria
- `GET /api/audit-logs` — Consulta de logs de auditoria.
- `GET /api/admin/users` — Listagem administrativa de usuários.
- `POST /api/admin/users` — Criação de usuário com papéis globais/departamentais.
- `PUT /api/admin/users/{user_id}` — Atualização cadastral, papéis e redefinição de senha.
- `PATCH /api/admin/users/{user_id}/status` — Ativação/desativação de conta (com proteção anti-lockout).
- `GET /api/admin/audit/logs` — Trilha de auditoria administrativa paginada e filtrável.
- `GET /api/admin/audit/export/csv` — Exportação CSV (RFC 4180 + BOM UTF-8).

---

## Suíte de Testes Automatizados (`10` módulos / `56` testes)

```powershell
# A partir da raiz do repositório:
backend\.venv\Scripts\pytest.exe -p no:cacheprovider backend\tests\
```

Módulos em `backend/tests/`:
1. `test_admin_governance.py` (`9` testes)
2. `test_api_endpoints.py` (`7` testes)
3. `test_auth.py` (`11` testes)
4. `test_health_and_docker.py` (`2` testes)
5. `test_op_d_navigation_and_editor.py` (`4` testes)
6. `test_pdf_export.py` (`3` testes)
7. `test_pdf_markdown_compatibility.py` (`2` testes)
8. `test_permissions_and_workflow.py` (`3` testes)
9. `test_search_and_filtering.py` (`9` testes)
10. `test_security_audit_stage2b.py` (`6` testes)

---

## Variáveis de Ambiente (`app/core/config.py`)

| Variável | Padrão | Descrição |
| :--- | :--- | :--- |
| `ENVIRONMENT` | `development` | Modo de execução (`development` ou `production`) |
| `DATABASE_URL` | `sqlite:///<backend>/manuais.db` | URI SQLAlchemy do banco de dados |
| `STORAGE_PATH` | `<backend>/storage` | Diretório para mídia, temporários e originais DOCX |
| `SECRET_KEY` | Valor padrão de dev (trocar em prod) | Chave HMAC-SHA256 dos tokens JWT |
| `COOKIE_SECURE` | `false` em dev / `true` em `production` | Define flag `Secure` do cookie de sessão |
| `ALLOWED_ORIGINS` | Origins locais (`8000`, `5173`, `4173`, `4174`) | Lista separada por vírgulas permitida em CORS/CSRF |
| `TESTING` | `0` | Quando `1`, desativa `create_all` e `seed_database` no boot |
