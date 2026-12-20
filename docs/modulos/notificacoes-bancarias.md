# Notificações bancárias (removido)

> **Removido em 2026-12-19** por decisão do Robson ([ADR 0006](../decisoes/0006-sem-leitura-de-notificacoes.md)): todo lançamento é manual. O texto abaixo é o histórico de como funcionava; o código saiu do app, da API e de `packages/shared`. A tabela `sugestao` fica no banco com os dados antigos.


Origem: [design §8](../superpowers/specs/2026-12-15-cnt-organiza-design.md). Estado: **removido** (era só no app Android).

## Como funciona

1. Módulo nativo Android (NotificationListenerService). O usuário concede "Acesso a notificações" uma vez.
2. Escuta **só os apps de banco escolhidos** pelo usuário.
3. **Interpretação no aparelho** pelo leitor do banco: extrai valor, tipo (compra, recebimento, pagamento), estabelecimento, banco, data. O texto bruto **nunca sai do celular**.
4. O resultado vai ao servidor (cifrado) como **sugestão**.

## Implementação

| Parte | Onde |
|---|---|
| Ouvinte nativo (Kotlin) | `apps/mobile/modules/leitor-notificacoes` — `OuvinteNotificacoes` filtra pelos pacotes escolhidos e por texto com "R$", guarda numa fila local (máx. 200, sem repetição) e mostra a notificação do próprio app ("Toque para confirmar", abre `cntorganiza://confirmar`) |
| Leitores | `packages/shared/src/leitores.ts` — `lerNotificacao({pacote, titulo, texto})` |
| Envio | `apps/mobile/src/lib/notificacoes.ts` — lê a fila (sem apagar), interpreta e manda `POST /sugestoes`; cada item só sai da fila depois de enviado (ou se não for de banco). Ao sair da conta, a fila é apagada. (só os campos extraídos). Ao abrir o app, ao voltar para ele e a cada notificação nova |
| Tela | Ajustes › Notificações dos bancos: permissão, bancos ligados, diagnóstico das não reconhecidas (só na memória do aparelho) |

## Bancos

Iniciais: **Nubank, Itaú, Mercado Pago, C6, Caixa**. Novos bancos virão.

- Leitores em `packages/shared`, em JS → atualizáveis por OTA sem novo APK.
- **Fallback genérico:** detecta "R$ x" e cria sugestão com campos em branco.
- **Tela de diagnóstico** (no aparelho, só do próprio usuário): lista notificações de banco não reconhecidas, para copiar uma amostra e escrever o leitor. Nada é enviado automaticamente.
- Leitores têm testes unitários com amostras reais anonimizadas.

## Sugestões

- Vivem **no servidor** (tabela própria, cifrada).
- **Deduplicação no servidor:** banco + valor + janela de 10 minutos + conta/cartão; sem conta informada, a chave inclui a pessoa. Assim a mesma notificação repetida no mesmo celular vira uma sugestão só, e compras iguais de duas pessoas não se fundem.
- **Quem confirma:** quem recebeu; em conta conjunta ou cartão repassado, todos os membros que usam aquela conta/cartão. O primeiro que confirmar resolve para todos.

## Confirmação (nada é lançado sozinho)

1. Notificação do banco chega → o app gera a sua: "Nova compra · R$ 47,90 · iFood".
2. Toque → folha iOS pré-preenchida, tudo editável (valor, data, descrição, categoria, favorecido, conta/cartão, família/individual).
3. **Salvar** confirma (um toque). **Descartar** descarta.
4. Ignoradas ficam em **"A confirmar"**, com contador na tab bar.

## Play Store (futuro)

O Google exige justificativa para apps que leem notificações. Tratar quando formos publicar.
