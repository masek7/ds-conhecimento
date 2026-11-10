# ADR-005 — Decisões de Modelo de Dados, Taxonomia e Permissões

- **Status:** Aceito
- **Data:** 2026-11-09

## Contexto
Durante o refinamento da arquitetura e do modelo de dados (`06-database-schema.md`), seis pontos cruciais de integridade, taxonomia, ciclo de vida e permissões foram identificados como pré-requisitos para a modelagem definitiva e implementação.

## Decisões

### 1. Escopo de Unicidade do Slug
- **Decisão:** Slugs de documentos são únicos por departamento: `UNIQUE (department_id, slug)`.
- **Rotas:** `/docs/{departamento-slug}/{documento-slug}`.
- **Justificativa:** Permite que departamentos distintos tenham documentos homônimos (ex.: `rh/onboarding` e `ti/onboarding`) sem conflitos globais artificiais.

### 2. Associação de Usuários a Departamentos e Papéis
- **Decisão:** Um usuário pode pertencer a múltiplos departamentos (`department_memberships`).
- **Papéis:**
  - Papel com `department_id IS NULL`: papel global no sistema (ex.: Administrador Geral, Leitor Geral).
  - Papel com `department_id` preenchido: papel com escopo estrito àquele departamento (ex.: Editor no Financeiro, Leitor no RH).

### 3. Matriz de Permissões e Precedência
- **Decisão:** A avaliação de acesso segue rigorosamente o princípio de menor privilégio (*deny-by-default*) com a seguinte precedência:
  1. **Deny explícito por documento:** Bloqueio pontual prevalece sobre qualquer concessão.
  2. **Allow explícito por documento:** Concessão pontual direta ao documento.
  3. **Papel Departamental:** Permissão herdada do papel do usuário no departamento proprietário.
  4. **Papel Global:** Permissão atribuída no nível do sistema.
  5. **Negação Padrão:** Bloqueio caso nenhuma regra anterior autorize o acesso.
- **Integridade Referencial:** Exceções por documento (`document_permissions`) utilizam integridade referencial estrita no banco (sem FKs polimórficas genéricas soltas).

### 4. Escopo de Categorias (Híbrido)
- **Decisão:** Categorias utilizam modelo híbrido com `department_id UUID NULL`.
  - Se `department_id IS NULL`: Categoria corporativa global, visível a toda a organização.
  - Se preenchido: Categoria restrita ao departamento gestor.

### 5. Vínculo e Retenção de Mídia e Comentários
- **Mídias e Anexos:** Vinculados ao documento (`document_id NOT NULL`) com rastreabilidade de versão (`created_in_version_id`). Não podem ser excluídos fisicamente enquanto houver referência em qualquer versão histórica.
- **Comentários:** Comentários gerais vinculam-se ao documento; comentários ancorados vinculam-se a uma versão específica (`version_id`). Alterações textuais posteriores marcam a âncora como desatualizada/não resolvida, sem associá-la silenciosamente a outro trecho.

### 6. Políticas de Upload e Armazenamento
- **Limites e Tipos:**
  - Imagens: PNG, JPEG, WebP, GIF, SVG até 10 MB.
  - Documentos/Anexos: PDF, DOCX, XLSX, CSV, ZIP até 50 MB.
  - Vídeos: MP4, WebM até 100 MB.
- **Segurança:** Validação por extensão e Magic Bytes (MIME real no backend), hash SHA-256 para integridade, arquivos salvos em disco com identificadores UUID fora de diretórios públicos e acessíveis exclusivamente via rotas autenticadas e autorizadas.

## Consequências
- Modelo de dados do PostgreSQL pronto para migrações sem ambiguidades em constraints e chaves únicas.
- Sistema de autorização consistente e seguro por design.
