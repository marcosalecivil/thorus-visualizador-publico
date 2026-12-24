// Formato leve: um bloco por pavimento de cada IFC. Usado pelo conversor (Node) e pelo navegador.
// Bloco = [tamanho do cabeçalho][cabeçalho JSON][caixas f32][posições u16][cor u16][índices u16 ou u32], tudo em gzip.
const par4 = (n) => (n + 3) & ~3;
export function montar(cab, partes) {
  const c = new TextEncoder().encode(JSON.stringify({ ...cab, partes: partes.map((p) => [p.constructor.name, p.length]) })), total = 4 + par4(c.length) + partes.reduce((s, p) => s + par4(p.byteLength), 0);
  const b = new Uint8Array(total); new DataView(b.buffer).setUint32(0, c.length, true); b.set(c, 4); let o = 4 + par4(c.length);
  for (const p of partes) { b.set(new Uint8Array(p.buffer, p.byteOffset, p.byteLength), o); o += par4(p.byteLength); } return b;
}
const TIPOS = { Float32Array, Uint16Array, Uint32Array, Uint8Array };
export function desmontar(buf, desloca = [0, 0, 0]) {
  const n = new DataView(buf).getUint32(0, true), cab = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); let o = 4 + par4(n);
  const [cx, q, ci, il] = cab.partes.map(([t, k]) => { const a = new TIPOS[t](buf, o, k); o += par4(a.byteLength); return a; });
  const nv = q.length / 3, pos = new Float32Array(nv * 3), cor = new Uint8Array(nv * 4), idx = new Uint32Array(il.length), elementos = []; let v0 = 0, i0 = 0;
  cab.els.forEach(([id, tipo, nome, longo, kv, ki, sis], e) => {
    const min = [0, 1, 2].map((a) => cx[e * 6 + a] + desloca[a]), max = [0, 1, 2].map((a) => cx[e * 6 + 3 + a] + desloca[a]), k = [0, 1, 2].map((a) => (max[a] - min[a]) / 65535);
    for (let v = v0; v < v0 + kv; v++) { for (let a = 0; a < 3; a++) pos[v * 3 + a] = min[a] + q[v * 3 + a] * k[a]; const p = cab.cores[ci[v]]; cor[v * 4] = p[0]; cor[v * 4 + 1] = p[1]; cor[v * 4 + 2] = p[2]; cor[v * 4 + 3] = p[3]; }
    for (let i = i0; i < i0 + ki; i++) idx[i] = il[i] + v0;
    elementos.push({ id, tipo: cab.textos[tipo], nome: cab.textos[nome], longo: cab.textos[longo], sis: cab.textos[sis] ?? '', pav: cab.pav, v0, nv: kv, i0, ni: ki, min, max }); v0 += kv; i0 += ki;
  });
  return { elementos, pos, cor, idx };
}
// Peça perdida longe do prédio (sobra de edição no modelo): não entra no enquadramento e a equipe é avisada.
export function semSoltas(els, vao = 30) {
  const fora = new Set(), max = Math.max(1, Math.floor(els.length * 0.003)); if (els.length < 20) return fora;
  for (let a = 0; a < 3; a++) for (const s of [1, -1]) {
    const l = els.filter((e) => !fora.has(e)).sort((x, y) => s * (y.min[a] + y.max[a] - x.min[a] - x.max[a])); // do extremo para dentro
    for (let i = 1; i <= Math.min(max, l.length - 1); i++) { const d = s > 0 ? l[i - 1].min[a] - l[i].max[a] : l[i].min[a] - l[i - 1].max[a]; if (d > vao) { l.slice(0, i).forEach((e) => fora.add(e)); break; } }
  } return fora;
}
// Andares de verdade, para cortar peças altas: níveis a menos de 2 m um do outro contam como o mesmo andar.
export function cotasDeCorte(pavs) { const r = []; for (const { z, i } of pavs.map((p, i) => ({ z: p.z, i })).sort((a, b) => a.z - b.z)) if (!r.length || z - r.at(-1).z >= 2) r.push({ z, i }); return r; }
// Divide por andar a peça que passa de um pavimento e entra ao menos 1 m em outro. e.g = { q, cor, il } já reduzido. Devolve [{ e, pav }].
export function fatiar(e, pav, pavs, cortes) {
  const alt = e.max[1] - e.min[1], so = [{ e, pav }]; if (alt < 4 || cortes.length < 2 || !e.g.il.length || /^Ifc(Slab|Roof|Stair|Ramp|Site|Space)/i.test(e.tipo)) return so;
  const l = cortes.filter((c) => c.z > e.min[1] + 1 && c.z < e.max[1] - 1); if (!l.length) return so; const lim = [e.min[1] - 1, ...l.map((c) => c.z), e.max[1] + 1], base = cortes.findLast((c) => c.z <= e.min[1] + 1) ?? cortes[0], dono = pavs[pav]?.z ?? base.z, k = [0, 1, 2].map((a) => (e.max[a] - e.min[a]) / 65535), P = (v) => [0, 1, 2].map((a) => e.min[a] + e.g.q[v * 3 + a] * k[a]), r = [];
  const corta = (pol, y, s) => { const f = []; for (let i = 0; i < pol.length; i++) { const a = pol[i], b = pol[(i + 1) % pol.length], da = (a[1] - y) * s, db = (b[1] - y) * s; if (da >= 0) f.push(a); if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const t = da / (da - db); f.push([a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t]); } } return f; };
  for (let n = 0; n + 1 < lim.length; n++) {
    const a = lim[n], b = lim[n + 1], vs = [], cor = [], il = [], ja = new Map(), poe = (p, c) => { const ch = p.map((v) => Math.round(v * 5000)).join() + ',' + c; let i = ja.get(ch); if (i === undefined) { i = cor.push(c) - 1; ja.set(ch, i); vs.push(p); } return i; };
    for (let t = 0; t < e.g.il.length; t += 3) { const c = e.g.cor[e.g.il[t]]; let pol = [P(e.g.il[t]), P(e.g.il[t + 1]), P(e.g.il[t + 2])]; if (n && pol.some((p) => p[1] < a)) pol = corta(pol, a, 1); if (n + 2 < lim.length && pol.some((p) => p[1] > b)) pol = corta(pol, b, -1); const ix = pol.map((p) => poe(p, c)); for (let i = 2; i < ix.length; i++) if (ix[0] !== ix[i - 1] && ix[i - 1] !== ix[i] && ix[0] !== ix[i]) il.push(ix[0], ix[i - 1], ix[i]); }
    if (!il.length) continue; const min = [0, 1, 2].map((x) => vs.reduce((m, p) => Math.min(m, p[x]), Infinity)), max = [0, 1, 2].map((x) => vs.reduce((m, p) => Math.max(m, p[x]), -Infinity)), q = new Uint16Array(vs.length * 3); vs.forEach((p, i) => { for (let x = 0; x < 3; x++) q[i * 3 + x] = max[x] > min[x] ? Math.round(((p[x] - min[x]) / (max[x] - min[x])) * 65535) : 0; });
    const z0 = n ? a : -Infinity, z1 = n + 2 < lim.length ? b : Infinity; r.push({ e: { ...e, min, max, g: { q, cor: Uint32Array.from(cor), il: Uint32Array.from(il) } }, pav: dono >= z0 - 0.01 && dono < z1 - 0.01 ? pav : n ? l[n - 1].i : base.i });
  }
  return r.length > 1 ? r : so;
}
export const abrirGzip = async (dados) => new Response(new Blob([dados]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
