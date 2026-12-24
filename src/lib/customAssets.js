import { manifest, assetsById, categoriesById, idsOf, supports, registerCustomAsset, unregisterCustomAsset } from "../data/assets";
import { useStore } from "../store/useStore";
import { listCustom, putCustom, deleteCustomDB } from "./customDB";
import { saveBlob } from "./exportImage";

export const MAX_COLS = 64; // quadros por imagem
export const AUTO_MAX_COLORS = 8; // cores editáveis detectadas automaticamente
const HEX = /^#[0-9a-f]{6}$/i;
const PNG_URL = "data:image/png;base64,";

/* =====================================================================
   Regras de tamanho (puras)
   ===================================================================== */

// { fw, fh, cols, rows } de uma view, ou null se é imagem única
export function frameOfView(view) {
  const f = view.frame;
  if (!f) return null;
  const fw = typeof f === "number" ? f : f.w;
  const fh = typeof f === "number" ? f : f.h;
  if (!fw || !fh) return null;
  return { fw, fh, cols: Math.floor(view.w / fw), rows: Math.floor(view.h / fh) };
}

// null se o tamanho serve para a view; senão, a mensagem do problema
export function checkImageSize(view, w, h) {
  const fi = frameOfView(view);
  if (!fi) {
    return w === view.w && h === view.h
      ? null
      : `Tamanho ${w}×${h}px; o esperado é exatamente ${view.w}×${view.h}px.`;
  }
  if (h !== view.h) return `Altura ${h}px; o esperado é ${view.h}px.`;
  if (w % fi.fw) return `Largura ${w}px não é múltipla da largura do quadro (${fi.fw}px).`;
  const cols = w / fi.fw;
  if (cols < 1 || cols > MAX_COLS) return `${cols} quadros; o aceito é de 1 a ${MAX_COLS}.`;
  return null;
}

// Instruções (uma frase por item) sobre a imagem de uma view
export function viewRules(view) {
  const fi = frameOfView(view);
  const out = [];
  if (!fi) {
    out.push(`Imagem única de exatamente ${view.w}×${view.h}px.`);
  } else {
    out.push(`Altura exata: ${view.h}px. Cada quadro tem ${fi.fw}×${fi.fh}px.`);
    out.push(
      `Largura: ${fi.fw}px × número de quadros (de 1 a ${MAX_COLS}). O padrão é ${fi.cols} ${fi.cols === 1 ? "quadro" : "quadros"} (${view.w}px). Com 1 quadro (${fi.fw}px), a peça fica parada.`
    );
    if (Array.isArray(view.rows) && view.rows.length)
      out.push(`${view.rows.length} linhas de quadros, de cima para baixo: ${view.rows.join(", ")}.`);
    else if (fi.rows > 1) out.push(`${fi.rows} linhas de quadros.`);
    if (view.fps) out.push(`A animação toca a ${view.fps} FPS.`);
  }
  out.push(
    view.aa
      ? "Arte suavizada: bordas com antialiasing são aceitas."
      : "Pixel art: cores chapadas, sem antialiasing (cores exatas)."
  );
  return out;
}

/* =====================================================================
   Cores: histograma e paleta automática (puros)
   ===================================================================== */

// RGBA -> Map(cor 0xRRGGBB -> quantidade). Ignora pixels (quase) transparentes.
export function histogram(data) {
  const map = new Map();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const k = (data[i] << 16) | (data[i + 1] << 8) | data[i + 2];
    map.set(k, (map.get(k) ?? 0) + 1);
  }
  return map;
}

const toHex = (k) => "#" + k.toString(16).padStart(6, "0");

// items: [{ hist, aa }] (uma por view enviada).
// Devolve { colors: ["#rrggbb", ...] | null, reason } — null = sem recolor, com o motivo.
export function detectPalette(items) {
  if (!items.length) return { colors: null, reason: "Nenhuma imagem enviada." };
  if (items.some((i) => i.aa))
    return { colors: null, reason: "Views com antialiasing precisam de uma paleta definida pela categoria (custom.palette)." };

  const totals = new Map();
  for (const { hist } of items) {
    const total = [...hist.values()].reduce((a, b) => a + b, 0);
    if (!total) continue;
    const minCount = Math.max(3, total * 0.001);
    let covered = 0;
    for (const [k, n] of hist) {
      if (n >= minCount) {
        covered += n;
        totals.set(k, (totals.get(k) ?? 0) + n);
      }
    }
    if (covered / total < 0.9) return { colors: null, reason: "A imagem tem cores demais (gradientes ou bordas suaves)." };
  }
  if (totals.size === 0) return { colors: null, reason: "Não há cores opacas na imagem." };
  if (totals.size > AUTO_MAX_COLORS)
    return { colors: null, reason: `A imagem tem mais de ${AUTO_MAX_COLORS} cores.` };
  const colors = [...totals.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => toHex(k));
  return { colors, reason: "" };
}

