# Auditoria Arquitetural — Frontend DS Conhecimento (Di-Santinni S/A)

**Data da Auditoria:** 11 de Novembro de 2026  
**Escopo:** Avaliação de viabilidade técnica, arquitetural e operacional para migração do frontend atual (Vanilla JS ES6+ / HTML5 / CSS3) para **React 19 + TypeScript + Vite + Tailwind CSS + shadcn/ui + TanStack Query**.  
**Status do Sistema Auditado:** Produção / Homologação (Fases 1 a 7 concluídas, 48/48 testes de backend aprovados).

---

## 1. Diagnóstico Atual e Inspeção Estrutural

O frontend atual do **DS Conhecimento** é uma *Single-Page Application* (SPA) artesanal construída em **Vanilla JavaScript (ES6+)** sem *build step* contínuo, servida diretamente pelo **FastAPI** via `StaticFiles` em `/static` e `FileResponse` na rota raiz `/`.

### 1.1. Volumetria e Monolitismo de Arquivos

Toda a camada de apresentação está concentrada em **3 arquivos monolíticos principais** e **1 bundle pré-compilado**:

| Arquivo | Linhas / Tamanho | Responsabilidade Atual | Diagnóstico |
| :--- | :--- | :--- | :--- |
| [`backend/app/static/index.html`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/index.html) | **949 linhas** (~44 KB) | Contém simultaneamente o *App Shell*, Sidebar, Topbar, 3 Views principais, 2 Drawers, 5 Modais, Spotlight e Tela de Login, com eventos inline (`onclick="app.xyz()"`). | **Alto acoplamento declarativo:** Todas as telas existem simultaneamente no DOM e são alternadas via `style.display`. |
| [`backend/app/static/app.js`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/app.js) | **2.934 linhas** (~105 KB) | Contém parser/serializer Markdown customizado (`MarkdownConverter`), componente `ModernSelect`, e a *God Class* `AppState` (2.530 linhas) com estado, chamadas HTTP, manipulação imperativa de DOM e lógica de negócio. | **God Object / Violação de SRP:** Um único objeto global (`window.app`) controla autenticação, árvore, catálogo, leitor, editor Tiptap, busca e governança. |
| [`backend/app/static/style.css`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/style.css) | **3.218 linhas** (~72 KB) | Define os *Design Tokens* (`:root`), reset, layout shell, estilos das 3 propostas visuais (Linear, Slite, Outline), tipografia Tiptap/ProseMirror, componentes customizados e media queries. | **Escopo Global Sem Isolamento:** Presença de múltiplos overrides e uso de `!important` para contornar conflitos de especificidade e estilos inline. |
| [`backend/app/static/vendor/tiptap.bundle.js`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/vendor/tiptap.bundle.js) | **257 KB** (Minificado) | Bundle IIFE pré-empacotado expondo `window.Tiptap` (`Editor`, `StarterKit`, `Table`, `Image`, `Link`, `Placeholder`, `Markdown`). | **Dependência Opaca:** Sem `package.json` na raiz do projeto para regerar ou atualizar extensões do Tiptap com segurança de tipos. |

---

## 2. Estrutura de Diretórios Existente

```text
manuais-procedimentos/
├── Dockerfile                          # Container Python 3.12-slim servindo FastAPI + /app/app/static
├── docker-compose.yml                  # Orquestração com volumes SQLite e storage
├── backend/
│   ├── pyproject.toml                  # Dependências Python (FastAPI, SQLAlchemy, python-docx, fpdf2)
│   ├── app/
│   │   ├── main.py                     # Monta /static e serve index.html em GET /
│   │   ├── api.py                      # 1.074 linhas — Todos os contratos REST (/api/*)
│   │   ├── seed.py                     # Carga inicial homologada (departamentos, perfis, POPs)
│   │   ├── core/                       # config.py, database.py, security.py (JWT + PBKDF2)
│   │   ├── models/                     # entities.py (SQLAlchemy ORM)
│   │   ├── modules/                    # admin, audit, catalog, comments, export, importer, permissions, search, versions
│   │   └── static/                     # <--- CAMADA FRONTEND ATUAL
│   │       ├── index.html              # 949 linhas (DOM completo de todas as telas)
│   │       ├── app.js                  # 2.934 linhas (MarkdownConverter + ModernSelect + AppState)
│   │       ├── style.css               # 3.218 linhas (Design Tokens + Estilos Globais)
│   │       ├── brand/                  # Ativos oficiais SVG/PNG da identidade DS Conhecimento
│   │       │   ├── ds-conhecimento-horizontal.svg
│   │       │   ├── ds-conhecimento-symbol.svg
│   │       │   ├── ds-conhecimento-symbol-small.svg
│   │       │   └── ds-conhecimento-symbol-small-white.svg
│   │       └── vendor/
│   │           ├── tiptap.bundle.js        # 257 KB — Bundle IIFE do Tiptap + tiptap-markdown
│   │           └── tiptap.bundle.js.map    # Source map
│   └── tests/                          # 48 testes automatizados (100% focados no Backend Python)
```

