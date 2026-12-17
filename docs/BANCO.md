# Banco de dados

MySQL 8 na VPS, compartilhado com outros sistemas — **nunca alterar configuração do MySQL**. Bancos e usuários exclusivos do projeto:

| Banco                | Usuário                          | Uso                                                          |
| -------------------- | -------------------------------- | ------------------------------------------------------------ |
| `cnt_organiza`       | `cnt_organiza@'localhost'`       | produção                                                     |
| `cnt_organiza_teste` | `cnt_organiza_teste@'localhost'` | testes de integração (pode ser esvaziado a qualquer momento) |

Ferramenta de migração: **Drizzle Kit** (`apps/api/drizzle/`). Schema em `apps/api/src/db/schema.ts`.

## Convenções

- Nomes de tabelas e colunas em português, `snake_case` (`familia`, `lancamento`, `conta_a_pagar`).
- Chaves primárias: `id` UUID v7 em `CHAR(36)`.
- Todas as tabelas de domínio: `criado_em`, `criado_por`, `atualizado_em`, `atualizado_por`, `excluido_em`, `excluido_por`.
- **Exclusão lógica:** nenhuma rota apaga linha; consultas padrão filtram `excluido_em IS NULL`.
- **Colunas cifradas** terminam em `_cifrado` (`VARBINARY(2048)`, ou `MEDIUMBLOB` na auditoria), contendo `versao(1) | iv(12) | tag(16) | dado`. Versão atual: **2** (AES-GCM com AAD `tabela|coluna|id`; ver [ADR 0005](decisoes/0005-cifra-com-aad.md)). Dados antigos (v1) são convertidos por `npm run db:migrar-cifra -w apps/api -- --aplicar` (sem `--aplicar`, só confere).
- Colunas de busca sobre dado cifrado terminam em `_hash` (HMAC).
- Toda escrita grava linha em `auditoria`.
- **Dinheiro:** sempre inteiro em centavos, cifrado como texto (`valor_cifrado`); somas e saldos são calculados na API.

## Tabelas

