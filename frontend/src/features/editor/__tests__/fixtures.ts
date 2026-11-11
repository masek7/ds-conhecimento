export interface MarkdownFixture {
  id: string;
  category: 'seed' | 'synthetic' | 'anonymized_real';
  title: string;
  md: string;
}

/**
 * 10 documentos canônicos do seed oficial (backend/app/seed.py)
 */
export const SEED_FIXTURES: MarkdownFixture[] = [
  {
    id: 'SEED-01-POP-ERP-001',
    category: 'seed',
    title: 'POP-ERP-001: Fechamento Mensal de Estoque e Apuração Fiscal',
    md: `# POP-ERP-001: Fechamento Mensal de Estoque e Apuração Fiscal

> **Sistema:** ERP Corporativo (Módulo Fiscal / Estoque)  
> **Responsável:** Controladoria & TI

---

## 1. Objetivo
Padronizar a rotina de virada de mês no ERP, assegurando conciliação entre movimentações físicas de inventário e os registros contábeis.

---

## 2. Pré-requisitos
1. Bloqueio temporário de emissão de novas notas fiscais de entrada às 18h00 do último dia útil.
2. Homologação das transferências entre filiais pendentes na fila de processamento.

---

## 3. Passo a Passo no Sistema
1. Acessar o menu \`Módulos > Fiscal > Rotinas Mensais > Conciliação de Inventário\`.
2. Selecionar o período de apuração e executar a rotina de cálculo em modo simulação.
3. Validar se a divergência monetária calculada é inferior a 0,02%.
4. Confirmar o encerramento do período e emitir o relatório contábil assinado digitalmente.`,
  },
  {
    id: 'SEED-02-POP-ERP-002',
    category: 'seed',
    title: 'POP-ERP-002: Cadastro e Homologação Tributária de Fornecedores',
    md: `# POP-ERP-002: Cadastro e Homologação de Fornecedores

## 1. Finalidade
Evitar inconsistências fiscais e autuações tributárias decorrentes de cadastros de terceiros incompletos ou em situação irregular no Sintegra.

## 2. Fluxo de Validação
1. Obter cartão CNPJ atualizado e Certidão Negativa de Débitos (CND).
2. Consultar situação cadastral na SEFAZ de origem.
3. Preencher o formulário no ERP no caminho \`Compras > Cadastros > Fornecedores\`.
4. Vincular o código de tributação conforme o regime tributário declarado (Simples Nacional, Lucro Presumido ou Real).`,
  },
  {
    id: 'SEED-03-POP-ERP-003',
    category: 'seed',
    title: 'POP-ERP-003: Alçadas de Aprovação de Pedidos de Compra',
    md: `# POP-ERP-003: Alçadas de Aprovação de Compras

| Faixa de Valor (R$) | Aprovador Obrigatório | Prazo de Resposta |
|---|---|---|
| Até R$ 5.000,00 | Coordenador Direto | 24 horas |
| De R$ 5.001 a R$ 25.000 | Gestor do Departamento | 48 horas |
| Acima de R$ 25.000 | Diretoria Executiva | 3 dias úteis |`,
  },
  {
    id: 'SEED-04-POP-CRM-001',
    category: 'seed',
    title: 'POP-CRM-001: Emissão e Aprovação de Propostas Comerciais',
    md: `# POP-CRM-001: Emissão de Propostas no CRM

> **Sistema:** CRM Comercial  
> **Público-alvo:** Equipe de Vendas e Inside Sales

## 1. Etapas
1. Selecionar o cliente na base corporativa.
2. Adicionar os itens conforme tabela de preços vigente.
3. Descontos superiores a 10% exigem aprovação do Gerente Comercial dentro da própria oportunidade.
4. Exportar a minuta oficial em PDF assinado via plataforma digital.`,
  },
  {
    id: 'SEED-05-POP-CRM-002',
    category: 'seed',
    title: 'POP-CRM-002: Fluxo de Transição de Oportunidade para Cliente',
    md: `# POP-CRM-002: Transição de Oportunidade para Cliente

*Em revisão técnica pela gerência comercial.*

Define os campos obrigatórios antes do fechamento: Inscrição Estadual, Contato do Financeiro e E-mail de Envio de Nota Fiscal Eletrônica.`,
  },
  {
    id: 'SEED-06-POP-SIS-001',
    category: 'seed',
    title: 'POP-SIS-001: Registro de Ponto e Justificativa de Atestados',
    md: `# POP-SIS-001: Ponto Eletrônico e Atestados

## 1. Registro de Jornada
Todos os colaboradores devem assinalar entrada, pausas de intervalo e saída pelo aplicativo corporativo ou terminal biométrico.

## 2. Prazos para Atestados
- Enviar foto nítida do documento no portal em até 48 horas após a ausência.
- O documento deve conter carimbo legível e CRM do profissional de saúde.`,
  },
  {
    id: 'SEED-07-POP-TI-001',
    category: 'seed',
    title: 'POP-TI-001: Política de Criação e Gestão de Senhas Corporativas',
    md: `# POP-TI-001: Política de Criação e Gestão de Senhas Corporativas

> **Classificação:** Uso Interno Restrito | **Norma:** ISO/IEC 27001  
> **Aprovador:** Mariana Costa (Gestora de TI)

---

## 1. Objetivo e Âmbito
Garantir a integridade e confidencialidade dos acessos a todos os sistemas corporativos (ERP, CRM, E-mail e Rede).

---

## 2. Requisitos Mandatórios
- **Comprimento:** Mínimo de 14 caracteres.
- **Variedade:** Letras maiúsculas, minúsculas, números e caracteres especiais.
- **MFA Obrigatório:** O segundo fator é mandatório em todos os acessos externos.`,
  },
  {
    id: 'SEED-08-POP-TI-003',
    category: 'seed',
    title: 'POP-TI-003: Plano de Resposta a Incidentes Cibernéticos',
    md: `# POP-TI-003: Plano de Resposta a Incidentes

Procedimentos técnicos de isolamento de rede e protocolo de contingência em caso de anomalia crítica.`,
  },
  {
    id: 'SEED-09-PRO-RH-001',
    category: 'seed',
    title: 'PRO-RH-001: Procedimento Operacional Padrão de Integração (Onboarding)',
    md: `# PRO-RH-001: Integração de Novos Colaboradores

Roteiro completo de acolhimento durante os primeiros 7 dias de integração.`,
  },
  {
    id: 'SEED-10-MAN-FIN-001',
    category: 'seed',
    title: 'MAN-FIN-001: Manual de Prestação de Contas e Reembolso de Despesas',
    md: `# MAN-FIN-001: Prestação de Contas e Reembolso

Normas corporativas para reembolso de alimentação, quilometragem e hospedagem a serviço.`,
  },
];

