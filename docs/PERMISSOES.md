# Permissões

Origem: [design §7](superpowers/specs/2026-12-15-cnt-organiza-design.md#7-modelo-de-domínio).

## Papéis

| Papel | Escopo | Pode |
|---|---|---|
| `dev` | sistema | Tudo, em todas as famílias. Painel de suporte (só web), auditoria global, reativar excluídos, resetar qualquer senha, criar família e admin. Todo acesso a dados de família é auditado. |
| `admin_familia` | família | Gerenciar membros, resetar senhas da família, configurar visibilidade, habilitar contas conjuntas, repassar cartões com limite. |
| `adulto` | família | Usar o app; ver dados da família e os próprios. |
| `dependente` | família (futuro) | Ver os próprios dados; o responsável vê tudo dele. |

## Visibilidade

- **Dado de família:** visível a todos os membros.
- **Dado individual entre adultos:** privado por padrão.
- **Configuração por família:** o `admin_familia` define pares **"A vê B"** (A pode ver os individuais de B), ligando e desligando quando quiser.
- Toda mudança de visibilidade é auditada e **avisa a pessoa afetada** no app.
- **Dependente:** sempre visível ao responsável.

## Implementação (Fase 2)

Tabela de permissões de visibilidade `(familia_id, quem_ve_id, quem_e_visto_id)`, consultada pela API em toda leitura de dado individual.
