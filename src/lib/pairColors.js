import { assetsById, slotSync, slotParent, idsOf, equippedVisual } from "../data/assets";
import { resolveSlot } from "./slots";

// Como as cores da peça de origem correspondem às do par: Map(slotDoPar -> slotDaOrigem).
//  1) syncTo declarado na origem (inclui padrões com "*", já expandidos);
//  2) mesmo preset DECLARADO (grupo + id), desde que seja 1 para 1 nas duas peças.
// Slots com o mesmo nome nas duas peças já compartilham a cor: não entram.
export function pairColorMap(source, target) {
  const tSlots = new Set(target.palette.map((p) => p.slot));
  const map = new Map();

  source.palette.forEach((p) =>
    (slotSync[p.slot] ?? []).forEach((t) => {
      if (tSlots.has(t) && t !== p.slot && !map.has(t)) map.set(t, p.slot);
    })
  );

  const declared = (p) => {
    const pr = p.preset;
    if (!pr) return null;
    const group = typeof pr === "string" ? pr : pr.group ?? pr.name;
    return group ? `${group}#${typeof pr === "object" ? pr.id ?? 1 : 1}` : null;
  };
  const bucket = (palette, skip) => {
    const by = new Map();
    palette.forEach((p) => {
      const k = declared(p);
      if (!k || skip(p.slot)) return;
      if (!by.has(k)) by.set(k, []);
      by.get(k).push(p.slot);
    });
    return by;
  };
  const sourceSlots = new Set(source.palette.map((p) => p.slot));
  const src = bucket(source.palette, () => false);
  const tgt = bucket(target.palette, (s) => map.has(s) || sourceSlots.has(s));
  src.forEach((xs, k) => {
    const ys = tgt.get(k);
    if (xs.length === 1 && ys?.length === 1 && ys[0] !== xs[0]) map.set(ys[0], xs[0]);
  });
  return map;
}

// Iguala as cores do par às da peça de origem (as cores ATUAIS da origem, não as iniciais).
// Só mexe no que está diferente. Devolve { colors, unlock } com o que mudou
// (sombras do par que precisam de cor própria ficam destravadas).
export function matchPairColors(source, target, prevColors, prevUnlocked) {
  const map = pairColorMap(source, target);
  if (!map.size) return { colors: {}, unlock: [] };

  const colors = { ...prevColors };
  const unlocked = { ...prevUnlocked };
  const changed = {};
  const unlock = [];
  const entries = [...map.entries()]; // [slotDoPar, slotDaOrigem]

  // principais primeiro; depois as sombras (que dependem do principal já igualado)
  [...entries.filter(([ys]) => !slotParent[ys]), ...entries.filter(([ys]) => slotParent[ys])].forEach(
    ([ys, xs]) => {
      const want = resolveSlot(xs, prevColors, prevUnlocked);
      const have = resolveSlot(ys, colors, unlocked);
      if (want === have) return;
      colors[ys] = want;
      changed[ys] = want;
      if (slotParent[ys]) {
        unlocked[ys] = true;
        unlock.push(ys);
      }
    }
  );
  return { colors: changed, unlock };
}

// Pares de "asset" que ficaram equipados em "after" e não estavam em "before"
// (ignora os com matchColors: false). Passe before = {} para pegar todos os equipados.
export function addedPairs(before, after, asset) {
  const out = [];
  Object.entries(asset?.pairs ?? {}).forEach(([catId, spec]) => {
    if (typeof spec === "object" && spec?.matchColors === false) return;
    const targetId = typeof spec === "string" ? spec : spec?.id;
    const equippedId = equippedVisual(after[catId], targetId); // o par, no visual em uso
    if (equippedId && !idsOf(before[catId]).includes(equippedId)) out.push(assetsById[equippedId]);
  });
  return out;
}

// Aplica matchPairColors a vários pares em sequência. Devolve { colors, unlocked } completos.
export function matchAll(source, targets, colors, unlocked) {
  let c = colors;
  let u = unlocked;
  targets.forEach((t) => {
    const r = matchPairColors(source, t, c, u);
    if (!Object.keys(r.colors).length) return;
    c = { ...c, ...r.colors };
    u = { ...u, ...Object.fromEntries(r.unlock.map((k) => [k, true])) };
  });
  return { colors: c, unlocked: u };
}
