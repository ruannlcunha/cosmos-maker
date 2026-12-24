import { useEffect, useState } from "react";
import { manifest } from "../data/assets";
import { useStore } from "../store/useStore";
import { compose } from "./compose";
import { resolveSlot } from "./slots";

// Monta as sheets de TODAS as views do maker ativo: { [viewId]: canvas }.
// Cada view atualiza assim que fica pronta.
export function useComposites() {
  const selected = useStore((s) => s.selected);
  const colors = useStore((s) => s.colors);
  const unlocked = useStore((s) => s.unlocked);
  const [sheets, setSheets] = useState({});

  useEffect(() => {
    let cancelled = false;
    const getColor = (slot) => resolveSlot(slot, colors, unlocked);
    Object.keys(manifest.sizes).forEach((id) => {
      compose(id, selected, getColor, () => cancelled).then((c) => {
        if (c && !cancelled) setSheets((prev) => ({ ...prev, [id]: c }));
      });
    });
    return () => {
      cancelled = true;
    };
  }, [selected, colors, unlocked]);

  return sheets;
}
