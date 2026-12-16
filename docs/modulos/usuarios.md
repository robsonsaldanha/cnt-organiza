# Módulo Usuários e acesso

Origem: [design §9](../superpowers/specs/2026-12-15-cnt-organiza-design.md). Estado: **API no ar (Fase 2)**; telas na Fase 3 (login) e 6 (usuários).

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

- E-mail + senha; **5 erros seguidos = bloqueio de 15 minutos**. O contador é atômico (tentativas em paralelo também contam).
- Quem erra a senha recebe sempre "E-mail ou senha incorretos", exista o e-mail ou não, bloqueado ou não. "Conta bloqueada" (423) só aparece para quem acertou a senha durante o bloqueio.
- Senha nova: mínimo 10 caracteres e **diferente da atual** (inclusive da temporária).
- Sessão: token de acesso de 15 min + refresh de 30 dias, trocado a cada uso. Usar um refresh **já usado** = roubo: derruba todas as sessões. Refresh só revogado (saiu, trocou senha) é apenas recusado.
- Trocar senha ou ter a senha resetada derruba as outras sessões.
- Errar a senha atual na troca conta para o bloqueio do login (5 erros → 15 min); ao bloquear, todas as sessões caem.
- Senha temporária expirada não renova sessão.
- No app: biometria opcional para desbloquear (Fase 3).

## API (Fase 2)

| Rota | Quem | Faz |
|---|---|---|
| `POST /api/auth/login` | todos | Entra; devolve `acesso`, `refresh`, `trocarSenha` |
| `POST /api/auth/renovar` | todos | Troca o refresh por um novo |
| `POST /api/auth/sair` | todos | Revoga o refresh |
| `POST /api/auth/trocar-senha` | logado | Troca a senha (única rota liberada com senha temporária) |
| `GET /api/eu` | logado | Nome, e-mail, famílias e papéis |
| `GET /api/avisos`, `POST /api/avisos/:id/lido` | logado | Avisos (ex.: "fulano agora vê seus gastos") |
| `GET/POST /api/familias/:fid/membros` | admin da família | Lista / cadastra (devolve a senha temporária uma vez) |
| `POST /api/familias/:fid/membros/:mid/resetar-senha` | admin da família | Nova senha temporária. Quem também é de outra família, ou é suporte → 409 (só o suporte reseta) |
| `DELETE /api/familias/:fid/membros/:mid` | admin da família | Exclusão lógica |
| `GET/PUT /api/familias/:fid/visibilidade` | admin da família | Pares "A vê B" |

Rotas de login, renovação, saída, ativação, troca e reset de senha: limite de 10 tentativas por minuto por IP.
