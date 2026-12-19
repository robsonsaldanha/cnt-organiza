import { useCallback, useEffect, useRef, useState, type ComponentRef, type RefObject } from "react";
import {
  Keyboard,
  Platform,
  TextInput,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollView,
  type View,
} from "react-native";

export type RefView = RefObject<ComponentRef<typeof View> | null>;
export type RefRolagem = RefObject<ComponentRef<typeof ScrollView> | null>;

const FOLGA = 16;

/**
 * Mantém o conteúdo rolável acima do teclado.
 *
 * No Android com tela de ponta a ponta (padrão a partir do Android 15) a janela não encolhe
 * quando o teclado abre: o conteúdo fica atrás dele e não dá para rolar até os campos de baixo.
 * Medimos a área (`raiz`) contra o topo do teclado e devolvemos quanto ele cobre (`altura`, para
 * virar espaço no fim da rolagem). Se o sistema já tiver encolhido a janela, a sobreposição é
 * zero e nada muda. Depois rola o `scroll` até o campo focado ficar visível. Na web não faz nada
 * (o navegador cuida).
 */
export function useTeclado(
  raiz: RefView,
  scroll?: RefRolagem,
): { altura: number; aoRolar: (e: NativeSyntheticEvent<NativeScrollEvent>) => void } {
  const [altura, setAltura] = useState(0);
  const topo = useRef(0);
  const deslocamento = useRef(0);
  const vivo = useRef(true);

  useEffect(() => {
    vivo.current = true;
    if (Platform.OS === "web") return;
    const ios = Platform.OS === "ios";
    const abrir = Keyboard.addListener(ios ? "keyboardWillShow" : "keyboardDidShow", (e) => {
      topo.current = e.endCoordinates.screenY;
      const v = raiz.current;
      if (!v) return setAltura(e.endCoordinates.height);
      v.measureInWindow((_x: number, y: number, _l: number, a: number) => {
        if (vivo.current) setAltura(Math.max(0, Math.round(y + a - topo.current)));
      });
    });
    const fechar = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", () =>
      setAltura(0),
    );
    return () => {
      vivo.current = false;
      abrir.remove();
      fechar.remove();
    };
  }, [raiz]);

  // Com o espaço já aplicado, traz o campo focado para cima do teclado.
  useEffect(() => {
    if (!altura || !scroll?.current) return;
    const campo = TextInput.State.currentlyFocusedInput?.();
    if (!campo) return;
    const t = setTimeout(() => {
      campo.measureInWindow((_x: number, y: number, _l: number, a: number) => {
        const passou = y + a + FOLGA - topo.current;
        if (passou > 0)
          scroll.current?.scrollTo({ y: deslocamento.current + passou, animated: true });
      });
    }, 50);
    return () => clearTimeout(t);
  }, [altura, scroll]);

  const aoRolar = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    deslocamento.current = e.nativeEvent.contentOffset.y;
  }, []);

  return { altura, aoRolar };
}
