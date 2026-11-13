# Frontend — DS Conhecimento (`React 19 + TypeScript + Vite`)

Aplicação SPA do **DS Conhecimento**, organizada por domínios (*feature-based*) e integrada ao backend FastAPI via `/api/*`.

---

## Stack e Principais Bibliotecas

- **Core:** React `19.3`, TypeScript `~5.9` (`strict: true`), Vite `8.3`
- **Roteamento & Dados:** React Router `7`, TanStack Query `v5` (isolamento por `userId`, cancelamento via `AbortSignal`, limpeza de cache no logout/troca de papel)
- **Editor:** Tiptap `3.33` + `@tiptap/markdown` + `TableKit` + `CorporateImage`
- **UI & Acessibilidade:** Tailwind CSS `3.4` (`darkMode: 'class'`), Radix UI, Lucide React, sistema próprio de `ToastProvider` / `ToastViewport`
- **Testes:** Vitest `5.1`, `@testing-library/react`, `jsdom`

---

## Scripts Disponíveis

Execute a partir da raiz (`npm --prefix frontend ...`) ou dentro de `frontend/`:

| Comando | Descrição |
| :--- | :--- |
| `npm run dev` | Inicia o servidor Vite na porta `5173` com proxy `/api` → `http://127.0.0.1:8000` |
| `npm run typecheck` | Executa checagem estrita de tipos (`tsconfig.app.json` e `tsconfig.node.json`) |
| `npm run build` | Executa `typecheck` e gera o bundle de produção em `frontend/dist` |
| `npm test -- --run` | Executa toda a suíte Vitest (`16` arquivos / `110` testes) |
| `npm run test:markdown` | Executa especificamente os testes de roundtrip Markdown ↔ Tiptap |

---

## Arquitetura de Pastas

```text
frontend/src/
├── app/                 # Definição de rotas (router.tsx) e QueryClient (query-client.ts)
├── components/
│   ├── layout/          # AppShell, Sidebar, TopBar, Breadcrumbs, ErrorBoundary, StateViews, BrandSymbol
│   └── ui/              # Button, Badge, Checkbox, Dialog, Input, Select, Toast
├── features/
│   ├── auth/            # Sessão, ProtectedRoute, usePermissions, LoginPage
│   ├── catalog/         # Catálogo Slite/Linear com debounce e filtros
│   ├── departments/     # Consultas de departamentos e categorias
│   ├── documents/       # Leitor, versões, comentários, dialogs e sanitização HTML
│   ├── editor/          # DocumentEditorPage (Visual / Markdown / Lado a Lado) e engine Markdown
│   ├── governance/      # Gestão administrativa de usuários e auditoria CSV
│   ├── imports/         # Pipeline de importação DOCX
│   ├── navigation/      # Árvore em cascata (CascadeTree) persistida por usuário
│   ├── search/          # Spotlight (Ctrl+K) e SafeSnippet (<mark>)
│   ├── shell/           # Contexto de layout, drawers e ações contextuais
│   └── theme/           # ThemeProvider (Light e Dark com script anti-FOUC em index.html)
├── lib/                 # apiRequest (injeta X-Requested-With: XMLHttpRequest), getApiErrorMessage, cn
├── styles/              # tokens.css (SSOT Light/Dark), globals.css, prose.css
└── types/               # Contratos TypeScript compartilhados
```

---

## Design Tokens, Tema Dark e Padrões Visuais

- A fonte única de verdade de cores e dimensões reside em [src/styles/tokens.css](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/frontend/src/styles/tokens.css) mapeada no [tailwind.config.ts](file:///C:/Users/guilherme.morais/Documents/manuais-procedimentos/frontend/tailwind.config.ts).
- **Modo Dark:** segue paleta grafite neutra estilo VS Code (`--bg-surface: #1e1e1e`, `--bg-app: #191a1b`, `--bg-elevated: #252526`, `--text-primary: #d4d4d4`), alternável na `TopBar` e na tela de login (`localStorage: ds_theme`).
- **Segurança no Frontend:**
  - `X-Requested-With: XMLHttpRequest` é enviado automaticamente por `apiRequest` em mutações.
  - Prévia/leitura HTML é sanitizada por `sanitizeDocumentHtml` e snippets do Spotlight usam `SafeSnippet` (somente `<mark>` sem atributos).
  - Feedback operacional usa `useToast()` ou erro inline em modais — nunca `window.alert()`.
