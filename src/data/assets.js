import manifest from "./manifest.js";
import { matchEntry } from "./srcKeys.js";

export { manifest };

export const assetsById = Object.fromEntries(manifest.assets.map((a) => [a.id, a]));
export const categoriesById = Object.fromEntries(manifest.categories.map((c) => [c.id, c]));

export const slotDefaults = {};
export const slotParent = {};
export const slotPreset = {}; // slot -> { group, id }
export const slotSync = {}; // slot de origem -> [slots que recebem a mesma cor]

manifest.assets.forEach((a) =>
  a.palette.forEach((p) => {
    if (!slotDefaults[p.slot]) slotDefaults[p.slot] = p.key.toLowerCase();
    if (p.parent) slotParent[p.slot] = p.parent;
    const pr = presetOf(p);
    if (pr && !slotPreset[p.slot]) slotPreset[p.slot] = pr;
  })
);

// syncTo: nomes exatos ou padrões com "*" (ex.: "shirt_*").
// Padrão: principal só casa com principal, sombra só com sombra; a origem é excluída.
const escapeRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const globCache = new Map();

function expandGlob(slot, pattern) {
  const key = `${slot}|${pattern}`;
  if (globCache.has(key)) return globCache.get(key);
  const re = new RegExp("^" + pattern.split("*").map(escapeRe).join(".*") + "$");
  const sourceIsShadow = !!slotParent[slot];
  const hits = Object.keys(slotDefaults).filter(
    (name) => name !== slot && re.test(name) && !!slotParent[name] === sourceIsShadow
  );
  globCache.set(key, hits);
  return hits;
}

manifest.assets.forEach((a) =>
  a.palette.forEach((p) => {
    if (!p.syncTo) return;
    const targets = [];
    [].concat(p.syncTo).forEach((t) => {
      if (t.includes("*")) targets.push(...expandGlob(p.slot, t));
      else targets.push(t);
    });
    slotSync[p.slot] = [...new Set([...(slotSync[p.slot] ?? []), ...targets])];
  })
);

export const idsOf = (v) => (Array.isArray(v) ? v : v ? [v] : []);

// Peça compatível com a seleção atual?
export function supports(asset, selected) {
  const dep = categoriesById[asset.category].dependsOn;
  if (!dep || !asset.variants) return true;
  return asset.variants.includes(selected[dep]);
}

// Qual variação usar (ex.: "body_02"), ou null se a peça é universal
export function variantFor(asset, selected) {
  const dep = categoriesById[asset.category].dependsOn;
  return dep && asset.variants ? selected[dep] ?? null : null;
}

// ---------- resolução de arquivos ----------


// Convenção antiga, usada só quando a peça não declara src para o tipo
const spriteId = (asset, type) => asset.sprites?.[type] ?? asset.id;

function legacyPath(asset, layerName, depAsset, type) {
  const base = spriteId(asset, type);
  const suffix = depAsset ? `__${spriteId(depAsset, type)}` : "";
  const file = layerName ? `${base}_${layerName}${suffix}` : `${base}${suffix}`;
  return `${type}/${asset.folder ?? asset.category}/${file}.png`;
}

// Escolhe o caminho dentro de src[type] (texto ou mapa por dependências)
function pickPath(src, chain, type) {
  const entry = src?.[type];
  if (!entry) return null; // "" ou ausente
  if (typeof entry === "string") return entry;
  return matchEntry(entry, chain) ?? null;
}

// Cadeia de dependências de uma peça: [dependência direta, a dependência dela, ...]
// (cada id já considera o "variantAs" do tipo)
function dependencyChain(asset, selected, type) {
  const chain = [];
  let cat = categoriesById[asset.category];
  for (let i = 0; i < 6 && cat?.dependsOn; i++) {
    const dep = assetsById[selected[cat.dependsOn]];
    if (!dep) break;
    chain.push(dep.variantAs?.[type] ?? dep.id);
    cat = categoriesById[cat.dependsOn];
  }
  return chain;
}

export function getLayers(asset, selected, type) {
  const cat = categoriesById[asset.category];
  const useDeps = !!(cat.dependsOn && asset.variants);
  const depAsset = useDeps ? assetsById[selected[cat.dependsOn]] : null;
  const chain = useDeps ? dependencyChain(asset, selected, type) : [];
  const variant = depAsset?.id ?? null;
  const hasLayers = !!asset.layers?.length;
  const defs = hasLayers ? asset.layers : [{ name: null }];

  return defs.map((l) => {
    const src = l.src ?? (hasLayers ? null : asset.src);
    const declared = !!src && Object.prototype.hasOwnProperty.call(src, type);
    const path = declared
      ? pickPath(src, chain, type)
      : legacyPath(asset, l.name, depAsset, type);
    return { name: l.name, zIndex: l.zIndex ?? cat.zIndex, path, variant };
  });
}

// Remove da seleção o que não combina mais (ex.: ao trocar o corpo)
export function prune(selected) {
  const out = { ...selected };
  manifest.categories.forEach((cat) => {
    if (!cat.dependsOn) return;
    const v = out[cat.id];
    if (Array.isArray(v)) out[cat.id] = v.filter((id) => supports(assetsById[id], out));
    else if (v && !supports(assetsById[v], out)) out[cat.id] = null;
  });
  return out;
}

