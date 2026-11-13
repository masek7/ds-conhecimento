# Contexto do Projeto — Sistema Interno de Manuais e Procedimentos

> Documento de contexto para uso por engenheiros e agentes de IA durante análise, planejamento e manutenção do projeto.
>
> **Idioma padrão:** português do Brasil.  
> **Status:** Plataforma consolidada e containerizada (`FastAPI + React 19 + TypeScript + Vite 8 + Tailwind CSS + TanStack Query v5 + Tiptap 3`), com **166 testes automatizados aprovados** (`110` testes Vitest no frontend em `16` arquivos e `56` testes Pytest no backend em `10` arquivos). Inclui Autenticação/RBAC + proteção anti-CSRF, Navegação/Catálogo, Editor WYSIWYG/Markdown, Workflow Editorial, Importação DOCX, Exportação PDF, Busca Global Spotlight, Governança/CSV e Modo Dark.

## 1. Visão geral

Desenvolver uma aplicação web interna para centralizar, organizar, editar, revisar, publicar e consultar manuais e procedimentos corporativos.

Atualmente, os materiais estão distribuídos principalmente em arquivos DOCX armazenados em pastas do Dropbox. A aplicação deverá oferecer uma experiência centralizada e controlada, substituindo gradualmente esse fluxo, sem depender de uma plataforma SaaS pronta.

A solução será desenvolvida pela equipe/usuário como um sistema próprio, hospedado na infraestrutura da empresa e acessível pela rede interna.

## 2. Objetivos

- Centralizar os documentos e procedimentos corporativos.
- Organizar conteúdo por departamento, categoria e tags.
- Controlar acesso de acordo com usuários, departamentos, papéis e permissões.
- Permitir edição visual e edição direta em Markdown.
- Manter histórico de versões e fluxo de revisão/publicação.
- Permitir comentários e discussão sobre documentos.
- Oferecer pesquisa textual que respeite as permissões de acesso.
- Armazenar imagens, vídeos e outros anexos associados aos documentos.
- Importar documentos DOCX sem descartar os arquivos originais.
- Registrar ações relevantes para auditoria.
- Manter a solução auto-hospedada, sem dependência obrigatória de serviços pagos.

## 3. Restrições e princípios

### 3.1 Hospedagem e custos

- A aplicação será self-hosted, dentro da rede da empresa.
- Não depender de serviços SaaS pagos para funcionalidades essenciais.
- Não introduzir licenças comerciais obrigatórias no fluxo principal.
- Preferir tecnologias open source com licenças permissivas.
- Verificar a licença de cada biblioteca, extensão e dependência antes de adotá-la.
- Não exigir Tiptap Cloud, pacotes comerciais ou registros privados para executar o produto.

### 3.2 Autenticação

- Implementar autenticação própria.
- Não depender de Active Directory ou Microsoft Entra ID.
- Alguns usuários podem não possuir conta de domínio.
- Autorização deve ser validada no backend; ocultar elementos na interface não é controle de segurança.

### 3.3 Portabilidade e conteúdo

- Markdown é o formato canônico de intercâmbio, exportação e persistência do conteúdo editorial.
- O editor visual pode utilizar um modelo interno diferente, desde que a conversão seja explícita e testada.
- O DOCX original importado deve ser preservado.
- A conversão de DOCX deve gerar um rascunho para revisão humana, nunca publicar automaticamente.

### 3.4 Princípios de engenharia

- Preferir arquitetura simples e evolutiva.
- Evitar microserviços no início.
- Aplicar responsabilidade única (SRP) e separação clara de módulos.
- Desenvolver com testes desde o início (abordagem orientada a testes quando aplicável).
- Regras de negócio e autorização devem ficar no backend.
- Evitar abstrações prematuras e dependências sem necessidade comprovada.
- Documentar decisões arquiteturais relevantes em ADRs.

## 4. Usuários, departamentos e permissões

O sistema deverá suportar:

- Contas individuais de usuário, com estado ativo/inativo.
- Usuários associados a um ou mais departamentos.
- Departamentos possivelmente organizados hierarquicamente.
- Papéis globais e papéis associados a departamentos.
- Permissões específicas por documento quando necessário.

Papéis iniciais previstos:

