import { lembretesFitness } from "@organiza/shared/src/fitness/relatorios";
import type { Perfil } from "./fitness";
import { agendarLembretes } from "./lembretes";

/**
 * Reagenda os lembretes do Fitness neste aparelho para os próximos 14 dias. Chamado ao abrir o
 * Fitness e ao salvar a configuração (o texto dos lembretes não traz dado de saúde).
 */
export function reagendarFitness(perfil: Perfil | null): Promise<number> {
  return agendarLembretes("fitness", lembretesFitness(perfil?.lembretes ?? null, new Date(), 14));
}
