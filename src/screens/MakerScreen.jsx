import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Shirt, Palette, Download, Eye } from "lucide-react";
import { manifest } from "../data/assets";
import { useStore } from "../store/useStore";
import { useComposites } from "../lib/useComposite";
import { loadCustomLibrary } from "../lib/customAssets";
import { useViewport } from "../lib/useViewport";
import { useRecents } from "../lib/useRecents";
import { frameInfo } from "../lib/frames";
import { rowNames } from "../lib/anim";
import AssetPicker from "../components/AssetPicker";
import ColorPanel from "../components/ColorPanel";
import SpriteCard from "../components/SpriteCard";
import ExportBar from "../components/ExportBar";
import Toolbar from "../components/Toolbar";
import CreditsModal from "../components/CreditsModal";
import "./screens.css";

const MOBILE_MAX = 1100; // abaixo disso: layout vertical
const PAD = 18; // padding + borda de um card compacto
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

// tamanho de "uma vista" de uma view: um quadro por linha lado a lado, ou a imagem inteira
function viewDims(id) {
  const f = frameInfo(id);
  const s = manifest.sizes[id];
  return f ? { w: f.fw * f.rows, h: f.fh, cols: f.cols } : { w: s.w, h: s.h, cols: 1 };
}

// legendas das linhas (campo "rows" da view), ex.: Baixo, Esquerda, Direita, Cima
const labelsOf = (id) => rowNames(id)?.map((n) => n.charAt(0).toUpperCase() + n.slice(1));

// escala que cabe em availW × availH: INTEIRA para pixel art; fracionária para views
// suavizadas (antialiasing/smooth), que podem ser reduzidas para caber
function fit(id, availW, availH, { min = 1, max = 6 } = {}) {
  const d = viewDims(id);
  const raw = Math.min(availW / d.w, availH / d.h);
  if (manifest.sizes[id].smooth) return clamp(Math.floor(raw * 100) / 100, 0.1, max);
  return clamp(Math.floor(raw), min, max);
}

// escala do modo Bruto: a sheet fica do tamanho aproximado do preview
const rawFor = (id, scale) => {
  const cols = viewDims(id).cols;
  return manifest.sizes[id].smooth ? scale / cols : Math.max(1, Math.floor(scale / cols));
};

const fmtScale = (s) => `${Number(s.toFixed(2))}x`;

export default function MakerScreen() {
  const sheets = useComposites();
  const { w: vw, h: vh } = useViewport();
  const [tab, setTab] = useState("pieces");
  const isMobile = vw < MOBILE_MAX;
  useRecents(sheets);

  // assets customizados guardados no navegador (uma vez por sessão e maker)
  useEffect(() => {
    loadCustomLibrary();
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.target.tagName === "INPUT" || !(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === "z" && !e.shiftKey) { e.preventDefault(); useStore.getState().undo(); }
      if (k === "y" || (k === "z" && e.shiftKey)) { e.preventDefault(); useStore.getState().redo(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const views = manifest.views;

  const card = (v, scale, props = {}) => (
    <SpriteCard
      key={v.id}
      type={v.id}
      title={v.label}
      sheet={sheets[v.id]}
      scale={scale}
      rawScale={rawFor(v.id, scale)}
      labels={labelsOf(v.id)}
      {...props}
    />
  );

  const topbar = (
    <header className="topbar">
      <div className="topbar-left">
        <Link to="/" className="btn" title="Voltar ao início" aria-label="Voltar ao início">
          <ArrowLeft size={16} />
        </Link>
        <h1>Cosmos Maker</h1>
        <span className="maker-name">{manifest.name}</span>
      </div>
      <Toolbar />
    </header>
  );

  /* ---------------- mobile / tablet ---------------- */
  if (isMobile) {
    // as 3 primeiras views ficam na faixa fixa do topo; as demais, na aba "Views"
    const [mMain, ...mSide] = views.slice(0, 3);
    const mExtra = views.slice(3);

    // a faixa fixa usa até ~42% da altura
    const budget = vh * 0.42 - 60 - 48;
    const dm = viewDims(mMain.id);
    const mainScale = mSide.length
      ? fit(mMain.id, vw * 0.5 - PAD, budget, { max: 4 })
      : fit(mMain.id, vw - 16 - PAD, budget, { max: 6 });

    const rightW = vw - 16 - 8 - (dm.w * mainScale + PAD) - PAD;
    const sideH = (budget - 70 * mSide.length) / Math.max(1, mSide.length);
    const sideScale = (id) => fit(id, rightW, sideH, { max: 3 });
    const extraScale = (id) => fit(id, vw - 16 - 2 * PAD, 100000, { max: 6 });

    const tabs = [
      { id: "pieces", label: "Peças", Icon: Shirt },
      { id: "colors", label: "Cores", Icon: Palette },
      ...(mExtra.length ? [{ id: "views", label: "Views", Icon: Eye }] : []),
      { id: "export", label: "Exportar", Icon: Download },
    ];
    const activeTab = tabs.some((t) => t.id === tab) ? tab : "pieces";

    return (
      <div className="app mobile">
        {topbar}

        <div className="m-sticky">
          <div className={`m-preview ${mSide.length ? "" : "single"}`}>
            {card(mMain, mainScale, { compact: true, hint: fmtScale(mainScale), labels: undefined })}
            {mSide.length > 0 && (
              <div className="m-sprites">
                {mSide.map((v) => card(v, sideScale(v.id), { compact: true, labels: undefined }))}
              </div>
            )}
          </div>

          <div className="tabs m-tabs">
            {tabs.map(({ id, label, Icon }) => (
              <button key={id} className={`tab ${activeTab === id ? "active" : ""}`} onClick={() => setTab(id)}>
                <Icon size={15} /> {label}
              </button>
            ))}
          </div>
        </div>

        <div className="m-panel">
          {activeTab === "pieces" && <AssetPicker />}
          {activeTab === "colors" && <ColorPanel />}
          {activeTab === "views" && mExtra.map((v) => card(v, extraScale(v.id)))}
          {activeTab === "export" && (
            <>
              <ExportBar sheets={sheets} />
              <div className="m-credits">
                <CreditsModal inline />
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  /* ---------------- desktop ---------------- */
  // 1ª view: área principal; 2ª e 3ª: coluna ao lado; da 4ª em diante: abaixo
  const [main, ...rest] = views;
  const side = rest.slice(0, 2);
  const extra = rest.slice(2);

  const md = viewDims(main.id);
  const minScale = md.w * 2 <= 480 ? 2 : 1; // pixel art pequena: pelo menos 2x
  const mainScale = fit(main.id, Math.min(vw, 1500) - (side.length ? 960 : 640), vh - 190, { min: minScale, max: 6 });

  const slotH = Math.max(120, (vh - 170) / Math.max(1, side.length) - 90);
  const sideScale = (id) => fit(id, 440, slotH, { max: 4 });
  const extraScale = (id) => fit(id, 520, 100000, { max: 6 });

  return (
    <div className="app">
      {topbar}

      <div className="layout">
        <aside className="col">
          <AssetPicker />
        </aside>

        <main className="stage">
          {card(main, mainScale, { hint: fmtScale(mainScale) })}

          {side.length > 0 && <div className="sprites">{side.map((v) => card(v, sideScale(v.id)))}</div>}

          {extra.length > 0 && <div className="extra-views">{extra.map((v) => card(v, extraScale(v.id)))}</div>}
        </main>

        <aside className="col">
          <ColorPanel />
          <ExportBar sheets={sheets} />
        </aside>
      </div>

      <CreditsModal />
    </div>
  );
}
