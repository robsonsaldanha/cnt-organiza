# Cérebro do projeto

Cada arquivo aqui descreve **como uma parte do sistema funciona hoje**. Se o código e o doc discordam, o doc está desatualizado: corrija no mesmo PR.

## Índice

| Doc                                                                              | Assunto                                                |
| -------------------------------------------------------------------------------- | ------------------------------------------------------ |
| [VISAO.md](VISAO.md)                                                             | O produto, para quem é, módulos e o que não faremos    |
| [ARQUITETURA.md](ARQUITETURA.md)                                                 | Monorepo, apps, pacotes, VPS, fluxo de requisição      |
| [SEGURANCA.md](SEGURANCA.md)                                                     | Criptografia, chaves, senhas, sessões, auditoria, LGPD |
| [PERMISSOES.md](PERMISSOES.md)                                                   | Papéis, visibilidade "A vê B", dependentes             |
| [DESIGN-SYSTEM.md](DESIGN-SYSTEM.md)                                             | Visual iOS sobre os tokens do cnt-front-end            |
| [BANCO.md](BANCO.md)                                                             | Convenções do banco e migrações                        |
| [DEPLOY.md](DEPLOY.md)                                                           | VPS, nginx, serviço, OTA, APK                          |
| [FLUXO-DE-TRABALHO.md](FLUXO-DE-TRABALHO.md)                                     | Branches, commits, PR e skills                         |
| [modulos/financas.md](modulos/financas.md)                                       | Contas, cartões, lançamentos, contas a pagar           |
| [modulos/fitness.md](modulos/fitness.md)                                         | Perfil, metas, treino, alimentação (TACO) e evolução   |
| [modulos/notificacoes-bancarias.md](modulos/notificacoes-bancarias.md)           | Leitura de notificações e confirmação                  |
| [modulos/usuarios.md](modulos/usuarios.md)                                       | Login, senhas temporárias, tela de usuários            |
| [modulos/painel-dev.md](modulos/painel-dev.md)                                   | Painel de suporte da conta dev                         |
| [decisoes/](decisoes/README.md)                                                  | Decisões técnicas (ADRs)                               |
| [pendencias/](pendencias/README.md)                                              | Pendências, uma por arquivo                            |
| [handoffs/](handoffs/README.md)                                                  | Passagens de sessão                                    |
| [sessoes/](sessoes/README.md)                                                    | Registro curto de cada sessão                          |
| [superpowers/specs/](superpowers/specs/2026-12-15-cnt-organiza-design.md)        | Design aprovado                                        |
| [superpowers/plans/](superpowers/plans/2026-12-15-fase-1-fundacao-do-projeto.md) | Planos de implementação por fase                       |

## Qual doc atualizar quando

| Mexeu em…                                                                             | Atualize                              |
| ------------------------------------------------------------------------------------- | ------------------------------------- |
| `apps/api/src/modulos/auth/**`, senhas, sessões, cifra                                | `SEGURANCA.md`, `modulos/usuarios.md` |
| Papéis, visibilidade, permissões                                                      | `PERMISSOES.md`                       |
| Esquema do banco, migrações                                                           | `BANCO.md`                            |
| `apps/api/src/modulos/financas/**`, telas de finanças                                 | `modulos/financas.md`                 |
| `apps/api/src/modulos/fitness/**`, `packages/shared/src/fitness/**`, telas de fitness | `modulos/fitness.md`                  |
| Leitores de notificação, módulo nativo                                                | `modulos/notificacoes-bancarias.md`   |
| Painel dev, auditoria, lixeira                                                        | `modulos/painel-dev.md`               |
| `packages/ui/**`, tokens, componentes                                                 | `DESIGN-SYSTEM.md`                    |
| Estrutura de pastas, dependências grandes                                             | `ARQUITETURA.md`                      |
| Servidor, nginx, scripts de deploy, APK                                               | `DEPLOY.md`                           |
| Skills, fluxo git                                                                     | `FLUXO-DE-TRABALHO.md`, `CLAUDE.md`   |
| Decisão técnica com alternativas                                                      | novo ADR em `decisoes/`               |
