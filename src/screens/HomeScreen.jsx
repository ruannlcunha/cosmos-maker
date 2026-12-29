import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { makerGroups } from "../data/registry.js";
import CreditsModal from "../components/CreditsModal";
import "./screens.css";

const BASE = import.meta.env.BASE_URL;
const isImage = (s) => /[./]/.test(s); // "🧑" é emoji; "icons/avatar.png" é imagem de public/

// os visuais alternativos não contam como peças
const pieceCount = (maker) => maker.assets.filter((a) => !a.visualOf).length;

function MakerIcon({ icon, name }) {
  if (icon && isImage(icon)) return <img src={`${BASE}${icon}`} alt="" className="home-icon-img" />;
  return <span aria-hidden="true">{icon || name.charAt(0).toUpperCase()}</span>;
}

export default function HomeScreen() {
  // os makers vêm das pastas de src/data/makers: nada a registrar aqui
  const groups = makerGroups();

  return (
    <div className="home">
      <div className="home-inner">
        <header className="home-head">
          <h1>Cosmos Maker</h1>
          <p>Crie personagens, objetos e cenas em pixel art com tudo pronto para o seu jogo.</p>
        </header>

        {groups.length === 0 && (
          <p className="hint">
            Nenhum maker encontrado. Crie uma pasta em <b>src/data/makers/</b> com um <b>maker.json</b>.
          </p>
        )}

        {groups.map((g) => (
          <section key={g.name} className="home-section">
            {groups.length > 1 && <h2 className="home-group">{g.name}</h2>}
            <nav className="home-menu">
              {g.items.map((m) => (
                <Link key={m.id} to={m.url} className="home-item">
                  <span className="home-icon">
                    <MakerIcon icon={m.icon} name={m.name} />
                  </span>
                  <span className="home-text">
                    <strong>{m.name}</strong>
                    {m.description && <small>{m.description}</small>}
                    <small className="home-meta">
                      {m.views.length} {m.views.length === 1 ? "view" : "views"} · {pieceCount(m)}{" "}
                      {pieceCount(m) === 1 ? "peça" : "peças"}
                    </small>
                  </span>
                  <ChevronRight size={20} className="home-arrow" />
                </Link>
              ))}
            </nav>
          </section>
        ))}
      </div>

      <CreditsModal />
    </div>
  );
}
