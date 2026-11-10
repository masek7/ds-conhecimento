# Propostas de Linguagem Visual — Modern Document Platform

**Objetivo:** Apresentar 3 propostas conceituais e visuais distintas para a tela principal (Hub de Documentos / Acervo), respeitando rigorosamente a diretriz de **Modern Document Platform** (Notion + Slite + Linear + Outline) para escolha prévia à consolidação do Design System.

---

## Comparativo Geral das Três Propostas

| Critério | Proposta 1: Linear Precision | Proposta 2: Slite Clarity | Proposta 3: Outline Master-Detail |
|---|---|---|---|
| **Inspiração Central** | **Linear** + GitHub Docs | **Slite** + iA Writer | **Outline** + Notion Wiki |
| **Personalidade** | Técnica, ágil, precisa, alta densidade | Editorial, acolhedora, limpa, espaçosa | Estruturada, corporativa, navegável |
| **Estrutura do Hub** | Lista contínua de alta densidade tipográfica | Seções abertas com fixados e coleções | Layout em colunas (Coleções + Índice + Preview) |
| **Velocidade de Escaneamento** | Máxima (vê 20+ procedimentos de uma vez) | Moderada (foco em leitura sem ansiedade) | Alta (navega sem sair da tela) |
| **Público Ideal** | Empresas de tecnologia, conformidade técnica | Empresas orientadas a processos e pessoas | Grandes organizações com hierarquia complexa |

---

## Proposta 1: "Linear Precision" (Lista Tabular & Alta Densidade)

### Conceito
Inspirada na estética limpa e funcional do **Linear**. Foca em velocidade de escaneamento, densidade controlada de informação e navegação direta por teclado. Elimina completamente cartões decorativos em favor de uma lista tipográfica com alinhamento rigoroso.

### Características Visuais
* **Cores:** Monocromático de alto contraste (cinzas neutros frios `#1A1A1A`, `#555555`, `#EAEAEA`). Cores são reservadas estritamente para status (*Publicado* em verde desaturado, *Revisão* em caramelo).
* **Tipografia:** `Inter` ou fonte do sistema com suporte a `tabular-nums` para versões e datas.
* **Densidade:** Alta. Linhas de 44px de altura com separadores hairline de 1px.
* **Componentes Chave:**
  * Barra de busca rápida central com atalho evidente (`Ctrl + K`).
  * Abas de filtro em linha: `Todos (8)` • `Publicados (5)` • `Em Revisão (2)` • `Rascunhos (1)`.
  * Colunas: `Código & Título`, `Departamento`, `Categoria`, `Status`, `Versão`, `Última Edição`.

### Wireframe Estrutural (Linear Precision)

```text
+----------------------------------------------------------------------------------------------------+
| [M] Manuais Corporativos       [ 🔍 Buscar manuais, POPs, tags... (Ctrl+K) ]      (Carlos Silva - Admin) |
+----------------------------------------------------------------------------------------------------+
| NAVEGAÇÃO             | ACERVO CORPORATIVO                                     [+ Novo Documento]  |
| ───────────────────── | ────────────────────────────────────────────────────────────────────────── |
| 📚 Todos os Manuais   | [ Todos (8) ]  [ Publicados (5) ]  [ Em Revisão (2) ]  [ Rascunhos (1) ]   |
| 🏢 TI (3)             | ────────────────────────────────────────────────────────────────────────── |
| 🏢 RH (2)             | IDENTIFICADOR & TÍTULO             DEPARTAMENTO  STATUS      VERSÃO  ATUALIZADO|
| 🏢 Financeiro (2)     | ────────────────────────────────────────────────────────────────────────── |
| 🏢 Operações (1)      | POP-TI-001: Política de Senhas     TI            Publicado   v2      09/11 13h |
|                       | PRO-TI-002: Requisição de Acessos  TI            Publicado   v1      08/11 10h |
| COLEÇÕES GLOBAIS      | POP-TI-003: Resposta a Incidentes  TI            Em Revisão  v1.1    09/11 14h |
| 🌐 Políticas Gerais   | PRO-RH-001: Onboarding Integrado   RH            Publicado   v1      05/11 09h |
| 🌐 Segurança & Ética  | MAN-RH-002: Benefícios e Férias    RH            Publicado   v2      01/11 16h |
|                       | PRO-RH-003: Avaliação Desempenho   RH            Rascunho    v1      Hoje 11h  |
|                       | MAN-FIN-001: Prestação de Contas   Financeiro    Publicado   v1      28/10 15h |
|                       | POP-OP-001: Triagem de Chamados    Operações     Publicado   v1      20/10 14h |
+----------------------------------------------------------------------------------------------------+
```

---

## Proposta 2: "Slite Clarity" (Editorial & Espaçamento Humanizado)

### Conceito
Inspirada no **Slite** e em editores de documentação nórdicos. Valoriza o espaço em branco, o conforto de leitura e a redução de sobrecarga cognitiva. É ideal para equipes que querem que a documentação pareça convidativa e amigável.

### Características Visuais
* **Cores:** Neutros quentes de papel (`#FAFAF8` no fundo, `#2E2D29` no texto, `#F4F3F0` na barra lateral).
* **Tipografia:** Proporções generosas, títulos com tracking suave e entrelinhas ampla.
* **Densidade:** Confortável / Espaçosa. Linhas de 56px de altura ou blocos horizontais com respiro de 16px a 24px.
* **Componentes Chave:**
  * Bloco superior de "Destaques / Manuais Essenciais" em faixas horizontais limpas.
  * Agrupamento dos procedimentos por Coleção com contador sutil e link para abrir o departamento.
  * Tags e status em formato *pill* arredondado suave.

