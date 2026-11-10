# Documentação Técnica e Arquitetural do Projeto

Documentos técnicos de referência e registros formais de decisão (ADRs):

- `03-architecture.md`: Arquitetura, componentes e separação de responsabilidades.
- `04-business-rules.md`: Regras de negócio, fluxo editorial e ciclo de vida de versões.
- `06-database-schema.md`: Modelo relacional e estrutura de dados.
- `ADRs/`: Architecture Decision Records aprovados:
  - `ADR-001-architecture.md`: Arquitetura modular e monolito inicial evolutivo.
  - `ADR-002-markdown-editor.md`: Adoção do Tiptap/ProseMirror com Markdown como formato canônico.
  - `ADR-003-authentication.md`: Autenticação autônoma (Argon2id + JWT HS256) sem dependência externa.
  - `ADR-004-storage-and-deployment.md`: Armazenamento local de anexos e deploy via Docker.
  - `ADR-005-data-model-and-permissions.md`: Precedência de autorização (*Deny-by-default*, RBAC global/departamental).

---

## 📌 Status Consolidado do Projeto

Todas as etapas do plano de implementação foram desenvolvidas sob diretrizes de **TDD (Test-Driven Development)**:

1. **Opção A (Autenticação & Governança)**: Implementada e validada.
2. **Opção D (Navegação Hierárquica, Editor Tiptap & Workflow)**: Implementada e validada.
3. **Opção C (Exportação de PDF Corporativo)**: Implementada e validada.
4. **Opção B (Containerização Docker & Docker Compose)**: Implementada e validada.
5. **Garantia de Qualidade**: 30 testes automatizados com 100% de aprovação (`pytest`).

Para o guia completo de instalação, uso e execução, consulte o [README.md principal na raiz do repositório](../README.md).
