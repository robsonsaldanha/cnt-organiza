---
titulo: Melhorias menores de segurança apontadas na revisão da Fase 2
status: em-andamento
prioridade: media
criada: 2026-12-15
modulo: usuarios
branch: fix/melhorias-seguranca
fechada_em:
---

## Contexto

A revisão independente de segurança da branch `feat/fase-2-api` não achou nada crítico. Os 9 itens importantes foram corrigidos com testes (`apps/api/test/revisao-seguranca.test.ts`). Ficaram estes itens menores, sem risco imediato com uma família só.

## O que precisa ser feito

1. **Criptografia com AAD:** amarrar tabela, coluna e id no AES-GCM (hoje alguém com escrita no banco poderia trocar valores cifrados entre linhas ou famílias). Exige migração dos dados cifrados. Fazer antes de abrir para outras famílias.
2. **Subchaves separadas:** derivar da chave-mestra uma subchave só para embrulhar chaves de família (hoje a mestra embrulha direto e também gera a chave do sistema). Separar o HMAC de e-mail do HMAC de IP. — *HMAC separado: feito em `fix/melhorias-seguranca`; falta a subchave de embrulho (vai junto com o item 1).*
3. ~~`/api/auth/trocar-senha`: erros de senha atual não contam para o bloqueio (quem roubou um token de acesso pode tentar 10/min).~~ (feito em `fix/melhorias-seguranca`)
4. ~~Auditar a revogação geral de sessões por reuso de refresh (roubo).~~ (feito em `fix/melhorias-seguranca`)
5. ~~Religar um par de visibilidade grava duas linhas de auditoria (`reativar` + `visibilidade`); deixar uma.~~ (feito em `fix/melhorias-seguranca`)
6. ~~`POST /api/avisos/:id/lido` ignora `excluido_em`.~~ (feito em `fix/melhorias-seguranca`)
7. ~~`POST /api/auth/sair` sem limite de tentativas.~~ (feito em `fix/melhorias-seguranca`)
8. ~~Reset de senha pelo admin vale para o usuário inteiro: quando existir usuário em mais de uma família, o admin de A não pode resetar quem também é de B.~~ (feito em `fix/melhorias-seguranca`)
9. Decidir (produto): um admin pode resetar a senha ou excluir outro admin da mesma família?

## Como saber que terminou

Cada item com teste que falhava antes; `npm test` verde; docs de segurança atualizados.