/* =====================================================================
   Montagem e validação do asset (puras, usam o maker ativo)
   ===================================================================== */

const slug = (t) => String(t).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");

export const newCustomId = (categoryId) =>
  `custom_${slug(categoryId)}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

// files = { [viewId]: { ok, dataUrl, hist } } — só as views enviadas com sucesso
export function buildCustomAsset({ category, name, files }) {
  const cfg = categoriesById[category].customCfg;
  const id = newCustomId(category);
  const src = {};
  const items = [];
  Object.entries(files).forEach(([viewId, f]) => {
    if (!f?.ok) return;
    src[viewId] = f.dataUrl;
    items.push({ hist: f.hist, aa: !!manifest.sizes[viewId]?.aa });
  });

  let palette;
  if (cfg.palette) {
    palette = cfg.palette.map((p) => ({ ...p }));
  } else {
    const { colors } = detectPalette(items);
    palette = (colors ?? []).map((key, i) => ({ key, slot: `${id}_c${i + 1}`, label: `Cor ${i + 1}` }));
  }
  return { id, custom: true, category, name: String(name).trim().slice(0, 40) || "Sem nome", src, palette };
}

// Valida um asset vindo do navegador (IndexedDB) ou de um arquivo salvo. null se inválido.
export function sanitizeCustomAsset(raw) {
  if (!raw || typeof raw !== "object") return null;
  const cat = categoriesById[raw.category];
  const cfg = cat?.customCfg;
  if (!cfg) return null;
  if (typeof raw.id !== "string" || !/^custom_[a-z0-9_]{3,80}$/.test(raw.id)) return null;

  const maxLen = Math.ceil(cfg.maxFileKB * 1024 * 1.4) + 100; // base64 ≈ 4/3
  const src = {};
  Object.entries(raw.src ?? {}).forEach(([viewId, url]) => {
    if (!manifest.sizes[viewId]) return;
    if (typeof url !== "string" || !url.startsWith(PNG_URL) || url.length > maxLen) return;
    src[viewId] = url;
  });
  if (!cfg.required.every((v) => src[v])) return null;

  let palette;
  if (cfg.palette) palette = cfg.palette.map((p) => ({ ...p }));
  else {
    palette = (Array.isArray(raw.palette) ? raw.palette : [])
      .slice(0, AUTO_MAX_COLORS)
      .filter(
        (p) =>
          p &&
          HEX.test(p.key ?? "") &&
          typeof p.slot === "string" &&
          p.slot.startsWith(`${raw.id}_`) &&
          /^[a-z0-9_]+$/.test(p.slot)
      )
      .map((p, i) => ({ key: p.key.toLowerCase(), slot: p.slot, label: String(p.label ?? `Cor ${i + 1}`).slice(0, 30) }));
  }
  return {
    id: raw.id,
    custom: true,
    category: raw.category,
    name: String(raw.name ?? "").trim().slice(0, 40) || "Sem nome",
    src,
    palette,
  };
}

export const customOfCategory = (categoryId) =>
  manifest.assets.filter((a) => a.custom && a.category === categoryId);

/* =====================================================================
   Biblioteca: carregar, adicionar, renomear, remover
   ===================================================================== */

const loading = new Map(); // makerId -> Promise (carrega do navegador uma vez por sessão)

// Carrega os assets guardados no navegador para o maker ativo (uma vez por sessão).
export function loadCustomLibrary() {
  const makerId = manifest.id;
  if (!loading.has(makerId)) {
    loading.set(
      makerId,
      (async () => {
        const list = await listCustom(makerId);
        if (manifest.id !== makerId) return; // trocou de maker enquanto carregava
        let n = 0;
        list.forEach((raw) => {
          if (assetsById[raw.id]) return;
          const asset = sanitizeCustomAsset(raw);
          if (!asset) return console.warn(`[custom] asset guardado inválido ignorado: ${raw?.id}`);
          registerCustomAsset(asset);
          n++;
        });
        if (n) useStore.getState().touchCustom();
      })()
    );
  }
  return loading.get(makerId);
}

// Adiciona um asset já montado. Devolve { persisted }.
export async function addCustomAsset(asset) {
  registerCustomAsset(asset);
  useStore.getState().touchCustom();
  const persisted = await putCustom(manifest.id, asset);
  return { persisted };
}

export async function renameCustomAsset(id, name) {
  const a = assetsById[id];
  if (!a?.custom) return;
  a.name = String(name).trim().slice(0, 40) || a.name;
  useStore.getState().touchCustom();
  await putCustom(manifest.id, a);
}

// Remove o asset: tira de campo se estiver equipado, apaga da sessão e do navegador.
export async function removeCustomAsset(id) {
  const a = assetsById[id];
  if (!a?.custom) return;
  const st = useStore.getState();
  const cat = categoriesById[a.category];
  if (cat.multiple) {
    if (idsOf(st.selected[cat.id]).includes(id)) st.select(cat.id, id);
  } else if (st.selected[cat.id] === id) {
    const fallback = cat.required
      ? manifest.assets.find((x) => x.category === cat.id && !x.custom && supports(x, st.selected))
      : null;
    st.select(cat.id, fallback?.id ?? null);
  }
  unregisterCustomAsset(id);
  useStore.getState().touchCustom();
  await deleteCustomDB(id);
}

/* =====================================================================
   Salvar / carregar personagem com os assets em uso embutidos
   ===================================================================== */

export function exportCustomForSave(selected) {
  return Object.values(selected)
    .flatMap(idsOf)
    .map((id) => assetsById[id])
    .filter((a) => a?.custom)
    .map(({ id, category, name, src, palette }) => ({ id, category, name, src, palette }));
}

// Importa os assets embutidos em um arquivo salvo. Devolve { added, skipped }.
export async function importCustomFromSave(list) {
  let added = 0;
  let skipped = 0;
  for (const raw of Array.isArray(list) ? list.slice(0, 100) : []) {
    if (assetsById[raw?.id]) continue; // já existe
    const asset = sanitizeCustomAsset(raw);
    const cfg = asset && categoriesById[asset.category].customCfg;
    if (!asset || customOfCategory(asset.category).length >= cfg.max) {
      skipped++;
      continue;
    }
    registerCustomAsset(asset);
    await putCustom(manifest.id, asset);
    added++;
  }
  if (added) useStore.getState().touchCustom();
  return { added, skipped };
}

/* =====================================================================
   Leitura de arquivos e gabarito (usam o DOM)
   ===================================================================== */

const fileToDataURL = (file) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });

const loadImg = (url) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });

// Lê e valida o PNG de uma view. Devolve { ok, message, dataUrl, w, h, cols, hist }.
export async function readImageFile(file, view, cfg) {
  const kb = Math.ceil(file.size / 1024);
  if (kb > cfg.maxFileKB) return { ok: false, message: `Arquivo grande demais (${kb} KB; o máximo é ${cfg.maxFileKB} KB).` };

  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (!sig.every((b, i) => head[i] === b)) return { ok: false, message: "Envie um arquivo PNG." };

  let dataUrl;
  let img;
  try {
    dataUrl = await fileToDataURL(file);
    img = await loadImg(dataUrl);
  } catch {
    return { ok: false, message: "Não foi possível ler a imagem." };
  }

  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const problem = checkImageSize(view, w, h);
  if (problem) return { ok: false, message: problem };

  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  const hist = histogram(ctx.getImageData(0, 0, w, h).data);

  const fi = frameOfView(view);
  return { ok: true, dataUrl, w, h, cols: fi ? w / fi.fw : 1, hist, kb };
}

// Gabarito: PNG transparente do tamanho padrão da view, com a grade de quadros.
export function downloadGuide(view) {
  const fi = frameOfView(view);
  const c = document.createElement("canvas");
  c.width = view.w;
  c.height = view.h;
  const ctx = c.getContext("2d");
  const fw = fi?.fw ?? view.w;
  const fh = fi?.fh ?? view.h;
  const cols = fi?.cols ?? 1;
  const rows = fi?.rows ?? 1;

  const fontPx = Math.max(8, Math.min(14, Math.floor(Math.min(fw, fh) / 6)));
  ctx.font = `${fontPx}px sans-serif`;
  ctx.textBaseline = "top";
  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      const x = col * fw;
      const y = r * fh;
      ctx.fillStyle = (r + col) % 2 ? "rgba(0,170,255,0.10)" : "rgba(255,255,255,0.10)";
      ctx.fillRect(x, y, fw, fh);
      ctx.strokeStyle = "rgba(0,170,255,0.9)";
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, fw - 1, fh - 1);
      ctx.fillStyle = "rgba(0,120,200,0.9)";
      const rowName = Array.isArray(view.rows) ? view.rows[r] : null;
      ctx.fillText(`${rowName ? rowName + " " : ""}${fi ? col + 1 : view.id}`, x + 3, y + 3);
    }
  }
  c.toBlob((blob) => blob && saveBlob(blob, `gabarito_${view.id}.png`), "image/png");
}
