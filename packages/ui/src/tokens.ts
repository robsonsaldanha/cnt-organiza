/**
 * Tokens portados do cnt-front-end (_fundacao/nucleo/tokens.css e temas/{claro,escuro}.css).
 * Nomes mantidos sem o prefixo --cnt-. Tamanhos em pontos (1rem = 16).
 */
export const cores = {
  claro: {
    fundo: "#f6f7f9",
    superficie: "#ffffff",
    superficie2: "#eef0f3",
    borda: "#dfe3e8",
    bordaForte: "#788291",
    sobreposicao: "rgba(15, 18, 22, 0.5)",
    texto: "#161a20",
    textoSuave: "#556070",
    textoDesativado: "#98a1ae",
    primaria: "#2456d6",
    primariaAtiva: "#163a99",
    primariaSuave: "#e8eefc",
    primariaContraste: "#ffffff",
    sucesso: "#17794a",
    sucessoSuave: "#e3f4ea",
    alerta: "#9a5b00",
    alertaSuave: "#fdf0d9",
    perigo: "#c0282d",
    perigoSuave: "#fde8e8",
    info: "#0b6b99",
    infoSuave: "#e2f1f9",
    separador: "rgba(60, 60, 67, 0.18)",
    barra: "rgba(249, 249, 251, 0.86)",
  },
  escuro: {
    fundo: "#0f1216",
    superficie: "#171b21",
    superficie2: "#1f242c",
    borda: "#2b323c",
    bordaForte: "#6b7686",
    sobreposicao: "rgba(0, 0, 0, 0.6)",
    texto: "#e8ebf0",
    textoSuave: "#a3adba",
    textoDesativado: "#5d6775",
    primaria: "#7aa2ff",
    primariaAtiva: "#adc5ff",
    primariaSuave: "#1a2744",
    primariaContraste: "#0b1220",
    sucesso: "#4cc38a",
    sucessoSuave: "#12301f",
    alerta: "#f0b24a",
    alertaSuave: "#3a2a0c",
    perigo: "#ff7b7b",
    perigoSuave: "#401a1c",
    info: "#5cc0ec",
    infoSuave: "#0f2c3b",
    separador: "rgba(84, 84, 88, 0.45)",
    barra: "rgba(23, 27, 33, 0.86)",
  },
} as const;

export type Paleta = { [K in keyof (typeof cores)["claro"]]: string };

/** Escala tipográfica iOS (tamanho/altura de linha/peso). */
export const tipo = {
  tituloGrande: { fontSize: 34, lineHeight: 41, fontWeight: "700" },
  titulo1: { fontSize: 28, lineHeight: 34, fontWeight: "700" },
  titulo2: { fontSize: 22, lineHeight: 28, fontWeight: "700" },
  titulo3: { fontSize: 20, lineHeight: 25, fontWeight: "600" },
  destaque: { fontSize: 17, lineHeight: 22, fontWeight: "600" },
  corpo: { fontSize: 17, lineHeight: 22, fontWeight: "400" },
  chamada: { fontSize: 16, lineHeight: 21, fontWeight: "400" },
  subtitulo: { fontSize: 15, lineHeight: 20, fontWeight: "400" },
  nota: { fontSize: 13, lineHeight: 18, fontWeight: "400" },
  legenda: { fontSize: 12, lineHeight: 16, fontWeight: "400" },
} as const;

export const espaco = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 24, 6: 32, 7: 48, 8: 64 } as const;
export const raio = { pq: 4, md: 8, gd: 12, grupo: 12, folha: 14, total: 999 } as const;
export const duracao = { rapida: 120, base: 200 } as const;