---

## 3. Mapeamento de Telas, Componentes e Funcionalidades

A inspeção exaustiva de [`index.html`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/index.html) e [`app.js`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/app.js) identificou **12 unidades funcionais / telas e componentes interativos**:

### 3.1. Telas e Views Principais
1. **Tela de Login Corporativo (`#app-login-screen`)** — [`index.html#L882-L944`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/index.html#L882-L944), [`app.js#L435-L534`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/app.js#L435-L534):
   - Autenticação por usuário/e-mail e senha, toggle de visibilidade de senha, tratamento de erro HTTP 401 e *Quick-Fill Chips* para homologação rápida de 4 perfis (`admin`, `mariana.costa`, `fernanda.souza`, `joao.santos`).
2. **Catálogo de Documentos (`#catalog-view`)** — [`index.html#L218-L243`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/index.html#L218-L243), [`app.js#L1020-L1200`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/app.js#L1020-L1200):
   - Filtragem por status (`Todos`, `Publicados`, `Em Revisão`, `Rascunhos`), departamento e categoria.
   - Suporte a **3 Propostas de Layout** selecionáveis na Topbar (`layoutProposal`):
     - **Linear Precision (`linear`):** Tabela densa com colunas de título, departamento, categoria, status, versão e data.
     - **Slite Clarity (`slite` - Padrão):** Agrupamento em cards por Sistema/Categoria com snippets de busca.
     - **Outline Master-Detail (`outline`):** Split-pane com lista lateral à esquerda e preview imediato à direita (`#outline-preview-pane`).
3. **Leitor de Documentos Editorial (`#reader-view`)** — [`index.html#L246-L281`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/index.html#L246-L281), [`app.js#L1436-L1546`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/app.js#L1436-L1546):
   - Metadados compactos (status badge, departamento, categoria, data, proprietário, tags `#`), corpo renderizado via `MarkdownConverter.toHtml()`, Sumário Lateral Dinâmico (Table of Contents — ToC) extraído de `<h2>` e `<h3>`, exportação direta para PDF corporativo e controle RBAC dos botões `Editar Documento` e `Publicar Versão`.
4. **Editor Rico Multi-Modo (`#editor-view`)** — [`index.html#L284-L463`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/index.html#L284-L463), [`app.js#L1560-L2045`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/app.js#L1560-L2045):
   - Barra de ferramentas sticky com grupos de formatação (Undo/Redo, B/I/S, H1/H2/H3, Listas, Callout, Codeblock, Imagem e menu dropdown de Tabela 3x3 com adição/exclusão de linhas e colunas).
   - Alternância em tempo real entre **3 modos** (`wysiwyg`, `markdown`, `split` Lado a Lado) com sincronização bidirecional.
   - Menu flutuante de comandos rápidos (*Slash Command Menu* `#slash-command-menu` acionado ao digitar `/`).
   - Barra inferior com resumo de versão (`change_summary`) e ações de workflow (`Salvar Rascunho`, `Submeter p/ Revisão`, `Publicar Versão`).

### 3.2. Componentes de Navegação, Drawers e Modais
5. **Sidebar & Árvore Hierárquica em Cascata (`#sidebar-tree`)** — [`index.html#L37-L137`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/index.html#L37-L137), [`app.js#L579-L770`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/app.js#L579-L770):
   - 3 níveis de profundidade: `Departamento (Nível 1)` ➔ `Sistema/Categoria (Nível 2)` ➔ `Documento (Nível 3)`, com controle de expansão individual (`expandedDepts`, `expandedCats`) e contadores.
6. **Popover de Perfil e Simulador RBAC (`#slite-user-menu`)** — [`index.html#L51-L95`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/index.html#L51-L95), [`app.js#L783-L897`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/app.js#L783-L897):
   - Exibe dados da sessão ativa, atalho para o Painel de Governança e simulador de troca rápida de papel (`switchUser`) exclusivo para administradores.
7. **Spotlight Command Palette & Busca Global (`#spotlight-modal`)** — [`index.html#L839-L877`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/index.html#L839-L877), [`app.js#L1250-L1405`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/app.js#L1250-L1405):
   - Acionado por `Ctrl+K`, `Cmd+K` ou `/`, com debounce de 200ms, pílulas de filtro por departamento, navegação por teclado (`↑`, `↓`, `Enter`, `ESC`) e highlight de snippets `<mark>`.
8. **Drawer de Histórico de Versões (`#versions-drawer`)** — [`index.html#L470-L478`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/index.html#L470-L478), [`app.js#L2048-L2131`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/app.js#L2048-L2131):
   - Lista snapshots imutáveis e permite visualizar qualquer versão histórica (`viewHistoricalSnapshot`) no leitor com banner de aviso.
9. **Drawer de Comentários e Revisão (`#comments-drawer`)** — [`index.html#L481-L495`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/index.html#L481-L495), [`app.js#L2133-L2191`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/app.js#L2133-L2191):
   - Criação de comentários de revisão e alternância de status resolvido/reaberto.
10. **Modal de Criação de Manual/POP (`#modal-new-doc`)** & **Modal de Pipeline DOCX (`#modal-import-docx`)** — [`index.html#L498-L606`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/index.html#L498-L606), [`app.js#L2194-L2383`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/app.js#L2194-L2383):
    - Upload multipart de `.docx`, cálculo de hash SHA-256, alertas de conversão, preview do Markdown extraído e abertura automática no editor para revisão humana.
11. **Modal de Governança Corporativa & Auditoria (`#modal-admin-governance` e `#modal-admin-user-form`)** — [`index.html#L611-L834`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/index.html#L611-L834), [`app.js#L2388-L2895`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/app.js#L2388-L2895):
    - Abas de Gestão de Colaboradores (busca local instantânea, toggle de status ativo/inativo, modal de criação/edição com vínculo de múltiplos departamentos) e Trilha de Auditoria (filtros por ação e ator + exportação CSV UTF-8 BOM).
12. **Componente Customizado `ModernSelect`** — [`app.js#L172-L365`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/app.js#L172-L365):
    - Substitui elementos `<select>` nativos por dropdowns customizados com suporte a teclado, badges automáticos para textos entre parênteses e abertura inteligente (*upward flip*) próximo à borda inferior da janela.

---

## 4. Análise do Gerenciamento de Estado, API e Tiptap

### 4.1. Gerenciamento de Estado (`AppState`)
- **Estado em Memória:** Armazenado em propriedades mutáveis da instância singleton `const app = new AppState()` ([`app.js#L367-L398`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/app.js#L367-L398)): `currentUser`, `allUsers`, `departments`, `categories`, `documents`, `selectedDeptSlug`, `selectedCatSlug`, `selectedStatus`, `searchQuery`, `currentDoc`, `editorMode`, `editorMarkdownContent`, `navTree`, `expandedDepts` (`Set`), `expandedCats` (`Set`), `adminUsersCache`, etc.
- **Persistência Local:** Apenas o token JWT é persistido em `localStorage.getItem("ds_conhecimento_token")`.
- **Ausência de Roteamento por URL (URL State):** O sistema **não utiliza `History API` nem hash routing**. Navegar para um manual, filtrar por departamento ou abrir o editor não altera a URL (`http://localhost:8000/`). Consequentemente:
  - Pressionar **F5 (Refresh)** sempre retorna o usuário para a tela inicial do catálogo, perdendo o documento aberto ou a visão atual.
  - **Não é possível compartilhar links diretos (deep links)** de um manual específico (ex: `/docs/ti/politica-gestao-senhas`) no Teams/Slack/E-mail.
  - Os botões **Voltar / Avançar** do navegador não funcionam dentro da aplicação.
- **Sincronização Estado ➔ UI:** Totalmente manual e imperativa. Após cada mutação (ex: `confirmCreateNewDoc`), o código precisa lembrar de invocar manualmente `await this.loadNavigationTree()`, `await this.loadDepartments()`, `await this.loadDocuments()`, e manipular classes CSS (`classList.add`, `style.display`).

### 4.2. Comunicação com o FastAPI
O método central [`apiFetch(url, options)`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/app.js#L412-L433) encapsula `window.fetch`, injetando o header `Authorization: Bearer <token>` e interceptando respostas `401 Unauthorized` para exibir a tela de login.

**Mapeamento Completo dos 21 Endpoints Consumidos pelo Frontend:**

| Domínio | Método & Endpoint FastAPI | Uso no Frontend (`app.js`) |
| :--- | :--- | :--- |
| **Auth** | `POST /api/auth/login` | Login com usuário/e-mail e senha + cookie `ds_auth_token` |
| **Auth** | `POST /api/auth/logout` | Encerramento de sessão e limpeza de token |
| **Auth** | `GET /api/auth/current-user` | Hidratação da sessão na inicialização (`app.init()`) |
| **Auth** | `GET /api/auth/users` | Lista de usuários para o simulador RBAC |
| **Auth** | `POST /api/auth/switch-user` | Troca rápida de perfil pelo Administrador |
| **Navegação & Catálogo** | `GET /api/navigation/tree` | Árvore hierárquica (Departamentos > Categorias > Documentos) |
| **Navegação & Catálogo** | `GET /api/departments` | Lista de departamentos e contadores |
| **Navegação & Catálogo** | `GET /api/categories` | Lista de categorias/sistemas corporativos |
| **Navegação & Catálogo** | `GET /api/documents` | Listagem filtrada por `dept`, `cat`, `status`, `search` |
| **Busca Global** | `GET /api/search` | Full-text search com ranking de relevância e snippets (`<mark>`) |
| **Documento & Ciclo de Vida** | `POST /api/documents` | Criação de novo manual em estado `draft` |
| **Documento & Ciclo de Vida** | `GET /api/documents/{dept_slug}/{doc_slug}` | Carregamento completo do manual para o Leitor/Editor |
| **Documento & Ciclo de Vida** | `PUT /api/documents/{doc_id}/save-draft` | Salvamento de rascunho com controle de concorrência otimista (`expected_version`) |
| **Documento & Ciclo de Vida** | `POST /api/documents/{doc_id}/transition` | Transição de workflow (`in_review`, `published`, `archived`) |
| **Versões & Exportação** | `GET /api/documents/{doc_id}/version/{ver}` | Visualização de snapshot imutável histórico |
| **Versões & Exportação** | `GET /api/documents/{dept}/{slug}/export/pdf` | Download de PDF corporativo via `Blob` |
| **Comentários** | `POST /api/documents/{doc_id}/comments` | Publicação de comentário em documento |
| **Comentários** | `POST /api/comments/{comment_id}/resolve` | Marcar comentário como resolvido / reabrir |
| **Importação DOCX** | `POST /api/imports/docx-upload` | Upload `multipart/form-data` com extração Markdown + SHA-256 |
| **Importação DOCX** | `POST /api/imports/docx-confirm` | Confirmação de importação gerando documento em rascunho |
| **Governança Admin** | `GET /api/admin/users` | Listagem de colaboradores para gestão administrativa |
| **Governança Admin** | `POST /api/admin/users` | Criação de novo colaborador com papéis e departamentos |
| **Governança Admin** | `PUT /api/admin/users/{user_id}` | Edição de colaborador, senha, papéis e departamentos |
| **Governança Admin** | `PATCH /api/admin/users/{user_id}/status` | Ativação/desativação instantânea de conta |
| **Governança Admin** | `GET /api/admin/audit/logs` | Consulta paginada e filtrada da trilha de auditoria |
| **Governança Admin** | `GET /api/admin/audit/export/csv` | Exportação direta de auditoria em CSV UTF-8 BOM |

### 4.3. Avaliação da Integração com Tiptap e Formato Canônico
A integração atual com o Tiptap ([`app.js#L1560-L1762`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/app.js#L1560-L1762)) apresenta um ponto arquitetural crítico: **existem dois motores de Markdown distintos operando em paralelo no frontend**:
1. **No Editor WYSIWYG (`tiptap.bundle.js`):** Utiliza a extensão oficial `tiptap-markdown` (`editor.storage.markdown.getMarkdown()`), baseada em `markdown-it`, para serializar e parsear o modelo ProseMirror.
2. **No Leitor, Preview Outline e Split-Preview (`MarkdownConverter` em [`app.js#L7-L158`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/app.js#L7-L158)):** Utiliza um parser baseado em **Expressões Regulares (Regex)** de 150 linhas.
   - **Problema Técnico Grave:** O parser Regex `MarkdownConverter.toHtml()` converte apenas listas não-ordenadas (`<ul>`) nas linhas 70-72, **não suportando listas numeradas (`<ol>`)**, tabelas complexas com múltiplas linhas ou blocos aninhados no modo Leitor, enquanto o Tiptap renderiza esses elementos via ProseMirror no modo Editor. Isso gera divergência visual entre o que o autor vê no modo *Visual* (Tiptap) e o que o leitor vê no modo *Leitor* ou *Lado a Lado* (`MarkdownConverter`).

---

## 5. Qualidade e Cobertura de Testes Atual

- **Backend Python (`backend/tests/`):** Excelente cobertura (**48 testes automatizados passando em ~14s**), validando regras de negócio, RBAC por departamento, concorrência otimista (HTTP 409), ciclo de vida de documentos, FTS5/busca, importação DOCX, exportação PDF/CSV e endpoints administrativos.
- **Frontend JavaScript (`0%` de cobertura automatizada):**
  - Não existem testes unitários de componentes ou funções JS (Vitest/Jest).
  - Não existem testes de integração de UI (Testing Library).
  - Não existem testes End-to-End em navegador real (Playwright).
  - Toda validação visual e de interação depende de testes manuais e inspeção de screenshots, o que explica as regressões recentes de CSS/layout (como empilhamento vertical da toolbar do editor, sumiço das abas no modo Markdown e corte de modais em telas de notebook 1366x768).

---

## 6. Problemas Arquiteturais Identificados no Frontend Atual

1. **Acoplamento Forte entre Estado e DOM Imperativo:** Funções como `openAdminUserModal`, `openReader` e `setEditorMode` manipulam dezenas de IDs globais (`document.getElementById`) diretamente. Qualquer mudança estrutural no HTML quebra silenciosamente o JavaScript.
2. **Ausência de Tipagem Estática:** Erros de contrato (como a diferença entre `user.departments` retornando strings vs objetos ou `global_roles` vs `global_role`) exigiram código defensivo complexo ([`app.js#L2614-L2637`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/app.js#L2614-L2637)).
3. **Uso Extensivo de `innerHTML` e Concatenação de Strings:** Mais de 25 blocos de renderização usam template strings injetadas via `innerHTML` com `onclick="app.metodo('${id}')"` inline. Embora `escapeHtml()` seja usado na maioria dos pontos, `r.snippet` e atributos inline representam superfície de risco para XSS e bugs de escape de aspas.
4. **Conflitos de CSS Global e Inline Styles:** A coexistência de estilos inline no `index.html` (`style="display: flex; ..."`), manipulações diretas de `element.style.display` no `app.js` e regras no `style.css` exigiu o uso repetido de `!important` nas media queries para telas de notebook.
5. **Uso de `alert()`, `confirm()` e `prompt()` Nativos:** Bloqueiam a thread principal do navegador e destoam da experiência visual moderna (Slite/Linear) do restante da plataforma.
6. **Ausência de Cache, Deduplicação e Estados de Carregamento Consistentes:** A cada transição de tela ou salvamento, múltiplas requisições sequenciais (`await loadNavigationTree()`, `await loadDepartments()`, `await loadDocuments()`) bloqueiam a UI sem *skeletons* ou invalidação inteligente em background.

---

## 7. Comparação Arquitetural: Stack Atual vs. Stack Candidata (React + TS + Vite)

| Dimensão | Stack Atual (Vanilla JS + HTML5 + CSS Global) | Stack Candidata (React + TS + Vite + TanStack Query + Tailwind + shadcn/ui) | Impacto da Migração |
| :--- | :--- | :--- | :--- |
| **Manutenibilidade** | **Baixa em escala.** Arquivo único `app.js` com ~3.000 linhas e `style.css` com ~3.200 linhas. Difícil localizar efeitos colaterais. | **Muito Alta.** Componentes isolados (< 150 linhas), hooks customizados por domínio e contratos tipados de ponta a ponta. | **Transformacional (+)** |
| **Escalabilidade** | **Limitada.** Adicionar novas fases (ex: Diff visual entre versões, permissões granulares por doc, anexos drag-and-drop) multiplica a complexidade ciclomática do `AppState`. | **Alta.** Arquitetura modular baseada em *features* (`features/catalog`, `features/editor`, `features/governance`) com *code-splitting* automático via Vite. | **Transformacional (+)** |
| **Complexidade** | **Baixa complexidade de build (zero build), mas alta complexidade cognitiva de execução** devido à sincronização manual do DOM. | **Moderada complexidade de toolchain** (Node.js, Vite, TypeScript, Tailwind build), porém **baixa complexidade cognitiva por componente** (UI declarativa `UI = f(state)`). | **Equilibrado (~)** |
| **Produtividade** | **Decrescente.** Correções simples de UI/responsividade exigem caçar seletores CSS globais e manipulações imperativas de `style.display`. | **Alta e Sustentável.** Componentes acessíveis prontos via `shadcn/ui` (Dialog, Select, DropdownMenu, Command/Spotlight, Sheet/Drawer, Toast) eliminam código boilerplate. | **Alto Ganho (+)** |
| **Testabilidade** | **Crítica (0% no frontend).** Impossível testar componentes isoladamente sem carregar todo o `index.html` e mockar `window.app`. | **Excelente.** Testes unitários/integração rápidos com **Vitest + React Testing Library** e testes E2E determinísticos com **Playwright**. | **Transformacional (+)** |
| **Integração com Tiptap** | **Frágil.** Usa bundle IIFE estático (`window.Tiptap`) sem tipos e mantém um segundo parser Regex (`MarkdownConverter`) divergente. | **Nativa (First-Class).** `@tiptap/react` (`useEditor`, `EditorContent`, `BubbleMenu`, `FloatingMenu`) com extensões oficiais via NPM e unificação do parser Markdown. | **Alto Ganho (+)** |
| **Experiência de Dev (DX)** | Sem HMR (Hot Module Replacement), sem autocomplete de contratos da API, sem linter de componentes/acessibilidade. | **Estado da Arte.** Vite HMR instantâneo (< 50ms), TypeScript strict mode, TanStack Query Devtools e componentes tipados. | **Transformacional (+)** |

---

## 8. Viabilidade da Migração, Benefícios e Riscos

### 8.1. Parecer de Viabilidade
A migração é **100% viável e altamente recomendada**, pois:
1. **O Backend FastAPI já é totalmente desacoplado e RESTful:** Todos os 21 endpoints sob `/api/*` já operam exclusivamente com JSON (mais 2 endpoints de download binário PDF/CSV e 1 upload multipart DOCX). Nenhum endpoint renderiza templates Jinja2 no servidor.
2. **O Formato Canônico já é Markdown Puro:** O banco de dados armazena `content_markdown` em texto puro tanto em `Document` quanto em `DocumentVersion`.
3. **Os Design Tokens já estão padronizados em CSS Variables:** Toda a identidade visual *Preto Nobre & Carvão* (`--brand-black`, `--brand-charcoal`, `--brand-border`, `--font-sans`, `--font-mono`) está perfeitamente centralizada no `:root` do `style.css`, podendo ser mapeada 1:1 para o tema do Tailwind CSS e variáveis do `shadcn/ui`.

### 8.2. Benefícios Esperados
- **Roteamento Real por URL (`React Router`):** URLs semânticas e compartilháveis (`/login`, `/`, `/dept/:deptSlug`, `/docs/:deptSlug/:docSlug`, `/docs/:deptSlug/:docSlug/edit`, `/admin/governance`), preservando estado no F5 e habilitando histórico nativo do navegador.
- **Substituição de `ModernSelect`, Modais e Drawers Manuais por `shadcn/ui` (Radix Primitives):** Acessibilidade WAI-ARIA completa, foco gerenciado (*focus trap*), posicionamento flutuante automático via *Floating UI* (nunca corta em telas de notebook) e substituição de `alert()`/`confirm()` por `Sonner/Toast` e `AlertDialog`.
- **Gerenciamento de Server State com `TanStack Query`:** Cache automático da árvore de navegação e documentos, invalidação declarativa (`queryClient.invalidateQueries({ queryKey: ['documents'] })`) e estados nativos de `isLoading` / `isError`.
- **Unificação da Renderização Markdown:** Eliminação do `MarkdownConverter` baseado em Regex em favor do mesmo pipeline Markdown (`tiptap-markdown` / `react-markdown` + `remark-gfm`), garantindo 100% de fidelidade visual entre Leitor, Split-View e Editor WYSIWYG.

### 8.3. Riscos Técnicos e de Regressão (e Mitigações)

| Risco Identificado | Severidade | Estratégia de Mitigação |
| :--- | :---: | :--- |
| **1. Quebra da fidelidade do formato canônico Markdown no round-trip Tiptap** | **Alta** | Manter a mesma extensão `tiptap-markdown` com a exata configuração atual (`html: true, tightLists: true, bulletListMarker: '-', linkify: true, breaks: false`) e criar suíte de testes unitários no Vitest testando *round-trip* de tabelas, listas, callouts e imagens. |
| **2. Perda da identidade visual "Matriz em Cascata — Preto Nobre & Carvão"** | **Média** | Importar integralmente as variáveis `:root` existentes em `tokens.css` e mapeá-las no `tailwind.config.ts` / `@theme`, preservando a tipografia `Plus Jakarta Sans`, `Inter` e `JetBrains Mono`. |
| **3. Regressão nas 3 Propostas de Catálogo (`Linear`, `Slite`, `Outline`)** | **Média** | Componentizar cada proposta como uma sub-view dedicada (`<CatalogLinearView />`, `<CatalogSliteView />`, `<CatalogOutlineView />`) recebendo a mesma prop tipada `DocumentSummary[]`. |
| **4. Alteração no processo de build do Docker (`Dockerfile`)** | **Baixa** | Adotar *Multi-Stage Build* no `Dockerfile`: Estágio 1 (`node:22-alpine`) compila o frontend Vite para `dist/`; Estágio 2 (`python:3.12-slim`) copia `dist/` para `/app/app/static` e mantém o container final enxuto apenas com Python/FastAPI. |
| **5. Autenticação Híbrida (Bearer Token + Cookie `ds_auth_token` + Query Param `token`)** | **Baixa** | Preservar no cliente HTTP (Axios/Fetch wrapper) o envio de `Authorization: Bearer <token>`, `credentials: 'same-origin'` e o parâmetro `?token=` para downloads diretos de CSV. |

---

## 9. Arquitetura Proposta (React + TypeScript + Vite)

### 9.1. Diagrama da Arquitetura Alvo

```mermaid
flowchart TD
    subgraph Browser["Frontend SPA (React 19 + TypeScript + Vite)"]
        Router["React Router v7\n(/, /docs/:dept/:slug, /edit, /admin)"]
        
        subgraph State["Camada de Estado"]
            TQ["TanStack Query v5\n(Server State, Cache & Invalidação)"]
            AuthCtx["Auth & Layout Context\n(Sessão JWT, Simulador RBAC, Proposal Mode)"]
        end

        subgraph Features["Módulos de Domínio (Features)"]
            AuthFeat["features/auth\n(LoginPage, RoleSimulator)"]
            NavFeat["features/navigation\n(AppSidebar, CascadeTree, SpotlightCommand)"]
            CatFeat["features/catalog\n(LinearView, SliteView, OutlineView)"]
            ReadFeat["features/reader\n(DocumentReader, DynamicToC, VersionsSheet, CommentsSheet)"]
            EditFeat["features/editor\n(TiptapEditor, FormattingToolbar, SlashMenu, SplitView)"]
            DocxFeat["features/importer\n(DocxImportDialog)"]
            GovFeat["features/governance\n(GovernanceModal, UsersTable, UserFormDialog, AuditTable)"]
        end

        subgraph UI["Design System Interno"]
            Shadcn["shadcn/ui + Radix UI\n(Dialog, Sheet, Select, Command, Toast)"]
            Tokens["Design Tokens DS Conhecimento\n(Preto Nobre & Carvão + Tailwind CSS)"]
        end

        Router --> Features
        Features --> State
        Features --> UI
    end

    subgraph Backend["Backend Corporativo (Inalterado)"]
        FastAPI["FastAPI (/api/* + StaticFiles)"]
        SQLite[("SQLite + FTS5\n& File Storage")]
        FastAPI --> SQLite
    end

    TQ <-->|"REST JSON / Multipart / Blob\n(Contratos 100% Preservados)"| FastAPI
```

### 9.2. Estrutura de Diretórios Proposta para `frontend/`

```text
manuais-procedimentos/
├── backend/                        # 100% preservado (FastAPI + SQLAlchemy + 48 testes pytest)
├── frontend/                       # Nova aplicação React + TypeScript + Vite
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts              # Proxy /api -> http://127.0.0.1:8000 em dev; build para ../backend/app/static/dist
│   ├── vitest.config.ts
│   ├── playwright.config.ts
│   ├── index.html
│   └── src/
│       ├── main.tsx
│       ├── App.tsx
│       ├── app/
│       │   ├── router.tsx          # Rotas tipadas e ProtectedRoute
│       │   └── providers.tsx       # QueryClientProvider, AuthProvider, TooltipProvider, Toaster
│       ├── styles/
│       │   ├── tokens.css          # Design Tokens originais (--brand-black, --brand-charcoal, etc.)
│       │   ├── globals.css         # Tailwind directives + utilitários
│       │   └── prose.css           # Tipografia editorial canônica (.markdown-body e .tiptap.ProseMirror)
│       ├── lib/
│       │   ├── api-client.ts       # Wrapper tipado sobre fetch com Bearer token e interceptor 401
│       │   └── utils.ts            # cn() (clsx + tailwind-merge), formatadores de data e slugs
│       ├── types/
│       │   └── api.ts              # Interfaces TypeScript espelhando 1:1 os schemas Pydantic do FastAPI
│       ├── components/
│       │   ├── ui/                 # Componentes shadcn/ui (button, dialog, select, sheet, command, badge, switch, table)
│       │   └── layout/             # AppShell, AppSidebar, AppTopbar, Breadcrumbs
│       └── features/
│           ├── auth/               # LoginScreen, UserProfilePopover, AdminRoleSimulator
│           ├── navigation/         # CascadeNavTree, SpotlightModal (cmdk)
│           ├── catalog/            # CatalogPage, LinearTable, SliteHubs, OutlineSplitView
│           ├── reader/             # ReaderPage, MarkdownRenderer, TableOfContents, VersionsDrawer, CommentsDrawer
│           ├── editor/             # EditorPage, TiptapCanvas, EditorToolbar, SlashCommandMenu, SplitEditor
│           ├── importer/           # DocxImportModal
│           └── governance/         # GovernanceDialog, UsersManagementTab, UserFormDialog, AuditTrailTab
└── e2e/                            # Testes End-to-End com Playwright
```

---

## 10. Estratégia de Migração Incremental (Zero Downtime / Zero Quebra de Contrato)

Para eliminar o risco de uma reescrita "Big Bang", propõe-se uma **migração incremental em 5 etapas verificáveis**, onde o sistema atual permanece 100% funcional até a virada de chave final:

### Etapa 1: Fundação, Toolchain, Design Tokens e Contratos Tipados
- Inicializar o projeto Vite (`react-ts`) no diretório `frontend/` (em paralelo ao `backend/app/static/` atual, sem sobrescrevê-lo).
- Configurar proxy de desenvolvimento no Vite (`/api` e `/static/brand` apontando para `http://127.0.0.1:8000`).
- Extrair os Design Tokens de [`style.css`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/static/style.css#L6-L62) para `src/styles/tokens.css` e configurar Tailwind CSS + `shadcn/ui`.
- Criar `src/types/api.ts` mapeando exatamente todos os modelos de resposta e requisição de [`backend/app/api.py`](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/backend/app/api.py).
- Implementar `api-client.ts` e o `AuthProvider` (Fluxo de Login, Logout, Sessão Ativa e Simulador de Perfis).

### Etapa 2: App Shell, Navegação em Cascata, Catálogo (3 Propostas) e Spotlight
- Implementar `AppShell` (`AppSidebar` + `AppTopbar` com Breadcrumbs dinâmicos).
- Migrar a Árvore Hierárquica em Cascata (3 níveis) com `TanStack Query` (`useNavigationTree`).
- Migrar o Catálogo com as 3 visões (`Linear`, `Slite`, `Outline`) e filtros combinados.
- Migrar o Spotlight (`Ctrl+K` / `/`) utilizando o componente `Command` (`cmdk` do `shadcn/ui`), mantendo busca FTS, filtro por departamento e snippets.

### Etapa 3: Leitor de Documentos, Drawers (Versões/Comentários) e Modais de Criação/DOCX
- Migrar o Leitor (`ReaderPage`) com geração automática de Sumário (ToC) e exportação PDF.
- Unificar o renderizador Markdown (`react-markdown` + `remark-gfm` + estilos `.markdown-body`).
- Migrar os Drawers de Histórico de Snapshots e Comentários usando `Sheet` do `shadcn/ui`.
- Migrar os modais `Criar Novo Manual` e `Pipeline de Importação DOCX` usando `Dialog` e `Select` do `shadcn/ui`.

### Etapa 4: Editor Tiptap Multi-Modo e Painel de Governança Corporativa
- Integrar `@tiptap/react` + `tiptap-markdown` preservando 100% a compatibilidade com o Markdown canônico do acervo.
- Implementar a barra de ferramentas horizontal responsiva, o menu `/` (*Slash Commands*) e a alternância instantânea entre `Visual`, `Markdown` e `Lado a Lado` (Split View), bem como o tratamento de conflito de concorrência otimista (HTTP 409).
- Migrar o Painel de Governança (Gestão de Colaboradores + Criação/Edição + Trilha de Auditoria + Exportação CSV).

### Etapa 5: Suíte de Testes (Vitest + RTL + Playwright), Cutover no FastAPI e Dockerfile Multi-Stage
- Escrever testes unitários e de componentes com **Vitest + React Testing Library** (cobrindo renderização Markdown, controle RBAC de botões, formulários e filtros).
- Escrever suíte E2E com **Playwright** validando os fluxos críticos em viewports Desktop (1920x1080) e Notebook (1366x768).
- Configurar o FastAPI (`main.py`) com rota catch-all SPA para suportar *deep-linking* do React Router e atualizar o `Dockerfile` para build multi-stage.

---

## 11. Estimativa Relativa de Esforço por Etapa

| Etapa | Escopo Principal | Complexidade | Esforço Relativo (%) | Pontos de Atenção |
| :--- | :--- | :---: | :---: | :--- |
| **Etapa 1** | Setup Vite + TS + Tailwind + shadcn/ui + Tokens + Auth + API Client | Baixa | **15%** | Mapeamento fiel da paleta *Preto Nobre & Carvão* e cookies/JWT. |
| **Etapa 2** | App Shell + Árvore em Cascata + Catálogo (Linear/Slite/Outline) + Spotlight | Média | **25%** | Preservar regras de auto-expansão da árvore e atalhos globais de teclado. |
| **Etapa 3** | Leitor Editorial + ToC + Drawers (Versões/Comentários) + Novo Doc + DOCX | Média | **20%** | Preview do upload multipart DOCX e visualização de snapshots históricos. |
| **Etapa 4** | Editor Tiptap React (Visual/Markdown/Split + Slash Menu) + Governança Admin | Alta | **25%** | Sincronização bidirecional sem perda no Markdown e posicionamento do Slash Menu. |
| **Etapa 5** | Testes (Vitest + RTL + Playwright) + Cutover FastAPI SPA + Docker Multi-Stage | Média | **15%** | Testes de regressão visual em resolução de notebook (1366x768) e 48 testes backend. |
| **TOTAL** | **Migração Completa com Paridade Funcional 100% + Testes** | **Média** | **100%** | **Zero alterações de contrato no Backend.** |

---

## 12. Recomendação Fundamentada

### Parecer do Arquiteto: **RECOMENDADO COM ALTA PRIORIDADE (GO)**

**Justificativa Técnica e de Negócio:**
1. **Limite Estrutural do Modelo Atual Atingido:** O frontend atual em Vanilla JS cumpriu com excelência seu papel de validação rápida do MVP até a Fase 7, porém atingiu **6.150+ linhas combinadas** (`app.js` + `style.css`) em escopo global. Os problemas recentes de responsividade em telas de notebook, conflitos de especificidade CSS e perda de estado dos botões de modo no editor são sintomas diretos da ausência de componentização isolada e de gerenciamento declarativo de estado.
2. **Ganho Imediato de Usabilidade Corporativa (URLs e Deep Linking):** Em uma plataforma de Gestão do Conhecimento (SOPs/Manuais), a capacidade de copiar o link de um procedimento específico e enviá-lo a um colaborador ou chamá-lo a partir de um sistema interno (ERP/CRM) é essencial. A introdução do `React Router` resolve essa limitação estrutural imediatamente.
3. **Eliminação Definitiva de Bugs de Layout em Modais e Selects:** A substituição do `ModernSelect` manual e dos modais customizados por primitivos `shadcn/ui` (baseados em Radix UI e Floating UI) resolve de forma nativa o posicionamento em janelas pequenas (1366x768), *focus trapping*, navegação por teclado e acessibilidade.
4. **Risco Controlado:** Como o backend FastAPI, o banco SQLite, o motor de busca e os 48 testes automatizados de API já estão prontos, validados e **não sofrerão nenhuma alteração de contrato**, a migração é estritamente confinada à camada de visualização, podendo ser desenvolvida em diretório isolado (`frontend/`) e homologada lado a lado antes da substituição final.
