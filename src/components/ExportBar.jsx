import { useState } from "react";
import { Image, Package, Film, Archive, AppWindow } from "lucide-react";
import { useStore } from "../store/useStore";
import { manifest } from "../data/assets";
import { frameInfo, hasFrames, isSmooth } from "../lib/frames";
import { rowNames } from "../lib/anim";
import { downloadCanvas, downloadFramesZip, downloadGif, downloadAll } from "../lib/exportImage";
import { characterData } from "../lib/character";
import { downloadKit } from "../lib/export-kit.util";

const IMG_SCALES = [1, 2, 3, 4, 6, 8, 10, 12];
const GIF_SCALES = [1, 2, 3, 4, 5, 6, 8, 10];

const capitalize = (t) => t.charAt(0).toUpperCase() + t.slice(1);

// sheets = { [viewId]: canvas } com as views do maker ativo
export default function ExportBar({ sheets }) {
  const [scale, setScale] = useState(2);
  const [gifScale, setGifScale] = useState(4);
  const [mime, setMime] = useState("image/png");
  const [dirs, setDirs] = useState({}); // viewId -> "all" ou índice da linha
  const fps = useStore((s) => s.fps);
  const [isBuildingKit, setIsBuildingKit] = useState(false);

  const types = Object.keys(manifest.sizes);
  const animTypes = types.filter(hasFrames);
  const title = (t) => manifest.sizes[t]?.label ?? t;

  // linhas do GIF de uma view (null = todas)
  const rowsFor = (t) => {
    const d = dirs[t] ?? "all";
    return d === "all" ? null : [Number(d)];
  };
  // views com várias linhas nomeadas (ex.: as 4 direções do overworld) ganham um seletor
  const rowSelects = animTypes.filter((t) => rowNames(t) && frameInfo(t).rows > 1);

  const gifSize = (t) => {
    const fi = frameInfo(t);
    const n = rowsFor(t) ? 1 : fi.rows;
    return `${fi.fw * n * gifScale}×${fi.fh * gifScale}px`;
  };

  const buildAll = () => {
    downloadAll({ sheets, scale, gifScale, mime, fps, character: characterData() });
  };

  const handleDownloadKit = () => {
    setIsBuildingKit(true);
    downloadKit({ makerId: manifest.id, character: characterData() })
      .catch((error) => {
        console.error(error);
        alert("Não foi possível montar o kit. Veja o console.");
      })
      .finally(() => setIsBuildingKit(false));
  };

  return (
    <section className="card">
      <h2>Imagens</h2>
      <div className="row">
        <select value={mime} onChange={(e) => setMime(e.target.value)}>
          <option value="image/png">PNG</option>
          <option value="image/webp">WebP</option>
          <option value="image/jpeg">JPEG</option>
        </select>
        <select value={scale} onChange={(e) => setScale(Number(e.target.value))}>
          {IMG_SCALES.map((n) => (
            <option key={n} value={n}>{n}x</option>
          ))}
        </select>
      </div>

      <div className="export-grid">
        {types.map((t) => (
          <button
            key={t}
            className="btn"
            onClick={() => downloadCanvas(sheets[t], hasFrames(t) ? `${t}_sheet` : t, scale, mime, isSmooth(t))}
          >
            <Image size={15} /> {title(t)}
          </button>
        ))}
        {animTypes.map((t) => (
          <button key={t} className="btn" onClick={() => downloadFramesZip(sheets[t], t, scale, mime)}>
            <Archive size={15} /> Frames {title(t)}
          </button>
        ))}
      </div>

      {animTypes.length > 0 && (
        <>
          <h2>GIF animado</h2>
          <div className="row">
            <select value={gifScale} onChange={(e) => setGifScale(Number(e.target.value))}>
              {GIF_SCALES.map((n) => (
                <option key={n} value={n}>{n}x</option>
              ))}
            </select>
          </div>
          {rowSelects.map((t) => (
            <select
              key={t}
              value={dirs[t] ?? "all"}
              onChange={(e) => setDirs((d) => ({ ...d, [t]: e.target.value }))}
            >
              <option value="all">{title(t)}: todas as linhas</option>
              {rowNames(t).map((name, i) => (
                <option key={name} value={i}>{title(t)}: {capitalize(name)}</option>
              ))}
            </select>
          ))}
          <p className="hint left">
            {animTypes.map((t) => (
              <span key={t}>
                {title(t)}: {gifSize(t)} · {fps[t]} FPS
                <br />
              </span>
            ))}
            O FPS é o escolhido em cada card.
          </p>
          <div className="export-grid">
            {animTypes.map((t) => (
              <button
                key={t}
                className="btn"
                onClick={() => downloadGif(sheets[t], t, gifScale, rowsFor(t), fps[t])}
              >
                <Film size={15} /> GIF {title(t)}
              </button>
            ))}
          </div>
        </>
      )}

      <button className="btn primary" onClick={buildAll}>
        <Package size={16} /> Baixar tudo (.zip)
      </button>

      <button className="btn" onClick={handleDownloadKit} disabled={isBuildingKit}>
        <AppWindow size={16} /> {isBuildingKit ? "Montando o kit..." : "Usar no meu app (.zip)"}
      </button>
    </section>
  );
}
