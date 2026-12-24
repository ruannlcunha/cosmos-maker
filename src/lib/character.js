import { manifest } from "../data/assets";
import { useStore } from "../store/useStore";
import { exportCustomForSave } from "./customAssets";

// Dados do personagem para salvar (arquivo .json e zip). Os assets customizados
// em uso vão embutidos, para o arquivo funcionar em outro computador.
export function characterData() {
  const { selected, colors, unlocked } = useStore.getState();
  const custom = exportCustomForSave(selected);
  return {
    version: 1,
    maker: manifest.id,
    selected,
    colors,
    unlocked,
    ...(custom.length ? { custom } : {}),
  };
}
