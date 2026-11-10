# Modelo de dados — PostgreSQL

**Projeto:** Sistema de Gestão de Manuais Corporativos  
**Status:** Modelo lógico inicial; nomes e tipos podem ser ajustados durante a implementação.

## 1. Convenções

- Chaves primárias: UUID.
- Datas: `timestamptz`, armazenadas em UTC.
- Texto: `text`/`varchar` conforme necessidade.
- Exclusão lógica para entidades operacionais quando houver necessidade de retenção.
- FKs explícitas e índices para colunas de relacionamento e filtros.
- Restrições de integridade no banco, além de validações na aplicação.

## 2. Entidades principais

### users
- `id` UUID PK
- `username` varchar UNIQUE NOT NULL
- `email` varchar NULL
- `password_hash` text NOT NULL
- `display_name` varchar NOT NULL
- `is_active` boolean NOT NULL DEFAULT true
- `must_change_password` boolean NOT NULL DEFAULT false
- `created_at`, `updated_at` timestamptz NOT NULL

### departments
- `id` UUID PK
- `name` varchar NOT NULL
- `slug` varchar UNIQUE NOT NULL
- `parent_id` UUID NULL FK → departments.id
- `is_active` boolean NOT NULL DEFAULT true
- `created_at`, `updated_at` timestamptz NOT NULL

Impedir ciclos na hierarquia por validação transacional na aplicação ou mecanismo equivalente.

### department_memberships
- `user_id` UUID FK → users.id
- `department_id` UUID FK → departments.id
- `created_at` timestamptz NOT NULL
- PK composta (`user_id`, `department_id`)

### roles
- `id` UUID PK
- `name` varchar UNIQUE NOT NULL
- `description` text NULL
- `is_system` boolean NOT NULL DEFAULT false

### permissions
- `id` UUID PK
- `key` varchar UNIQUE NOT NULL
- `description` text NOT NULL

### role_permissions
- `role_id` UUID FK → roles.id
- `permission_id` UUID FK → permissions.id
- PK composta (`role_id`, `permission_id`)

### user_role_assignments
- `user_id` UUID FK → users.id
- `role_id` UUID FK → roles.id
- `department_id` UUID NULL FK → departments.id
- `created_at` timestamptz NOT NULL
- PK composta ou UUID PK, conforme necessidade de múltiplas atribuições
- `department_id IS NULL` representa papel global; preenchido representa papel limitado ao departamento.

### categories
- `id` UUID PK
- `name` varchar NOT NULL
- `slug` varchar NOT NULL
- `parent_id` UUID NULL FK → categories.id
- `department_id` UUID NULL FK → departments.id
- UNIQUE (`department_id`, `slug`)

### documents
- `id` UUID PK
- `title` varchar NOT NULL
- `slug` varchar NOT NULL
- `description` text NULL
- `department_id` UUID NOT NULL FK → departments.id
- `category_id` UUID NULL FK → categories.id
- `owner_user_id` UUID NOT NULL FK → users.id
- `status` varchar NOT NULL
- `published_version_id` UUID NULL
- `created_at`, `updated_at`, `archived_at` timestamptz NULL

Restrições:
- `status` limitado a `draft`, `in_review`, `published`, `archived`.
- Índices em `department_id`, `category_id`, `status`, `owner_user_id`.
- Definir unicidade do slug no escopo desejado (global ou por departamento) antes da migração inicial.

### document_versions
- `id` UUID PK
- `document_id` UUID NOT NULL FK → documents.id
- `version_number` integer NOT NULL
- `content_markdown` text NOT NULL
- `title_snapshot` varchar NOT NULL
- `metadata_snapshot` jsonb NOT NULL DEFAULT '{}'
- `created_by` UUID NOT NULL FK → users.id
- `created_at` timestamptz NOT NULL
- `change_summary` text NULL
- UNIQUE (`document_id`, `version_number`)

Após criar `document_versions`, adicionar FK `documents.published_version_id` → `document_versions.id` (com estratégia de migração que resolva a referência circular). Validar que a versão publicada pertence ao próprio documento.

