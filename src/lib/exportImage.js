import JSZip from "jszip";
import { GIFEncoder } from "gifenc";
import { manifest } from "../data/assets";
import { animConfig, buildAnimFrames, rowNames } from "./anim";
import { frameInfo, hasFrames, colsOf, isSmooth } from "./frames";

const EXT = { "image/png": "png", "image/webp": "webp", "image/jpeg": "jpg" };

// smooth = view suavizada (antialiasing): amplia/reduz com suavização em vez de pixel a pixel
function scaled(canvas, scale, smooth = false) {
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(canvas.width * scale));
  out.height = Math.max(1, Math.round(canvas.height * scale));
  const ctx = out.getContext("2d", { willReadFrequently: true });
  ctx.imageSmoothingEnabled = smooth;
  if (smooth) ctx.imageSmoothingQuality = "high";
  ctx.drawImage(canvas, 0, 0, out.width, out.height);
  return out;
}

export function toBlob(canvas, scale, mime, smooth = false) {
  const out = document.createElement("canvas");
  out.width = Math.max(1, Math.round(canvas.width * scale));
  out.height = Math.max(1, Math.round(canvas.height * scale));
  const ctx = out.getContext("2d");
  ctx.imageSmoothingEnabled = smooth;
  if (smooth) ctx.imageSmoothingQuality = "high";
  if (mime === "image/jpeg") {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, out.width, out.height);
  }
  ctx.drawImage(canvas, 0, 0, out.width, out.height);
  return new Promise((res) => out.toBlob(res, mime, 0.95));
}

// escala da imagem aberta/salva pelo botão direito: no mínimo a do preview
// e ~384px no maior lado
export const openScale = (w, h, shown = 1) =>
  Math.max(Math.ceil(shown), Math.ceil(384 / Math.max(w, h)));

export function saveBlob(blob, filename) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// Abre a janela "Salvar como" para escolher a pasta e o nome do arquivo .json.
// Firefox e Safari não têm essa janela: neles o arquivo vai para Downloads.
export async function saveJsonAs(blob, filename) {
  if (!window.showSaveFilePicker) return saveBlob(blob, filename);
  try {
    const handle = await window.showSaveFilePicker({
      suggestedName: filename,
      types: [{ description: "Personagem (JSON)", accept: { "application/json": [".json"] } }],
    });
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
  } catch (error) {
    // AbortError = o usuário fechou a janela sem salvar
    if (error.name !== "AbortError") alert("Não foi possível salvar o arquivo.");
  }
}

export async function downloadCanvas(canvas, name, scale = 1, mime = "image/png", smooth = false) {
  if (!canvas) return;
  saveBlob(await toBlob(canvas, scale, mime, smooth), `${name}.${EXT[mime]}`);
}

/* ---------- frames individuais ---------- */

// nomes: "baixo_1" (view com "rows"), "frame_1" (uma linha) ou "linha2_frame_1"
function getFrames(sheet, type) {
  const fi = frameInfo(type);
  if (!fi) return [];
  const cols = colsOf(sheet, type);
  const names = rowNames(type);
  const list = [];
  for (let row = 0; row < fi.rows; row++) {
    for (let col = 0; col < cols; col++) {
      const c = document.createElement("canvas");
      c.width = fi.fw;
      c.height = fi.fh;
      c.getContext("2d").drawImage(sheet, col * fi.fw, row * fi.fh, fi.fw, fi.fh, 0, 0, fi.fw, fi.fh);
      const name = names
        ? `${names[row] ?? `linha${row + 1}`}_${col + 1}`
        : fi.rows === 1
          ? `frame_${col + 1}`
          : `linha${row + 1}_frame_${col + 1}`;
      list.push({ name, canvas: c });
    }
  }
  return list;
}

export async function downloadFramesZip(sheet, type, scale = 1, mime = "image/png") {
  if (!sheet || !hasFrames(type)) return;
  const zip = new JSZip();
  for (const fr of getFrames(sheet, type)) {
    zip.file(`${fr.name}.${EXT[mime]}`, await toBlob(fr.canvas, scale, mime, isSmooth(type)));
  }
  saveBlob(await zip.generateAsync({ type: "blob" }), `${type}_frames.zip`);
}

