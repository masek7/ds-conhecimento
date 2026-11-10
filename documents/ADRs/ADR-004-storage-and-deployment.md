# ADR-004 — Armazenamento local e Docker Compose

- **Status:** Aceito para o MVP
- **Data:** 2026-11-09

## Contexto
A aplicação será hospedada na infraestrutura interna e não deve exigir serviços SaaS ou custos comerciais para funcionar.

## Decisão
Usar PostgreSQL e armazenamento local em volumes persistentes, com implantação via Docker Compose. Definir uma interface de armazenamento para permitir MinIO no futuro, caso haja necessidade.

## Consequências
- Operação inicial simples e sem dependência de nuvem.
- Backup precisa incluir banco e arquivos.
- Volumes devem sobreviver à recriação dos containers.
- O caminho físico dos arquivos não deve ser exposto diretamente ao usuário.
