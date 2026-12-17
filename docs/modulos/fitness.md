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

A TACO é dado público de referência, igual para todos, fora do prefixo da família (só exige login):

| Rota                            | O quê                                                                                                                  |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `GET /api/fitness/taco?q=&limite=` | Busca por palavras, sem acento e sem diferença de maiúscula (todas as palavras precisam aparecer; começa com `q` vem antes) |
| `GET /api/fitness/taco/:id`     | Um alimento da TACO (valores por 100 g)                                                                                |

## Telas

Aba **Fitness** com seletor **Hoje · Treino · Dieta · Corpo**.

- **Hoje:** anel de calorias (meta × consumido; soma o treino se a pessoa quiser), barras de proteína, carboidrato e gordura, água em copos de 250 ml, atalho para o treino, resumo do corpo (peso, IMC, gasto basal e total, metas). Sem perfil: boas-vindas e cadastro.
- **Perfil e metas:** sexo, nascimento, altura, peso, atividade, objetivo e ritmo, experiência, dias e minutos de treino, onde treina, limitações; metas manuais e "somar calorias do treino". O aviso de saúde precisa ser confirmado no primeiro cadastro.
- **Treino:** próximo treino da ficha ativa (o dia seguinte ao último registrado) com "Começar treino"; gerar ficha pelo perfil; nova ficha em branco; minhas fichas e troca da ativa; histórico (detalhe e exclusão); recordes; biblioteca.
- **Ficha (editor):** nome, dias (A a G, adicionar e remover), exercícios (adicionar da biblioteca, trocar com sugestões do mesmo grupo, remover, reordenar), séries, repetições mínima e máxima, carga inicial, descanso, observação, bi-set com o próximo, cardio no fim do dia.
- **Treino do dia:** cada exercício com a meta, o que foi feito da última vez e a carga sugerida; marcar cada série (carga × repetições); cronômetro de descanso com vibração (+15 s, pular; bi-set não descansa); cardio com calorias por MET; duração; ao concluir mostra volume, calorias e novos recordes.
- **Biblioteca:** ~135 exercícios com busca sem acento e filtro por grupo; detalhe com como fazer e dicas; exercícios próprios (criar, editar, excluir).
- **Dieta:** navegação por dia; mini-painel (anel de calorias e macros do dia contra a meta); refeições do perfil (padrão: café da manhã, lanche da manhã, almoço, lanche da tarde, jantar, ceia) com itens, total de cada uma, editar quantidade, remover e **copiar refeição de outro dia**; resumo com fibra e sódio; atalhos para receitas, plano alimentar, meus alimentos e configurar refeições (renomear, remover, adicionar até 10). Fonte da TACO citada na tela.
- **Adicionar alimento:** abas Buscar (TACO + alimentos próprios + receitas), Recentes (últimos 30 dias), Favoritos e Meus; quantidade em gramas ou em medida caseira, nutrientes ao vivo, favoritar.
- **Receitas:** ingredientes (da TACO ou próprios), rendimento em porções; mostra total e por porção (com gramas da porção); a porção entra no diário como alimento.
- **Plano alimentar:** cardápio modelo por refeição com total do dia; "aplicar plano" copia os itens para o diário de uma data.
- **Meus alimentos:** valores por 100 g do rótulo (calorias, proteína, carboidrato, gordura, fibra, sódio) e medidas caseiras próprias.
- **Corpo:** peso atual, variação em 30 dias, IMC e % de gordura; gráfico de peso, cintura ou % de gordura (30 dias, 3 meses, 1 ano) com a **média móvel de 7 dias**; registrar peso e medidas (cintura, quadril, peito, braço, coxa, pescoço, % de gordura) com data; histórico com edição e exclusão. Sem % informado, estima pela fórmula da Marinha dos EUA.
- **Relatórios:** 4, 8 ou 12 semanas — % de dias na meta de calorias, treinos por semana; barras de calorias médias por semana × meta; semana a semana (kcal/dia, aderência, treinos e minutos, peso no fim); treinos por semana × dias planejados; volume por grupo muscular; evolução de carga (1RM estimado) por exercício com recordes.
- **Lembretes:** treino (horário e dias), refeições (horários), água (intervalo entre dois horários) e pesagem (dia e horário). Ficam no perfil e são agendados **no celular** para os próximos 14 dias, renovados sempre que o Fitness abre; o texto não mostra dado de saúde. Na web só configura.

