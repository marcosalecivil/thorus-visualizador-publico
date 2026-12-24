// Coordenação entre disciplinas, calculada em cima dos modelos federados: endereço pelo pilar, passagens pela estrutura,
// quadro de furos e diferenças entre revisões. Só contas: roda igual no navegador e no Node (testes).
// Peça = { el, pos, idx, i0, ni }, em que el traz tipo, nome, camada, pav, min e max.
import { INSTALACOES } from './camadas.js';

// ---- pilares como eixos da obra ----
const EH_PILAR = /^(PAR|P)[\s.-]?\d+[A-Z]?$/i;
export const nomePilar = (n) => { const t = String(n).trim().split(/[:·]/)[0].trim(); return EH_PILAR.test(t) ? t.toUpperCase().replace(/[\s.-]/g, '') : null; };
export function pilaresDe(els, z) { // os que estão de pé no pavimento de nível z
  const r = new Map(); for (const e of els) { if (e.camada !== 'estrutura' || !/^IfcColumn/i.test(e.tipo) || e.min[1] > z + 1.2 || e.max[1] < z + 0.5) continue; const n = nomePilar(e.nome); if (!n) continue; const a = r.get(n), b = { n, x0: e.min[0], x1: e.max[0], z0: e.min[2], z1: e.max[2], ch: e.ch }; if (!a || (b.x1 - b.x0) * (b.z1 - b.z0) > (a.x1 - a.x0) * (a.z1 - a.z0)) r.set(n, b); }
  return [...r.values()];
}
const longe = (p, x, z) => Math.hypot(Math.max(p.x0 - x, 0, x - p.x1), Math.max(p.z0 - z, 0, z - p.z1)), metro = (v) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' m';
export function endereco(pilares, x, z) {
  const l = pilares.map((p) => ({ p, d: longe(p, x, z), dx: (p.x0 + p.x1) / 2 - x, dz: (p.z0 + p.z1) / 2 - z })).sort((a, b) => a.d - b.d), a = l[0]; if (!a || a.d > 15) return null;
  const b = l.find((q) => q !== a && q.d < 12 && q.dx * a.dx + q.dz * a.dz < -0.35 * Math.hypot(q.dx, q.dz) * Math.hypot(a.dx, a.dz));
  const nm = (p) => p.n + (p.b ? ' (de baixo)' : ''); // pilar que chega por baixo e termina nesta laje: não se vê de cima
  return { pilar: a.p, outro: b?.p ?? null, d: a.d, texto: a.d < 0.08 ? (Math.min(a.p.x1 - a.p.x0, a.p.z1 - a.p.z0) > 1.2 ? `No vão do ${nm(a.p)}` : `Junto ao ${nm(a.p)}`) : b ? `Entre ${nm(a.p)} e ${nm(b.p)}, a ${metro(a.d)} do ${a.p.n}` : `A ${metro(a.d)} do ${nm(a.p)}`, curto: a.d < 0.08 ? a.p.n : `${metro(a.d)} do ${a.p.n}` };
}

