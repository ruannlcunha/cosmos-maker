// Compara chaves (de src, thumbnail e variants) com uma "cadeia" de ids:
// [dependência direta, dependência dela, ...]. A chave tem segmentos separados por "|":
//   "arms_down|body_fem_slim"  → arms_down E body_fem_slim
//   "arms_down|*"              → arms_down com qualquer corpo
//   "*|body_fem_*"             → qualquer braço, corpos que começam com body_fem_
//   "body_x" / "*"             → só a dependência direta / qualquer
// Do 2º segmento em diante também vale qualquer outra peça equipada ("others"), então uma
// peça que depende do corpo pode usar "body_masc_strong|arms_strong".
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

// Pontuação da chave (quanto mais específica, maior), ou -1 se não casa.
export function matchKey(key, chain, others = []) {
  const segs = key.split("|").map((x) => x.trim());
  if (segs.length > DEPTH) return -1;
  let score = 0;
  for (let i = 0; i < DEPTH; i++) {
    const seg = segs[i] ?? "*";
    let sp = specificity(seg, chain[i]);
    if (i > 0) sp = Math.max(sp, ...others.map((id) => specificity(seg, id)));
    if (sp < 0) return -1;
    score = score * 3 + sp;
  }
  return score;
}

export function matchEntry(map, chain, others) {
  let best;
  let bestScore = -1;
  for (const [key, value] of Object.entries(map)) {
    const score = matchKey(key, chain, others);
    if (score > bestScore) {
      best = value;
      bestScore = score;
    }
  }
  return best;
}