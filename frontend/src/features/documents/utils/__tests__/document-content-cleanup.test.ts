import { describe, it, expect } from 'vitest';
import {
  stripDuplicateDocumentHeader,
  extractDocumentCode,
  extractCleanTitle,
} from '../document-content-cleanup';

describe('Limpeza e Desduplicação de Conteúdo Documental (stripDuplicateDocumentHeader)', () => {
  it('remove o título H1 inicial quando idêntico ao cabeçalho oficial', () => {
    const markdown = `# POP-ERP-001: Fechamento Mensal de Estoque e Apuração Fiscal

## 1. Objetivo
Padronizar a rotina de virada de mês no ERP.`;

    const doc = {
      title: 'POP-ERP-001: Fechamento Mensal de Estoque e Apuração Fiscal',
      slug: 'POP-ERP-001',
    };

    const cleaned = stripDuplicateDocumentHeader(markdown, doc);
    expect(cleaned).toBe(`## 1. Objetivo
Padronizar a rotina de virada de mês no ERP.`);
  });

  it('remove título H1 quando o slug do banco é kebab-case e o título tem código operacional corporativo', () => {
    const markdown = `# MAN-FIN-001: Prestação de Contas e Reembolso de Despesas

## 1. Objetivo
Regulamentar despesas em viagens corporativas.`;

    const doc = {
      title: 'MAN-FIN-001: Manual de Prestação de Contas e Reembolso de Despesas',
      slug: 'manual-reembolso-despesas',
    };

    const cleaned = stripDuplicateDocumentHeader(markdown, doc);
    expect(cleaned).toBe(`## 1. Objetivo
Regulamentar despesas em viagens corporativas.`);
  });

  it('remove título H1 que inicia com o slug e duplica o assunto do documento', () => {
    const markdown = `# POP-ERP-002: Cadastro e Homologação de Fornecedores

## 1. Finalidade
Evitar inconsistências fiscais.`;

    const doc = {
      title: 'POP-ERP-002: Cadastro e Homologação Tributária de Fornecedores',
      slug: 'POP-ERP-002',
    };

    const cleaned = stripDuplicateDocumentHeader(markdown, doc);
    expect(cleaned).toBe(`## 1. Finalidade
Evitar inconsistências fiscais.`);
  });

  it('preserva o conteúdo intacto quando começa diretamente com uma seção (H2/H3)', () => {
    const markdown = `## 1. Objetivo
Este documento começa diretamente com a primeira seção real do manual.

### 1.1 Abrangência
Todas as unidades fabris.`;

    const doc = {
      title: 'Manual de Procedimentos Operacionais',
      slug: 'MAN-OP-001',
      description: 'Diretrizes gerais de operação',
    };

    const cleaned = stripDuplicateDocumentHeader(markdown, doc);
    expect(cleaned).toBe(markdown);
  });

  it('preserva título editorial H1 que seja genuíno e diferente do nome cadastrado', () => {
    const markdown = `# Boas Práticas e Recomendações de Arquitetura em Nuvem

## 1. Visão Geral
Diretrizes técnicas para a equipe de desenvolvimento.`;

    const doc = {
      title: 'POP-TI-099: Política de Infraestrutura de Nuvem',
      slug: 'POP-TI-099',
      description: 'Norma de alocação de recursos em cloud',
    };

    const cleaned = stripDuplicateDocumentHeader(markdown, doc);
    expect(cleaned).toBe(markdown);
  });

  it('preserva o parágrafo introdutório quando o documento não possui descrição cadastrada', () => {
    const markdown = `# NOT-COM-002: Horário de Atendimento

O suporte corporativo atende exclusivamente de segunda a sexta, das 08h às 18h.

## 1. Canais
Ramal 4004 ou portal interno.`;

    const doc = {
      title: 'NOT-COM-002: Horário de Atendimento',
      slug: 'NOT-COM-002',
      description: undefined, // Sem descrição cadastrada
    };

    const cleaned = stripDuplicateDocumentHeader(markdown, doc);
    // Remove o H1 duplicado, mas PRESERVA o parágrafo de conteúdo!
    expect(cleaned).toBe(`O suporte corporativo atende exclusivamente de segunda a sexta, das 08h às 18h.

## 1. Canais
Ramal 4004 ou portal interno.`);
  });

  it('remove parágrafo que repete textualmente a descrição já exibida no cabeçalho', () => {
    const markdown = `# POP-TI-003: Plano de Resposta a Incidentes Cibernéticos

Procedimentos técnicos de isolamento de rede e protocolo de contingência em caso de anomalia crítica.

## 1. Definições
Classificação de severidade.`;

    const doc = {
      title: 'POP-TI-003: Plano de Resposta a Incidentes Cibernéticos',
      slug: 'POP-TI-003',
      description: 'Procedimentos técnicos de isolamento de rede e protocolo de contingência em caso de anomalia crítica.',
    };

    const cleaned = stripDuplicateDocumentHeader(markdown, doc);
    expect(cleaned).toBe(`## 1. Definições
Classificação de severidade.`);
  });

  it('remove blocos legados de metadados em blockquote e divisores residuais', () => {
    const markdown = `# POP-ERP-001: Fechamento de Estoque

> **Sistema:** ERP Corporativo (Módulo Fiscal / Estoque)  
> **Responsável:** Controladoria & TI

---

## 1. Objetivo
Padronizar a rotina de virada de mês.`;

    const doc = {
      title: 'POP-ERP-001: Fechamento de Estoque',
      slug: 'POP-ERP-001',
    };

    const cleaned = stripDuplicateDocumentHeader(markdown, doc);
    expect(cleaned).toBe(`## 1. Objetivo
Padronizar a rotina de virada de mês.`);
  });

  it('extrai corretamente códigos corporativos e limpa títulos para breadcrumbs', () => {
    expect(extractDocumentCode('POP-ERP-001: Fechamento de Estoque')).toBe('POP-ERP-001');
    expect(extractDocumentCode('MAN-FIN-001 - Manual de Contas')).toBe('MAN-FIN-001');
    expect(extractDocumentCode('PRO-RH-001')).toBe('PRO-RH-001');
    expect(extractDocumentCode('Manual sem código')).toBeNull();

    expect(extractCleanTitle('POP-ERP-001: Fechamento Mensal de Estoque', 'fechamento-estoque')).toBe(
      'Fechamento Mensal de Estoque',
    );
    expect(extractCleanTitle('MAN-FIN-001 - Manual de Reembolso', 'manual-reembolso')).toBe(
      'Manual de Reembolso',
    );
    // Metacaracteres regex no slug não devem causar SyntaxError
    expect(extractCleanTitle('pop-(v2): Guia Seguro', 'pop-(v2)')).toBe('Guia Seguro');
    expect(extractCleanTitle('manual+rh: Integração', 'manual+rh')).toBe('Integração');
  });
});
