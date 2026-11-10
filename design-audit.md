# Auditoria e Diretriz de UX/UI — Modern Document Platform

**Data de Atualização:** 09 de novembro de 2026  
**Especialidade:** UX/UI Design para Plataformas Corporativas de Documentação (Knowledge Base & SOPs)  
**Conceito Oficial:** **Modern Document Platform**  
**Referências Centrais:** **Notion** (experiência editorial e tipografia), **Slite** (simplicidade na documentação), **Linear** (precisão, navegação e consistência visual) e **Outline** (estrutura de base de conhecimento empresarial).  
**Status:** Revisado e Aprovado para Implementação

---

## 1. Diretriz Fundamental do Produto

> **A plataforma deve parecer uma ferramenta especializada em documentação empresarial, não um sistema ERP adaptado para armazenar documentos.**
> 
> O foco absoluto é clareza, velocidade de leitura/navegação e facilidade de manutenção dos procedimentos corporativos. O conteúdo documental é o protagonista indiscutível.

### 1.1 O que o Produto É (Pilares Centrais)
* **Conteúdo como Protagonista:** 80% do campo visual dedicado à leitura e escrita sem distrações.
* **Simplicidade Slite:** Fluxo direto de criação, revisão e leitura sem fricções burocráticas ou configurações excessivas.
* **Precisão e Agilidade Linear:** Navegação rápida, atalhos de teclado intuitivos (`Ctrl + K`), estados de hover refinados, transições de 150ms e zero ruído visual.
* **Organização Outline:** Coleções departamentais limpas, árvore de documentos direta e visualização focada no documento aberto.
* **Tipografia Editorial Notion:** Proporções de texto que tornam a leitura de procedimentos longos confortável e convidativa.

### 1.2 O que Deve Ser Rigorosamente Evitado
* **Sem Complexidade Excessiva de Blocos:** Evitar a sobrecarga de ferramentas que tornam o Notion pesado (bancos de dados aninhados complexos, widgets desnecessários).
* **Sem Visual de Dashboard / ERP:** Eliminar painéis cheios de métricas, gráficos ou contadores dispersos que competem com os manuais.
* **Sem Cards Decorativos Poluídos:** Listas e árvores de documentos limpas e legíveis em vez de cartões volumosos com sombras exageradas.
* **Sem Excesso de Menus e Submenus:** Sidebar concisa e organizada por Departamentos/Coleções claras.
* **Sem Policromia:** Paleta contida e funcional. Cor é usada exclusivamente para significados semânticos regulatórios (*Publicado*, *Em Revisão*, *Rascunho*).

---

## 2. Diagnóstico da Interface Atual sob a Nova Diretriz

| Componente Atual | Diagnóstico sob a ótica Slite / Outline / Linear | Ação de Ajuste Recomendada |
|---|---|---|
| **Catálogo em Grade de Cards** | Parece um e-commerce ou catálogo genérico, consumindo muito espaço vertical e dispersando a leitura. | Substituir a grade de cartões por uma **Lista de Documentos Linear/Slite**: compacta, tipográfica, com status sutil e ordenação imediata. |
| **Sidebar Atual** | Separação artificial entre "Departamentos" e "Categorias" gerando rolagem e dúvida na navegação. | Unificar em **Coleções Departamentais Outline**: cada departamento é uma coleção limpa; as categorias e procedimentos ficam agrupados naturalmente. |
| **Barra Superior** | Muito alta e com muitos botões estáticos pesados. | Reduzir para uma **TopBar Minimalista Linear (44px)**: breadcrumb leve, busca rápida acessível (`Ctrl + K`) e ações contextuais discretas. |
| **Canvas de Leitura** | Embora aberto, ainda faltava a precisão das margens editoriais do Slite/Outline. | Centralizar a folha em `760px` a `800px` de largura útil (ótimo para leitura contínua de normas técnicas sem cansaço visual). |
| **Barra de Ferramentas do Editor** | Barra fixa cheia de botões que poluem a escrita. | Migrar para a experiência **Slite/Notion**: tela limpa ao digitar, com menu contextual flutuante (*Bubble Menu*) que aparece somente quando um texto é selecionado. |

---

## 3. Identidade Visual Institucional e Sistema de Tokens

Para garantir sobriedade, rapidez de renderização e identidade corporativa (conforme as diretrizes das skills `logo-design` e `baseline-ui`):

### 3.1 Identidade da Marca (Lettermark Outline / Linear)
* **Símbolo:** Um monograma vetorial SVG minimalista composto por duas linhas anguladas que formam uma página estilizada em dobra sutil (evocando um manual aberto e a letra **M/P**).
* **Aplicação:** Desenhado estritamente em grade 16x16 / 24x24 px, monocromático, com traço preciso de 1.5px. Funciona como favicon, marca d'água de impressão e ícone de cabeçalho.