| Papel | Responsabilidade geral |
|---|---|
| Administrador | Administração global do sistema |
| Gestor de departamento | Gerencia conteúdo e acessos do departamento |
| Editor | Cria e altera rascunhos |
| Revisor | Avalia conteúdo submetido para revisão |
| Leitor | Consulta conteúdo autorizado |

Princípios de autorização:

- Negação por padrão.
- Toda operação protegida deve validar a autorização no backend.
- A pesquisa, os resultados, os snippets, os títulos, as contagens e os downloads não podem revelar documentos aos quais o usuário não tem acesso.
- A regra de precedência entre permissões globais, departamentais e exceções por documento deve ser centralizada em um único serviço/política de autorização.
- A possibilidade de permissões explícitas de negação (`deny`) ainda precisa ser definida. A recomendação inicial é que uma negação explícita prevaleça sobre permissões concedidas.

## 5. Documentos e fluxo editorial

### 5.1 Documento lógico e versões

Separar o documento lógico de suas versões.

- O documento representa a identidade contínua do conteúdo.
- Cada versão é um snapshot imutável.
- A publicação deve apontar para uma versão específica.
- Alterações posteriores não podem modificar retroativamente uma versão publicada.
- O histórico deve permitir identificar autor, data, estado e versão.

### 5.2 Estados previstos

- **Rascunho:** conteúdo em elaboração.
- **Em revisão:** conteúdo submetido para avaliação.
- **Publicado:** versão aprovada e disponível aos usuários autorizados.
- **Arquivado:** documento retirado do fluxo normal de consulta, preservando seu histórico.

As transições permitidas e os papéis autorizados para cada transição devem ser formalizados nas regras de negócio.

### 5.3 Comentários

- O sistema deverá oferecer comentários próprios, sem depender do produto comercial de comentários do Tiptap.
- Comentários podem ser gerais ou associados a trechos específicos do conteúdo.
- Quando associados a trechos, devem estar vinculados a uma versão.
- Se uma âncora deixar de corresponder ao conteúdo após uma edição, não associá-la silenciosamente a outro trecho.
- A experiência de comentários ancorados pode ser implementada após o fluxo básico de documentos e versões.

### 5.4 Organização

A organização deverá contemplar:

- Departamentos.
- Categorias, possivelmente hierárquicas.
- Tags.
- Metadados de documentos.

Ainda está pendente decidir se as categorias serão globais, departamentais ou uma combinação dos dois modelos.

## 6. Editor e formato de conteúdo

### 6.1 Decisão: Tiptap

**Tiptap foi escolhido como editor visual principal.**

O núcleo open source do Tiptap e várias extensões são licenciados sob MIT. A implementação deve utilizar somente pacotes e extensões compatíveis com a política de licenciamento do projeto.

Referências oficiais:
- Licença: https://github.com/ueberdosis/tiptap/blob/main/LICENSE.md
- Documentação de Markdown: https://tiptap.dev/docs/editor/markdown
- Documentação de conversão: https://tiptap.dev/docs/conversion/getting-started/overview
- Preços e recursos comerciais: https://tiptap.dev/pricing

### 6.2 Modelo de conteúdo

- Tiptap é baseado em ProseMirror e utiliza um modelo interno próprio.
- Markdown será o formato canônico de persistência/intercâmbio/exportação.
- A conversão entre Markdown e o modelo do editor será uma fronteira explícita da aplicação.
- A extensão oficial `@tiptap/markdown` foi identificada como opção, mas sua maturidade e limitações devem ser verificadas na versão efetivamente adotada.
- Não presumir conversão perfeita para todos os recursos avançados.
- Recursos sem representação confiável em Markdown precisam ter comportamento documentado.

### 6.3 Recursos editoriais desejados

- Títulos e parágrafos.
- Negrito, itálico e demais formatações básicas.
- Listas ordenadas e não ordenadas.
- Links.
- Tabelas.
- Imagens.
- Blocos de código.
- Anexos e referências a mídia.

O conjunto exato de extensões deve ser definido na prova de conceito.

### 6.4 Testes obrigatórios

Criar testes de ida e volta:

`Markdown → modelo Tiptap/ProseMirror → Markdown`

Os testes devem cobrir, no mínimo:

- Títulos e hierarquia.
- Parágrafos e quebras.
- Ênfase.
- Listas.
- Links.
- Tabelas.
- Blocos de código.
- Imagens e referências a arquivos.

