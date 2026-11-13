# ADR-004 — Armazenamento local e Docker Compose

- **Status:** Aceito e Consolidado (Plano A — Storage Local + Ingestão em Lote)
- **Data:** 2026-11-09 (Atualizado em 2026-11-13)

## Contexto
A aplicação será hospedada na infraestrutura interna e não deve exigir serviços SaaS ou custos comerciais para funcionar. Os manuais originais estão distribuídos em contas Dropbox setoriais isoladas, com previsão futura de adoção de SharePoint na corporação, e estima-se acervo abaixo de 100 GB (textos Markdown, DOCX originais e imagens).

## Decisão
1. Usar armazenamento local em volumes persistentes (`STORAGE_PATH`, com subdiretórios `originals/`, `media/`, `temp/`), evitando dependência operacional de APIs externas (Dropbox/SharePoint) em tempo de execução.
2. Disponibilizar ingestão em lote (`POST /api/imports/docx-batch`) aceitando múltiplos `.docx` ou pacotes `.zip` exportados das pastas de cada setor, convertendo tudo diretamente para rascunhos (`draft`) sob RBAC único.
3. Manter a porta aberta para migração futura para **MinIO (S3 self-hosted)** caso o acervo ultrapasse centenas de GB ou exija múltiplas réplicas de aplicação.

## Consequências
- Operação inicial simples e sem dependência de nuvem.
- Backup precisa incluir banco e arquivos.
- Volumes devem sobreviver à recriação dos containers.
- O caminho físico dos arquivos não deve ser exposto diretamente ao usuário.
