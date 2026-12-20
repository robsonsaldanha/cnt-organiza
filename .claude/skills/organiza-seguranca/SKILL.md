---
name: organiza-seguranca
description: Use antes de entregar qualquer mudança do CNT Organiza que toque login, senhas, sessões, criptografia, permissões, visibilidade, banco, notificações bancárias, .env ou deploy — ou quando o Robson pedir "revisa a segurança". Checklist de segurança e LGPD.
---

# organiza-seguranca

Referência: `docs/SEGURANCA.md` e `docs/PERMISSOES.md`.

## Checklist (todo item com evidência, não suposição)

1. **Segredos no diff:** `git diff main...HEAD | grep -inE "senha|password|secret|chave|key|token|BEGIN .*PRIVATE|@gmail|[0-9]{1,3}(\.[0-9]{1,3}){3}"` — cada ocorrência justificada. Nada de `.env`, keystore, e-mail real, IP ou dado financeiro (repo público).
2. **Cifra:** todo campo sensível novo está em coluna `_cifrado` e passa pelo serviço de cifra com a chave da família. Nenhum valor/descrição/dado pessoal em texto claro.
3. **Permissão:** toda rota nova checa sessão + papel + família + visibilidade "A vê B". Existe teste que prova o **acesso negado** (outra família, adulto sem permissão).
4. **Auditoria:** toda escrita nova grava auditoria (antes/depois cifrados). Acesso da conta dev a dados de família é auditado.
5. **Exclusão lógica:** nenhum `DELETE` de domínio; consultas filtram `excluido_em IS NULL`.
6. **Lançamento manual:** nada vira lançamento sem alguém digitar e salvar (o app não lê notificações).
7. **Logs:** nenhum log imprime corpo de requisição, valor, descrição, e-mail ou token.
8. **Entrada:** toda entrada validada com Zod na API.
9. **Senhas:** argon2id; temporária expira em 48h e força troca.
10. **Notificações:** texto bruto não sai do aparelho.

Achou problema → corrija com teste que falha antes. Não dá para corrigir agora → `organiza-pendencia-nova` com prioridade alta e **não entregue** se for vazamento de dado ou acesso indevido.