Definir explicitamente quais construções são preservadas, normalizadas ou não suportadas. Não considerar a conversão aprovada apenas porque o editor renderiza o conteúdo.

### 6.5 Colaboração em tempo real

Colaboração simultânea não faz parte do MVP.

Para uma etapa futura, avaliar Yjs e Hocuspocus auto-hospedado, verificando novamente licenças, compatibilidade e custo operacional. Não introduzir infraestrutura de colaboração antes de existir necessidade real.

## 7. Importação de DOCX e mídia

### 7.1 DOCX

Fluxo esperado:

1. Usuário envia um DOCX.
2. Backend valida extensão, MIME type e tamanho.
3. O arquivo original é armazenado sem alteração.
4. Uma ferramenta de conversão, inicialmente Pandoc, extrai o conteúdo para Markdown.
5. Imagens e outros recursos extraídos são armazenados como mídia associada.
6. O resultado é criado como rascunho.
7. O usuário revisa e corrige o conteúdo no editor.
8. Somente após o fluxo editorial normal o documento poderá ser publicado.

A conversão deve sinalizar possíveis perdas de formatação ou elementos não suportados.

### 7.2 Arquivos e mídia

- Suportar imagens, vídeos e anexos.
- Validar extensão, MIME type e tamanho no backend.
- Gerar nomes internos não previsíveis, preferencialmente UUIDs.
- Não confiar no nome ou no tipo MIME informado pelo cliente.
- Validar autorização também na visualização e no download.
- Armazenar arquivos fora da área pública diretamente servida pelo frontend.
- Iniciar com armazenamento local em volume persistente.
- Manter uma abstração que permita avaliar MinIO no futuro.

O limite de tamanho, os tipos permitidos e a política de retenção ainda precisam ser definidos.

## 8. Pesquisa, auditoria e segurança

### 8.1 Pesquisa

- Utilizar inicialmente PostgreSQL Full Text Search.
- A pesquisa deve respeitar as permissões do usuário em todas as etapas.
- Não retornar títulos, trechos, contagens ou metadados de documentos não autorizados.
- Avaliar mecanismos externos de busca somente se houver necessidade comprovada.

### 8.2 Auditoria

Registrar eventos relevantes, por exemplo:

- Login e tentativas relevantes de autenticação.
- Criação e alteração de usuários e permissões.
- Criação e edição de documentos.
- Envio para revisão.
- Aprovação e publicação.
- Arquivamento.
- Upload, visualização e download de arquivos, conforme política definida.

Os registros devem ser append-only do ponto de vista da aplicação e não devem conter senhas, tokens ou outros segredos.

### 8.3 Segurança mínima

- Hash de senhas com Argon2id.
- Sessões e cookies configurados com atributos seguros.
- HTTPS na implantação.
- Proteção contra tentativas repetidas de autenticação (rate limiting).
- Validação de entrada no backend.
- Controle de acesso por padrão negado.
- Privilégio mínimo para banco de dados e processo da aplicação.
- Proteção contra upload malicioso e acesso direto indevido a arquivos.
- Backups regulares e testes de restauração.
- Testes automatizados para isolamento entre departamentos e permissões.
- Não registrar segredos em logs.

## 9. Arquitetura e tecnologias propostas

### 9.1 Estilo arquitetural

Monólito modular com API REST.

Não dividir em microserviços no início. Cada domínio deve possuir limites claros e interfaces internas bem definidas.

### 9.2 Stack proposta

| Camada | Tecnologia |
|---|---|
| Backend | Python + FastAPI |
| Frontend | React + TypeScript |
| Editor | Tiptap |
| Banco de dados | PostgreSQL |
| ORM | SQLAlchemy 2 |
| Migrações | Alembic |
| Validação de dados | Pydantic |
| Testes backend | Pytest |
| Testes frontend | Vitest |
| Testes E2E | Playwright, quando necessário |
| Conversão DOCX | Pandoc |
| Execução | Docker Compose |
| Pesquisa inicial | PostgreSQL Full Text Search |
| Armazenamento inicial | Volume local persistente |

Redis não é requisito inicial. Só deve ser adicionado quando houver uma necessidade técnica concreta.

### 9.3 Estrutura de diretórios sugerida

