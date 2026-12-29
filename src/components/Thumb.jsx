import { useEffect, useRef } from "react";
import { manifest, categoriesById, idsOf, applyPairs, thumbPath, originalId, matchPairVisuals } from "../data/assets";
import { useStore } from "../store/useStore";
import { compose } from "../lib/compose";
import { loadThumbImage, recolorLayer } from "../lib/layers";
import { resolveSlot } from "../lib/slots";
import { addedPairs, matchAll } from "../lib/pairColors";
import { animConfig } from "../lib/anim";
import { frameInfo, colsOf, isSmooth } from "../lib/frames";

export default function Thumb({ asset }) {
  const ref = useRef(null);
  const selected = useStore((s) => s.selected);
  const colors = useStore((s) => s.colors);
  const unlocked = useStore((s) => s.unlocked);

  const cat = categoriesById[asset.category];
  const view = manifest.thumbView; // view usada nas miniaturas (campo "thumbView" do maker.json)
  // tamanho de UM quadro da view (ou a imagem inteira, se não tem quadros)
  const fi = frameInfo(view);
  const base = fi ? { w: fi.fw, h: fi.fh } : manifest.sizes[view];
  const smooth = isSmooth(view); // miniatura de arte suavizada: reduz com suavização
  const path = thumbPath(asset, selected);

  useEffect(() => {
    let cancelled = false;
    const getColor = (slot) => resolveSlot(slot, colors, unlocked);

    const draw = (source, sx, sy, sw, sh) => {
      const c = ref.current;
      if (!c || cancelled) return;
      // arte suavizada e grande: o canvas já fica pequeno (máx. 128px), com suavização de qualidade
      const k = smooth ? Math.min(1, 128 / Math.max(sw, sh)) : 1;
      const cw = Math.max(1, Math.round(sw * k));
      const chh = Math.max(1, Math.round(sh * k));
      c.width = cw;
      c.height = chh;
      const ctx = c.getContext("2d");
      ctx.imageSmoothingEnabled = smooth;
      if (smooth) ctx.imageSmoothingQuality = "high";
      ctx.clearRect(0, 0, cw, chh);
      ctx.drawImage(source, sx, sy, sw, sh, 0, 0, cw, chh);
    };

    (async () => {
      // 1) miniatura própria da peça (recolorida com a paleta dela)
      if (path) {
        const layer = await loadThumbImage(asset, path);
        if (cancelled) return;
        if (layer) {
          draw(recolorLayer(layer, asset.palette, getColor), 0, 0, layer.w, layer.h);
          return;
        }
      }

      // 2) sem miniatura própria: a view de miniatura com a peça equipada
      const sel = cat.multiple
        ? { ...selected, [cat.id]: [...idsOf(selected[cat.id]).filter((x) => originalId(x) !== originalId(asset.id)), asset.id] }
        : { ...selected, [cat.id]: asset.id };
      // os pares que entrariam ao escolher a peça aparecem com as cores dela
      const paired = matchPairVisuals(applyPairs(sel, asset.id), asset.id);
      const match = matchAll(asset, addedPairs(selected, paired, asset), colors, unlocked);
      const getPairedColor = (slot) => resolveSlot(slot, match.colors, match.unlocked);
      const img = await compose(view, paired, getPairedColor, () => cancelled);
      if (!img || cancelled) return;

      // view com quadros: usa só o quadro estático (padrão: o primeiro)
      const frameX = fi ? animConfig(view, colsOf(img, view)).staticFrame * fi.fw : 0;
      const crop = cat.thumb ?? { x: 0, y: 0, w: base.w, h: base.h };
      draw(img, frameX + crop.x, crop.y, crop.w, crop.h);
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [asset, path, selected, colors, unlocked, smooth]);

  return <canvas ref={ref} width={base.w} height={base.h} className={`${smooth ? "" : "pixel"} thumb-canvas`} />;
}
