import { matchEntry, matchKey } from "./srcKeys.js";

/* Estruturas "vivas" do MAKER ATIVO.
   São objetos estáveis, preenchidos por activateMaker() ao entrar na rota de um maker;
   o resto do app continua importando daqui. */
export const manifest = {
  id: null,
  name: "",
  sizes: {}, // views: { [viewId]: { w, h, frame, fps, sequence, staticFrame, rows, label, ... } }
  views: [], // as mesmas views, em ordem
  thumbView: null, // view usada nas miniaturas
  categories: [],
  assets: [],
  random: {},
};
export const assetsById = {};
export const categoriesById = {};
export const slotDefaults = {}; // slot -> cor original (a primeira key encontrada)
export const slotParent = {}; // slot -> slot pai (sombras)
export const slotPreset = {}; // slot -> { group, id }
export const slotSync = {}; // slot de origem -> slots que recebem a mesma cor

// Assets enviados pelo usuário, por maker (a sessão os mantém ao trocar de maker)
const customCache = new Map(); // makerId -> Map(id -> asset)

// registra os slots (cor original, pai e preset) de uma paleta
function registerPalette(palette) {
  palette.forEach((p) => {
    if (!slotDefaults[p.slot]) slotDefaults[p.slot] = p.key.toLowerCase();
    if (p.parent) slotParent[p.slot] = p.parent;
    const pr = presetOf(p);
    if (pr && !slotPreset[p.slot]) slotPreset[p.slot] = pr;
  });
}

// registra os syncTo de uma paleta (precisa dos slots e pais já conhecidos)
function registerSync(palette) {
  palette.forEach((p) => {
    if (!p.syncTo) return;
    const targets = [];
    [].concat(p.syncTo).forEach((t) => {
      if (t.includes("*")) targets.push(...expandGlob(p.slot, t));
      else targets.push(t);
    });
    slotSync[p.slot] = [...new Set([...(slotSync[p.slot] ?? []), ...targets])];
  });
}

const escapeRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const clear = (o) => Object.keys(o).forEach((k) => delete o[k]);
const globCache = new Map();

export const idsOf = (v) => (Array.isArray(v) ? v : v ? [v] : []);

/* ---------- visuais alternativos (visuals) ---------- */

// Id da peça original ("hats_1@rasgado" -> "hats_1"); a original devolve o próprio id
export const originalId = (id) => assetsById[id]?.visualOf ?? id;

// Id equipado de uma peça, seja qual for o visual em uso (undefined se não está equipada)
export const equippedVisual = (value, id) => idsOf(value).find((x) => originalId(x) === originalId(id));

// Todos os visuais de uma peça: a original primeiro, depois os alternativos
export function visualsOf(id) {
  const original = originalId(id);
  return manifest.assets.filter((a) => a.id === original || a.visualOf === original);
}

// Troca o visual de uma peça equipada, mantendo a posição dela na pilha
export function swapVisual(selected, visualId) {
  const catId = assetsById[visualId].category;
  const current = equippedVisual(selected[catId], visualId);
  if (!current) return selected;
  const value = categoriesById[catId].multiple
    ? selected[catId].map((id) => (id === current ? visualId : id))
    : visualId;
  return { ...selected, [catId]: value };
}

// Visual que o par pede em "pairs": { id: "sleeves_6", visual: "rasgada" }
// (undefined se ele não pede nenhum)
const requestedVisual = (spec) => assetsById[`${spec?.id}@${spec?.visual}`];

// Os pares equipados acompanham o visual da peça: vale o "visual" pedido em pairs ou,
// sem ele, o visual de mesmo id (ex.: manga "rasgada" -> manga secundária "rasgada")
export function matchPairVisuals(selected, assetId) {
  const { pairs, visualId } = assetsById[assetId];
  return Object.values(pairs ?? {}).reduce((out, spec) => {
    const targetId = typeof spec === "string" ? spec : spec?.id;
    const visual = requestedVisual(spec) ?? visualsOf(targetId).find((a) => a.visualId === visualId);
    return visual ? swapVisual(out, visual.id) : out;
  }, selected);
}