// ---- geometria ----
// Eixo de um trecho reto (tubo, duto, eletroduto): direção principal dos vértices, pontas e diâmetro.
export function eixoDe({ pos, idx, i0, ni }) {
  const vs = [...new Set(idx.subarray ? idx.subarray(i0, i0 + ni) : idx.slice(i0, i0 + ni))], n = vs.length; if (n < 6) return null; const c = [0, 0, 0]; for (const v of vs) for (let a = 0; a < 3; a++) c[a] += pos[v * 3 + a] / n;
  const m = [0, 0, 0, 0, 0, 0]; for (const v of vs) { const x = pos[v * 3] - c[0], y = pos[v * 3 + 1] - c[1], z = pos[v * 3 + 2] - c[2]; m[0] += x * x; m[1] += x * y; m[2] += x * z; m[3] += y * y; m[4] += y * z; m[5] += z * z; }
  let d = m[0] >= m[3] && m[0] >= m[5] ? [1, 0.01, 0.01] : m[3] >= m[5] ? [0.01, 1, 0.01] : [0.01, 0.01, 1]; for (let k = 0; k < 24; k++) { const q = [m[0] * d[0] + m[1] * d[1] + m[2] * d[2], m[1] * d[0] + m[3] * d[1] + m[4] * d[2], m[2] * d[0] + m[4] * d[1] + m[5] * d[2]], L = Math.hypot(...q); if (!L) return null; d = q.map((v) => v / L); }
  let t0 = 1e9, t1 = -1e9, u0 = 1e9, u1 = -1e9, w0 = 1e9, w1 = -1e9; const u = Math.abs(d[1]) < 0.9 ? norm([d[2], 0, -d[0]]) : norm([0, -d[2], d[1]]), w = vet(d, u);
  for (const v of vs) { const q = [pos[v * 3] - c[0], pos[v * 3 + 1] - c[1], pos[v * 3 + 2] - c[2]], t = pt(q, d), a = pt(q, u), b = pt(q, w); t0 = Math.min(t0, t); t1 = Math.max(t1, t); u0 = Math.min(u0, a); u1 = Math.max(u1, a); w0 = Math.min(w0, b); w1 = Math.max(w1, b); }
  const o = [0, 1, 2].map((a) => c[a] + (u[a] * (u0 + u1)) / 2 + (w[a] * (w0 + w1)) / 2 + d[a] * t0); return { o, d, L: t1 - t0, larg: u1 - u0, alt: w1 - w0, diam: Math.max(u1 - u0, w1 - w0) };
}
const pt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], vet = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm = (v) => { const L = Math.hypot(...v) || 1; return v.map((x) => x / L); };
// Trechos em que a reta está dentro do sólido: conta entradas e saídas da reta inteira, não só do trecho.
export function dentro({ pos, idx, i0, ni }, o, d) {
  const ts = []; for (let i = i0; i < i0 + ni; i += 3) { const [A, B, C] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3], e1 = [pos[B] - pos[A], pos[B + 1] - pos[A + 1], pos[B + 2] - pos[A + 2]], e2 = [pos[C] - pos[A], pos[C + 1] - pos[A + 1], pos[C + 2] - pos[A + 2]], h = vet(d, e2), k = pt(e1, h); if (Math.abs(k) < 1e-9) continue; const s = [o[0] - pos[A], o[1] - pos[A + 1], o[2] - pos[A + 2]], u = pt(s, h) / k; if (u < -1e-6 || u > 1 + 1e-6) continue; const q = vet(s, e1), v = pt(d, q) / k; if (v < -1e-6 || u + v > 1 + 1e-6) continue; ts.push([pt(e2, q) / k, k > 0 ? 1 : -1]); }
  ts.sort((a, b) => a[0] - b[0]); const l = []; for (const t of ts) if (!l.length || t[0] - l.at(-1)[0] > 1e-3 || t[1] !== l.at(-1)[1]) l.push(t); const r = []; for (let i = 0; i + 1 < l.length; i++) if (l[i][1] !== l[i + 1][1] && l[i + 1][0] - l[i][0] > 0.01) { r.push([l[i][0], l[i + 1][0]]); i++; } return r;
}
const toca = (a, b, f = 0) => [0, 1, 2].every((k) => a.min[k] - f <= b.max[k] && a.max[k] + f >= b.min[k]), meio = (e) => [0, 1, 2].map((k) => (e.min[k] + e.max[k]) / 2), tam = (e) => [0, 1, 2].map((k) => e.max[k] - e.min[k]);
// Grade no plano: cada peça só é comparada com as vizinhas.
function grade(l, passo = 4) { const g = new Map(), cel = (a, b, f) => { for (let x = Math.floor(a[0] / passo); x <= Math.floor(b[0] / passo); x++) for (let z = Math.floor(a[2] / passo); z <= Math.floor(b[2] / passo); z++) f(x + ',' + z); }; for (const q of l) cel(q.el.min, q.el.max, (k) => (g.get(k) ?? g.set(k, []).get(k)).push(q)); return (e, f = 0) => { const s = new Set(); cel(e.min.map((v) => v - f), e.max.map((v) => v + f), (k) => { for (const q of g.get(k) ?? []) if (toca(q.el, e, f)) s.add(q); }); return s; }; }
const EH_TRECHO = /^Ifc(Flow|Pipe|Duct|CableCarrier|Cable)Segment/i, EH_LAJE = /^IfcSlab/i, EH_PECA = /^Ifc(Beam|Slab|Column|Wall)/i;