## Treino

Biblioteca em `packages/shared/src/fitness/exercicios.ts` (texto próprio, sem imagens de terceiros; ids estáveis, gravados nas fichas). Cada exercício tem grupo principal e secundários, equipamento, composto/isolado, **padrão de movimento** e as regiões que força (`evita`). Regras em `packages/shared/src/fitness/treino.ts` (testes em `fitness-treino.test.ts`):

| Regra | Como |
|---|---|
| Divisão | 1 dia: corpo todo · 2: corpo todo A/B · 3: empurrar/puxar/pernas (ABC) · 4: superior/inferior ×2 · 5: empurrar/puxar/pernas + superior/inferior · 6–7: empurrar/puxar/pernas ×2 |
| Volume | exercícios por dia: iniciante 5, intermediário 6, avançado 7; séries 3 (compostos 4 a partir do intermediário) |
| Repetições | ganhar 6–10 (compostos) / 10–12 (isolados); perder 10–12 / 12–15; manter e recompor 8–12 / 10–15; isometrias 30–45 s |
| Descanso | ganhar 120/60 s; perder 75/45 s; demais 90/60 s |
| Cardio | perder: todo dia (20 min, ou 10 com treino curto); recompor: 10 min no primeiro e no último dia. Bicicleta/caminhada para quem tem limitação no joelho |
| Local | academia: tudo; casa com halteres: halter, peso do corpo, elástico, banco, kettlebell; só peso do corpo |
| Limitações | exercício que força a região marcada não entra na ficha nem nas sugestões de troca |
| Tempo | cabe nos minutos do perfil (aquecimento 5 min + séries de 40 s + descansos + cardio): tira exercícios do fim (mínimo 3) e encurta o cardio |
| Iniciante na academia | compostos em máquina e halteres antes da barra |
| Progressão | bateu o topo das repetições em todas as séries feitas → +2,5 kg (composto) / +1 kg (isolado) na próxima vez |
| Recordes | melhor série de cada exercício pelo 1RM estimado (Epley) |
| Calorias do treino | musculação MET 5 × tempo de força + cardio pelo MET da atividade |

A ficha ativa fica no perfil (`fichaAtivaId`). Cada treino feito é um registro `sessao` com as séries, cardio, duração, volume e calorias.

## Alimentação

Dados de referência: **Tabela Brasileira de Composição de Alimentos (TACO), 4ª edição revisada e ampliada — NEPA/Unicamp, 2011**, na tabela `alimento_taco` (591 alimentos, valores por 100 g da parte comestível; seed na migração `0006_taco`, gerada por `scripts/taco/` — ver o [README](../../scripts/taco/README.md)). A fonte é citada no app.

Regras em `packages/shared/src/fitness/alimentacao.ts` (testes em `fitness-alimentacao.test.ts`):

| Regra | Como |
|---|---|
| Nutrientes de um item | valor por 100 g × gramas / 100 (1 casa; calorias inteiras) |
| Medidas caseiras | lista curada para os alimentos mais comuns da TACO (`MEDIDAS_TACO`: unidade, fatia, colher, concha…) + medidas dos alimentos próprios; sempre dá para usar gramas |
| Receita | soma dos ingredientes; por porção = total ÷ porções; por 100 g = total ÷ peso total × 100 |
| Item do diário | guarda nome, gramas, medida e os nutrientes **já calculados** (o histórico não muda se o alimento for editado ou excluído) |
| Favoritos e refeições | ficam no perfil (`favoritos`, `refeicoes`) |
| Meta do dia | a mesma da tela Hoje (inclui as calorias do treino do dia se a pessoa marcou "somar") |

## Corpo, relatórios e lembretes

Regras em `packages/shared/src/fitness/relatorios.ts` (testes em `fitness-relatorios.test.ts`):

| Regra | Como |
|---|---|
| Semana | segunda a domingo |
| Calorias médias | só dos dias com algo no diário |
| Dias na meta | calorias do dia a até 10% da meta |
| Peso da semana | última pesagem dentro da semana |
| Volume por grupo | séries feitas e carga × repetições, por grupo principal do exercício |
| Evolução de carga | melhor 1RM estimado (Epley) de cada treino do exercício |
| Lembretes | gerados para os próximos 14 dias no horário local; o Android limita a 50 por origem (`agendarLembretes("fitness", …)`) |
