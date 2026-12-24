// Armazenamento dos assets customizados no navegador (IndexedDB).
// Se o IndexedDB não estiver disponível (ex.: navegação privada), as funções não quebram:
// listCustom devolve [] e put/delete devolvem false (o asset vale só até recarregar a página).

const DB_NAME = "cosmos-maker";
const STORE = "custom";
let dbPromise = null;

function openDB() {
  if (typeof indexedDB === "undefined") return Promise.reject(new Error("indexedDB indisponível"));
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          const st = db.createObjectStore(STORE, { keyPath: "id" });
          st.createIndex("maker", "maker", { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }).catch((e) => {
      dbPromise = null;
      throw e;
    });
  }
  return dbPromise;
}

const wrap = (req) =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

const finish = (tx) =>
  new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });

// todos os assets guardados de um maker
export async function listCustom(makerId) {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE, "readonly");
    return await wrap(tx.objectStore(STORE).index("maker").getAll(makerId));
  } catch (e) {
    console.warn("[custom] não foi possível ler os assets guardados:", e);
    return [];
  }
}

// guarda (ou atualiza) um asset
export async function putCustom(makerId, asset) {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE, "readwrite");
    const done = finish(tx);
    tx.objectStore(STORE).put({ ...asset, maker: makerId });
    return await done;
  } catch (e) {
    console.warn("[custom] não foi possível guardar o asset no navegador:", e);
    return false;
  }
}

export async function deleteCustomDB(id) {
  try {
    const db = await openDB();
    const tx = db.transaction(STORE, "readwrite");
    const done = finish(tx);
    tx.objectStore(STORE).delete(id);
    return await done;
  } catch (e) {
    console.warn("[custom] não foi possível apagar o asset guardado:", e);
    return false;
  }
}
