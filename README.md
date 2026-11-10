# DS Conhecimento — Sistema Integrado de Manuais & Procedimentos Corporativos

> **Plataforma interna, autônoma e auto-hospedada (self-hosted)** para centralização, governança, edição visual, ciclo editorial, exportação institucional e consulta de manuais e POPs (Procedimentos Operacionais Padrão).

---

## 📌 Status Atual do Projeto (Fases 1 a 7 Concluídas)

O projeto evoluiu com arquitetura sólida, cobertura completa de testes (TDD) e containerização:

- ✅ **Fase 7 — Painel Administrativo de Usuários & Governança Corporativa**:
  - Gestão de colaboradores com RBAC rigoroso: listagem detalhada, criação de novos usuários, edição de dados cadastrais, redefinição de senhas e atribuição de papéis (globais e departamentais).
  - Controle de ativação/desativação instantâneo de contas com trava de segurança anti-lockout (administrador impedido de desativar a si mesmo).
  - Trilha de auditoria regulatória com filtros dinâmicos por ação e usuário ator (`/api/admin/audit/logs`).
  - Exportação oficial da auditoria em formato **CSV (RFC 4180)** com cabeçalhos e suporte total a caracteres da língua portuguesa (**UTF-8 BOM `\ufeff`**) para compatibilidade direta no Microsoft Excel.
  - Painel de Governança visual integrado ao frontend unificado no padrão Black Edition, com abas de gestão e modais responsivos.
- ✅ **Fase 5 — Busca Global Full-Text & Spotlight Command Palette**:
  - Motor de busca ponderado por relevância multi-campo (Código/Slug, Título, Tags, Descrição e Conteúdo Markdown).
  - Extração contextual inteligente de snippets com realce de palavras-chave (`<mark>`).
  - Paleta de comandos instantânea estilo **Spotlight / Linear** via atalho global (`Ctrl + K` ou `/`).
  - Filtragem combinada departamental, por categorias, tags e status.
  - Segurança rigorosa *Deny-by-default* no backend (usuários nunca visualizam snippets ou títulos não autorizados).
- ✅ **Opção A — Autenticação Real & Governança de Acesso**:
  - Criptografia com algoritmo moderno **Argon2id** e tokens de sessão **JWT (HS256)**.
  - Suporte duplo de transporte: cabeçalho `Authorization: Bearer <token>` e cookie seguro `ds_auth_token` (`HttpOnly`, `SameSite=Lax`).
  - Tela de login corporativa com alternador rápido de perfis de homologação (Admin, TI, RH, Leitor).
  - Controle de acesso granular baseado em papéis (RBAC global e departamental) com política *Deny-by-default*.
  - Auditoria resiliente de eventos de autenticação (`AuditLog`).
- ✅ **Opção D — Navegação & Ciclo Editorial Completo**:
  - Árvore de navegação dinâmica por Departamentos, Categorias e Status (`/api/navigation/tree`).
  - Ciclo de vida documental: `draft` ➔ `in_review` ➔ `published` ➔ `archived`.
  - Concorrência otimista com version locking e histórico imutável em snapshots (`DocumentVersion`).
  - Discussões colaborativas com threading e resolução de comentários.
  - Editor rico Tiptap com alternância em tempo real entre WYSIWYG, Markdown puro e Split View.
- ✅ **Opção C — Exportação Corporativa de Documentos em PDF**:
  - Motor institucional baseado em **ReportLab** e **Pillow** (`NumberedCanvas` em dois passos).
  - Cabeçalho padronizado com selo institucional DS Conhecimento, marca d'água corporativa de segurança e rodapé de confidencialidade com hash de integridade e timestamp ISO 8601.
  - Metadados completos na capa (Código, Departamento, Versão Vigente, Responsável, Tags).
  - Botão de exportação direta com 1 clique integrado à barra de leitura.
- ✅ **Opção B — Containerização com Docker & Docker Compose**:
  - Imagem `Dockerfile` multi-stage otimizada com Python 3.13-slim e gerenciador `uv`.
  - Orquestração com `docker-compose.yml` e persistência em volumes locais (`manuais.db` e `/storage`).
  - Endpoint de healthcheck de infraestrutura (`GET /api/health`).
