# Fases 3 a 7 — app utilizável em organiza.cntoficial.com.br

> Pedido do Robson (2026-12-15): "seguir todas as etapas até deixar 100% utilizável", domínio `organiza.cntoficial.com.br` (DNS no Cloudflare apontando para a VPS).

**Spec:** [design](../specs/2026-12-15-cnt-organiza-design.md) §5–§13.

## Frentes (em paralelo quando não se tocam)

| Frente | Branch | Arquivos | Entrega |
|---|---|---|---|
| A. Domínio | — (VPS) | nginx da VPS | HTTPS, `/api` → `127.0.0.1:4100`, web estática |
| B. App (Fase 3) | `feat/fase-3-app` | `apps/mobile`, `packages/ui` | Expo Router web + Android, login, troca de senha, ativação dev, abas, design iOS |
| C. API finanças (Fases 4–6) | `feat/fase-4-financas-api` | `apps/api` | contrato abaixo |
| D. Telas de finanças, usuários, painel dev | `feat/fase-3-app` | `apps/mobile` | consumindo C |
| E. Notificações + APK (Fase 5) | `feat/fase-5-notificacoes` | `apps/mobile` (módulo nativo), `packages/shared` (leitores), CI | APK pelo GitHub Actions |
| F. Importação da planilha | `feat/importacao` | `apps/api/src/cli` | script com prévia (dry-run) e gravação |

## Contrato da API de finanças (frente C)

Convenções da Fase 2 valem: `guarda(ctx)`, `acessoFamilia(ctx, req, fid, papelMinimo?)`, cifra com a chave da família, auditoria de toda escrita, exclusão lógica, erros `{erro:{codigo,mensagem}}`, transação (`emTransacao`) em escrita de vários passos.

**Valores:** inteiro em **centavos**, cifrado no banco (`valor_cifrado`), número na API (`valorCentavos`). Totais calculados na API.
**Datas:** `data` / `vencimento` em texto `AAAA-MM-DD` na API, coluna `date` no banco (não cifrada, precisa de filtro por mês).
**Listas fixas** (em `packages/shared`, exportadas): `BANCOS = nubank|itau|mercado_pago|c6|caixa|outro`, `METODOS = pix|boleto|credito|debito|dinheiro|transferencia`, `TIPOS_CONTA = corrente|poupanca|carteira|dinheiro|cartao_credito`.

### Tabelas

- `categoria`: família, `nome_cifrado`, `tipo` (despesa|receita), `icone` (nome SF-like), `cor`, `ordem`. Família nova recebe a lista padrão (Casa, Mercado, Transporte, Carro, Saúde, Educação, Lazer, Streaming e assinaturas, Contas da casa, Empréstimos, Cartão, Outros; receitas: Salário, Extra, Outros).
- `conta`: família, `dono_membro_id`, `conjunta` (bool), `tipo`, `banco`, `nome_cifrado`, `saldo_inicial_cifrado`; cartão: `limite_cifrado`, `dia_fechamento`, `dia_vencimento`.
- `cartao_repasse`: `conta_id` (cartão), `membro_id`, `limite_cifrado`.
- `lancamento`: família, `membro_id` (dono), `tipo` (despesa|receita|transferencia), `valor_cifrado`, `data`, `descricao_cifrado`, `favorecido_cifrado`, `categoria_id`, `conta_id`, `conta_destino_id` (transferência), `escopo` (familia|individual), `metodo`, `pago_por_membro_id`, `origem` (manual|notificacao|importacao|conta_pagar), `parcela_numero`, `parcela_total`, `grupo_id` (parcelas), `conta_pagar_id`.
- `conta_pagar`: família, `membro_id`, `descricao_cifrado`, `favorecido_cifrado`, `categoria_id`, `valor_cifrado` (nulo = a definir), `vencimento`, `status` (pendente|paga|descartada), `recorrencia` (nenhuma|mensal|anual), `grupo_id`, `parcela_numero`, `parcela_total`, `conta_id`, `metodo`, `pago_por_membro_id`, `escopo`, `lancamento_id`, `lembrete_dias` (padrão 2).
- `sugestao`: família, `membro_id` (quem recebeu), `banco`, `tipo`, `valor_cifrado`, `estabelecimento_cifrado`, `data_hora`, `conta_id`, `status` (pendente|confirmada|descartada), `lancamento_id`, `conta_pagar_id`, `chave_dedup` (HMAC de banco + valor + janela de 10 min + conta), única por família.

