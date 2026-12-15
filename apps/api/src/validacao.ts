import { z } from "zod";

/** E-mail digitado: remove espaços e caixa antes de validar o formato. */
export const emailEntrada = z.string().trim().toLowerCase().max(320).pipe(z.email());