| Tabela              | Para quê                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `usuario`           | Conta de login: e-mail (hash + cifrado), nome cifrado, senha argon2id, flags de senha temporária, bloqueio, `e_dev`                                                                                                                                                                                                                                                      |
| `familia`           | Nome cifrado e chave da família embrulhada por subchave da chave-mestra (amarrada ao id)                                                                                                                                                                                                                                                                                 |
| `membro`            | Usuário numa família com papel (`admin_familia`, `adulto`, `dependente`)                                                                                                                                                                                                                                                                                                 |
| `visibilidade`      | Pares "A vê B" (ids de `membro`)                                                                                                                                                                                                                                                                                                                                         |
| `aviso`             | Avisos ao usuário (ex.: mudança de visibilidade), texto cifrado (chave da família quando o aviso é de uma família)                                                                                                                                                                                                                                                       |
| `sessao`            | Refresh tokens (hash SHA-256), rotação e revogação                                                                                                                                                                                                                                                                                                                       |
| `ativacao_dev`      | Códigos de ativação da conta dev (hash, validade, uso único)                                                                                                                                                                                                                                                                                                             |
| `auditoria`         | Quem fez o quê, quando; antes/depois cifrados                                                                                                                                                                                                                                                                                                                            |
| `categoria`         | Categorias de despesa/receita da família: nome cifrado, ícone (estilo SF Symbols), cor, ordem. Família nova recebe a lista padrão                                                                                                                                                                                                                                        |
| `conta`             | Contas e cartões: dono (`membro`), `conjunta`, tipo, banco, nome e saldo inicial cifrados; cartão: limite cifrado, dias de fechamento e vencimento e `conta_vinculada_id` (cartão que faz parte de uma conta corrente/poupança)                                                                                                                                          |
| `cartao_repasse`    | Cartão repassado a outro membro com limite próprio (cifrado); único por cartão + membro                                                                                                                                                                                                                                                                                  |
| `lancamento`        | Despesa, receita ou transferência: valor, descrição e favorecido cifrados, `data` (`DATE`, em claro para filtro por mês), categoria, conta(s), escopo, método, origem, parcela/grupo, conta a pagar de origem                                                                                                                                                            |
| `conta_pagar`       | Vencimentos (o que se paga em cada data): descrição, favorecido e valor cifrados (valor nulo = a definir), vencimento, status, recorrência/parcelas (grupo), lançamento gerado ao pagar; `compromisso_id` + `ciclo` + `parcela_numero` (único) quando gerado por compromisso                                                                                             |
| `compromisso`       | O que se paga: descrição, favorecido e valor cifrados, tipo (unico/parcelado/recorrente), periodicidade, parcelas (prazo; nulo = sem prazo), ao terminar (encerrar/renovar/reajustar), ciclo atual e início, precisa de valor, status (ativo/encerrado)                                                                                                                  |
| `compromisso_valor` | Histórico de valores de um compromisso (ciclo, desde, valor cifrado)                                                                                                                                                                                                                                                                                                     |
| `fitness_registro`  | Dados de fitness de uma pessoa (dado de saúde): `tipo` (perfil, medida, exercicio, ficha, sessao, alimento, diario, receita, plano, agua), `data` em claro (filtro), `chave` (única por pessoa + tipo: um perfil por pessoa, uma água por dia) e todo o conteúdo em `dados_cifrado` (JSON cifrado). Só a própria pessoa lê; ver [modulos/fitness.md](modulos/fitness.md) |
| `sugestao`          | Gasto/recebimento vindo de notificação, aguardando confirmação humana; `chave_dedup` (HMAC de banco + valor + janela de 10 min + conta) única por família                                                                                                                                                                                                                |

## Testes de integração

Usam MySQL real, nunca mocks.

- **Local:** rode `bash scripts/tunel-banco.sh` (porta 3307 → MySQL da VPS) e tenha `apps/api/.env.teste` com `DATABASE_URL_TESTE=mysql://cnt_organiza_teste:<senha>@127.0.0.1:3307/cnt_organiza_teste` (senha em `_privado/contas.txt`).
- **CI:** container `mysql:8.0` temporário.
- O apoio de teste recusa qualquer banco cujo nome não termine em `_teste`.

## Migrações

```bash
npm run db:generate -w apps/api -- --name <nome>   # gera SQL a partir do schema
npm run db:migrate -w apps/api                       # aplica (usa DATABASE_URL do .env)
```

Use a skill `organiza-banco`: backup antes, migração versionada, aplicar, registrar aqui.

## Histórico

| Data       | Migração               | Descrição                                                                                                                               |
| ---------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-15 | `0000_inicial`         | Tabelas da Fase 2: usuario, familia, membro, visibilidade, aviso, sessao, ativacao_dev, auditoria                                       |
| 2026-12-15 | `0001_financas`        | Tabelas da Fase 4 (só `CREATE TABLE`/`CREATE INDEX`): categoria, conta, cartao_repasse, lancamento, conta_pagar, sugestao               |
| 2026-12-16 | `0002_auditoria_acoes` | `auditoria.acao` ganha `trocar_senha_falhou` e `sessoes_revogadas`                                                                      |
| 2026-12-16 | `0003_compromissos`    | Tabelas `compromisso` e `compromisso_valor`; `conta_pagar` ganha `compromisso_id`, `ciclo` e índice único (compromisso, ciclo, parcela) |
| 2026-12-16 | `0004_cartao_na_conta` | `conta` ganha `conta_vinculada_id` (cartão dentro da conta corrente)                                                                    |
| 2026-12-17 | `0005_fitness`         | Tabela `fitness_registro` (dados de fitness por pessoa, conteúdo cifrado)                                                               |