### Visibilidade

Lançamento/conta a pagar `escopo=familia`: todos os membros. `individual`: dono + quem `podeVer` o dono. Conta pessoal: dono + quem `podeVer` + membro com repasse (só o cartão). Conjunta: todos. Sugestão: quem recebeu; se a conta for conjunta ou cartão repassado, todos que usam a conta.

### Rotas (prefixo `/api/familias/:fid`)

| Rota | Faz |
|---|---|
| `GET/POST /categorias`, `PATCH/DELETE /categorias/:id` | CRUD (admin ou adulto; exclusão lógica) |
| `GET/POST /contas`, `PATCH/DELETE /contas/:id` | contas e cartões; `GET` traz `saldoCentavos` (inicial + receitas − despesas ± transferências confirmadas) e, para cartão, `usadoNoMesCentavos` e `limiteCentavos` |
| `PUT /contas/:id/repasses` | `[{membroId, limiteCentavos}]` (só dono ou admin) |
| `GET /lancamentos?mes=AAAA-MM&contaId&categoriaId&escopo` | lista visível |
| `POST /lancamentos` | cria; `parcelas>1` gera o grupo (valor por parcela, meses seguintes) |
| `PATCH/DELETE /lancamentos/:id` | edita / exclusão lógica (dono ou admin) |
| `GET /contas-pagar?mes=AAAA-MM&status`, `GET /contas-pagar/atrasadas` | lista |
| `POST /contas-pagar` | cria; `recorrencia=mensal` gera 12 meses à frente; `parcelas>1` gera N |
| `PATCH /contas-pagar/:id?aplicar=esta|futuras` | edita uma ou daqui pra frente no grupo |
| `POST /contas-pagar/:id/pagar` | `{valorCentavos, data, contaId, metodo}` → cria lançamento (`origem=conta_pagar`), marca paga, numa transação |
| `POST /contas-pagar/:id/descartar`, `DELETE /contas-pagar/:id` | |
| `GET /resumo?mes=AAAA-MM` | `{familia:{entradas,saidas,porCategoria[]}, individual:{...}, aPagar, atrasadas, faturas[], contas[{id,nome,saldo}]}` |
| `GET /sugestoes?status=pendente`, `GET /sugestoes/contagem` | "A confirmar" |
| `POST /sugestoes` | do celular: `{banco, tipo, valorCentavos, estabelecimento, dataHora, contaId?}`; dedup → 200 com a existente; devolve `contaPagarProvavel` se bater valor ±1% e vencimento ±5 dias |
| `POST /sugestoes/:id/confirmar` | corpo de lançamento (tudo editável) ou `{contaPagarId}` → paga a conta; transação |
| `POST /sugestoes/:id/descartar` | |

Rotas extras do dev (Fase 6): `GET /api/dev/familias` (lista com membros), `GET /api/dev/lixeira?entidade&familiaId` (excluídos, decifrados, paginado), `POST /api/dev/usuarios/:id/resetar-senha`, e `GET /api/eu` deve trazer `familias[{id,nome,papel,membroId}]`.

**Alerta de limite:** ao confirmar/criar despesa em cartão repassado e o usado no mês passar do limite → `aviso` para o membro e para os admins.

## Decisões técnicas desta etapa

- Web guarda o refresh no `localStorage` (CSP `script-src 'self'` reduz XSS); Android usa `expo-secure-store` (Keystore).
- APK: `expo prebuild` + Gradle no GitHub Actions (runner já tem Android SDK); keystore como segredo do GitHub, nunca no repo; APK servido na área logada.
- Visual: componentes iOS próprios em `packages/ui` sobre react-native-web.
