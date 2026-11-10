# ADR-001 — Arquitetura de monólito modular

- **Status:** Aceito
- **Data:** 2026-11-09

## Contexto
O sistema será desenvolvido por etapas e precisa manter baixa complexidade operacional, boa testabilidade e possibilidade de evolução. Microserviços adicionariam custos de implantação, observabilidade e comunicação sem benefício comprovado no MVP.

## Decisão
Adotar monólito modular com API REST. Organizar o backend por módulos de domínio e manter regras de negócio em serviços/casos de uso, não nas rotas.

## Consequências
- Implantação e depuração mais simples.
- Transações consistentes entre módulos.
- Limites internos devem ser respeitados para evitar acoplamento.
- Extração futura de serviços permanece possível se houver necessidade real.