```text
project/
├── backend/
│   ├── app/
│   │   ├── core/
│   │   ├── modules/
│   │   │   ├── authentication/
│   │   │   ├── users/
│   │   │   ├── departments/
│   │   │   ├── permissions/
│   │   │   ├── documents/
│   │   │   ├── versions/
│   │   │   ├── comments/
│   │   │   ├── media/
│   │   │   ├── imports/
│   │   │   ├── search/
│   │   │   └── audit/
│   │   └── main.py
│   ├── tests/
│   └── alembic/
├── frontend/
│   └── src/
│       ├── app/
│       ├── modules/
│       │   ├── authentication/
│       │   ├── documents/
│       │   ├── editor/
│       │   ├── comments/
│       │   └── administration/
│       └── components/
├── infrastructure/
├── docs/
│   └── ADRs/
├── docker-compose.yml
└── README.md
```

A estrutura é uma proposta inicial, não uma obrigação rígida. Ajustar conforme o crescimento real do código, sem misturar domínios.

## 10. Modelo de dados: decisões e pendências

Entidades esperadas:

- User
- Department
- DepartmentMembership
- Role
- Permission
- Document
- DocumentVersion
- Category
- Tag
- DocumentTag
- Comment
- MediaAsset
- DocumentMedia
- AuditEvent

A modelagem deve separar o documento lógico de suas versões imutáveis.

Antes da primeira migration, definir:

1. **Slug:** único globalmente ou apenas dentro de um departamento?
2. **Departamentos:** confirmar que um usuário pode pertencer a múltiplos departamentos.
3. **Permissões:** definir precedência entre papéis globais, departamentais e exceções por documento; decidir se haverá `deny` explícito.
4. **Categorias:** globais, departamentais ou ambas?
5. **Comentários e mídia:** vínculo com documento, versão ou ambos?
6. **Arquivos:** tamanho máximo, tipos permitidos e retenção.
7. **Publicação:** definir se haverá uma versão publicada por documento ou possibilidade de múltiplas versões/canais publicados.

Não criar migrations definitivas antes de resolver as decisões que afetem constraints, chaves e relacionamentos centrais.

## 11. Escopo sugerido do MVP

Priorizar um fluxo vertical funcional e seguro:

1. Autenticação própria.
2. Usuários, departamentos e permissões essenciais.
3. CRUD de documentos em rascunho.
4. Editor Tiptap com edição visual e Markdown.
5. Persistência e reabertura do conteúdo.
6. Versionamento por snapshots imutáveis.
7. Fluxo básico de revisão e publicação.
8. Pesquisa respeitando permissões.
9. Upload e exibição de imagens/anexos.
10. Auditoria das operações críticas.

Deixar para etapas posteriores, salvo necessidade comprovada:

- Colaboração simultânea em tempo real.
- Comentários ancorados avançados.
- Integrações externas.
- Armazenamento distribuído/MinIO.
- Redis.
- Busca especializada.
- Automação avançada de fluxos editoriais.

## 12. Progresso Consolidado e Funcionalidades Implementadas

O desenvolvimento seguiu rigorosamente a ordem sequencial estipulada e a política orientada a testes (TDD):

### 12.1 Opção A — Autenticação Real & Governança de Acesso (Concluída)
- Hashing com Argon2id e verificação segura de senhas corporativas.
- Tokens JWT (HS256) com HMAC-SHA256 e transporte duplo (Header `Authorization: Bearer` + Cookie `ds_auth_token` seguro).
- Endpoints implementados: `/api/auth/login`, `/api/auth/logout`, `/api/auth/current-user`, `/api/auth/users`, `/api/auth/switch-user`.
- Tela de login corporativa minimalista com atalhos de homologação para os 4 perfis principais (Admin, TI, RH, Leitor).
- Auditoria resiliente de eventos de autenticação (`AuditLog`).

### 12.2 Opção D — Navegação Hierárquica & Ciclo Editorial Completo (Concluída)
- Árvore de navegação reativa (`/api/navigation/tree`) por departamentos e categorias com contadores dinâmicos.
- Ciclo de vida completo do documento (`draft` ➔ `in_review` ➔ `published` ➔ `archived`).
- Concorrência otimista com version locking e histórico imutável em snapshots (`DocumentVersion`).
- Threading de comentários e resolução colaborativa de apontamentos.
- Editor integrado com Tiptap (WYSIWYG), Markdown puro e Split View.

