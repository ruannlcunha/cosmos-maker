import { manifest } from "../data/assets";
import { hexToRgb } from "./color";
import { frameInfo } from "./frames";
import { makeBlender, recolorPixels } from "./blend";

const BASE = `${import.meta.env.BASE_URL}assets/`;
const cache = new Map();

// imagens de assets customizados vêm como data URL (já embutidas); as demais ficam em public/assets
const isInline = (path) => /^(data|blob):/.test(path);
const urlOf = (path) => (isInline(path) ? path : BASE + path);
const labelOf = (path) => (isInline(path) ? "(imagem customizada)" : BASE + path); // não loga um data URL gigante

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

// Lê os pixels e mapeia cada um para a paleta (255 = fora da paleta).
// Views com antialiasing guardam também a 2ª cor (indexB) e a mistura (tq).
function readLayer(img, w, h, asset, type, cols = 1) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0);
  const base = ctx.getImageData(0, 0, w, h);

  const keys = asset.palette.map((p) => hexToRgb(p.keys?.[type] ?? p.key));
  const aa = manifest.sizes[type]?.aa;
  const index = new Uint8Array(w * h).fill(255);
  const d = base.data;

  if (aa) {
    // arte suavizada: cada pixel vira uma mistura de duas cores da paleta
    const indexB = new Uint8Array(w * h);
    const tq = new Uint8Array(w * h);
    const blend = makeBlender(keys, aa.tolerance);
    for (let i = 0; i < w * h; i++) {
      const o = i * 4;
      if (d[o + 3] === 0) continue;
      const hit = blend(d[o], d[o + 1], d[o + 2]);
      if (hit) {
        index[i] = hit[0];
        indexB[i] = hit[1];
        tq[i] = hit[2];
      }
    }
    return { w, h, base, index, indexB, tq, cols };
  }

  // pixel art: só a cor exata da paleta
  const keyMap = new Map();
  keys.forEach(([r, g, b], i) => keyMap.set((r << 16) | (g << 8) | b, i));
  for (let i = 0; i < w * h; i++) {
    const o = i * 4;
    if (d[o + 3] === 0) continue;
    const v = keyMap.get((d[o] << 16) | (d[o + 1] << 8) | d[o + 2]);
    if (v !== undefined) index[i] = v;
  }
  return { w, h, base, index, indexB: null, tq: null, cols };
}

// Camada de uma peça. Sem caminho ("") ou arquivo inexistente: null (camada vazia).
// O cache inclui o id do maker: peças de makers diferentes podem ter o mesmo id.
export function loadLayer(asset, layer, type) {
  // assets customizados: o id é único e a imagem não muda; usá-lo evita uma chave gigante (data URL)
  const k = `${manifest.id}|${asset.id}|${layer.name}|${asset.custom ? "custom" : layer.path}|${type}`;
  if (cache.has(k)) return cache.get(k);

  const promise = (async () => {
    if (!layer.path) return null;
    const url = urlOf(layer.path);
    const shown = labelOf(layer.path);
    let img;
    try {
      img = await loadImage(url);
    } catch {
      console.warn(`[assets] arquivo não encontrado (camada vazia): ${shown}`);
      return null;
    }

    const { w, h } = manifest.sizes[type];
    const fi = frameInfo(type);
    let cols = 1;
    let lw = w;

    if (fi) {
      // views com quadros: a quantidade de colunas vem da largura do PNG
      cols = Math.max(1, Math.floor(img.naturalWidth / fi.fw));
      lw = cols * fi.fw;
      if (img.naturalWidth % fi.fw)
        console.warn(`[assets] ${shown}: largura ${img.naturalWidth}px não é múltiplo da largura do quadro (${fi.fw}px)`);
      if (img.naturalHeight !== h)
        console.warn(`[assets] ${shown}: altura ${img.naturalHeight}px, esperado ${h}px`);
    } else if (img.naturalWidth !== w || img.naturalHeight !== h) {
      console.warn(`[assets] ${shown}: tamanho ${img.naturalWidth}×${img.naturalHeight}, esperado ${w}×${h}`);
    }

    return readLayer(img, lw, h, asset, type, cols);
  })();

  cache.set(k, promise);
  return promise;
}

// Miniatura própria da peça (tamanho livre). null se não existir.
export function loadThumbImage(asset, path) {
  const k = `${manifest.id}|thumb|${asset.id}|${asset.custom ? "custom" : path}`;
  if (cache.has(k)) return cache.get(k);

  const promise = (async () => {
    let img;
    try {
      img = await loadImage(urlOf(path));
    } catch {
      console.warn(`[assets] miniatura não encontrada (usando a view de miniatura): ${labelOf(path)}`);
      return null;
    }
    return readLayer(img, img.naturalWidth, img.naturalHeight, asset, manifest.thumbView);
  })();

  cache.set(k, promise);
  return promise;
}

export function recolorLayer(layer, palette, getColor) {
  const rgbs = palette.map((p) => hexToRgb(getColor(p.slot)));
  const data = recolorPixels(layer.base.data, layer.index.length, layer.index, layer.indexB, layer.tq, rgbs);
  const c = document.createElement("canvas");
  c.width = layer.w;
  c.height = layer.h;
  c.getContext("2d").putImageData(new ImageData(data, layer.w, layer.h), 0, 0);
  return c;
}
