import { createContext, useContext, type ReactNode } from "react";
import { useColorScheme } from "react-native";
import { cores, type Paleta } from "./tokens";

export type Tema = { escuro: boolean; cor: Paleta };

const TemaContexto = createContext<Tema>({ escuro: false, cor: cores.claro });

/** Tema "auto": segue o sistema (claro/escuro), como o cnt-front-end. */
export function ProvedorTema({ children }: { children: ReactNode }) {
  const escuro = useColorScheme() === "dark";
  return (
    <TemaContexto.Provider value={{ escuro, cor: escuro ? cores.escuro : cores.claro }}>
      {children}
    </TemaContexto.Provider>
  );
}

export const useTema = () => useContext(TemaContexto);