// Normaliza o campo "preset" de uma entrada da paleta
export function presetOf(p) {
  const pr = p.preset;
  if (typeof pr === "string") return { group: pr, id: 1 };
  const group = pr?.group ?? pr?.name;
  if (group) return { group, id: pr.id ?? 1 };
  return p.parent ? null : { group: "generic", id: 1 };
}

// Grupo de preset de um slot (sobe pelos "parent" se o slot não tiver o próprio)
export function groupOfSlot(slot) {
  let s = slot;
  for (let i = 0; i < 10 && s; i++) {
    if (slotPreset[s]) return slotPreset[s].group;
    s = slotParent[s];
  }
  return null;
}

// Slot raiz de uma cadeia de sombras (pele_sombra_2 -> pele_sombra_1 -> pele)
export function rootOfSlot(slot) {
  let s = slot;
  for (let i = 0; i < 10 && slotParent[s]; i++) s = slotParent[s];
  return s;
}

// syncTo com "*": principal só casa com principal, sombra só com sombra; a origem é excluída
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

/* Ativa um maker (objeto montado por buildMaker): enche os índices acima. */
export function activateMaker(maker) {
  if (manifest.id === maker.id) return;

  Object.assign(manifest, {
    id: maker.id,
    name: maker.name,
    sizes: maker.sizes,
    views: maker.views,
    thumbView: maker.thumbView,
    categories: maker.categories,
    assets: maker.assets,
    random: maker.random,
  });
  [assetsById, categoriesById, slotDefaults, slotParent, slotPreset, slotSync].forEach(clear);
  globCache.clear();

  maker.categories.forEach((c) => (categoriesById[c.id] = c));
  maker.assets.forEach((a) => (assetsById[a.id] = a));

  // paletas: as das peças e as paletas modelo das categorias que aceitam envio (custom.palette)
  const palettes = [
    ...maker.assets.map((a) => a.palette),
    ...maker.categories.map((c) => c.customCfg?.palette).filter(Boolean),
  ];
  palettes.forEach(registerPalette);
  palettes.forEach(registerSync);

  // assets customizados já enviados neste maker
  customCache.get(maker.id)?.forEach(addCustomToIndexes);
}

/* ---------- assets customizados (enviados pelo usuário) ---------- */

function addCustomToIndexes(asset) {
  assetsById[asset.id] = asset;
  if (!manifest.assets.includes(asset)) manifest.assets = [...manifest.assets, asset];
  registerPalette(asset.palette);
}

// Registra um asset customizado no maker ativo (e o guarda na sessão).
export function registerCustomAsset(asset) {
  if (!customCache.has(manifest.id)) customCache.set(manifest.id, new Map());
  customCache.get(manifest.id).set(asset.id, asset);
  addCustomToIndexes(asset);
}

// Remove um asset customizado do maker ativo.
export function unregisterCustomAsset(id) {
  customCache.get(manifest.id)?.delete(id);
  const a = assetsById[id];
  if (!a) return;
  delete assetsById[id];
  manifest.assets = manifest.assets.filter((x) => x.id !== id);
  // só os slots automáticos da própria peça (prefixo do id)
  a.palette.forEach((p) => {
    if (p.slot.startsWith(`${id}_`)) {
      delete slotDefaults[p.slot];
      delete slotPreset[p.slot];
    }
  });
}

/* ---------- dependências ---------- */