// Normaliza o campo "preset" de uma entrada da paleta
export function presetOf(p) {
  const pr = p.preset;
  if (typeof pr === "string") return { group: pr, id: 1 };
  const group = pr?.group ?? pr?.name;
  if (group) return { group, id: pr.id ?? 1 };
  return p.parent ? null : { group: "generic", id: 1 };
}

manifest.assets.forEach((a) =>
  a.palette.forEach((p) => {
    if (!slotDefaults[p.slot]) slotDefaults[p.slot] = p.key.toLowerCase();
    if (p.parent) slotParent[p.slot] = p.parent;
    const pr = presetOf(p);
    if (pr && !slotPreset[p.slot]) slotPreset[p.slot] = pr;
  })
);

// Grupo de preset de um slot (sobe pelos "parent" se o slot não tiver o próprio)
export function groupOfSlot(slot) {
  let s = slot;
  for (let i = 0; i < 10 && s; i++) {
    if (slotPreset[s]) return slotPreset[s].group;
    s = slotParent[s];
  }
  return null;
}

// Equipa as peças ligadas por "pairs" (mão única, sem cascata).
// Valor: "idDaPeça" (sempre) ou { id, ifEmpty: true } (só se a categoria alvo estiver vazia).
// "emptyView" é a seleção usada só para checar o "vazio" do ifEmpty (ex.: uma cópia já
// podada); as alterações são aplicadas em "selected".
export function applyPairs(selected, assetId, emptyView = selected) {
  const asset = assetsById[assetId];
  if (!asset?.pairs) return selected;
  const out = { ...selected };

  Object.entries(asset.pairs).forEach(([catId, spec]) => {
    const targetId = typeof spec === "string" ? spec : spec?.id;
    const ifEmpty = typeof spec === "object" && !!spec?.ifEmpty;
    const cat = categoriesById[catId];
    const target = assetsById[targetId];
    if (!cat || !target || target.category !== catId) return;

    if (ifEmpty && idsOf(emptyView[catId]).length > 0) return;

    const list = idsOf(out[catId]);
    if (cat.multiple) {
      if (!list.includes(targetId)) out[catId] = [...list, targetId];
    } else {
      out[catId] = targetId;
    }
  });
  return out;
}

// Remove os pares das peças removidas (sem cascata: só os pares declarados por elas).
// Um par só sai se nenhuma peça que CONTINUA equipada ainda o exige. Peças que estão
// saindo na mesma ação (a origem e os outros pares) não contam como "exigindo".
// Nunca esvazia categoria required nem remove par com keepOnRemove.
export function removePairs(selected, removedIds) {
  const equipped = new Set(Object.values(selected).flatMap(idsOf));

  // pares declarados de uma peça: [{ catId, targetId, keep }]
  const declared = (pieceId) =>
    Object.entries(assetsById[pieceId]?.pairs ?? {}).map(([catId, spec]) => ({
      catId,
      targetId: typeof spec === "string" ? spec : spec?.id,
      keep: typeof spec === "object" && !!spec?.keepOnRemove,
    }));

  // candidatos: pares declarados das peças removidas que estão equipados
  const candidates = new Set();
  removedIds.forEach((rid) =>
    declared(rid).forEach(({ catId, targetId, keep }) => {
      const cat = categoriesById[catId];
      if (keep || !cat || !targetId || cat.required) return;
      if (assetsById[targetId]?.category !== catId) return;
      if (equipped.has(targetId)) candidates.add(targetId);
    })
  );

  // um candidato só sai se nenhuma peça que continua equipada o exige
  // (repete até estabilizar: manter um candidato pode manter outros)
  const wants = (pieceId, targetId) => declared(pieceId).some((d) => d.targetId === targetId);
  let changed = true;
  while (changed) {
    changed = false;
    const remaining = [...equipped].filter((id) => !candidates.has(id));
    [...candidates].forEach((c) => {
      if (remaining.some((id) => wants(id, c))) {
        candidates.delete(c);
        changed = true;
      }
    });
  }

  const out = { ...selected };
  candidates.forEach((id) => {
    const catId = assetsById[id].category;
    if (categoriesById[catId].multiple) out[catId] = idsOf(out[catId]).filter((x) => x !== id);
    else if (out[catId] === id) out[catId] = null;
  });
  return out;
}

// Dado { slot: hex }, acrescenta as cores dos slots ligados por "syncTo".
// Sem cascata, e uma cor definida explicitamente nunca é sobrescrita pela ligação.
export function expandSync(map) {
  const colors = { ...map };
  const unlock = []; // sombras alvo precisam ficar manuais para usar a cor copiada
  Object.entries(map).forEach(([slot, hex]) => {
    (slotSync[slot] ?? []).forEach((t) => {
      if (t in map) return;
      colors[t] = hex;
      if (slotParent[t]) unlock.push(t);
    });
  });
  return { colors, unlock };
}

// Slot raiz de uma cadeia de sombras (pele_sombra_2 -> pele_sombra_1 -> pele)
export function rootOfSlot(slot) {
  let s = slot;
  for (let i = 0; i < 10 && slotParent[s]; i++) s = slotParent[s];
  return s;
}

// Caminho da miniatura própria da peça (ou null para usar o portrait)
export function thumbPath(asset, selected) {
  const t = asset.thumbnail;
  if (!t) return null;
  if (typeof t === "string") return t;
  const chain = asset.variants ? dependencyChain(asset, selected, "portrait") : [];
  return matchEntry(t, chain) || null;
}