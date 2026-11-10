# Backend — DS Conhecimento

Serviço REST em **Python 3.13 + FastAPI + SQLAlchemy 2.0**, com arquitetura modular, persistência relacional, autenticação criptográfica e exportação corporativa de documentos.

---

## 🛠️ Tecnologias e Bibliotecas Principais

- **FastAPI**: Framework web assíncrono de alta performance para a API REST.
- **SQLAlchemy 2.0**: ORM declarativo com suporte a SQLite e PostgreSQL.
- **Argon2-cffi**: Hashing de senhas de última geração resistente a ataques de força bruta e GPU (Argon2id).
- **PyJWT / HMAC-SHA256**: Geração e verificação de tokens Bearer corporativos à prova de violação.
- **ReportLab & Pillow**: Motor corporativo para geração de PDFs com cabeçalho institucional, paginação em dois passos e marca d'água.
- **Python-docx**: Extração e conversão de documentos legados em DOCX para Markdown editorial.
- **Uvicorn**: Servidor ASGI de produção.

---

## 🚀 Execução do Backend

### Usando o Ambiente Virtual

```powershell
# Ativar venv e rodar uvicorn
.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

### Usando o gerenciador `uv`

```powershell
uv run uvicorn app.main:app --reload --port 8000
```

---

## 📋 Mapeamento de Endpoints Principais

### 1. Autenticação & Governança
- `POST /api/auth/login`: Autenticação com e-mail ou username; emite Bearer token e cookie `ds_auth_token`.
- `POST /api/auth/logout`: Revoga sessão e registra log de auditoria.
- `GET /api/auth/current-user`: Retorna dados, permissões e papéis do usuário autenticado.
- `GET /api/auth/users`: Lista usuários para simulação (exclusivo para perfil Administrador).
- `POST /api/auth/switch-user`: Alterna a sessão ativa para simulação de outro colaborador (RBAC restrito).

### 2. Navegação & Busca Global (Fase 5)
- `GET /api/search`: Busca full-text multi-campo (título, código, tags, Markdown) com ponderação de relevância, snippets com `<mark>` e filtros combinados.
- `GET /api/navigation/tree`: Árvore hierárquica completa de departamentos, categorias e contagem de manuais acessíveis.
- `GET /api/departments`: Lista departamentos ativos respeitando permissões.
- `GET /api/categories`: Lista categorias de documentos.

### 3. Gestão Documental & Ciclo Editorial
- `GET /api/documents`: Catálogo de documentos filtráveis por departamento, categoria, status e tags.
- `POST /api/documents`: Criação de novo rascunho de manual/procedimento.
- `GET /api/documents/{dept_slug}/{doc_slug}`: Consulta completa de documento, versão vigente e permissões.
- `PUT /api/documents/{dept_slug}/{doc_slug}`: Atualização de conteúdo com controle de concorrência otimista.
- `POST /api/documents/{dept_slug}/{doc_slug}/publish`: Aprovação e publicação de nova versão.
- `GET /api/documents/{dept_slug}/{doc_slug}/versions`: Histórico imutável de snapshots do documento.

### 4. Exportação & Mídia
- `GET /api/documents/{dept_slug}/{doc_slug}/export/pdf`: Download do PDF corporativo diagramado no padrão institucional.
- `POST /api/import/docx`: Upload de arquivo DOCX legado, extração de texto/imagens e criação de rascunho.
- `POST /api/media/upload`: Upload seguro de imagens e anexos em mídia local.

### 5. Auditoria & Infraestrutura
- `GET /api/audit/logs`: Relatório pericial de trilhas de auditoria (exclusivo Administrador).
- `GET /api/health`: Healthcheck para monitoramento e orquestração Docker.

---

## 🧪 Execução de Testes Automatizados (TDD)

A suíte cobre 100% dos requisitos de aceitação do sistema:

```powershell
& ".venv\Scripts\pytest.exe" -p no:cacheprovider tests\
```

Para executar um módulo de teste específico:
```powershell
& ".venv\Scripts\pytest.exe" tests\test_admin_governance.py
& ".venv\Scripts\pytest.exe" tests\test_search_and_filtering.py
& ".venv\Scripts\pytest.exe" tests\test_auth.py
& ".venv\Scripts\pytest.exe" tests\test_op_d_navigation_and_editor.py
& ".venv\Scripts\pytest.exe" tests\test_pdf_export.py
& ".venv\Scripts\pytest.exe" tests\test_health_and_docker.py
```

---

## 🔒 Endpoints Administrativos & Governança (Fase 7)

Exclusivos para usuários com papel de administrador (`is_admin=True`):

| Método | Endpoint | Descrição |
|---|---|---|
| `GET` | `/api/admin/users` | Listagem de todos os usuários com perfis e departamentos |
| `POST` | `/api/admin/users` | Criação de novo colaborador com perfil e vínculos |
| `PUT` | `/api/admin/users/{id}` | Edição de colaborador e redefinição de senha |
| `PATCH`| `/api/admin/users/{id}/status` | Ativação/desativação rápida (com trava anti-lockout) |
| `GET` | `/api/admin/audit/logs` | Trilha de auditoria com paginação e filtros |
| `GET` | `/api/admin/audit/export/csv` | Exportação de auditoria em CSV (RFC 4180 / UTF-8 BOM) |

---

## ⚙️ Variáveis de Ambiente

| Variável | Padrão | Descrição |
|---|---|---|
| `DATABASE_URL` | `sqlite:///<backend>/manuais.db` | URI de conexão com o banco de dados |
| `STORAGE_PATH` | `<backend>/storage` | Diretório para anexos, originais DOCX e mídias |
| `SECRET_KEY` | `corporative-secure-secret-key...` | Chave secreta para assinatura de tokens JWT |
| `TESTING` | `0` | Se definido como `1`, desativa o re-seed automático ao iniciar |
