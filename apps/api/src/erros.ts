/** Erro de negócio com status HTTP e código estável, serializado como { erro: { codigo, mensagem } }. */
export class ErroApi extends Error {
  constructor(
    public readonly status: number,
    public readonly codigo: string,
    mensagem: string,
  ) {
    super(mensagem);
  }
}

export const erros = {
  naoAutenticado: () => new ErroApi(401, "nao_autenticado", "Sessão inválida ou expirada."),
  trocaSenha: () => new ErroApi(403, "troca_senha_obrigatoria", "Troque sua senha para continuar."),
  proibido: () => new ErroApi(403, "proibido", "Você não tem permissão para isso."),
  naoEncontrado: () => new ErroApi(404, "nao_encontrado", "Não encontrado."),
  dadosInvalidos: (m = "Dados inválidos.") => new ErroApi(400, "dados_invalidos", m),
  conflito: (m: string) => new ErroApi(409, "conflito", m),
};