// ---- passagens: instalação × estrutura × furo ----
// Situação: 'ok' (há furo e o tubo cabe), 'menor' (o furo é menor que o tubo), 'sem' (nenhum furo previsto), 'embutir' (eletroduto de até 50 mm, que entra na forma antes de concretar).
export function passagens(pecas) {
  const est = pecas.filter((p) => p.el.camada === 'estrutura' && EH_PECA.test(p.el.tipo)), furos = pecas.filter((p) => p.el.camada === 'furos'), perto = grade(est), furoPerto = grade(furos), r = [], usados = new Set();
  for (const p of pecas) {
    if (!INSTALACOES.includes(p.el.camada) || !EH_TRECHO.test(p.el.tipo) || /cordoalha|barra chata|cabo nu|captor/i.test(p.el.nome)) continue; const viz = perto(p.el, 0.01); if (!viz.size) continue; const x = eixoDe(p); if (!x || x.L < 0.03 || x.diam > 1.5) continue;
    for (const h of viz) for (const [a, b] of dentro(h, x.o, x.d)) {
      const t0 = Math.max(a, 0), t1 = Math.min(b, x.L), esp = b - a; if (t1 - t0 < Math.min(0.03, esp * 0.3)) continue; const laje = EH_LAJE.test(h.el.tipo), pe = Math.abs(x.d[1]); if (laje ? pe < 0.5 : esp > 1.2) { if (t1 - t0 > 0.5) r.push({ tipo: 'corre', p, h, em: ponto(x, (t0 + t1) / 2), diam: x.diam, comp: t1 - t0, esp }); continue; }
      const em = ponto(x, (a + b) / 2), jaTem = r.find((q) => q.tipo === 'passa' && q.h === h && q.p.el.camada === p.el.camada && Math.hypot(...q.em.map((v, k) => v - em[k])) < Math.max(0.06, x.diam / 2)); if (jaTem) { jaTem.diam = Math.max(jaTem.diam, x.diam); continue; }
      let furo = null, melhor = 1e9; for (const f of furoPerto({ min: em.map((v) => v - 0.02), max: em.map((v) => v + 0.02) }, 0.04)) { const c = meio(f.el), d = Math.hypot(...c.map((v, k) => (v - em[k]) * (Math.abs(x.d[k]) > 0.7 ? 0 : 1))); if (d < melhor) { melhor = d; furo = f; } }
      const q = { tipo: 'passa', p, h, em, dir: x.d, diam: x.diam, larg: x.larg, alt: x.alt, esp, laje, furo }; if (furo) { usados.add(furo); const s = tam(furo.el).filter((_, k) => Math.abs(x.d[k]) < 0.7); q.sit = Math.min(...s) + 0.004 >= Math.min(x.larg, x.alt) && Math.max(...s) + 0.004 >= x.diam ? 'ok' : 'menor'; } else q.sit = p.el.camada === 'eletrica' && x.diam <= 0.051 ? 'embutir' : 'sem'; r.push(q);
    }
  }
  return { lista: r, usados, furos };
}
const ponto = (x, t) => [0, 1, 2].map((k) => x.o[k] + x.d[k] * t);

// ---- quadro de furos: onde abrir, em que peça e com que medida ----
export function quadroFuros(pecas, pilares) {
  const est = pecas.filter((p) => p.el.camada === 'estrutura' && EH_PECA.test(p.el.tipo)), perto = grade(est);
  return pecas.filter((p) => p.el.camada === 'furos').map((f) => {
    const c = meio(f.el), t = tam(f.el), viga = /VIGA/i.test(f.el.nome), laje = /LAJE/i.test(f.el.nome); let dono = null;
    const testar = (k) => { const d = [0, 0, 0]; d[k] = 1; for (const h of perto(f.el, 0.12)) for (const [a, b] of dentro(h, c, d)) if (a < t[k] / 2 + 0.12 && b > -t[k] / 2 - 0.12 && (!dono || Math.abs(a + b) < dono.d)) dono = { h, k, esp: b - a, d: Math.abs(a + b) }; };
    if (!viga) testar(1); if (!dono && !laje) { testar(0); testar(2); } if (!dono) { if (viga) testar(1); else { testar(0); testar(2); } }
    const k = dono?.k ?? (viga ? (t[0] < t[2] ? 0 : 2) : 1), m = [0, 1, 2].filter((q) => q !== k), larg = k === 1 ? Math.max(t[0], t[2]) : t[k === 0 ? 2 : 0], alt = k === 1 ? Math.min(t[0], t[2]) : t[1], h = dono?.h.el, e = endereco(pilares, c[0], c[2]);
    return { f, el: f.el, c, larg, alt, redondo: /CIRC/i.test(f.el.nome), eixo: k, dono: h ?? null, esp: dono?.esp ?? null, end: e, fundo: h && k !== 1 ? f.el.min[1] - h.min[1] : null, topo: h && k !== 1 ? h.max[1] - f.el.max[1] : null };
  });
}

