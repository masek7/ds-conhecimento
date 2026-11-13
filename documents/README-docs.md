# Documentação Técnica e Arquitetural do Projeto

Documentos técnicos de referência, especificações e registros formais de decisão (ADRs):

- [03-architecture.md](./03-architecture.md): Arquitetura modular, componentes e notas de implementação atual.
- [04-business-rules.md](./04-business-rules.md): Regras de negócio, fluxo editorial e ciclo de vida de versões.
- [06-database-schema.md](./06-database-schema.md): Modelo relacional lógico e estrutura de entidades.
- `ADRs/`: Architecture Decision Records aprovados:
  - `ADR-001-architecture.md`: Arquitetura modular e monólito inicial evolutivo.
  - `ADR-002-markdown-editor.md`: Adoção do Tiptap/ProseMirror com Markdown como formato canônico.
  - `ADR-003-authentication.md`: Autenticação autônoma (Argon2id + JWT HS256) sem dependência externa.
  - `ADR-004-storage-and-deployment.md`: Armazenamento local de anexos e deploy via Docker.
  - `ADR-005-data-model-and-permissions.md`: Precedência de autorização (*Deny-by-default*, RBAC global/departamental).
- `archive/`: Registros históricos de auditoria e roadmap da migração do frontend para React 19 + Vite:
  - `archive/frontend-architecture-audit.md`
  - `archive/frontend-migration-roadmap.md`

---

## Status Consolidado do Projeto

- **Backend (`FastAPI + SQLAlchemy 2.0`):** Autenticação Argon2id/JWT HS256, proteção anti-CSRF, RBAC *Deny-by-default*, workflow editorial (`save-draft` com trava otimista + `transition`), importação DOCX (`mammoth` / `python-docx`), exportação PDF (`ReportLab` / `Pillow`), busca full-text, governança e exportação CSV UTF-8 BOM.
- **Frontend (`React 19 + TypeScript + Vite 8 + Tailwind CSS + TanStack Query + Tiptap 3`):** Catálogo Slite/Linear, Spotlight (`Ctrl+K`) seguro, editor Visual/Markdown/Lado a Lado, drawers de versões/comentários, Toasts institucionais e Modo Dark grafite neutro (`#1e1e1e` / `#191a1b`).
- **Infraestrutura (`Dockerfile` multi-stage + `docker-compose.yml`):** Compilação de `frontend/dist` com Node 22 e execução em Python 3.12-slim com usuário não-root e healthcheck `/api/health`.
- **Qualidade Automatizada:** **`110` testes no frontend (`Vitest`) + `56` testes no backend (`Pytest`) = `166` testes aprovados**.

Para o guia de instalação, configuração e execução, consulte o [README.md principal](../README.md), o [README do Backend](../backend/README.md) e o [README do Frontend](../frontend/README.md).
