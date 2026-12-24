import { createHashRouter, Navigate } from "react-router-dom";
import { HomeScreen, MakerScreen } from "./screens";
import { makers } from "./data/registry.js";
import { activateMaker } from "./data/assets.js";

// As rotas dos makers são geradas a partir das pastas de src/data/makers (campo "url"
// do maker.json). O loader ativa o maker ANTES da tela renderizar.
export const router = createHashRouter([
  { path: "/", element: <HomeScreen /> },
  ...makers.map((m) => ({
    path: m.url,
    loader: () => {
      activateMaker(m);
      return null;
    },
    element: <MakerScreen key={m.id} />,
  })),
  { path: "*", element: <Navigate to="/" replace /> },
]);
