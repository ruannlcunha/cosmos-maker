import { useEffect, useMemo, useRef, useState } from "react";
import { X, Download, Upload } from "lucide-react";
import { manifest, categoriesById } from "../data/assets";
import { useStore } from "../store/useStore";
import {
  viewRules, readImageFile, downloadGuide, detectPalette, buildCustomAsset,
  addCustomAsset, customOfCategory, AUTO_MAX_COLORS,
} from "../lib/customAssets";
import "./custom.css";

// Modal para enviar um asset próprio a uma categoria que aceita envio (campo "custom").
export default function CustomAssetModal({ categoryId, onClose }) {
  const cat = categoriesById[categoryId];
  const cfg = cat.customCfg;
  const views = manifest.views;
  const select = useStore((s) => s.select);

  const [name, setName] = useState("");
  const [files, setFiles] = useState({}); // viewId -> { status } | { ok:false, message } | { ok:true, ... }
  const [busy, setBusy] = useState(false);
  const nameTouched = useRef(false);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const existing = customOfCategory(categoryId).length;
  const full = existing >= cfg.max;

  const onPick = async (view, file) => {
    if (!file) return;
    setFiles((f) => ({ ...f, [view.id]: { status: "loading", fileName: file.name } }));
    const r = await readImageFile(file, view, cfg);
    setFiles((f) => ({ ...f, [view.id]: { ...r, fileName: file.name } }));
    if (r.ok && !nameTouched.current) setName(file.name.replace(/\.[^.]+$/, "").slice(0, 40));
  };

  const clear = (view) =>
    setFiles((f) => {
      const { [view.id]: _removed, ...rest } = f;
      return rest;
    });

  // cores que ficarão editáveis
  const paletteInfo = useMemo(() => {
    if (cfg.palette) {
      return { mode: "category", colors: cfg.palette.map((p) => ({ hex: p.key, label: p.label })) };
    }
    const sent = views.filter((v) => files[v.id]?.ok);
    if (!sent.length) return { mode: "wait" };
    const { colors, reason } = detectPalette(sent.map((v) => ({ hist: files[v.id].hist, aa: !!v.aa })));
    return colors
      ? { mode: "auto", colors: colors.map((hex, i) => ({ hex, label: `Cor ${i + 1}` })) }
      : { mode: "none", reason };
  }, [files, cfg, views]);

  const missing = cfg.required.filter((id) => !files[id]?.ok);
  const hasProblem = views.some((v) => files[v.id] && files[v.id].ok !== true);
  const canSubmit = !busy && !full && name.trim() && missing.length === 0 && !hasProblem;

  const submit = async () => {
    setBusy(true);
    const asset = buildCustomAsset({ category: categoryId, name, files });
    const { persisted } = await addCustomAsset(asset);
    select(categoryId, asset.id);
    setBusy(false);
    if (!persisted) {
      alert("O asset foi adicionado, mas o navegador não deixou guardá-lo (armazenamento indisponível). Ele some ao recarregar a página.");
    }
    onClose();
  };

  const label = (id) => manifest.sizes[id]?.label ?? id;

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal custom-modal" role="dialog" aria-modal="true" aria-labelledby="cm-title">
        <div className="modal-head">
          <h2 id="cm-title">Enviar asset · {cat.label}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Fechar">
            <X size={18} />
          </button>
        </div>

        <div className="cm-body">
          <section className="cm-section">
            <h3 className="sub">Antes de enviar</h3>
            <ul className="cm-list">
              <li>
                Arquivos <b>PNG</b> com fundo <b>transparente</b>, de até <b>{cfg.maxFileKB} KB</b> cada.
              </li>
              <li>
                Obrigatórias: <b>{cfg.required.map(label).join(", ")}</b>.
                {views.length > cfg.required.length && <> As outras views são opcionais e ficam vazias se não forem enviadas.</>}
              </li>
              <li>
                As imagens ficam guardadas <b>neste navegador</b> (nada é enviado a servidores). Ao salvar o personagem,
                os assets em uso vão dentro do arquivo.
              </li>
              <li>
                Você pode ter até <b>{cfg.max}</b> assets nesta categoria ({existing} agora).
              </li>
              <li>Cada asset é uma camada só, na altura de empilhamento da categoria. Ele não entra no botão Aleatório.</li>
              {cfg.help && <li>{cfg.help}</li>}
            </ul>
            {full && <p className="cm-status err">⚠ Limite atingido: exclua um asset para enviar outro.</p>}
          </section>

          <section className="cm-section">
            <h3 className="sub">Cores</h3>
            {paletteInfo.mode === "category" && (
              <>
                <p className="cm-status">
                  Pinte as áreas coloridas com <b>estas cores exatas</b>: cada uma vira uma cor editável.
                </p>
                <div className="cm-swatches">
                  {paletteInfo.colors.map((c) => (
                    <span key={c.hex + c.label} className="cm-swatch">
                      <i style={{ background: c.hex }} /> {c.label} <code>{c.hex}</code>
                    </span>
                  ))}
                </div>
              </>
            )}
            {paletteInfo.mode !== "category" && (
              <p className="cm-status">
                Se a arte tiver até <b>{AUTO_MAX_COLORS}</b> cores chapadas (sem degradês nem bordas suaves), cada cor vira
                editável automaticamente. Use as <b>mesmas cores</b> em todas as views.
              </p>
            )}
            {paletteInfo.mode === "auto" && (
              <div className="cm-swatches">
                {paletteInfo.colors.map((c) => (
                  <span key={c.hex} className="cm-swatch">
                    <i style={{ background: c.hex }} /> {c.label}
                  </span>
                ))}
              </div>
            )}
            {paletteInfo.mode === "none" && <p className="cm-status err">Sem recolor: {paletteInfo.reason}</p>}
          </section>

          <label className="cm-name">
            Nome
            <input
              value={name}
              maxLength={40}
              placeholder="Nome do asset"
              onChange={(e) => {
                nameTouched.current = true;
                setName(e.target.value);
              }}
            />
          </label>

          {views.map((v) => {
            const f = files[v.id];
            const req = cfg.required.includes(v.id);
            return (
              <section key={v.id} className="cm-view">
                <div className="cm-view-head">
                  <strong>{v.label}</strong>
                  <span className={`cm-badge ${req ? "req" : ""}`}>{req ? "Obrigatória" : "Opcional"}</span>
                </div>
                <ul className="cm-list small">
                  {viewRules(v).map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
                <div className="cm-view-actions">
                  <button className="btn small" onClick={() => downloadGuide(v)} title="PNG transparente com a grade de quadros">
                    <Download size={13} /> Gabarito
                  </button>
                  <label className="btn small cm-file">
                    <Upload size={13} /> Escolher PNG
                    <input
                      type="file"
                      accept="image/png"
                      hidden
                      onChange={(e) => {
                        onPick(v, e.target.files[0]);
                        e.target.value = "";
                      }}
                    />
                  </label>
                  {f && (
                    <button className="btn small" onClick={() => clear(v)}>
                      Remover
                    </button>
                  )}
                </div>
                {f?.status === "loading" && <p className="cm-status">Lendo…</p>}
                {f?.ok === false && <p className="cm-status err">⚠ {f.message}</p>}
                {f?.ok && (
                  <>
                    <p className="cm-status ok">
                      ✓ {f.fileName}: {f.w}×{f.h}px{f.cols > 1 ? `, ${f.cols} quadros` : ""} ({f.kb} KB)
                    </p>
                    <img
                      src={f.dataUrl}
                      alt={`Prévia: ${v.label}`}
                      className={`checker cm-preview ${v.smooth ? "" : "pixel"}`}
                    />
                  </>
                )}
              </section>
            );
          })}
        </div>

        <div className="cm-actions">
          <button className="btn" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn primary" disabled={!canSubmit} onClick={submit}>
            Adicionar asset
          </button>
        </div>
      </div>
    </div>
  );
}
