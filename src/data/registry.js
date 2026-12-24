import { buildMaker } from "./buildMaker.js";

// Cada maker é uma pasta em src/data/makers/<pasta>/ com:
//   maker.json (obrigatório), categories.json, random.json (opcional) e assets/**/*.json
// Pastas que começam com "_" (ex.: _template) são ignoradas.
const metaFiles = import.meta.glob("./makers/*/maker.json", { eager: true, import: "default" });
const catFiles = import.meta.glob("./makers/*/categories.json", { eager: true, import: "default" });
const randomFiles = import.meta.glob("./makers/*/random.json", { eager: true, import: "default" });
const assetFiles = import.meta.glob("./makers/*/assets/**/*.json", { eager: true, import: "default" });

const folderOf = (path) => path.split("/")[2];
const visible = (folder) => !folder.startsWith("_");

const assetsByFolder = {};
Object.entries(assetFiles).forEach(([path, data]) => {
  const folder = folderOf(path);
  (assetsByFolder[folder] ??= []).push({ path, data });
});

// pastas com arquivos mas sem maker.json
new Set([...Object.keys(catFiles), ...Object.keys(assetFiles)].map(folderOf)).forEach((folder) => {
  if (visible(folder) && !metaFiles[`./makers/${folder}/maker.json`])
    console.warn(`[makers] a pasta "${folder}" não tem maker.json (ignorada)`);
});

const built = Object.keys(metaFiles)
  .map(folderOf)
  .filter(visible)
  .map((folder) =>
    buildMaker({
      folder,
      meta: metaFiles[`./makers/${folder}/maker.json`],
      categories: catFiles[`./makers/${folder}/categories.json`] ?? [],
      random: randomFiles[`./makers/${folder}/random.json`] ?? {},
      assetFiles: assetsByFolder[folder] ?? [],
    })
  )
  .filter(Boolean);

// ids e urls únicos
const ids = new Set();
const urls = new Set();
export const makers = built
  .filter((m) => {
    if (ids.has(m.id)) return console.warn(`[makers] id "${m.id}" duplicado (pasta "${m.folder}" ignorada)`), false;
    if (urls.has(m.url)) return console.warn(`[makers] url "${m.url}" duplicada (maker "${m.id}" ignorado)`), false;
    ids.add(m.id);
    urls.add(m.url);
    return true;
  })
  .sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));

export const getMaker = (id) => makers.find((m) => m.id === id);

// [{ name: "Personagens", items: [maker, ...] }, ...] na ordem em que os grupos aparecem
export function makerGroups() {
  const groups = new Map();
  makers.forEach((m) => {
    if (!groups.has(m.group)) groups.set(m.group, []);
    groups.get(m.group).push(m);
  });
  return [...groups.entries()].map(([name, items]) => ({ name, items }));
}