- ✅ **Design System DS Conhecimento — Black Edition**:
  - Identidade visual minimalista e corporativa (`#0F172A`, `#334155`, `#E2E8F0`, `#F8FAFC`).
  - Dropdowns customizados modernos (`ModernSelect`) inspirados em Linear / Slite, substituindo selects nativos do navegador.
  - Ícones vetoriais SVG institucionais e tipografia padronizada (Inter).
- ✅ **Qualidade Assegurada por TDD (Test-Driven Development)**:
  - **48 testes de aceitação e regressão** com **100% de aprovação (48/48)** via `pytest`.

---

## 🛠️ Stack Tecnológica

| Camada | Tecnologias Utilizadas |
|---|---|
| **Backend** | Python 3.13, FastAPI, SQLAlchemy 2.0, Pydantic, Argon2-cffi, PyJWT, ReportLab, Pillow |
| **Frontend** | Vanilla JS moderno (ES6+), HTML5 Semântico, CSS3 / Design Tokens, Bundle Tiptap (ProseMirror) |
| **Persistência** | SQLite 3 (desenvolvimento/homologação local) / PostgreSQL compatível via SQLAlchemy |
| **Documentos** | Markdown como formato canônico, conversor DOCX (`python-docx`), PDF via ReportLab |
| **Infraestrutura**| Docker, Docker Compose, Uvicorn, UV (gerenciamento ultrarrápido de pacotes Python) |

---

## 🚀 Como Executar

### Opção 1: Execução Local (com Python e uv)

1. **Acessar a pasta do backend:**
   ```powershell
   cd backend
   ```

2. **Ativar o ambiente virtual (ou usar `uv`):**
   ```powershell
   # Via script direto:
   .venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
   
   # Ou via uv:
   uv run uvicorn app.main:app --reload --port 8000
   ```