### 3.2 Design Tokens — Minimalismo Corporativo
A paleta prioriza o contraste perceptivo com suporte a WCAG 2.1 AA (contraste superior a 4.5:1 para texto e 3:1 para controles):

```css
/* Tokens de Superfície — Slite/Linear Clean */
--bg-app:              #FFFFFF;
--bg-subtle:           #FAFAFA;
--bg-sidebar:          #F8F9FA;         /* Neutro frio e leve, estilo Outline/Slite */
--bg-hover:            rgba(0, 0, 0, 0.04);
--bg-active:           rgba(0, 0, 0, 0.07);

/* Bordas e Linhas de Separação */
--border-subtle:       #EAEAEA;         /* Linhas quase imperceptíveis, estilo Linear */
--border-strong:       #D4D4D4;
--border-focus:        #0969DA;

/* Tipografia — Alta Legibilidade Editorial */
--font-sans:           Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
--font-mono:           "JetBrains Mono", Menlo, Consolas, monospace;

--text-primary:        #1A1A1A;         /* Preto de documento impresso */
--text-secondary:      #555555;         /* Excelente legibilidade para metadados */
--text-muted:          #888888;         /* Textos auxiliares e atalhos */

/* Status Regulatórios Discretos (Linear / Slite Badge System) */
--status-published:    #166534;  --status-published-bg: #DCFCE7;
--status-review:       #9A3412;  --status-review-bg:    #FFEDD5;
--status-draft:        #475569;  --status-draft-bg:     #F1F5F9;
--status-archived:     #991B1B;  --status-archived-bg:  #FEE2E2;
```

---

## 4. Experiência do Usuário (UX) — Leitura e Edição Especializadas

### 4.1 A Experiência de Consulta e Leitura (Foco Slite + Outline)
1. **Visualização Direta sem Fricção:**
   * Clicar em um procedimento na lista lateral abre o documento instantaneamente no canvas principal, sem recarregar a tela inteira.
2. **Sumário Lateral Integrado (*Table of Contents*):**
   * Em telas widescreen (acima de `1200px`), o sumário dinâmico fica posicionado discretamente à direita (`width: 200px; opacity: 0.75`), indicando o ponto de leitura atual via *scrollspy*.
3. **Metadados em Linha Única Discreta:**
   * Em vez de uma tabela vertical volumosa, os metadados do documento são apresentados em um cabeçalho compacto:
     `[Publicado v2] • TI • Segurança • Atualizado há 3 dias • Responsável: Mariana Costa`
