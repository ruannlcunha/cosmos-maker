// Recolor de arte com antialiasing: cada pixel é descrito como uma mistura de DUAS cores
// da paleta (ou uma só). Ao trocar as cores, a mesma mistura é refeita com as cores novas.
// Funções puras (sem DOM).

const clamp01 = (v) => Math.max(0, Math.min(1, v));

// keys: [[r,g,b], ...]; tolerance: distância máxima (0-255, no espaço RGB) até a reta entre duas chaves.
// Devolve (r,g,b) => [a, b, t] (t de 0 a 255) ou null se o pixel não parece mistura de chaves.
export function makeBlender(keys, tolerance) {
  const tol2 = tolerance * tolerance;
  const n = keys.length;
  const cache = new Map();

  // retas entre pares de chaves
  const pairs = [];
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const d = [keys[j][0] - keys[i][0], keys[j][1] - keys[i][1], keys[j][2] - keys[i][2]];
      const dd = d[0] * d[0] + d[1] * d[1] + d[2] * d[2];
      if (dd > 0) pairs.push({ i, j, d, dd });
    }
  }

  return (r, g, b) => {
    const ckey = (r << 16) | (g << 8) | b;
    const cached = cache.get(ckey);
    if (cached !== undefined) return cached;

    let best = null;
    let bestErr = Infinity;

    // 1) uma chave só (casa exato ou perto)
    for (let i = 0; i < n; i++) {
      const k = keys[i];
      const e = (r - k[0]) ** 2 + (g - k[1]) ** 2 + (b - k[2]) ** 2;
      if (e < bestErr) {
        bestErr = e;
        best = [i, i, 0];
      }
    }

    // 2) mistura de duas chaves
    for (const { i, j, d, dd } of pairs) {
      const k = keys[i];
      const t = clamp01(((r - k[0]) * d[0] + (g - k[1]) * d[1] + (b - k[2]) * d[2]) / dd);
      if (t <= 0 || t >= 1) continue; // extremos já cobertos pelo caso de uma chave
      const e =
        (r - (k[0] + d[0] * t)) ** 2 + (g - (k[1] + d[1] * t)) ** 2 + (b - (k[2] + d[2] * t)) ** 2;
      if (e < bestErr - 1e-9) {
        bestErr = e;
        best = [i, j, Math.round(t * 255)];
      }
    }

    const hit = bestErr <= tol2 ? best : null;
    cache.set(ckey, hit);
    return hit;
  };
}

// Refaz as cores dos pixels mapeados. index[i] = chave A (255 = pixel fora da paleta);
// indexB/tq (opcionais, modo antialiasing) = chave B e mistura (0-255).
// Devolve uma cópia de "base" (RGBA) recolorida; o alfa nunca muda.
export function recolorPixels(base, count, index, indexB, tq, rgbs) {
  const out = new Uint8ClampedArray(base);
  for (let i = 0; i < count; i++) {
    const a = index[i];
    if (a === 255) continue;
    const o = i * 4;
    const ca = rgbs[a];
    const b = indexB ? indexB[i] : a;
    if (b === a) {
      out[o] = ca[0];
      out[o + 1] = ca[1];
      out[o + 2] = ca[2];
      continue;
    }
    const cb = rgbs[b];
    const t = tq[i] / 255;
    out[o] = ca[0] + (cb[0] - ca[0]) * t;
    out[o + 1] = ca[1] + (cb[1] - ca[1]) * t;
    out[o + 2] = ca[2] + (cb[2] - ca[2]) * t;
  }
  return out;
}