/**
 * 6 fixtures sintéticas de estresse cobrindo todos os elementos GFM suportados
 */
export const SYNTHETIC_GFM_FIXTURES: MarkdownFixture[] = [
  {
    id: 'SYNTH-11-LINKS-INTERNAL-EXTERNAL',
    category: 'synthetic',
    title: 'Links Externos, Internos e Âncoras',
    md: `# Matriz de Referências Cruzadas

Consulte o [Portal da SEFAZ](https://www.nfe.fazenda.gov.br) ou abra o documento interno [POP-ERP-001](/documents/1) para detalhes de conciliação.

- Link com ênfase: **[Norma ISO 27001](https://www.iso.org/isoiec-27001-information-security.html)**
- Âncora de seção: [Ir para Requisitos](#2-requisitos-mandatorios)`,
  },
  {
    id: 'SYNTH-12-MEDIA-IMAGES',
    category: 'synthetic',
    title: 'Imagens Corporativas (/api/media/*)',
    md: `# Evidências Visuais de Telas do ERP

Abaixo encontra-se a captura de tela do módulo de fechamento fiscal:

![Tela de Fechamento Fiscal no ERP](/api/media/fechamento-erp-2026.png)

Em seguida, valide o comprovante de conciliação:

![Comprovante de Conciliação](/api/media/comprovante-conciliacao.webp)`,
  },
  {
    id: 'SYNTH-13-COMPLEX-TABLES',
    category: 'synthetic',
    title: 'Tabelas GFM com Formatação Inline',
    md: `# Matriz de Responsabilidades RACI

| Etapa do Processo | Executante | Aprovador | SLA Máximo | Código no Sistema |
|---|---|---|---|---|
| Solicitação de Compra | **Analista Jr/Pl** | *Coordenador* | 4 horas | \`SC-100\` |
| Cotação Fornecedores | **Comprador Sr** | *Gerente Suprimentos* | 2 dias úteis | \`COT-200\` |
| Homologação Fiscal | **Especialista Fiscal** | ~~Supervisor~~ *Diretor* | 24 horas | \`FIS-300\` |`,
  },
  {
    id: 'SYNTH-14-CODEBLOCKS-AND-INLINE',
    category: 'synthetic',
    title: 'Blocos de Código Cercados e Comandos de Diagnóstico',
    md: `# Procedimento de Diagnóstico de Rede e Banco

Execute a consulta de verificação de locks no banco de dados:

\`\`\`sql
SELECT pid, usename, state, query
FROM pg_stat_activity
WHERE state = 'active' AND wait_event_type = 'Lock';
\`\`\`

Caso necessário, valide o endpoint de saúde via \`curl\`:

\`\`\`bash
curl -s http://127.0.0.1:8000/api/health | jq .
\`\`\``,
  },
  {
    id: 'SYNTH-15-NESTED-LISTS-AND-CALLOUTS',
    category: 'synthetic',
    title: 'Listas Aninhadas e Callouts Multilinha',
    md: `# Checklist de Auditoria Interna

> **Atenção Auditor:** Verifique todos os itens abaixo antes de assinar o termo.  
> Qualquer divergência deve ser registrada no módulo de **Não Conformidades**.

1. Verificação de Acessos Lógicos
   - Revisar contas privilegiadas no Active Directory
   - Confirmar desativação de contas de ex-colaboradores
2. Verificação de Backups
   - Conferir log diário de replicação offsite
   - Executar teste trimestral de restauração`,
  },
  {
    id: 'SYNTH-16-FULL-COMPOSITE-DOCUMENT',
    category: 'synthetic',
    title: 'Documento Composto Completo (Todos os Elementos GFM)',
    md: `# POP-COMP-999: Procedimento Composto de Homologação End-to-End

> **Sistema:** Suite Integrada ERP + CRM  
> **Classificação:** Confidencial | **Revisão:** v4.2

---

## 1. Visão Geral e Links
Este procedimento integra o [POP-ERP-001](/documents/1) com o portal externo da [Receita Federal](https://www.gov.br/receitafederal). O texto suporta **negrito**, *itálico*, ~~tachado~~ e \`código inline\`.

![Arquitetura de Integração](/api/media/arquitetura-erp-crm.png)

## 2. Parâmetros de Execução

| Parâmetro | Valor Padrão | Obrigatório |
|---|---|---|
| \`TIMEOUT_MS\` | **30000** | Sim |
| \`RETRY_COUNT\` | *3 tentativas* | Não |

## 3. Script de Validação

\`\`\`python
def validate_sync(batch_id: int) -> bool:
    return batch_id > 0
\`\`\``,
  },
];

