import { useEffect, useRef } from "react";
import { buildAnimFrames, buildStaticFrame } from "../lib/anim";
import { frameInfo } from "../lib/frames";
import { makeGifBlob, toBlob, openScale } from "../lib/exportImage";
import OpenableImage from "./OpenableImage";

// smooth = view suavizada (antialiasing): escala fracionária, desenho no tamanho final com suavização
export default function SpritePreview({ sheet, type, scale = 2, labels, fps, animate = true, smooth = false }) {
  const ref = useRef(null);
  const step = useRef(0); // não reinicia a animação quando a cor ou o FPS mudam
  const fi = frameInfo(type);
  const width = fi.fw * fi.rows;

  // tamanho do canvas: suavizado = tamanho final; pixel art = tamanho original (ampliado pelo CSS)
  const cw = smooth ? Math.max(1, Math.round(width * scale)) : width;
  const ch = smooth ? Math.max(1, Math.round(fi.fh * scale)) : fi.fh;

  useEffect(() => {
    if (!sheet || !ref.current) return;
    const frames = animate ? buildAnimFrames(sheet, type) : [buildStaticFrame(sheet, type)];
    // guarda o canvas: o ref vira null quando o card sai da tela, e o intervalo ainda pode disparar uma vez
    const canvas = ref.current;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = smooth;
    if (smooth) ctx.imageSmoothingQuality = "high";

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const f = frames[step.current % frames.length];
      if (smooth) ctx.drawImage(f, 0, 0, canvas.width, canvas.height);
      else ctx.drawImage(f, 0, 0);
      step.current = (step.current + 1) % frames.length;
    };
    draw();

    if (!animate || frames.length < 2) return;
    const id = setInterval(draw, 1000 / fps);
    return () => clearInterval(id);
  }, [sheet, type, animate, fps, smooth, cw, ch]);

  // imagem do botão direito: GIF da animação ou PNG do quadro parado
  const makeOpenable = async () => {
    if (!sheet) return null;
    const k = openScale(width, fi.fh, scale);
    if (animate) {
      const frames = buildAnimFrames(sheet, type);
      return frames.length > 1
        ? makeGifBlob(frames, Math.round(1000 / fps), k, smooth)
        : toBlob(frames[0], k, "image/png", smooth);
    }
    return toBlob(buildStaticFrame(sheet, type), k, "image/png", smooth);
  };

  const shownW = smooth ? cw : width * scale;
  return (
    <div style={{ maxWidth: "100%" }}>
      <div className="canvas-wrap">
        <canvas
          ref={ref}
          width={cw}
          height={ch}
          className={`${smooth ? "" : "pixel"} checker`}
          style={{ width: shownW, maxWidth: "100%", height: "auto" }}
        />
        <OpenableImage
          make={makeOpenable}
          deps={[sheet, type, animate, fps, scale, smooth]}
          title="Botão direito (ou segurar): abrir ou salvar a imagem"
        />
      </div>
      {labels && (
        <div className="walk-labels" style={{ width: shownW, maxWidth: "100%" }}>
          {labels.map((l) => <span key={l}>{l}</span>)}
        </div>
      )}
    </div>
  );
}
