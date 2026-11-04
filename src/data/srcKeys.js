// Escolhe a entrada de um mapa (src ou thumbnail) para uma "cadeia" de ids:
// [dependência direta, dependência dela, ...]. A chave tem segmentos separados por "|":
//   "arms_down|body_fem_slim"  → arms_down E body_fem_slim
//   "arms_down|*"              → arms_down com qualquer corpo
//   "*|body_fem_*"             → qualquer braço, corpos que começam com body_fem_
//   "body_x" / "*"             → só a dependência direta / qualquer
// Vence a chave mais específica (segmentos da esquerda pesam mais).
// Devolve o valor (pode ser "" = camada vazia) ou undefined se nenhuma chave serve.
const DEPTH = 6;
const escapeRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// 2 = id exato, 1 = curinga dentro do id, 0 = "*", -1 = não casa
function specificity(seg, id) {
  if (seg === "*") return 0;
  if (id === undefined) return -1;
  if (!seg.includes("*")) return seg === id ? 2 : -1;
  const re = new RegExp("^" + seg.split("*").map(escapeRe).join(".*") + "$");
  return re.test(id) ? 1 : -1;
}

export function matchEntry(map, chain) {
  let best;
  let bestScore = -1;
  for (const [key, value] of Object.entries(map)) {
    const segs = key.split("|").map((x) => x.trim());
    if (segs.length > DEPTH) continue;
    let score = 0;
    let ok = true;
    for (let i = 0; i < DEPTH; i++) {
      const sp = specificity(segs[i] ?? "*", chain[i]);
      if (sp < 0) {
        ok = false;
        break;
      }
      score = score * 3 + sp;
    }
    if (ok && score > bestScore) {
      best = value;
      bestScore = score;
    }
  }
  return best;
}