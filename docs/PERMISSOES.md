# Permissões

Origem: [design §7](superpowers/specs/2026-12-15-cnt-organiza-design.md#7-modelo-de-domínio).

## Papéis

| Papel           | Escopo           | Pode                                                                                                                                                                                                                                   |
| --------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dev`           | sistema          | Tudo, em todas as famílias. Painel de suporte (só web), auditoria global, reativar excluídos, resetar qualquer senha, criar família e admin. Todo acesso a dados de família é auditado.                                                |
| `admin_familia` | família          | Gerenciar membros, resetar senhas da família, configurar visibilidade, habilitar contas conjuntas, repassar cartões com limite. Vale também sobre outro admin da mesma família (decisão do Robson, 2026-12-16); não remove a si mesmo. |
| `adulto`        | família          | Usar o app; ver dados da família e os próprios.                                                                                                                                                                                        |
| `dependente`    | família (futuro) | Ver os próprios dados; o responsável vê tudo dele.                                                                                                                                                                                     |

## Visibilidade

- **Dado de família:** visível a todos os membros.
- **Dado individual entre adultos:** privado por padrão.
- **Configuração por família:** o `admin_familia` define pares **"A vê B"** (A pode ver os individuais de B), ligando e desligando quando quiser.
- Toda mudança de visibilidade é auditada e **avisa a pessoa afetada** no app.
- **Dependente:** sempre visível ao responsável.

## Implementação (Fase 2, no ar)

- Tabela `visibilidade (familia_id, quem_ve_id, quem_e_visto_id)` com exclusão lógica; desligar um par = excluir logicamente, religar = reativar.
- `podeVer(familia, A, B)` (em `apps/api/src/modulos/familias/visibilidade.ts`) é a única regra: verdadeiro se A = B, se B é dependente com A como responsável, ou se existe o par ativo "A vê B". **As duas pessoas precisam ser membros ativos**: membro ou usuário excluído não vê nem é visto.
- `PUT /api/familias/:fid/visibilidade` (só `admin_familia`) liga/desliga o par, audita e cria um **aviso** para a pessoa vista.
- "A vê B" dá **leitura**. Alterar, pagar ou descartar registro individual de B exige ser B, admin ou dev.
- O papel é lido do banco em toda requisição (o token não carrega papel): rebaixar ou excluir alguém vale na hora.
- Uma família nunca enxerga outra: rota com id de outra família responde **403**; membro de outra família pela rota certa responde **404**.
- O dev acessa qualquer família; **todo acesso é auditado** como `acesso_dev`, inclusive consultar a auditoria.
- **Fitness é exceção:** dado de saúde só a própria pessoa vê e altera — nem o admin, nem "A vê B". O dev só lê (com `?membro=`), auditado. Ver [modulos/fitness.md](modulos/fitness.md).
- Papéis cadastráveis pelo admin hoje: `adulto` e `admin_familia`. O admin não pode excluir a si mesmo.