### document_permissions
- `id` UUID PK
- `document_id` UUID NOT NULL FK → documents.id
- `subject_type` varchar NOT NULL (`user`, `role` ou `department`)
- `subject_id` UUID NOT NULL
- `permission_key` varchar NOT NULL
- `effect` varchar NOT NULL (`allow` ou `deny`)
- `created_by` UUID NOT NULL FK → users.id
- `created_at` timestamptz NOT NULL

Como `subject_id` pode apontar para tabelas diferentes, a integridade referencial exige estratégia explícita: tabelas associativas separadas ou validação transacional na aplicação. Preferir tabelas separadas se a integridade referencial estrita for prioridade.

### tags
- `id` UUID PK
- `name` varchar UNIQUE NOT NULL
- `slug` varchar UNIQUE NOT NULL

### document_tags
- `document_id` UUID FK → documents.id
- `tag_id` UUID FK → tags.id
- PK composta (`document_id`, `tag_id`)

### media
- `id` UUID PK
- `document_id` UUID NOT NULL FK → documents.id
- `version_id` UUID NULL FK → document_versions.id
- `uploaded_by` UUID NOT NULL FK → users.id
- `original_filename` varchar NOT NULL
- `storage_key` varchar UNIQUE NOT NULL
- `mime_type` varchar NOT NULL
- `size_bytes` bigint NOT NULL CHECK (`size_bytes` >= 0)
- `sha256` varchar NOT NULL
- `created_at` timestamptz NOT NULL

### comments
- `id` UUID PK
- `document_id` UUID NOT NULL FK → documents.id
- `version_id` UUID NULL FK → document_versions.id
- `parent_id` UUID NULL FK → comments.id
- `author_id` UUID NOT NULL FK → users.id
- `body` text NOT NULL
- `anchor_data` jsonb NULL
- `is_resolved` boolean NOT NULL DEFAULT false
- `resolved_by` UUID NULL FK → users.id
- `resolved_at` timestamptz NULL
- `created_at`, `updated_at` timestamptz NOT NULL

### audit_logs
- `id` UUID PK
- `actor_user_id` UUID NULL FK → users.id
- `action` varchar NOT NULL
- `target_type` varchar NOT NULL
- `target_id` UUID NULL
- `details` jsonb NOT NULL DEFAULT '{}'
- `ip_address` inet NULL
- `created_at` timestamptz NOT NULL

A tabela de auditoria deve ser append-only para a aplicação comum; restringir UPDATE/DELETE por permissões do banco.

## 3. Índices e pesquisa

Índices mínimos:
- todas as FKs usadas em joins/filtros;
- `documents(status, department_id)`;
- `document_versions(document_id, version_number)`;
- `media(document_id)`;
- `comments(document_id, created_at)`;
- `audit_logs(target_type, target_id, created_at)`.

Pesquisa textual:
- adicionar coluna/índice `tsvector` para título e conteúdo pesquisável;
- atualizar o índice ao criar versão e ao publicar, conforme a política de visibilidade;
- filtrar autorização antes de expor resultados e snippets.

## 4. Integridade e transações

- Criar documento e primeira versão na mesma transação.
- Publicar versão e atualizar `published_version_id` na mesma transação.
- Restaurar versão antiga criando novo snapshot.
- Validar que categoria pertence ao departamento permitido, quando aplicável.
- Validar que a versão publicada pertence ao documento.
- Validar que respostas de comentário pertencem ao mesmo documento da conversa.
- Usar controle otimista com `updated_at`/`row_version` ou identificador de versão esperado.
- Não depender exclusivamente da aplicação para regras simples que podem ser garantidas por `NOT NULL`, `UNIQUE`, `CHECK` e FKs.

## 5. Pontos a validar antes da primeira migration

1. Slug de documento será único globalmente ou por departamento?
2. Usuários podem pertencer a múltiplos departamentos? O modelo atual permite.
3. Exceções de permissão terão `allow` e `deny`? Definir precedência; recomendação: deny explícito prevalece sobre allow no mesmo escopo, e a regra final deve ser centralizada.
4. Categorias serão globais, departamentais ou ambas?
5. Comentários e mídia serão vinculados a uma versão específica ou ao documento, ou ambos? O modelo permite os dois.
6. Definir política de retenção e tamanho máximo dos arquivos.

Este é um modelo lógico de partida, não uma migration pronta. Resolver os pontos acima e então gerar o DDL/Alembic.