### 12.3 Opção C — Exportação Corporativa de Documentos em PDF (Concluída)
- Motor em Python utilizando ReportLab e Pillow.
- Numeração institucional em dois passos (`NumberedCanvas`: "Página X de Y").
- Cabeçalho padronizado com marca institucional DS Conhecimento, marca d'água corporativa e rodapé de confidencialidade com hash de versão e timestamp ISO 8601.
- Metadados sumarizados e conversão de elementos Markdown (cabeçalhos, tabelas, blocos de código, callouts).
- Endpoint `/api/documents/{dept_slug}/{doc_slug}/export/pdf` e botão integrado na barra de leitura.

### 12.4 Opção B — Containerização Docker & Infraestrutura (Concluída)
- Imagem `Dockerfile` multi-stage (`Node 22-alpine` compilando `frontend/dist` + `Python 3.12-slim` + `uv`).
- Orquestração `docker-compose.yml` montando volumes persistentes para banco SQLite (`/app/data/manuais.db`) e storage (`/app/data/storage`).
- Endpoint de monitoramento de integridade `/api/health`.

### 12.5 Migração Frontend React 19, Tema Dark & Consolidação (Concluída)
- SPA moderna em `frontend/` (React 19, TypeScript, Vite 8, Tailwind CSS, TanStack Query v5, Tiptap `3.33` + `@tiptap/markdown`), preservando `backend/app/static/` apenas como fallback legado.
- Catálogo Slite/Linear, Árvore em Cascata RBAC, Spotlight (`Ctrl+K`) com sanitização estrita (`SafeSnippet`), notificações institucionais por Toast (`useToast`) e Tema Dark grafite neutro estilo VS Code (`#1e1e1e` / `#191a1b` / `#252526` / `#d4d4d4`).

### 12.6 Garantia de Qualidade & Não-Quebra de Código
- **Backend:** `56` testes aprovados em `10` módulos (`backend\.venv\Scripts\pytest.exe -p no:cacheprovider backend\tests\`).
- **Frontend:** `110` testes aprovados em `16` arquivos (`npm --prefix frontend test -- --run`) e build verificado (`tsc --noEmit` + `vite build`).

## 13. Orientações para outros agentes de IA

Ao trabalhar neste projeto:

1. Leia este arquivo antes de propor alterações arquiteturais ou implementar funcionalidades.
2. Trate as decisões marcadas como aprovadas como restrições, não como sugestões a serem substituídas sem justificativa.
3. Não reintroduza dependências SaaS ou funcionalidades comerciais pagas como requisito.
4. Não substitua Tiptap sem apresentar uma justificativa técnica concreta e uma comparação de impacto.
5. Preserve Markdown como formato canônico definido pelo projeto; não presuma que o modelo interno do editor seja o formato persistido.
6. Não implemente colaboração em tempo real no MVP.
7. Não confie em controles de frontend para autorização.
8. Não exponha metadados de documentos não autorizados por meio de pesquisa, logs ou endpoints.
9. Escreva testes para regras de negócio, permissões, versionamento e conversão de conteúdo.
10. Prefira alterações pequenas, coesas e revisáveis.
11. Atualize os ADRs quando uma decisão arquitetural for alterada.
12. Quando houver ambiguidade relevante, apresente a decisão pendente e seus impactos em vez de inventar uma regra.
13. Não trate propostas de stack, estrutura de diretórios ou modelo de dados ainda pendentes como decisões irreversíveis.

### Formato recomendado para propostas técnicas

Ao propor uma mudança relevante, informe de forma objetiva:

- Problema que será resolvido.
- Alternativa recomendada.
- Alternativas consideradas.
- Impactos em segurança, manutenção, licenciamento e operação.
- Testes necessários.
- Documentação/ADR que precisa ser atualizado.

## 14. Glossário

| Termo | Significado no projeto |
|---|---|
| Documento lógico | Identidade contínua do documento, independente de suas versões |
| Versão | Snapshot imutável do conteúdo em determinado momento |
| Publicação | Disponibilização de uma versão específica para consulta |
| Rascunho | Conteúdo em elaboração, ainda não publicado |
| Markdown canônico | Representação de conteúdo definida como formato de persistência/intercâmbio |
| Modelo ProseMirror | Estrutura interna usada pelo Tiptap durante a edição |
| Mídia | Imagens, vídeos e arquivos anexos |
| ADR | Registro de decisão arquitetural e suas justificativas |
