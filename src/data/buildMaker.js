import { matchEntry, matchKey } from "./srcKeys.js";

const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const HEX = /^#[0-9a-f]{6}$/i;

// Categoria com "custom": aceita assets enviados pelo usuário.
// custom: true | { required: [views], max, maxFileKB, palette: [...], help }
function normalizeCustom(c, views, thumbView, dependedOn, warn) {
  if (c.custom == null || c.custom === false) return null;
  if (c.dependsOn) {
    warn(`categoria "${c.id}": "custom" não é permitido em categoria com "dependsOn" (ignorado)`);
    return null;
  }
  if (dependedOn.has(c.id)) {
    warn(`categoria "${c.id}": "custom" não é permitido em categoria da qual outras dependem (ignorado)`);
    return null;
  }
  const raw = isObj(c.custom) ? c.custom : {};
  const ids = views.map((v) => v.id);

  let required = Array.isArray(raw.required) ? raw.required.filter((id) => ids.includes(id)) : [ids[0]];
  if (Array.isArray(raw.required)) {
    raw.required.forEach((id) => {
      if (!ids.includes(id)) warn(`categoria "${c.id}": custom.required tem "${id}", que não é uma view`);
    });
  }
  if (!required.length) required = [ids[0]];
  if (!required.includes(thumbView))
    warn(`categoria "${c.id}": inclua a view de miniatura ("${thumbView}") em custom.required, ou a miniatura da peça enviada ficará vazia`);

  let palette = null;
  if (raw.palette != null) {
    if (!Array.isArray(raw.palette)) warn(`categoria "${c.id}": custom.palette deve ser uma lista`);
    else {
      palette = raw.palette
        .filter((p) => {
          const ok = isObj(p) && HEX.test(p.key ?? "") && typeof p.slot === "string" && p.slot;
          if (!ok) warn(`categoria "${c.id}": entrada inválida em custom.palette (precisa de key #rrggbb e slot)`);
          return ok;
        })
        .map((p) => ({ ...p, label: p.label ?? p.slot }));
      if (!palette.length) palette = null;
    }
  }

  return {
    required,
    max: raw.max > 0 ? Math.floor(raw.max) : 20,
    maxFileKB: raw.maxFileKB > 0 ? raw.maxFileKB : 2048,
    palette,
    help: typeof raw.help === "string" ? raw.help : "",
  };
}

// Visuais alternativos ("visuals"): cada um vira uma peça completa, com id "peça@visual".
// O que o visual não define é herdado da peça original. "visualOf" guarda o id da original.
function expandVisuals(asset, warn) {
  const { visuals, ...original } = asset;
  if (visuals == null) return [];
  if (!Array.isArray(visuals)) {
    warn(`"${asset.id}": visuals deve ser uma lista`);
    return [];
  }

  return visuals
    .filter((visual, i) => {
      const ok = visual?.id && visuals.findIndex((v) => v?.id === visual.id) === i;
      if (!ok) warn(`"${asset.id}": visual sem "id" ou com "id" repetido (ignorado)`);
      return ok;
    })
    .map((visual) => {
      const visualName = visual.name ?? visual.id;
      const hasOwnImages = !!(visual.src || visual.layers);
      return {
        ...original,
        id: `${asset.id}@${visual.id}`,
        visualOf: asset.id,
        visualId: visual.id,
        visualName,
        name: `${asset.name} · ${visualName}`,
        src: { ...original.src, ...visual.src }, // só as views informadas mudam
        layers: visual.layers ?? (visual.src ? undefined : original.layers),
        palette: Array.isArray(visual.palette) ? visual.palette : original.palette,
        // com imagens próprias, a miniatura da original não serve mais
        thumbnail: visual.thumbnail ?? (hasOwnImages ? undefined : original.thumbnail),
      };
    });
}

const escapeRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Monta e valida um maker a partir dos arquivos da pasta dele.
// raw = { folder, meta, categories, random, assetFiles: [{ path, data }] }
// Devolve o maker pronto, ou null se for inutilizável (ex.: sem views).
export function buildMaker(raw, warnFn = console.warn) {
  const meta = isObj(raw.meta) ? raw.meta : {};
  const id = String(meta.id ?? raw.folder);
  const warn = (msg) => warnFn(`[maker:${id}] ${msg}`);
  const warned = new Set();
  const warnOnce = (key, msg) => {
    if (warned.has(key)) return;
    warned.add(key);
    warn(msg);
  };

  /* ---------- identidade ---------- */
  let url = String(meta.url ?? `/${id}`);
  if (!url.startsWith("/")) url = `/${url}`;
  if (url === "/" || url === "/*") {
    warn(`url "${url}" é reservada; usando "/${id}"`);
    url = `/${id}`;
  }

  /* ---------- views ---------- */
  const sizes = {};
  const views = [];
  (Array.isArray(meta.views) ? meta.views : []).forEach((v) => {
    if (!isObj(v) || !v.id) return warn(`view sem "id" ignorada`);
    if (sizes[v.id]) return warn(`view "${v.id}" duplicada ignorada`);
    if (!(v.w > 0) || !(v.h > 0)) return warn(`view "${v.id}": "w" e "h" são obrigatórios`);
    // antialiasing: true | { tolerance } -> recolor tolerante (aa) + exibição suavizada
    // smooth: só a exibição suavizada (padrão: igual ao antialiasing)
    let aa = null;
    const aaRaw = v.antialiasing;
    if (aaRaw != null && aaRaw !== false) {
      if (aaRaw !== true && !isObj(aaRaw))
        warn(`view "${v.id}": "antialiasing" deve ser true, false ou { "tolerance": número }`);
      let tolerance = isObj(aaRaw) && aaRaw.tolerance != null ? aaRaw.tolerance : 28;
      if (!(tolerance > 0 && tolerance <= 255)) {
        warn(`view "${v.id}": antialiasing.tolerance deve ficar entre 1 e 255 (usando 28)`);
        tolerance = 28;
      }
      aa = { tolerance };
    }
    if (v.smooth != null && typeof v.smooth !== "boolean") warn(`view "${v.id}": "smooth" deve ser true ou false`);
    const smooth = typeof v.smooth === "boolean" ? v.smooth : !!aa;

    const view = { ...v, label: v.label ?? v.id, aa, smooth };
    sizes[v.id] = view;
    views.push(view);
  });
  if (!views.length) {
    warn(`o maker precisa de pelo menos uma view em maker.json (maker ignorado)`);
    return null;
  }

  let thumbView = views[0].id;
  if (meta.thumbView != null) {
    if (sizes[meta.thumbView]) thumbView = meta.thumbView;
    else warn(`thumbView "${meta.thumbView}" não é uma view; usando "${thumbView}"`);
  }

  views.forEach((sz) => {
    const t = sz.id;
    if (sz.fps != null && !(sz.fps > 0)) warn(`view "${t}": "fps" deve ser maior que 0`);

    if (!sz.frame) {
      if (sz.sequence || sz.fps != null || sz.staticFrame != null)
        warn(`view "${t}": "fps", "sequence" e "staticFrame" são ignorados sem "frame"`);
      return;
    }
    const fw = typeof sz.frame === "number" ? sz.frame : sz.frame.w;
    const fh = typeof sz.frame === "number" ? sz.frame : sz.frame.h;
    if (!fw || !fh) return warn(`view "${t}": "frame" deve ser um número ou { "w", "h" }`);

    if (sz.w % fw || sz.h % fh)
      warn(
        `view "${t}": ${sz.w}×${sz.h} não é divisível por quadros de ${fw}×${fh}.` +
          (typeof sz.frame === "number"
            ? ` "frame": ${sz.frame} é um quadrado; para quadros retangulares use "frame": { "w": ..., "h": ... }`
            : "")
      );
    const cols = Math.floor(sz.w / fw);
    const rows = Math.floor(sz.h / fh);
    (sz.sequence ?? []).forEach((c) => {
      if (!Number.isInteger(c) || c < 0 || c >= cols)
        warn(`view "${t}": "sequence" tem a coluna ${c}, mas só existem as colunas 0 a ${cols - 1}`);
    });
    if (sz.staticFrame != null && !(sz.staticFrame >= 0 && sz.staticFrame < cols))
      warn(`view "${t}": "staticFrame" ${sz.staticFrame} fora das colunas 0 a ${cols - 1}`);
    if (sz.rows != null && (!Array.isArray(sz.rows) || sz.rows.length !== rows))
      warn(`view "${t}": "rows" deve ser uma lista com ${rows} nome(s), um por linha da sheet`);
  });

  /* ---------- categorias ---------- */
  const categories = [];
  const catById = {};
  (Array.isArray(raw.categories) ? raw.categories : []).forEach((c) => {
    if (!c?.id) return warn(`categoria sem "id" ignorada`);
    if (catById[c.id]) return warn(`categoria "${c.id}" duplicada ignorada`);
    const copy = { ...c };
    catById[c.id] = copy;
    categories.push(copy);
  });
  const catIndex = Object.fromEntries(categories.map((c, i) => [c.id, i]));
  categories.forEach((c) => {
    if (!c.dependsOn) return;
    if (!catById[c.dependsOn]) warn(`categoria "${c.id}": dependsOn "${c.dependsOn}" não existe`);
    else if (catIndex[c.dependsOn] > catIndex[c.id])
      warn(`categoria "${c.dependsOn}" precisa vir ANTES de "${c.id}" em categories.json`);
  });

  // custom (envio de assets): normaliza depois de conhecer todas as categorias
  const dependedOn = new Set(categories.map((c) => c.dependsOn).filter(Boolean));
  categories.forEach((c) => {
    c.customCfg = normalizeCustom(c, views, thumbView, dependedOn, warn);
  });

  /* ---------- peças ---------- */
  const assets = [];
  const seen = new Map();
  [...(raw.assetFiles ?? [])]
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
    .forEach(({ path, data }) => {
      const list = Array.isArray(data) ? data : data?.assets ?? [];
      list.forEach((a) => {
        if (!a?.id) return warn(`${path}: peça sem "id" ignorada`);
        if (!catById[a.category]) {
          warn(`${path}: "${a.id}" usa categoria desconhecida "${a.category}" (ignorada)`);
          return;
        }
        if (seen.has(a.id)) {
          warn(`id duplicado "${a.id}" em ${path} (já existe em ${seen.get(a.id)}). Ignorada.`);
          return;
        }
        seen.set(a.id, path);
        const asset = { ...a, palette: Array.isArray(a.palette) ? a.palette : [] };
        assets.push(asset, ...expandVisuals(asset, warn));
      });
    });
  const byId = Object.fromEntries(assets.map((a) => [a.id, a]));

  // nas dependências, um visual alternativo conta como a peça original
  const originals = assets.filter((a) => !a.visualOf);

  /* ---------- validação das peças ---------- */

  // peças de categorias fora da cadeia de dependências (podem aparecer do 2º segmento em diante)
  const siblingsOf = (asset) => {
    const chainCats = new Set();
    for (let c = catById[asset.category]; c && !chainCats.has(c.id); c = catById[c.dependsOn]) chainCats.add(c.id);
    return originals.filter((a) => !chainCats.has(a.category)).map((a) => a.id);
  };

  // todas as cadeias válidas [dependência direta, a dependência dela, ...] de uma peça
  const chainsOf = (asset) => {
    const dep = catById[asset.category].dependsOn;
    if (!dep || !asset.variants) return [[]];
    const siblings = siblingsOf(asset);
    const out = [];
    asset.variants.forEach((variant) => {
      const direct = variant.split("|")[0].trim();
      originals
        .filter((a) => a.category === dep && matchKey(direct, [a.id]) >= 0)
        .forEach((a) => {
          chainsOf(a).forEach((up) => {
            const chain = [a.id, ...up];
            if (matchKey(variant, chain, siblings) >= 0) out.push(chain);
          });
        });
    });
    return out;
  };

  // segmentos das chaves de um mapa: "*", com curinga ou id de peça existente
  const checkKeys = (label, what, map) =>
    Object.keys(map).forEach((key) =>
      key.split("|").forEach((seg) => {
        const sg = seg.trim();
        if (sg !== "*" && !sg.includes("*") && !byId[sg])
          warn(`"${label}": ${what} tem a chave "${key}", mas "${sg}" não é uma peça existente`);
      })
    );

  assets.forEach((a) => {
    const dep = catById[a.category].dependsOn;

    if (a.variants && !dep)
      warn(`"${a.id}" tem "variants", mas a categoria "${a.category}" não tem "dependsOn" (variants será ignorado)`);
    a.variants?.forEach((variant) => {
      variant.split("|").forEach((part, i) => {
        const v = part.trim();
        if (v.includes("*")) return;
        if (!byId[v]) warn(`"${a.id}": variante "${v}" não existe`);
        else if (i === 0 && dep && byId[v].category !== dep)
          warn(`"${a.id}": variante "${v}" é da categoria "${byId[v].category}", mas deveria ser da "${dep}"`);
      });
    });

    Object.entries(a.variantAs ?? {}).forEach(([type, target]) => {
      if (!sizes[type]) warn(`"${a.id}": variantAs.${type} não é uma view válida (${Object.keys(sizes).join(", ")})`);
      if (!byId[target]) warn(`"${a.id}": variantAs.${type} aponta para "${target}", que não existe`);
    });

    // src: views válidas e cobertura das combinações da cadeia de dependências
    const layerDefs = a.layers?.length ? a.layers : [{ name: null, src: a.src }];
    layerDefs.forEach((l) => {
      const label = l.name ? `${a.id} (${l.name})` : a.id;
      Object.entries(l.src ?? {}).forEach(([type, entry]) => {
        if (!sizes[type]) {
          warn(`"${label}": src.${type} não é uma view válida (${Object.keys(sizes).join(", ")})`);
          return;
        }
        if (!entry || typeof entry !== "object") return; // texto ou "" não precisam de mapa
        checkKeys(label, `src.${type}`, entry);

        if (!a.variants) return;
        const seenChains = new Set();
        const missing = [];
        const siblings = siblingsOf(a);
        chainsOf(a).forEach((ids) => {
          const chain = ids.map((id) => byId[id].variantAs?.[type] ?? id);
          const k = chain.join(" | ");
          if (seenChains.has(k)) return;
          seenChains.add(k);
          if (matchEntry(entry, chain, siblings) === undefined) missing.push(k);
        });
        if (missing.length)
          warn(
            `"${label}": src.${type} não tem arquivo para ${missing.length} combinação(ões): ` +
              missing.slice(0, 6).map((m) => `"${m}"`).join(", ") +
              (missing.length > 6 ? ", ..." : "")
          );
      });
    });

    // thumbnail: texto ou mapa
    const t = a.thumbnail;
    if (t != null && typeof t !== "string") {
      if (!isObj(t)) warn(`"${a.id}": thumbnail deve ser um caminho (texto) ou um mapa { chave: caminho }`);
      else checkKeys(a.id, "thumbnail", t);
    }

    // pairs
    Object.entries(a.pairs ?? {}).forEach(([catId, spec]) => {
      const targetId = typeof spec === "string" ? spec : spec?.id;
      if (catId === a.category) warn(`"${a.id}": pairs aponta para a própria categoria "${catId}"`);
      if (!catById[catId]) return warn(`"${a.id}": pairs usa categoria desconhecida "${catId}"`);
      if (!targetId) return warn(`"${a.id}": pairs.${catId} precisa de um id (texto ou { "id": "...", "ifEmpty": true })`);
      if (isObj(spec)) {
        if (spec.ifEmpty != null && typeof spec.ifEmpty !== "boolean")
          warn(`"${a.id}": pairs.${catId}.ifEmpty deve ser true ou false`);
        if (spec.keepOnRemove != null && typeof spec.keepOnRemove !== "boolean")
          warn(`"${a.id}": pairs.${catId}.keepOnRemove deve ser true ou false`);
        if (spec.matchColors != null && typeof spec.matchColors !== "boolean")
          warn(`"${a.id}": pairs.${catId}.matchColors deve ser true ou false`);
      }
      const tg = byId[targetId];
      if (!tg) warn(`"${a.id}": pairs.${catId} aponta para "${targetId}", que não existe`);
      else if (spec.visual && !byId[`${targetId}@${spec.visual}`])
        warn(`"${a.id}": pairs.${catId} pede o visual "${spec.visual}", que não existe em "${targetId}"`);
      else if (tg.category !== catId) warn(`"${a.id}": "${targetId}" é da categoria "${tg.category}", não de "${catId}"`);
    });
  });

  /* ---------- validação dos slots ---------- */
  const allSlots = new Set(assets.flatMap((a) => a.palette.map((p) => p.slot)));
  const isShadow = new Set(assets.flatMap((a) => a.palette.filter((p) => p.parent).map((p) => p.slot)));
  const slotParentSeen = {};

  assets.forEach((a) => {
    const own = new Set(a.palette.map((p) => p.slot));
    a.palette.forEach((p) => {
      const prev = slotParentSeen[p.slot];
      if (!prev) slotParentSeen[p.slot] = { parent: p.parent ?? null, asset: a.id };
      else if (prev.parent !== (p.parent ?? null))
        warnOnce(
          `parent:${p.slot}`,
          `slot "${p.slot}" tem "parent" diferente em "${prev.asset}" (${prev.parent ?? "nenhum"}) e em "${a.id}" (${p.parent ?? "nenhum"}). Use nomes de slot diferentes.`
        );

      if (p.parent && !allSlots.has(p.parent))
        warnOnce(`noparent:${p.slot}`, `slot "${p.slot}": parent "${p.parent}" não existe`);

      [].concat(p.syncTo ?? []).forEach((t) => {
        if (t.includes("*")) {
          const re = new RegExp("^" + t.split("*").map(escapeRe).join(".*") + "$");
          const hit = [...allSlots].some((n) => n !== p.slot && re.test(n) && isShadow.has(n) === !!p.parent);
          if (!hit)
            warnOnce(
              `syncglob:${p.slot}:${t}`,
              `"${a.id}": syncTo "${t}" de "${p.slot}" não casa com nenhum outro slot ${p.parent ? "de sombra" : "principal"}`
            );
          return;
        }
        if (own.has(t))
          warnOnce(`syncown:${a.id}:${p.slot}`, `"${a.id}": syncTo de "${p.slot}" aponta para "${t}", que é da própria peça`);
        else if (!allSlots.has(t))
          warnOnce(`syncnone:${p.slot}:${t}`, `"${a.id}": syncTo de "${p.slot}" aponta para "${t}", que não existe em nenhuma peça`);
      });
    });
  });

  return {
    id,
    name: meta.name ?? id,
    description: meta.description ?? "",
    group: meta.group ?? "Makers",
    icon: meta.icon ?? "",
    order: Number.isFinite(meta.order) ? meta.order : 999,
    url,
    folder: raw.folder,
    thumbView,
    views,
    sizes,
    categories,
    assets,
    random: isObj(raw.random) ? raw.random : {},
  };
}
