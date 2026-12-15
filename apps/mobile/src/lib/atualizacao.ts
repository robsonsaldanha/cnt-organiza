/**
 * Regras das atualizações do app Android.
 *
 * Dois tipos:
 * - **Código do app** (telas, regras, leitores de banco): chega pelo expo-updates, sem APK novo.
 * - **APK novo**: só quando muda a parte nativa (novo módulo, permissão). O servidor diz o
 *   build publicado e o mínimo exigido.
 *
 * Opcional: o app pergunta; "Agora não" segue na versão atual sem erro (o servidor só entrega
 * código compatível com o APK instalado). Obrigatória: atualiza sem perguntar.
 */

export type DecisaoApk = "nenhuma" | "opcional" | "obrigatoria";

export function decidirApk(
  instalado: number | null,
  servidor: { build: number | null; minimoBuild: number | null },
): DecisaoApk {
  if (instalado === null || !Number.isFinite(instalado) || servidor.build === null)
    return "nenhuma";
  if (servidor.minimoBuild !== null && instalado < servidor.minimoBuild) return "obrigatoria";
  if (instalado < servidor.build) return "opcional";
  return "nenhuma";
}

/** Lê a marcação que o servidor põe no manifesto da atualização de código. */
export function lerMetadados(manifesto: unknown): {
  obrigatoria: boolean;
  mensagem: string | null;
} {
  const meta = (manifesto as { metadata?: { obrigatoria?: unknown; mensagem?: unknown } } | null)
    ?.metadata;
  const mensagem =
    typeof meta?.mensagem === "string" && meta.mensagem.trim() ? meta.mensagem : null;
  return { obrigatoria: meta?.obrigatoria === "sim", mensagem };
}
