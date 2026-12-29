import { useRef } from "react";
import { Undo2, Redo2, Dices, Download, Upload } from "lucide-react";
import { manifest } from "../data/assets";
import { useStore } from "../store/useStore";
import { saveJsonAs } from "../lib/exportImage";
import { characterData } from "../lib/character";
import { importCustomFromSave } from "../lib/customAssets";
import RecentsModal from "./RecentsModal";

export default function Toolbar() {
  const undo = useStore((s) => s.undo);
  const redo = useStore((s) => s.redo);
  const randomize = useStore((s) => s.randomize);
  const loadCharacter = useStore((s) => s.loadCharacter);
  const canUndo = useStore((s) => s.past.length > 0);
  const canRedo = useStore((s) => s.future.length > 0);
  const fileRef = useRef(null);

  const save = () => {
    const json = JSON.stringify(characterData(), null, 2);
    saveJsonAs(new Blob([json], { type: "application/json" }), `${manifest.id}.json`);
  };

  const onFile = async (e) => {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (data.maker && data.maker !== manifest.id) {
        const ok = confirm(
          `Este arquivo é do maker "${data.maker}", e você está em "${manifest.id}". Carregar mesmo assim? (peças que não existirem aqui serão ignoradas)`
        );
        if (!ok) return;
      }
      // assets customizados embutidos no arquivo entram na sua biblioteca antes de carregar o personagem
      if (Array.isArray(data.custom) && data.custom.length) {
        const { skipped } = await importCustomFromSave(data.custom);
        if (skipped)
          alert(`${skipped} asset(s) customizado(s) do arquivo foram ignorados (inválidos, acima do limite ou em categoria sem envio).`);
      }
      loadCharacter(data);
    } catch {
      alert("Arquivo inválido.");
    }
  };

  return (
    <div className="toolbar">
      <button className="btn" onClick={undo} disabled={!canUndo} title="Desfazer (Ctrl+Z)" aria-label="Desfazer">
        <Undo2 size={16} />
      </button>
      <button className="btn" onClick={redo} disabled={!canRedo} title="Refazer (Ctrl+Y)" aria-label="Refazer">
        <Redo2 size={16} />
      </button>
      <button className="btn primary" onClick={randomize} title="Sortear aleatório">
        <Dices size={16} /> <span className="btn-label">Aleatório</span>
      </button>
      <button className="btn" onClick={save} title="Salvar (.json)">
        <Download size={16} /> <span className="btn-label">Salvar</span>
      </button>
      <button className="btn" onClick={() => fileRef.current.click()} title="Carregar (.json)">
        <Upload size={16} /> <span className="btn-label">Carregar</span>
      </button>
      <RecentsModal />
      <input ref={fileRef} type="file" accept="application/json" hidden onChange={onFile} />
    </div>
  );
}