3. **Acessar a aplicação no navegador:**
   - **URL:** [http://127.0.0.1:8000](http://127.0.0.1:8000)
   - **Documentação Interativa da API (Swagger):** [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs)

---

### Opção 2: Execução com Docker Compose

Para subir o sistema com banco persistente e volume de anexos isolado:

```powershell
# Na raiz do repositório:
docker compose up -d --build
```

- Para verificar o status do serviço e banco:
  ```powershell
  curl http://127.0.0.1:8000/api/health
  ```
- Para parar os containers:
  ```powershell
  docker compose down
  ```

---

## 👤 Perfis de Teste Pré-Configurados (Homologação)

O banco de dados de demonstração já inicializa com perfis em conformidade com as regras de governança corporativa:

| Perfil | Usuário | E-mail Corporativo | Papel / Escopo | Senha Padrão |
|---|---|---|---|---|
| **Admin** | `admin` | `carlos.silva@empresa.com` | Administrador Geral (Acesso Irrestrito + Auditoria + Simulação) | `Demo1234!` |
| **TI** | `mariana.costa` | `mariana.costa@empresa.com` | Gestora de TI (Edição, Revisão e Publicação em Tecnologia) | `Demo1234!` |
| **RH** | `fernanda.souza` | `fernanda.souza@empresa.com` | Gestora de RH (Edição e Aprovação em Recursos Humanos) | `Demo1234!` |
| **Editor** | `lucas.mendes` | `lucas.mendes@empresa.com` | Editor de Tecnologia (Criação e Edição de Rascunhos) | `Demo1234!` |
| **Revisor** | `renata.alves` | `renata.alves@empresa.com` | Revisora de RH (Homologação e Pareceres) | `Demo1234!` |
| **Leitor** | `joao.santos` | `joao.santos@empresa.com` | Leitor Geral (Apenas Consulta de Documentos Publicados) | `Demo1234!` |

> 💡 **Dica:** Na tela de login, basta clicar nos botões rápidos de homologação (**Admin**, **TI**, **RH**, **Leitor**) para preenchimento e login automáticos.

---

## 🧪 Suíte de Testes Automatizados (TDD)

Todos os fluxos críticos possuem testes de aceitação e critérios formais de não-regressão. Para executar a suíte completa:

```powershell
& "backend\.venv\Scripts\pytest.exe" -p no:cacheprovider backend\tests\
```

### Cobertura de Módulos de Teste:
1. `backend/tests/test_auth.py` (11 testes):
   - Hashing Argon2id e verificação de senha.
   - Ciclo de vida de tokens JWT e rejeição de tokens adulterados/expirados.
   - Login por username ou e-mail corporativo.
   - Rejeição de senhas inválidas e usuários inexistentes (HTTP 401).
   - Bloqueio de contas inativas (HTTP 403).
   - Validação de endpoints protegidos com cabeçalho Bearer e Cookie `ds_auth_token`.
   - Logout e gravação de logs de auditoria.
   - RBAC e permissão de simulação de usuário (`switch-user`).
2. `backend/tests/test_op_d_navigation_and_editor.py` (4 testes):
   - Árvore de navegação hierárquica por departamentos e contagens.
   - Ciclo de vida completo do documento (`draft` ➔ `in_review` ➔ `published`).
   - Concorrência otimista (detecção de conflito de edição concorrente).
   - Threading de comentários e resolução de apontamentos.
3. `backend/tests/test_pdf_export.py` (3 testes):
   - Geração de binário PDF institucional com ReportLab.
   - Presença de cabeçalho corporativo, rodapé e metadados.
   - Endpoint autenticado de exportação `/export/pdf`.
4. `backend/tests/test_health_and_docker.py` (2 testes):
   - Endpoint `/api/health` e conectividade com a base de dados.
   - Conformidade das configurações do Dockerfile e docker-compose.
5. `backend/tests/test_permissions_and_workflow.py` (3 testes):
   - Regras de precedência ADR-005 (Deny-by-default, allow explícito, papéis departamentais).
6. `backend/tests/test_api_endpoints.py` (7 testes):
   - Integridade de listagem de departamentos, categorias, documentos e importação.
7. `backend/tests/test_search_and_filtering.py` (9 testes):
   - Busca exata por código de documento e por palavras-chave no título.
   - Busca no conteúdo Markdown com extração de snippet e realce com `<mark>`.
   - Busca por tags e ponderação de relevância (score).
   - Isolamento estrito de segurança (Deny-by-default e controle de rascunhos para leitores).
   - Filtros combinados e resiliência contra queries vazias ou caracteres especiais.

---

## 📁 Estrutura do Repositório

```
manuais-procedimentos/
├── backend/
│   ├── app/
│   │   ├── core/                  # Configurações, Segurança (Argon2id/JWT) e Banco de Dados
│   │   ├── models/                # Entidades SQLAlchemy (User, Document, AuditLog, etc.)
│   │   ├── modules/
│   │   │   ├── export/            # Serviço de Geração de PDF Corporativo (ReportLab)
│   │   │   ├── importer/          # Importação e processamento de arquivos DOCX
│   │   │   └── permissions/       # Avaliador central de regras RBAC / ADR-005
│   │   ├── static/                # Frontend Web Estático (SPA Vanilla JS + Tiptap)
│   │   │   ├── brand/             # Logomarcas e identidades vetoriais SVG
│   │   │   ├── index.html         # Casca da aplicação e layouts (Linear/Slite/Outline)
│   │   │   ├── app.js             # Lógica reativa, autenticação, navegação e editor
│   │   │   └── styles.css         # Design system Black Edition e temas corporativos
│   │   ├── api.py                 # Rotas REST da aplicação FastAPI
│   │   ├── main.py                # Ponto de entrada FastAPI e montagem estática
│   │   └── seed.py                # Carga inicial de dados, papéis e usuários
│   └── tests/                     # Suíte completa de testes TDD com pytest
├── documents/                     # Especificações funcionais, regras de negócio e ADRs
│   ├── ADRs/                      # Architecture Decision Records (ADR-001 a ADR-005)
│   ├── 03-architecture.md
│   ├── 04-business-rules.md
│   └── 06-database-schema.md
├── docker-compose.yml             # Orquestração local do ambiente containerizado
├── Dockerfile                     # Construção otimizada da imagem da aplicação
├── context.md                     # Contexto técnico para engenharia e agentes de IA
└── README.md                      # Documentação central do projeto
```

---

## 🔒 Princípios de Segurança e Governança

- **Deny-by-Default**: Nenhum documento ou metadado é exposto sem autorização expressa no backend.
- **Isolamento de Originais**: Arquivos DOCX importados são mantidos intactos no armazenamento para auditoria pericial.
- **Autenticação Autônoma**: Independente de provedores de nuvem ou Active Directory corporativo.
- **Sessões Blindadas**: Tokens com assinatura HMAC-SHA256 e cookies de transporte com flags de proteção estritas.
