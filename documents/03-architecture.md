# Arquitetura

**Projeto:** Sistema de Gestão de Manuais Corporativos  
**Status:** Arquitetura consolidada (MVP operacional em FastAPI + React 19)

> [!NOTE]
> **Notas de Implementação Atual (MVP vs. Especificação Inicial):**
> - **Banco de dados e schema:** O MVP opera por padrão com **SQLite** via `SQLAlchemy 2.0` (`Base.metadata.create_all` + `seed.py`), mantendo compatibilidade de ORM para migração futura para PostgreSQL + Alembic.
> - **Conversão DOCX:** Implementada em Python com **`mammoth` + `python-docx`** (sem depender de binário externo Pandoc no runtime).
> - **Frontend oficial:** Implementado em `frontend/` (**React 19 + TypeScript + Vite 8 + Tailwind CSS + TanStack Query v5 + Tiptap `3.33` + `@tiptap/markdown`**), servido a partir de `frontend/dist` pelo FastAPI (`backend/app/static/` permanece apenas como fallback legado).
> - **Testes:** `56` testes em `Pytest` (`backend/tests/`) e `110` testes em `Vitest` (`frontend/src/`).

## 1. Objetivo arquitetural

Construir uma aplicação web interna, self-hosted, para criação, publicação e consulta controlada de manuais e procedimentos. A solução deve ser modular, testável, portátil e não depender de serviços pagos ou licenças comerciais obrigatórias.

## 2. Decisões estruturais

- Arquitetura: monólito modular, com API REST.
- Backend: Python + FastAPI.
- Frontend: React + TypeScript.
- Editor: Tiptap (núcleo e extensões open source selecionadas sob MIT), com modo visual e edição Markdown.
- Persistência: PostgreSQL.
- ORM e migrações: SQLAlchemy 2 + Alembic.
- Validação: Pydantic.
- Testes: Pytest, Vitest e Playwright quando houver fluxos E2E relevantes.
- Execução: Docker Compose.
- Arquivos: armazenamento local persistente no MVP; abstração de storage para permitir MinIO no futuro.
- Pesquisa: PostgreSQL Full Text Search no MVP.
- Cache/fila: não incluir Redis até existir necessidade comprovada.

## 3. Visão dos componentes

### Frontend
Responsável por:
- autenticação e navegação;
- consulta e pesquisa de documentos;
- editor visual/Markdown;
- gestão de comentários;
- telas administrativas.

O frontend não é autoridade de autorização. Toda operação protegida deve ser validada pela API.

### Backend
Organizado por módulos de domínio:
- authentication;
- users;
- departments;
- permissions;
- documents;
- versions;
- editor;
- comments;
- media;
- imports;
- search;
- audit.

Os módulos devem manter regras de negócio fora dos endpoints. Rotas HTTP devem coordenar validação, autorização e serviços de aplicação.

### Banco de dados
PostgreSQL armazena usuários, estrutura organizacional, permissões, metadados documentais, versões, comentários, referências a arquivos e auditoria.

### Armazenamento de arquivos
Arquivos binários ficam fora do banco, em volume persistente. O banco guarda metadados, identificador interno, caminho lógico, MIME, tamanho, hash e vínculo com documento/versão.

## 4. Conteúdo documental

- Markdown é o formato canônico de intercâmbio, exportação e armazenamento das versões editáveis no MVP.
- O Tiptap utiliza seu modelo interno baseado em ProseMirror durante a edição; a conversão Markdown ↔ modelo do editor deve ser testada.
- O conteúdo deve usar um subconjunto Markdown documentado e suportado pelo editor e pelo renderizador.
- Recursos não cobertos pelo Markdown básico (por exemplo, determinados embeds) devem usar blocos/extensões explicitamente definidos.
- Imagens e anexos são armazenados como arquivos e referenciados por identificadores/caminhos controlados pela aplicação.
- O renderizador deve sanitizar HTML e impedir execução de conteúdo ativo.
- O editor visual e o editor Markdown devem preservar o conteúdo suportado em conversões de ida e volta.
- Utilizar `@tiptap/markdown` somente após validar seu estado de maturidade e limitações na versão escolhida.
- Não utilizar pacotes comerciais/proprietários do Tiptap como dependências obrigatórias do MVP; recursos como comentários e conversão DOCX serão implementados com componentes open source ou código próprio.

## 5. Fluxo de documentos e versões

Separar o documento lógico de suas versões:
- `documents`: identidade e metadados atuais do documento;
- `document_versions`: snapshots imutáveis do conteúdo e metadados versionados.

Uma edição não altera silenciosamente uma versão publicada. A publicação aponta para uma versão específica. Uma nova edição gera uma nova versão em rascunho/revisão; a versão publicada continua disponível até a nova publicação.

## 6. Segurança e autorização

- Autenticação local, sem dependência obrigatória de AD/LDAP/Entra ID.
- Senhas armazenadas com Argon2id.
- Sessões seguras, cookies HttpOnly, Secure e SameSite quando aplicável.
- Autorização no backend em toda leitura, alteração, publicação, pesquisa e download.
- Negação por padrão.
- Permissões combinam papel global, escopo departamental e exceções explícitas por documento.
- Downloads e visualização de mídia devem passar por verificação de acesso.
- Uploads devem validar extensão, MIME real, tamanho e nome interno gerado pela aplicação.
- Logs de auditoria separados dos logs operacionais.

## 7. Concorrência e integridade

Usar concorrência otimista: cada edição envia a versão/identificador esperado. Se o documento tiver sido alterado desde a leitura, a API rejeita a gravação e solicita que o usuário recarregue ou compare as alterações. Não permitir sobrescrita silenciosa.

## 8. Importação DOCX

- Preservar o arquivo DOCX original como anexo de origem.
- Extrair texto, títulos, tabelas e imagens para gerar uma proposta Markdown.
- Registrar avisos de elementos não convertidos ou convertidos com perda.
- Exigir revisão humana antes de publicar.
- Não prometer fidelidade perfeita para documentos complexos.
- Validar a solução com uma amostra representativa de DOCX reais antes de fechar a implementação.

## 9. Infraestrutura e operação

- Docker Compose para desenvolvimento e implantação inicial.
- Volumes persistentes para PostgreSQL e arquivos.
- Segredos fornecidos por variáveis de ambiente/arquivo protegido, nunca versionados.
- Health checks e logs estruturados.
- Backup periódico do banco e dos arquivos; testar restauração.
- HTTPS na rede interna por certificado corporativo ou autoridade interna.
- Nenhum dado deve ser enviado a serviços externos como requisito de funcionamento.

## 10. Estrutura inicial sugerida

```text
backend/
  app/
    core/
    modules/
      authentication/
      users/
      departments/
      permissions/
      documents/
      versions/
      comments/
      media/
      imports/
      search/
      audit/
    main.py
  tests/
  alembic/
frontend/
  src/
    app/
    modules/
      authentication/
      documents/
      editor/
      comments/
      administration/
    components/
infrastructure/
docs/
  ADRs/
docker-compose.yml
README.md
```

## 11. Fora do MVP

- edição colaborativa simultânea em tempo real;
- integração com AD/LDAP/Entra ID;
- notificações por e-mail;
- busca semântica/IA;
- armazenamento distribuído;
- aplicativo móvel nativo.

Esses itens só entram após necessidade validada e decisão arquitetural específica.