// ---- o que mudou entre duas revisões do mesmo modelo ----
const caixaIgual = (a, b, f) => [0, 1, 2].every((k) => Math.abs(a.min[k] - b.min[k]) <= f && Math.abs(a.max[k] - b.max[k]) <= f), cm = (v) => Math.round(v * 100).toLocaleString('pt-BR');
export function comparar(antes, depois, tol = 0.011) {
  const ch = (e) => [0, 2].map((k) => Math.round((e.min[k] + e.max[k]) / 2)).join(), g = new Map(); for (const e of antes) (g.get(ch(e)) ?? g.set(ch(e), []).get(ch(e))).push(e); const soltos = new Set(antes), novos = [], iguais = [], muda = [];
  const viz = function* (e) { const x = Math.round((e.min[0] + e.max[0]) / 2), z = Math.round((e.min[2] + e.max[2]) / 2); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const q of g.get(x + i + ',' + (z + j)) ?? []) if (soltos.has(q)) yield q; };
  for (const e of depois) { let a = null; for (const q of viz(e)) if (q.tipo === e.tipo && caixaIgual(q, e, tol) && (!a || q.nome === e.nome)) a = q; if (a) { soltos.delete(a); iguais.push(e); if (a.nome !== e.nome && !/:\d+$/.test(e.nome)) muda.push({ antes: a, depois: e, texto: [`Era ${a.nome}`], soNome: true }); } else novos.push(e); }
  // O que sobrou com o mesmo nome e quase no mesmo lugar é a mesma peça, alterada.
  const resto = new Set(novos), pares = []; for (const e of novos) for (const q of soltos) { if (q.tipo !== e.tipo || q.nome.replace(/:\d+$/, '') !== e.nome.replace(/:\d+$/, '')) continue; const a = meio(q), b = meio(e), d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); if (d < 2.5) pares.push([d + tam(e).reduce((s, v, k) => s + Math.abs(v - tam(q)[k]), 0), q, e]); }
  for (const [, q, e] of pares.sort((a, b) => a[0] - b[0])) { if (!soltos.has(q) || !resto.has(e)) continue; soltos.delete(q); resto.delete(e); muda.push({ antes: q, depois: e, texto: diferenca(q, e) }); }
  return { novos: [...resto], sairam: [...soltos], mudaram: muda.filter((m) => !m.soNome), renomeadas: muda.filter((m) => m.soNome), iguais: iguais.length };
}
function diferenca(a, b) {
  const r = [], s = tam(a), t = tam(b), pl = [[s[0], s[2]], [t[0], t[2]]].map((x) => [...x].sort((q, w) => w - q));
  if (Math.abs(pl[0][0] - pl[1][0]) > 0.011) r.push(`comprimento ${cm(pl[0][0])} → ${cm(pl[1][0])} cm`); if (Math.abs(pl[0][1] - pl[1][1]) > 0.011) r.push(`largura ${cm(pl[0][1])} → ${cm(pl[1][1])} cm`); if (Math.abs(s[1] - t[1]) > 0.011) r.push(`altura ${cm(s[1])} → ${cm(t[1])} cm`);
  const ma = meio(a), mb = meio(b), d = Math.hypot(ma[0] - mb[0], ma[2] - mb[2]), v = b.max[1] - a.max[1]; if (!r.length || d > 0.3) { if (d > 0.011) r.push(`andou ${cm(d)} cm`); } if (Math.abs(v) > 0.011) r.push(`${v > 0 ? 'subiu' : 'desceu'} ${cm(Math.abs(v))} cm`); return r.length ? r : ['forma ajustada'];
}