4. **Modo Foco / Zen:**
   * Atalho de teclado (`Cmd/Ctrl + \`) para colapsar a Sidebar e o Sumário, deixando 100% da tela dedicada à leitura e auditoria do texto.

### 4.2 A Experiência de Edição (Foco Notion + Linear)
1. **Canvas Limpo e Tipografia Fiel:**
   * A folha de edição possui exatamente a mesma largura (`780px`), tipografia e espaçamentos do modo de leitura. O que o autor escreve é idêntico ao que o colaborador verá publicado (verdadeiro WYSIWYG).
2. **Menu Flutuante Contextual (*Tiptap Bubble Menu*):**
   * A barra de ferramentas só aparece quando o usuário seleciona uma palavra ou frase, oferecendo atalhos rápidos: `Negrito`, `Itálico`, `Link`, `Código` e `Comentar`.
3. **Comando de Bloco Rápido (`/`):**
   * Ao digitar `/` em uma linha vazia, um menu suspenso leve exibe opções de inserção rápida: `/tabela`, `/callout`, `/codigo`, `/lista`.
4. **Preservação Canônica de Markdown:**
   * Todo conteúdo gerado permanece estritamente compatível com GFM (*GitHub Flavored Markdown*), preservando a promessa de portabilidade estabelecida no `context.md` e ADR-002.

---

## 5. Proposta de Redesign Estrutural (Layout Maps)

### 5.1 Visão Geral: Navegação e Catálogo Estilo Linear / Outline

```text
+----------------------------------------------------------------------------------------------------+
| [M] Manuais Corporativos     [ 🔍 Buscar documentos ou atalhos... (Ctrl+K) ]      (Carlos - Admin) |
+----------------------------------------------------------------------------------------------------+
| COLEÇÕES (SIDEBAR)    | LISTA DE MANUAIS / PROCEDIMENTOS                     [+ Novo Documento]    |
| ───────────────────── | ────────────────────────────────────────────────────────────────────────── |
| ▾ 📁 TI (4)           | TÍTULO DO MANUAL                     CATEGORIA        STATUS      VERSÃO   |
|   • Todos em TI       | ────────────────────────────────────────────────────────────────────────── |
|   • Infraestrutura    | POP-TI-001: Política de Senhas       Segurança        Publicado   v2       |
|   • Sistemas          | PRO-TI-002: Requisição de Acessos    Sistemas         Publicado   v1       |
|                       | POP-TI-003: Resposta a Incidentes    Segurança        Em Revisão  v1.1     |
| ▸ 📁 RH (3)           |                                                                            |
| ▸ 📁 Financeiro (2)   | PRO-RH-001: Onboarding Colaboradores Treinamento      Publicado   v1       |
| ▸ 📁 Operações (1)    | MAN-RH-002: Benefícios e Férias      Benefícios       Publicado   v2       |
|                       | PRO-RH-003: Avaliação de Desempenho  Onboarding       Rascunho    v1       |
| ───────────────────── |                                                                            |
| 🌐 Políticas Gerais   | MAN-FIN-001: Prestação de Contas     Reembolsos       Publicado   v1       |
| 🌐 Compliance & Ética | POP-OP-001: Triagem de Chamados      Atendimento      Publicado   v1       |
+----------------------------------------------------------------------------------------------------+
```

### 5.2 Visão do Documento Aberto: Leitura Focada Estilo Slite / Outline

```text
+----------------------------------------------------------------------------------------------------+
| [← Acervo]  TI / Segurança / POP-TI-001          [Histórico (v2)] [Discussão (2)] [Imprimir] [Editar]|
+----------------------------------------------------------------------------------------------------+
|                       |                                                        | NESTE MANUAL      |
|                       | # POP-TI-001: Política de Gestão de Senhas             | ───────────────── |
|                       |                                                        | • 1. Objetivo     |
|                       | [● Publicado v2] • TI • Segurança • Atualizado em 09/11| • 2. Critérios    |
|                       | Responsável: Mariana Costa                             | • 3. Uso do MFA   |
|                       | ────────────────────────────────────────────────────── | • 4. Incidentes   |
|                       |                                                        |                   |
|                       | ## 1. Objetivo e Âmbito                                |                   |
|                       | Garantir a integridade, confidencialidade e            |                   |
|                       | rastreabilidade dos acessos corporativos...            |                   |
|                       |                                                        |                   |
|                       | > [!NOTE]                                              |                   |
|                       | > Aplica-se mandatoriamente a todos os colaboradores...|                   |
|                       |                                                        |                   |
|                       | ## 2. Critérios de Complexidade Mandatórios            |                   |
|                       | +----------------------------------------------------+ |                   |
|                       | | Parâmetro   | Requisito Mínimo | Justificativa     | |                   |
|                       | |-------------|------------------|-------------------| |                   |
|                       | | Comprimento | 14 caracteres    | Resistência bruta | |                   |
|                       | +----------------------------------------------------+ |                   |
+----------------------------------------------------------------------------------------------------+
```

---

## 6. Matriz de Priorização para a Plataforma Moderna

Com o conceito de **Modern Document Platform** definido, as tarefas foram recalibradas para entregar o máximo de fluidez com o menor esforço de engenharia:

1. **Sprint 1 — Limpeza e Fluidez Visual (Linear/Slite Polish):**
   * Transformação do catálogo em lista de alta densidade tipográfica (eliminando os cards soltos).
   * Redução da altura da TopBar para 44px e padronização dos espaçamentos em grade de 4px/8px.
   * Aplicação da paleta semântica corporativa de baixa saturação.
2. **Sprint 2 — Leitura Especializada (Outline Focus):**
   * Sumário dinâmico lateral (*Table of Contents*) sincronizado com a rolagem do texto.
   * Linha de metadados horizontal compacta no topo da leitura.
   * Atalho de teclado para alternar visibilidade da Sidebar (`Ctrl + \`).
3. **Sprint 3 — Escrita sem Distrações (Tiptap / Slite Editor):**
   * Implementação do menu contextual flutuante (*Bubble Menu*) no Tiptap.
   * Modo visual e modo Markdown com sincronização instantânea e round-trip testado.
4. **Sprint 4 — Busca e Acessibilidade:**
   * Modal de busca global ativado por `Ctrl + K` (com filtragem estrita de acessos no backend).

---

## 7. Conclusão

Essa direção visual posiciona o sistema exatamente onde a organização precisa: uma **ferramenta enxuta, veloz, focada em texto e com estética moderna de documentação corporativa**. 

Elimina-se o aspecto de "sistema administrativo/ERP genérico" e adota-se o frescor e a clareza de plataformas como Slite, Linear e Outline, mantendo 100% das premissas técnicas de segurança, auto-hospedagem e conformidade aprovadas no projeto.