### Wireframe Estrutural (Slite Clarity)

```text
+----------------------------------------------------------------------------------------------------+
| [M] Manuais Corporativos          [ 🔍 Pesquisar em toda a organização... ]             (Carlos Silva) |
+----------------------------------------------------------------------------------------------------+
| COLEÇÕES              | MANUAIS & DIRETRIZES DA EMPRESA                                            |
| ───────────────────── | ────────────────────────────────────────────────────────────────────────── |
| 📁 Visão Geral        | MANUAIS MANDATÓRIOS EM DESTAQUE                                            |
| 📁 TI                 | ┌────────────────────────────────────────────────────────────────────────┐ |
| 📁 Recursos Humanos   | │ POP-TI-001: Política de Criação e Gestão de Senhas                     │ |
| 📁 Financeiro         | │ TI • Segurança • Versão 2 homologada • Leitura obrigatória             │ |
| 📁 Operações          | └────────────────────────────────────────────────────────────────────────┘ |
|                       | ┌────────────────────────────────────────────────────────────────────────┐ |
| 🌐 Políticas Gerais   | │ PRO-RH-001: Procedimento de Integração de Novos Colaboradores (Onboard)│ |
| 🌐 Compliance         | │ RH • Onboarding • Versão 1 homologada                                  │ |
|                       | └────────────────────────────────────────────────────────────────────────┘ |
|                       |                                                                            |
|                       | RECENTEMENTE ATUALIZADOS                                                   |
|                       | • POP-TI-003: Plano de Resposta a Incidentes Cibernéticos  [Em Revisão]    |
|                       | • PRO-RH-003: Ciclo de Avaliação de Desempenho e Feedback  [Rascunho]      |
|                       | • MAN-FIN-001: Prestação de Contas e Reembolso de Despesas [Publicado]     |
+----------------------------------------------------------------------------------------------------+
```

---

## Proposta 3: "Outline Master-Detail" (Árvore Hierárquica & Preview Imediato)

### Conceito
Inspirada no **Outline** e em documentações técnicas estruturadas. Resolve o problema de navegação em empresas com múltiplos procedimentos encadeados, permitindo navegar pela árvore e visualizar o documento sem perder o contexto da lista.

### Características Visuais
* **Cores:** Neutros clássicos com cinza de divisão sutil (`#F0F1F3` no painel central, `#FFFFFF` na folha de leitura).
* **Tipografia:** Hierarquia evidente com recuo de árvore (16px por nível).
* **Densidade:** Otimizada para produtividade multitarefa (coluna estreita + painel central + folha aberta).
* **Componentes Chave:**
  * Árvore de navegação retrátil (Departamentos > Categorias > Documentos).
  * Lista central com busca instantânea local.
  * Canvas principal abre o documento selecionado imediatamente, permitindo alternar de manual com 1 clique.

### Wireframe Estrutural (Outline Master-Detail)

```text
+----------------------------------------------------------------------------------------------------+
| [M] Manuais         [ 🔍 Buscar... ]                                          [Exportar] [Editar]  |
+----------------------------------------------------------------------------------------------------+
| COLEÇÕES      | PROCEDIMENTOS DO SETOR      | DOCUMENTO SELECIONADO (PREVIEW IMEDIATO)             |
| ───────────── | ─────────────────────────── | ──────────────────────────────────────────────────── |
| ▾ 🏢 TI       | TI / Segurança              | # POP-TI-001: Política de Senhas                     |
|   • Todos     | • POP-TI-001: Senhas   [v2] |                                                      |
|   • Redes     | • PRO-TI-002: Acessos  [v1] | [● Publicado v2] • TI • Segurança • 09/11/2026       |
|   • Segurança | • POP-TI-003: Incid.   [Rev]| ──────────────────────────────────────────────────── |
| ▸ 🏢 RH       |                             | ## 1. Objetivo e Âmbito                              |
| ▸ 🏢 Finan.   | TI / Sistemas               | Garantir a integridade, confidencialidade e          |
| ▸ 🏢 Oper.    | • POP-TI-004: ERP      [v1] | rastreabilidade dos acessos corporativos...          |
|               |                             |                                                      |
| 🌐 Políticas  | Filtro: [Todos ▼]           | ## 2. Critérios Mandatórios                          |
| 🌐 Compliance |                             | • Tamanho mínimo de 14 caracteres...                 |
+----------------------------------------------------------------------------------------------------+
```

---

## Recomendação do UX/UI Designer

* Se a prioridade da gerente for **velocidade de consulta, escaneabilidade e produtividade operacional**:  
  👉 **Opção 1 (Linear Precision)** é a escolha mais enxuta, profissional e alinhada ao propósito de conformidade técnica.

* Se a prioridade for **clareza acolhedora para colaboradores comuns e leitura tranquila de políticas corporativas**:  
  👉 **Opção 2 (Slite Clarity)** é a mais elegante e agradável para equipes mistas.

* Se a empresa tiver **dezenas de manuais interligados que precisam ser consultados em sequência**:  
  👉 **Opção 3 (Outline Master-Detail)** oferece o fluxo mais ágil sem recargas de página.