/**
 * 2 amostras anonimizadas de documentos operacionais reais do padrão corporativo Di-Santinni
 */
export const ANONYMIZED_REAL_FIXTURES: MarkdownFixture[] = [
  {
    id: 'REAL-17-SOP-CONTINGENCIA-DB',
    category: 'anonymized_real',
    title: 'POP-INFRA-014: Contingência e Failover de Banco de Dados Primário',
    md: `# POP-INFRA-014: Contingência e Failover de Banco de Dados Primário

> **Sistema:** Cluster PostgreSQL Corporativo (Produção)  
> **Responsável:** Engenharia de Confiabilidade & DBA  
> **RTO Alvo:** 15 minutos | **RPO Alvo:** < 30 segundos

---

## 1. Critérios de Acionamento
O procedimento de failover manual somente deve ser iniciado quando o nó primário apresentar indisponibilidade confirmada por mais de **5 minutos consecutivos** no monitoramento oficial e o orquestrador automático não tiver promovido a réplica síncrona.

![Topologia do Cluster HA](/api/media/topologia-postgres-ha.png)

---

## 2. Tabela de Nós e Endereçamento Anonimizado

| Função do Nó | Hostname Interno | Porta | Modo de Replicação |
|---|---|---|---|
| Primário (Escrita) | \`db-prod-primary.corp.internal\` | \`5432\` | Origem WAL |
| Réplica Síncrona 01 | \`db-prod-sync01.corp.internal\` | \`5432\` | \`synchronous_commit = on\` |
| Réplica de Leitura 02 | \`db-prod-read02.corp.internal\` | \`5432\` | Assíncrono (Relatórios) |

---

## 3. Comandos de Verificação de Lag e Promoção

1. Conecte-se à réplica candidata via bastião seguro.
2. Verifique o atraso de replay antes de promover o nó:

\`\`\`sql
SELECT pg_is_in_recovery() AS em_recuperacao,
       pg_last_wal_receive_lsn() AS recebido,
       pg_last_wal_replay_lsn() AS aplicado;
\`\`\`

3. Execute a promoção controlada e atualize o apontamento no balanceador interno conforme o [Manual de Rede Interna](/documents/8).`,
  },
  {
    id: 'REAL-18-SOP-CONCILIACAO-FINANCEIRA',
    category: 'anonymized_real',
    title: 'MAN-FIN-019: Conciliação Diária de Recebíveis e Meios de Pagamento',
    md: `# MAN-FIN-019: Conciliação Diária de Recebíveis e Meios de Pagamento

> **Sistema:** Conciliador Financeiro & ERP Módulo Tesouraria  
> **Alçada de Ajuste:** Coordenadoria de Tesouraria (até R$ 1.500,00)

---

## 1. Escopo Operacional
Garantir que os arquivos de retorno eletrônico (EDI/CNAB e extratos de adquirentes) sejam processados diariamente até às **10h30**, conciliando vendas em cartão, PIX corporativo e boletos liquidados.

## 2. Tratamento de Divergências de Taxa (MDR)
- Divergências inferiores a **0,05%** por lote são baixadas automaticamente na conta contábil \`3.1.04.009 - Variação de Taxa Adquirente\`.
- Divergências superiores devem ser exportadas com evidência anexada:

![Painel de Divergências de MDR](/api/media/painel-divergencias-mdr.png)

| Tipo de Divergência | Ação Obrigatória | Prazo de Regularização |
|---|---|---|
| Taxa MDR acima do contrato | Abrir chamado na adquirente com protocolo | 2 dias úteis |
| Chargeback não reconhecido | Enviar comprovante de entrega assinado | 5 dias úteis |
| Duplicidade de liquidação | Estornar lançamento provisório no ERP | No mesmo dia útil |`,
  },
];

export const ALL_MARKDOWN_FIXTURES: MarkdownFixture[] = [
  ...SEED_FIXTURES,
  ...SYNTHETIC_GFM_FIXTURES,
  ...ANONYMIZED_REAL_FIXTURES,
];
