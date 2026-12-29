import { create } from "zustand";
import {
  manifest, assetsById, categoriesById, slotParent, idsOf, supports,
  prune, applyPairs, removePairs, expandSync,
  equippedVisual, visualsOf, swapVisual, matchPairVisuals,
} from "../data/assets";
import { resolveSlot } from "../lib/slots";
import { animConfig } from "../lib/anim";
import { randomizeColors } from "../lib/randomColors";
import { addedPairs, matchAll } from "../lib/pairColors";
import { newRecentId } from "../lib/recents";

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const isHex = (v) => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);

// Cada maker tem a sua própria store (personagem, histórico, FPS e modos de visualização).
// Elas são criadas sob demanda e guardadas: sair para a tela inicial e voltar mantém tudo.
const stores = new Map();

function createMakerStore() {
  const viewIds = Object.keys(manifest.sizes);

  const initialSelected = {};
  manifest.categories.forEach((c) => {
    if (c.multiple) {
      initialSelected[c.id] = [];
      return;
    }
    const first = manifest.assets.find((a) => a.category === c.id && !a.custom);
    initialSelected[c.id] = c.required ? first?.id ?? null : null;
  });

  // recentId e handEdited entram no histórico: desfazer volta também ao item certo dos "Recentes"
  const snap = (s) => ({
    selected: s.selected,
    colors: s.colors,
    unlocked: s.unlocked,
    recentId: s.recentId,
    handEdited: s.handEdited,
  });

  // tira da seleção peças que não existem mais (ex.: asset customizado excluído)
  const cleanSelected = (sel) => {
    const out = { ...sel };
    manifest.categories.forEach((c) => {
      const v = out[c.id];
      if (Array.isArray(v)) out[c.id] = v.filter((id) => assetsById[id]);
      else if (v && !assetsById[v])
        out[c.id] = c.required ? manifest.assets.find((a) => a.category === c.id)?.id ?? null : null;
    });
    return out;
  };

  // agrupa alterações rápidas (arrastar o seletor) em um único passo do histórico
  let lastKey = null;
  let lastTime = 0;
  function withHistory(s, key, patch) {
    const now = Date.now();
    const coalesce = key && key === lastKey && now - lastTime < 600;
    lastKey = key;
    lastTime = now;
    return {
      handEdited: true, // o aleatório troca para false
      ...patch,
      past: coalesce ? s.past : [...s.past.slice(-49), snap(s)],
      future: [],
    };
  }

  return create((set) => ({
    selected: initialSelected,
    colors: {},
    unlocked: {},
    activeSlot: null,
    activeCategory: manifest.categories[0]?.id ?? null,
    viewModes: Object.fromEntries(viewIds.map((t) => [t, "animated"])), // "animated" | "static" | "raw"
    fps: Object.fromEntries(viewIds.map((t) => [t, animConfig(t).fps])),
    past: [],
    future: [],
    recentId: newRecentId(), // qual item dos "Recentes" está em edição
    handEdited: false, // o personagem tem escolhas feitas à mão?
    customRev: 0, // muda quando um asset customizado é adicionado/renomeado/removido (re-renderiza a grade)

    // categoria única: troca a peça. categoria múltipla: equipa/desequipa.
    select: (cat, id) =>
      set((s) => {
        let next;
        let equipped = false;
        let removed = []; // peças removidas de propósito (seus pares saem junto)

        if (categoriesById[cat].multiple) {
          const list = idsOf(s.selected[cat]);
          const current = id && equippedVisual(list, id); // a peça pode estar com outro visual
          equipped = id !== null && !current;
          if (id === null) removed = list; // "Remover todos"
          else if (current) removed = [current]; // desligar uma
          const updated = id === null ? [] : current ? list.filter((x) => x !== current) : [...list, id];
          next = { ...s.selected, [cat]: updated };
        } else {
          equipped = id !== null;
          if (id === null && s.selected[cat]) removed = [s.selected[cat]]; // "Nenhum"
          // clicar na peça que já está equipada mantém o visual em uso
          next = { ...s.selected, [cat]: equippedVisual(s.selected[cat], id) ?? id };
        }

        if (removed.length) next = removePairs(next, removed);
        if (equipped) next = applyPairs(next, id, prune(next)); // pares antes do prune; o ifEmpty olha uma cópia podada
        const final = prune(next);

        // pares que entraram agora assumem as cores da peça (ficam iguais)
        let { colors, unlocked } = s;
        if (equipped) {
          const added = addedPairs(s.selected, final, assetsById[id]);
          ({ colors, unlocked } = matchAll(assetsById[id], added, colors, unlocked));
        }
        return withHistory(s, null, { selected: final, colors, unlocked });
      }),

    // troca o visual (original ou alternativo) de uma peça equipada
    setVisual: (id) =>
      set((s) => {
        const selected = matchPairVisuals(swapVisual(s.selected, id), id);
        // pares que trocaram de visual junto assumem as cores da peça
        const changedPairs = addedPairs(s.selected, selected, assetsById[id]);
        const { colors, unlocked } = matchAll(assetsById[id], changedPairs, s.colors, s.unlocked);
        return withHistory(s, null, { selected, colors, unlocked });
      }),

    // move um item na pilha (índice 0 = fundo, último = frente)
    reorderItem: (cat, from, to) =>
      set((s) => {
        const list = [...idsOf(s.selected[cat])];
        if (from === to || from < 0 || to < 0 || from >= list.length || to >= list.length) return s;
        const [item] = list.splice(from, 1);
        list.splice(to, 0, item);
        return withHistory(s, null, { selected: { ...s.selected, [cat]: list } });
      }),

    setColor: (slot, hex) =>
      set((s) => {
        const { colors, unlock } = expandSync({ [slot]: hex });
        return withHistory(s, `color:${slot}`, {
          colors: { ...s.colors, ...colors },
          unlocked: unlock.length
            ? { ...s.unlocked, ...Object.fromEntries(unlock.map((k) => [k, true])) }
            : s.unlocked,
        });
      }),

    toggleLock: (slot) =>
      set((s) => {
        if (s.unlocked[slot]) {
          const { [slot]: _c, ...colors } = s.colors;
          const { [slot]: _u, ...unlocked } = s.unlocked;
          return withHistory(s, null, { colors, unlocked });
        }
        return withHistory(s, null, {
          unlocked: { ...s.unlocked, [slot]: true },
          colors: { ...s.colors, [slot]: resolveSlot(slot, s.colors, s.unlocked) },
        });
      }),

    resetSlot: (slot) =>
      set((s) => {
        const { [slot]: _c, ...colors } = s.colors;
        const { [slot]: _u, ...unlocked } = s.unlocked;
        return withHistory(s, null, { colors, unlocked });
      }),

    resetSlots: (slots) =>
      set((s) => {
        const colors = { ...s.colors };
        const unlocked = { ...s.unlocked };
        slots.forEach((k) => {
          delete colors[k];
          delete unlocked[k];
        });
        return withHistory(s, null, { colors, unlocked });
      }),

    resetColors: () => set((s) => withHistory(s, null, { colors: {}, unlocked: {} })),

    // aplica várias cores de uma vez (presets); sombras indicadas ficam manuais
    applyColors: (newColors, unlockSlots) =>
      set((s) => {
        const { colors, unlock } = expandSync(newColors);
        return withHistory(s, null, {
          colors: { ...s.colors, ...colors },
          unlocked: {
            ...s.unlocked,
            ...Object.fromEntries([...unlockSlots, ...unlock].map((k) => [k, true])),
          },
        });
      }),

    randomize: () =>
      set((s) => {
        const sel = {};
        manifest.categories.forEach((c) => {
          // assets customizados não entram no sorteio
          // (os visuais alternativos são sorteados depois, para não dar mais chance à peça)
          const items = manifest.assets.filter(
            (a) => a.category === c.id && !a.custom && !a.visualOf && supports(a, sel)
          );
          if (c.multiple) {
            const pool = [...items].sort(() => Math.random() - 0.5);
            const n = Math.floor(Math.random() * (Math.min(3, pool.length) + 1));
            sel[c.id] = pool.slice(0, n).map((a) => a.id);
            return;
          }
          if (!items.length) {
            sel[c.id] = null;
            return;
          }
          const skip = !c.required && Math.random() < 0.15;
          sel[c.id] = skip ? null : pick(items).id;
        });

        // peças pareadas
        manifest.categories.forEach((c) => {
          idsOf(sel[c.id]).forEach((id) => Object.assign(sel, applyPairs(sel, id)));
        });

        // visual de cada peça; os pares acompanham (de trás para frente, para a peça principal mandar)
        let final = prune(sel);
        Object.values(final)
          .flatMap(idsOf)
          .forEach((id) => (final = swapVisual(final, pick(visualsOf(id)).id)));
        Object.values(final)
          .flatMap(idsOf)
          .reverse()
          .forEach((id) => (final = matchPairVisuals(final, id)));

        let { colors, unlocked } = randomizeColors(final, s.colors, s.unlocked);

        // pares equipados assumem as cores da peça de origem
        Object.values(final)
          .flatMap(idsOf)
          .forEach((id) => {
            const a = assetsById[id];
            ({ colors, unlocked } = matchAll(a, addedPairs({}, final, a), colors, unlocked));
          });
        // se havia escolhas feitas à mão, o sorteio vira um novo item nos "Recentes"
        const recentId = s.handEdited ? newRecentId() : s.recentId;
        return withHistory(s, null, { selected: final, colors, unlocked, recentId, handEdited: false });
      }),

    // começa do zero; o personagem anterior continua guardado nos "Recentes"
    newCharacter: () =>
      set({
        selected: initialSelected,
        colors: {},
        unlocked: {},
        past: [],
        future: [],
        recentId: newRecentId(),
        handEdited: false,
      }),

    // arquivo carregado = novo item nos "Recentes"; ao reabrir um recente, vem o id dele
    loadCharacter: (data, recentId = newRecentId()) =>
      set((s) => {
        const sel = { ...initialSelected };
        manifest.categories.forEach((c) => {
          const v = data?.selected?.[c.id];
          if (c.multiple) {
            sel[c.id] = idsOf(v).filter(
              (id, i, arr) => assetsById[id]?.category === c.id && arr.indexOf(id) === i
            );
          } else if (v === null && !c.required) sel[c.id] = null;
          else if (assetsById[v]?.category === c.id) sel[c.id] = v;
        });
        const colors = {};
        Object.entries(data?.colors ?? {}).forEach(([k, v]) => {
          if (isHex(v)) colors[k] = v.toLowerCase();
        });
        const unlocked = {};
        Object.keys(data?.unlocked ?? {}).forEach((k) => {
          if (slotParent[k]) unlocked[k] = true;
        });
        return withHistory(s, null, { selected: prune(sel), colors, unlocked, recentId });
      }),

    undo: () =>
      set((s) => {
        if (!s.past.length) return s;
        lastKey = null;
        const prev = s.past[s.past.length - 1];
        return { ...prev, selected: cleanSelected(prev.selected), past: s.past.slice(0, -1), future: [snap(s), ...s.future] };
      }),

    redo: () =>
      set((s) => {
        if (!s.future.length) return s;
        lastKey = null;
        const [next, ...rest] = s.future;
        return { ...next, selected: cleanSelected(next.selected), past: [...s.past, snap(s)], future: rest };
      }),

    touchCustom: () => set((s) => ({ customRev: s.customRev + 1 })),
    setActiveSlot: (slot) => set({ activeSlot: slot }),
    setActiveCategory: (activeCategory) => set({ activeCategory }),
    setViewMode: (type, mode) => set((s) => ({ viewModes: { ...s.viewModes, [type]: mode } })),
    setFps: (type, fps) => set((s) => ({ fps: { ...s.fps, [type]: fps } })),
  }));
}

// Store do maker ativo (manifest.id). Criada na primeira vez que o maker é usado.
function activeStore() {
  const id = manifest.id;
  if (!id) throw new Error("Nenhum maker ativo: use activateMaker() antes de usar a store.");
  if (!stores.has(id)) stores.set(id, createMakerStore());
  return stores.get(id);
}

// Mesma API de antes: useStore(selector) e useStore.getState(); agora sempre do maker ativo.
export function useStore(selector) {
  return activeStore()(selector);
}
useStore.getState = () => activeStore().getState();
useStore.setState = (...args) => activeStore().setState(...args);
