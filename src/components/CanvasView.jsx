import { useEffect, useRef } from "react";
import { toBlob, openScale } from "../lib/exportImage";
import OpenableImage from "./OpenableImage";

// smooth = view suavizada (antialiasing): a escala pode ser fracionária e o desenho
// é feito já no tamanho final, com suavização de alta qualidade.
export default function CanvasView({ source, scale = 1, smooth = false }) {
  const ref = useRef(null);

  const dw = source ? Math.max(1, Math.round(source.width * scale)) : 0;
  const dh = source ? Math.max(1, Math.round(source.height * scale)) : 0;

  useEffect(() => {
    if (!source || !ref.current) return;
    const c = ref.current;
    const ctx = c.getContext("2d");
    if (smooth) {
      c.width = dw;
      c.height = dh;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.clearRect(0, 0, dw, dh);
      ctx.drawImage(source, 0, 0, dw, dh);
    } else {
      c.width = source.width;
      c.height = source.height;
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.drawImage(source, 0, 0);
    }
  }, [source, smooth, dw, dh]);

  const w = smooth ? dw : source ? source.width * scale : 0;
  return (
    <div className="canvas-wrap">
      <canvas
        ref={ref}
        className={`${smooth ? "" : "pixel"} checker`}
        style={{ width: w, maxWidth: "100%", height: "auto" }}
      />
      {source && (
        <OpenableImage
          deps={[source, scale, smooth]}
          make={() => toBlob(source, openScale(source.width, source.height, scale), "image/png", smooth)}
          title="Botão direito (ou segurar): abrir ou salvar a imagem"
        />
      )}
    </div>
  );
}
