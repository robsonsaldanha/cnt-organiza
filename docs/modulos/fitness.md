# Módulo Fitness

Treino, alimentação e evolução de cada pessoa, com metas calculadas a partir do perfil (peso, altura, sexo, idade, atividade e objetivo). Desenho: [`2026-12-16-fitness-design.md`](../superpowers/specs/2026-12-16-fitness-design.md) · Plano: [`2026-12-17-fitness.md`](../superpowers/plans/2026-12-17-fitness.md).

## Regras

- **Dado de saúde (LGPD, dado sensível): só a própria pessoa vê.** Nem o admin da família, nem quem tem "A vê B" nas finanças. Id de registro de outra pessoa responde **404**; pedir `?membro=` de outra pessoa responde **403**.
- A conta dev **só lê**, informando `?membro=<id do membro>`, e cada acesso é auditado (`acesso_dev`). O dev não escreve dados de fitness.
- Todo o conteúdo fica cifrado (AES-256-GCM, chave da família, AAD = tabela, coluna e id). Em claro só a `data` do registro (filtro por período).
- Toda escrita é auditada (`incluir`, `editar`, `excluir`, entidade `fitness_registro`) **sem o conteúdo de saúde** — só o tipo e o id (minimização).
- Exclusão lógica, como no resto do sistema.
- **Aviso permanente** (rodapé de todas as telas e confirmação obrigatória no cadastro): o app não substitui médico, nutricionista ou educador físico; gestantes, menores de 18 anos e quem tem condição de saúde devem procurar um profissional.
- **Metas fora dos limites seguros não são sugeridas:** calorias nunca abaixo de **1.200 kcal (mulher) / 1.500 kcal (homem)** — vale também para a meta manual, recusada pela API; déficit nunca acima de 25%; menor de 18 anos e IMC abaixo de 18,5 não recebem déficit (a meta vira "manter") e veem um alerta; acima de 65 anos, alerta para procurar um profissional.

## Cálculos

Funções puras em `packages/shared/src/fitness/calculos.ts` (testadas em `packages/shared/test/fitness-calculos.test.ts`):

| Cálculo            | Fórmula                                                                                                                                       |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------- |
| IMC                | peso / altura² (faixas da OMS: < 18,5; < 25; < 30; ≥ 30)                                                                                      |
| Gasto basal        | Mifflin-St Jeor: 10 × peso + 6,25 × altura − 5 × idade + 5 (homem) ou − 161 (mulher)                                                          |
| Gasto total        | basal × fator de atividade (1,2 · 1,375 · 1,55 · 1,725 · 1,9)                                                                                 |
| Meta de calorias   | gasto × (1 + ajuste), de 10 em 10. Perder: −10/−15/−20% (lento/moderado/rápido); ganhar: +5/+10/+15%; recompor: −5%; manter: 0. Piso por sexo |
| Proteína / gordura | g por kg: perder 2,0/0,8; recompor 2,2/0,8; ganhar 1,8/1,0; manter 1,6/1,0. Com IMC ≥ 30, usa o peso do IMC 25                                |
| Carboidrato        | o que sobra das calorias ÷ 4 (nunca negativo)                                                                                                 |
| Água               | 35 ml por kg, de 50 em 50 ml                                                                                                                  |
| % de gordura       | Marinha americana (cintura, pescoço, altura; mulher também quadril)                                                                           |
| 1RM estimado       | Epley: carga × (1 + repetições / 30)                                                                                                          |
| Calorias do cardio | MET × 3,5 × peso / 200 × minutos                                                                                                              |

O peso usado é a **última pesagem registrada** (ou o do perfil, se não houver): as metas se recalculam quando o peso muda. Tudo pode ser substituído à mão em "Perfil e metas".

## API

Prefixo `/api/familias/:fid/fitness`. Cada registro tem `{ id, tipo, data, dados }`.

| Rota                          | O quê                                                                                                                |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `GET /perfil` · `PUT /perfil` | Perfil da pessoa (um por pessoa; `PUT` cria ou substitui)                                                            |
| `PUT /agua/:data`             | Água do dia (`{ ml }`; um registro por dia)                                                                          |
| `GET /:tipo?de=&ate=`         | Lista os registros da pessoa (mais recentes primeiro)                                                                |
| `GET /:tipo/:id`              | Um registro                                                                                                          |
| `POST /:tipo`                 | Cria (`{ data?, dados }`) — tipos `medida`, `exercicio`, `ficha`, `sessao`, `alimento`, `diario`, `receita`, `plano` |
| `PUT /:tipo/:id`              | Substitui o conteúdo (e a data, se enviada)                                                                          |
| `DELETE /:tipo/:id`           | Exclusão lógica                                                                                                      |

O formato de cada tipo (Zod) está em `apps/api/src/modulos/fitness/esquemas.ts`. `medida`, `sessao`, `diario` e `agua` exigem data.

## Telas

Aba **Fitness** com seletor **Hoje · Treino · Dieta · Corpo**.

- **Hoje:** anel de calorias (meta × consumido; soma o treino se a pessoa quiser), barras de proteína, carboidrato e gordura, água em copos de 250 ml, atalho para o treino, resumo do corpo (peso, IMC, gasto basal e total, metas). Sem perfil: boas-vindas e cadastro.
- **Perfil e metas:** sexo, nascimento, altura, peso, atividade, objetivo e ritmo, experiência, dias e minutos de treino, onde treina, limitações; metas manuais e "somar calorias do treino". O aviso de saúde precisa ser confirmado no primeiro cadastro.
- Treino, Dieta e Corpo: em construção (próximas entregas do plano).
