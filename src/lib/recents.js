// "Recentes": os últimos 5 personagens mexidos, guardados no navegador (localStorage).
// Continuam lá depois de fechar ou recarregar a página, mesmo sem clicar em "Salvar".

const MAX_RECENTS = 5;
const storageKey = (makerId) => `cosmos-maker:recentes:${makerId}`;

// cada personagem em edição tem um id, para atualizar sempre o mesmo item da lista
export const newRecentId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

// Lista do mais novo para o mais antigo: [{ id, date, data, thumb }]
export function listRecents(makerId) {
  try {
    return JSON.parse(localStorage.getItem(storageKey(makerId))) ?? [];
  } catch {
    return [];
  }
}

export function saveRecent(makerId, { id, data, thumb }) {
  let list = listRecents(makerId);
  const current = list.find((r) => r.id === id);
  const changed = JSON.stringify(current?.data) !== JSON.stringify(data);

  if (changed) {
    // o personagem mexido sobe para o topo (e não fica repetido na lista)
    const others = list.filter((r) => r.id !== id && JSON.stringify(r.data) !== JSON.stringify(data));
    list = [{ id, data, thumb: thumb ?? current?.thumb, date: Date.now() }, ...others];
  } else {
    // nada mudou: só atualiza a miniatura, sem mexer na ordem
    list = list.map((r) => (r.id === id ? { ...r, thumb: thumb ?? r.thumb } : r));
  }

  try {
    localStorage.setItem(storageKey(makerId), JSON.stringify(list.slice(0, MAX_RECENTS)));
  } catch {
    console.warn("[recentes] não foi possível guardar no navegador");
  }
}
