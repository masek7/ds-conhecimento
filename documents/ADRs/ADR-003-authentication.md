# ADR-003 — Autenticação local

- **Status:** Aceito
- **Data:** 2026-11-09

## Contexto
A empresa utiliza Active Directory, mas nem todos os usuários que precisam acessar o sistema necessariamente utilizam contas do domínio. O sistema deve funcionar sem depender de infraestrutura externa de identidade.

## Decisão
Implementar autenticação própria com contas individuais e senhas armazenadas com Argon2id. Projetar a camada de autenticação para permitir integração futura com LDAP/AD, sem implementá-la no MVP.

## Consequências
- Administração de contas e recuperação de acesso ficam sob responsabilidade do sistema.
- Exige controles próprios de sessão, rate limiting, auditoria e ciclo de vida de usuários.
- Não há dependência obrigatória de AD/Entra ID.
