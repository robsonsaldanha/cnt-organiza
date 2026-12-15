# Módulo Notificações bancárias

Origem: [design §8](../superpowers/specs/2026-12-15-cnt-organiza-design.md). Estado: **planejado (Fase 5)**.

## Como funciona

1. Módulo nativo Android (NotificationListenerService). O usuário concede "Acesso a notificações" uma vez.
2. Escuta **só os apps de banco escolhidos** pelo usuário.
3. **Interpretação no aparelho** pelo leitor do banco: extrai valor, tipo (compra, recebimento, pagamento), estabelecimento, banco, data. O texto bruto **nunca sai do celular**.
4. O resultado vai ao servidor (cifrado) como **sugestão**.

## Bancos

Iniciais: **Nubank, Itaú, Mercado Pago, C6, Caixa**. Novos bancos virão.

- Leitores em `packages/shared`, em JS → atualizáveis por OTA sem novo APK.
- **Fallback genérico:** detecta "R$ x" e cria sugestão com campos em branco.
- **Tela de diagnóstico** (no aparelho, só do próprio usuário): lista notificações de banco não reconhecidas, para copiar uma amostra e escrever o leitor. Nada é enviado automaticamente.
- Leitores têm testes unitários com amostras reais anonimizadas.

## Sugestões

- Vivem **no servidor** (tabela própria, cifrada).
- **Deduplicação no servidor:** banco + valor + horário (janela de minutos) + conta/cartão. Dois celulares recebendo a mesma notificação geram uma sugestão só.
- **Quem confirma:** quem recebeu; em conta conjunta ou cartão repassado, todos os membros que usam aquela conta/cartão. O primeiro que confirmar resolve para todos.

## Confirmação (nada é lançado sozinho)

1. Notificação do banco chega → o app gera a sua: "Nova compra · R$ 47,90 · iFood".
2. Toque → folha iOS pré-preenchida, tudo editável (valor, data, descrição, categoria, favorecido, conta/cartão, família/individual).
3. **Salvar** confirma (um toque). **Descartar** descarta.
4. Ignoradas ficam em **"A confirmar"**, com contador na tab bar.

## Play Store (futuro)

O Google exige justificativa para apps que leem notificações. Tratar quando formos publicar.
