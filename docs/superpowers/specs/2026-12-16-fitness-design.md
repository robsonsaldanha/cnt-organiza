# Fitness — design

**Data:** 2026-12-16 · **Pedido e decisões de produto:** Robson ("um aplicativo fitness COMPLETO, nível premium: configurar treino, alimentação, calorias; baseado em peso, altura, sexo e idade; não só cadastrar a ficha") · **Desenho técnico:** Claude

## Por quê

Cada pessoa da família quer treinar e comer com objetivo, sem pagar e alternar entre vários apps. O módulo monta o plano a partir do perfil, deixa ajustar tudo e mostra a evolução.

## Objetivos

**Perfil e metas** (por pessoa)
- Sexo, data de nascimento, altura, peso (com histórico), nível de atividade, objetivo (perder gordura, manter, ganhar massa, recomposição), ritmo desejado, experiência (iniciante/intermediário/avançado), dias por semana, tempo por treino, onde treina (academia completa, casa com halteres, só peso do corpo), limitações (joelho, ombro, lombar...).
- Cálculos (funções puras testadas): IMC; gasto basal **Mifflin-St Jeor**; gasto total = basal × fator de atividade; meta de calorias com déficit/superávit pelo ritmo, **nunca abaixo de 1.200 kcal (mulher) / 1.500 kcal (homem)** nem déficit acima de 25%; macros: proteína 1,6–2,2 g/kg, gordura 0,8–1 g/kg, o resto em carboidrato; água 35 ml/kg. Recalcula quando o peso muda; tudo editável à mão.

**Treino**
- **Biblioteca** de ~120 exercícios em português (grupo muscular principal e secundários, equipamento, composto/isolado, instruções e dicas em texto próprio, sem imagens de terceiros) + exercícios próprios.
- **Gerador de ficha** pelo perfil: divisão por dias (2: corpo todo A/B; 3: ABC; 4: superior/inferior; 5–6: empurrar/puxar/pernas), volume por nível, faixas de repetição pelo objetivo, cardio quando o objetivo é perder gordura, respeitando equipamento e limitações. Várias fichas; uma ativa.
- **Editar tudo:** trocar exercício (sugere do mesmo grupo), adicionar, remover, reordenar, séries, repetições, carga, descanso, observação, bi-set.
- **Treino do dia:** abre a sessão da vez, mostra o que fez da última vez, marca cada série (carga × repetições), **cronômetro de descanso** com vibração, cardio (tipo, minutos, calorias estimadas por MET), duração e volume total.
- **Progressão:** bateu o topo das repetições em todas as séries → sugere +2,5 kg (composto) / +1 kg (isolado). **Recordes** (1RM estimado, Epley).

**Alimentação**
- Base **TACO** (Unicamp, pública, ~600 alimentos brasileiros por 100 g: kcal, proteína, carboidrato, gordura, fibra, sódio) + alimentos próprios + medidas caseiras (colher, unidade, fatia → gramas).
- **Diário**: refeições configuráveis (café, lanches, almoço, jantar, ceia), adicionar alimento e quantidade, favoritos e recentes, copiar refeição de outro dia.
- **Receitas** (soma ingredientes, rende N porções) e **plano alimentar** modelo (cardápio do dia) que vira o diário com um toque.
- **Painel do dia:** anel de calorias consumidas × meta (somando, se a pessoa quiser, as calorias do treino), barras de macros, água (copos até a meta).

**Corpo e evolução**
- Peso (gráfico com média de 7 dias), medidas (cintura, quadril, peito, braço, coxa, pescoço), % de gordura estimada (método da Marinha americana).
- Relatórios: calorias médias × meta por semana, aderência, treinos por semana, volume por grupo muscular, evolução de carga por exercício, recordes.

**Lembretes** no celular: treino, refeições, água, pesagem.

## Não objetivos (por agora)

Fotos de evolução; leitura de código de barras (exige base paga); integração com relógio/Google Fit; vídeos dos exercícios; IA.

## Regras

- **Dados de saúde (LGPD, dado sensível):** tudo cifrado com AAD (chave da família); **só a própria pessoa vê** os dados de fitness dela — nem o admin da família; acesso da conta dev é auditado. Minha decisão técnica; o Robson pode querer compartilhar no futuro.
- Exclusão lógica; auditoria em toda escrita; validação Zod.
- Aviso permanente e no primeiro acesso: o app **não substitui médico, nutricionista ou educador físico**; gestantes, menores de 18 anos e quem tem condição de saúde devem procurar um profissional. Metas fora dos limites seguros não são sugeridas.
- A TACO entra como dado de referência (tabela própria, sem cifra, igual para todos), carregada por migração/seed a partir do arquivo público, com a fonte citada no app.

## Abordagens

- **A. Módulo próprio com cálculos puros no servidor e no app, biblioteca e TACO como dados de referência (escolhida).** Funciona offline-first na leitura, testável.
- B. API externa de alimentos/treinos: custo, dependência e dados de saúde saindo do sistema. Descartada.
- C. Só registrar fichas e refeições sem cálculos: não atende "completo". Descartada.

## Deixado para quem implementa

Nomes de tabelas/rotas, telas e textos, a lista exata da biblioteca de exercícios e as regras finas do gerador, dentro do acima. Base nativa (notificações, gráficos SVG) e a aba "Fitness" já existem (preparadas antes). Entrega pela atualização automática.
