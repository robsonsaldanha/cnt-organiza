# Visão do produto

Origem: [design §1–2](superpowers/specs/2026-12-15-cnt-organiza-design.md#1-intenção-e-porquê).

## O problema

A família controla as contas numa planilha (vencimentos, valores, quem paga, status). Ela desatualiza porque lançar exige sentar e digitar depois. O CNT Organiza lança **no momento em que o dinheiro se move**, a partir das notificações dos bancos no celular, confirmadas com um toque.

## Para quem

- Hoje: um casal, dois celulares Android.
- Futuro: muitas famílias, com suporte dado pelo dono do sistema (conta dev).

## Módulos

| Módulo                                                         | Estado                                    |
| -------------------------------------------------------------- | ----------------------------------------- |
| Base: login, famílias, usuários, papéis, permissões, auditoria | API no ar (Fase 2); telas nas Fases 3 e 6 |
| Finanças                                                       | planejado (Fase 4–5)                      |
| Rotinas                                                        | futuro                                    |
| Tarefas                                                        | futuro                                    |
| Dependentes: mesada, controle parental                         | futuro (modelo de dados já prevê)         |

## Não faremos (por enquanto)

- Play Store e iOS.
- Movimentar dinheiro real, bloquear cartão real, Open Finance. O app **registra e controla**.

## Falha mesmo se "funcionar"

- Lançar algo sem confirmação humana.
- Confirmar um lançamento exigir mais que abrir, revisar e um toque.
- Dado sensível legível no banco ou em log.
- Apagar dado de verdade.
- Visual de site ou de Material Design.
