import { useEffect } from "react";
import { manifest } from "../data/assets";
import { useStore } from "../store/useStore";
import { frameInfo } from "./frames";
import { saveRecent } from "./recents";

// miniatura: o primeiro quadro (ou a imagem inteira) da view de miniatura
function makeThumb(sheet) {
  const frame = frameInfo(manifest.thumbView);
  const canvas = document.createElement("canvas");
  canvas.width = frame?.fw ?? sheet.width;
  canvas.height = frame?.fh ?? sheet.height;
  canvas.getContext("2d").drawImage(sheet, 0, 0);
  return canvas.toDataURL();
}

// Guarda o personagem em "Recentes" a cada alteração
export function useRecents(sheets) {
  const selected = useStore((s) => s.selected);
  const colors = useStore((s) => s.colors);
  const unlocked = useStore((s) => s.unlocked);

  useEffect(() => {
    const { past, recentId } = useStore.getState();
    // o personagem inicial, sem nenhuma alteração, não entra na lista
    if (!past.length) return;

    const sheet = sheets[manifest.thumbView];
    saveRecent(manifest.id, {
      id: recentId,
      data: { selected, colors, unlocked },
      thumb: sheet && makeThumb(sheet),
    });
  }, [sheets, selected, colors, unlocked]);
}
