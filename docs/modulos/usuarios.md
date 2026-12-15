# Módulo Usuários e acesso

Origem: [design §9](../superpowers/specs/2026-12-15-cnt-organiza-design.md). Estado: **planejado (Fase 2 e 6)**.

## Criação de contas

1. **Conta dev:** ativada por código de uso único gerado na VPS (ver [SEGURANCA.md](../SEGURANCA.md)). E-mail em `DEV_EMAIL` no `.env` da VPS.
2. A conta dev cria a **família** e o **admin da família** com senha temporária.
3. O admin cadastra os demais membros, cada um com senha temporária.

## Senha temporária

- Gerada pelo sistema; **um toque copia**.
- Expira em **48h**.
- **Troca obrigatória** no primeiro login (e após todo reset).

## Tela de usuários (só `admin_familia`; web e app)

- Lista os membros da família.
- Perfil: dados cadastrais. Financeiros individuais seguem a [visibilidade](../PERMISSOES.md).
- **Resetar senha** → nova senha temporária, copiável, troca obrigatória no próximo login.
- Configurar visibilidade "A vê B".

## Login

- E-mail + senha; bloqueio temporário após tentativas erradas.
- No app: biometria opcional para desbloquear.