// Peça compatível com a seleção atual?
export function supports(asset, selected) {
  const dep = categoriesById[asset.category].dependsOn;
  if (!dep || !asset.variants) return true;
  const chain = dependencyChain(asset, selected);
  const others = equippedIds(selected);
  return asset.variants.some((variant) => matchKey(variant, chain, others) >= 0);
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

/* ---------- arquivos de imagem ---------- */

// Ids de tudo que está equipado (já considerando o "variantAs" da view)
function equippedIds(selected, type) {
  return Object.values(selected)
    .flatMap(idsOf)
    .map((id) => assetsById[id]?.variantAs?.[type] ?? originalId(id));
}

// Cadeia de dependências de uma peça: [dependência direta, a dependência dela, ...]
// (cada id já considera o "variantAs" da view)
function dependencyChain(asset, selected, type) {
  const chain = [];
  let cat = categoriesById[asset.category];
  for (let i = 0; i < 6 && cat?.dependsOn; i++) {
    const dep = assetsById[selected[cat.dependsOn]];
    if (!dep) break;
    chain.push(dep.variantAs?.[type] ?? originalId(dep.id));
    cat = categoriesById[cat.dependsOn];
  }
  return chain;
}

// Escolhe o caminho dentro de src[type] (texto ou mapa por dependências)
function pickPath(src, chain, others, type) {
  const entry = src?.[type];
  if (!entry) return null; // "" ou ausente: camada vazia
  if (typeof entry === "string") return entry;
  return matchEntry(entry, chain, others) || null;
}

// Camadas de uma peça para uma view. "path" é relativo a public/assets/ (ou null = vazia).
export function getLayers(asset, selected, type) {
  const cat = categoriesById[asset.category];
  const chain = cat.dependsOn && asset.variants ? dependencyChain(asset, selected, type) : [];
  const others = equippedIds(selected, type);
  const hasLayers = !!asset.layers?.length;
  const defs = hasLayers ? asset.layers : [{ name: null }];

  return defs.map((l) => {
    const src = l.src ?? (hasLayers ? null : asset.src);
    return {
      name: l.name ?? null,
      zIndex: l.zIndex ?? cat.zIndex,
      path: pickPath(src, chain, others, type),
    };
  });
}

// Caminho da miniatura própria da peça (ou null para usar a view de miniatura)
export function thumbPath(asset, selected) {
  const t = asset.thumbnail;
  if (!t) return null;
  if (typeof t === "string") return t;
  const chain = asset.variants ? dependencyChain(asset, selected, manifest.thumbView) : [];
  return matchEntry(t, chain, equippedIds(selected, manifest.thumbView)) || null;
}

/* ---------- aviso de view única ---------- */

// "" (ou mapa só com "") quer dizer que a peça não desenha nada naquela view
const hasImage = (entry) =>
  typeof entry === "string" ? entry !== "" : Object.values(entry ?? {}).some(Boolean);

// Se a peça só altera UMA view, devolve essa view; senão, null
export function onlyView(asset) {
  if (manifest.views.length < 2) return null;
  const layers = asset.layers?.length ? asset.layers : [asset];
  const changed = manifest.views.filter((view) => layers.some((layer) => hasImage(layer.src?.[view.id])));
  return changed.length === 1 ? changed[0] : null;
}

/* ---------- pares (pairs) ---------- */

// Equipa as peças ligadas por "pairs" (mão única, sem cascata).
// Valor: "idDaPeça" (sempre) ou { id, ifEmpty: true } (só se a categoria alvo estiver vazia).
// Com { id, visual }, o par entra já com aquele visual alternativo.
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

    const visual = requestedVisual(spec);
    if (equippedVisual(out[catId], targetId)) {
      // já equipada: só troca o visual se o par pedir um
      if (visual) out[catId] = swapVisual(out, visual.id)[catId];
      return;
    }
    const newId = visual?.id ?? targetId;
    out[catId] = cat.multiple ? [...idsOf(out[catId]), newId] : newId;
  });
  return out;
}

// Remove os pares das peças removidas (sem cascata: só os pares declarados por elas).
// Um par só sai se nenhuma peça que CONTINUA equipada ainda o exige. Peças que estão
// saindo na mesma ação (a origem e os outros pares) não contam como "exigindo".
// Nunca esvazia categoria required nem remove par com keepOnRemove.
export function removePairs(selected, removedIds) {
  const equipped = new Set(Object.values(selected).flatMap(idsOf));

  const declared = (pieceId) =>
    Object.entries(assetsById[pieceId]?.pairs ?? {}).map(([catId, spec]) => ({
      catId,
      // o par pode estar equipado com um visual alternativo
      targetId: equippedVisual([...equipped], typeof spec === "string" ? spec : spec?.id),
      keep: typeof spec === "object" && !!spec?.keepOnRemove,
    }));

  const candidates = new Set();
  removedIds.forEach((rid) =>
    declared(rid).forEach(({ catId, targetId, keep }) => {
      const cat = categoriesById[catId];
      if (keep || !cat || !targetId || cat.required) return;
      if (assetsById[targetId]?.category !== catId) return;
      candidates.add(targetId);
    })
  );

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

/* ---------- cores ligadas (syncTo) ---------- */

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