/* ---------- GIF ---------- */

// Paleta global a partir das cores reais dos frames (índice 0 = transparente)
function indexFrames(frames) {
  const palette = [[0, 0, 0]];
  const lookup = new Map();
  const nearest = (r, g, b) => {
    let best = 1;
    let bestD = Infinity;
    for (let i = 1; i < palette.length; i++) {
      const p = palette[i];
      const d = (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  };

  const indexed = frames.map((d) => {
    const idx = new Uint8Array(d.length / 4);
    for (let i = 0; i < idx.length; i++) {
      const o = i * 4;
      if (d[o + 3] < 128) { idx[i] = 0; continue; }
      const key = (d[o] << 16) | (d[o + 1] << 8) | d[o + 2];
      let v = lookup.get(key);
      if (v === undefined) {
        if (palette.length < 256) {
          v = palette.length;
          palette.push([d[o], d[o + 1], d[o + 2]]);
        } else {
          v = nearest(d[o], d[o + 1], d[o + 2]);
        }
        lookup.set(key, v);
      }
      idx[i] = v;
    }
    return idx;
  });
  return { palette, indexed };
}

export function makeGifBlob(frameCanvases, delay, scale = 1, smooth = false) {
  const w = Math.max(1, Math.round(frameCanvases[0].width * scale));
  const h = Math.max(1, Math.round(frameCanvases[0].height * scale));
  const rgba = frameCanvases.map((fc) =>
    scaled(fc, scale, smooth).getContext("2d").getImageData(0, 0, w, h).data
  );
  const { palette, indexed } = indexFrames(rgba);
  const gif = GIFEncoder();
  indexed.forEach((index) =>
    gif.writeFrame(index, w, h, {
      palette,
      delay,
      transparent: true,
      transparentIndex: 0,
      dispose: 2,
    })
  );
  gif.finish();
  return new Blob([gif.bytes()], { type: "image/gif" });
}

// tempo por quadro em ms, a partir do FPS (o padrão da view se não vier FPS)
const delayFor = (type, fps) => Math.round(1000 / (fps > 0 ? fps : animConfig(type).fps));

// rows = índices das linhas que entram no GIF (null = todas)
export function downloadGif(sheet, type, scale = 1, rows = null, fps) {
  if (!sheet || !hasFrames(type)) return;
  const frames = buildAnimFrames(sheet, type, rows);
  const blob = makeGifBlob(frames, delayFor(type, fps), scale, isSmooth(type));
  const rowName = rows ? rowNames(type)?.[rows[0]] : null;
  saveBlob(blob, `${type}${rowName ? `_${rowName}` : ""}.gif`);
}

/* ---------- tudo em um zip ---------- */

// sheets = { [viewId]: canvas }, com todas as views do maker
export async function downloadAll({ sheets, character, scale, gifScale, mime, fps = {} }) {
  const types = Object.keys(manifest.sizes);
  if (types.some((t) => !sheets[t])) return;

  const ext = EXT[mime];
  const zip = new JSZip();

  for (const type of types) {
    const framed = hasFrames(type);
    const smooth = isSmooth(type);
    zip.file(`${framed ? `${type}_sheet` : type}.${ext}`, await toBlob(sheets[type], scale, mime, smooth));
    if (!framed) continue;

    zip.file(
      `${type}.gif`,
      makeGifBlob(buildAnimFrames(sheets[type], type), delayFor(type, fps[type]), gifScale, smooth)
    );
    const folder = zip.folder(`${type}_frames`);
    for (const fr of getFrames(sheets[type], type)) {
      folder.file(`${fr.name}.${ext}`, await toBlob(fr.canvas, scale, mime, smooth));
    }
  }

  zip.file("personagem.json", JSON.stringify(character, null, 2));
  saveBlob(await zip.generateAsync({ type: "blob" }), `${manifest.id}.zip`);
}
