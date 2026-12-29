import { useEffect, useState } from "react";
import { History, X, Plus } from "lucide-react";
import { manifest } from "../data/assets";
import { useStore } from "../store/useStore";
import { listRecents } from "../lib/recents";

const formatDate = (date) => new Date(date).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

export default function RecentsModal() {
  const [open, setOpen] = useState(false);
  const loadCharacter = useStore((s) => s.loadCharacter);
  const newCharacter = useStore((s) => s.newCharacter);
  const currentId = useStore((s) => s.recentId);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  // a lista é lida só com a janela aberta
  const recents = open ? listRecents(manifest.id) : [];

  const openRecent = (recent) => {
    loadCharacter(recent.data, recent.id);
    setOpen(false);
  };

  const startNew = () => {
    newCharacter();
    setOpen(false);
  };

  return (
    <>
      <button className="btn" onClick={() => setOpen(true)} title="Recentes">
        <History size={16} /> <span className="btn-label">Recentes</span>
      </button>

      {open && (
        <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="modal" role="dialog" aria-modal="true" aria-labelledby="recents-title">
            <div className="modal-head">
              <h2 id="recents-title">Recentes</h2>
              <button className="icon-btn" onClick={() => setOpen(false)} aria-label="Fechar">
                <X size={18} />
              </button>
            </div>

            <p className="hint left">
              Os últimos 5 personagens mexidos ficam guardados neste navegador, mesmo sem salvar.
            </p>

            {recents.length === 0 && <p className="hint">Nenhum personagem mexido ainda.</p>}

            <ul className="recents-list">
              {recents.map((recent) => (
                <li key={recent.id}>
                  <button className="recent" onClick={() => openRecent(recent)}>
                    <img src={recent.thumb} alt="" />
                    <span>{formatDate(recent.date)}</span>
                    {recent.id === currentId && <small>Em edição</small>}
                  </button>
                </li>
              ))}
            </ul>

            <button className="btn" onClick={startNew}>
              <Plus size={16} /> Novo personagem
            </button>
          </div>
        </div>
      )}
    </>
  );
}
