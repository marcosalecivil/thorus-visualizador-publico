// Formato leve: um bloco por pavimento de cada IFC. Usado pelo conversor (Node) e pelo navegador.
// Bloco = [tamanho do cabeçalho][cabeçalho JSON][caixas f32][posições u16][cor u16][índices u16 ou u32], tudo em gzip.
const par4 = (n) => (n + 3) & ~3;
export function montar(cab, partes) {
  const c = new TextEncoder().encode(JSON.stringify({ ...cab, partes: partes.map((p) => [p.constructor.name, p.length]) })), total = 4 + par4(c.length) + partes.reduce((s, p) => s + par4(p.byteLength), 0);
  const b = new Uint8Array(total); new DataView(b.buffer).setUint32(0, c.length, true); b.set(c, 4); let o = 4 + par4(c.length);
  for (const p of partes) { b.set(new Uint8Array(p.buffer, p.byteOffset, p.byteLength), o); o += par4(p.byteLength); } return b;
}
// Correção de posição anotada pela equipe: [leste, cima, sul, giro], em metros e graus no sentido horário visto de cima. O giro é em volta do ponto zero do arquivo, e depois vem o deslocamento.
// Vale só aqui: o arquivo do modelo continua como veio. "base" é a origem que está no arquivo.
export const girar = (g = 0) => { const c = Math.cos((g * Math.PI) / 180), s = Math.sin((g * Math.PI) / 180); return (x, z) => [x * c - z * s, x * s + z * c]; };
export function ajustar(ix, aj) {
  if (!aj) return { ...ix, base: ix.origem }; const [dx, dy, dz, giro = 0] = aj, R = girar(giro), [ox, oz] = R(ix.origem[0], ix.origem[2]), P = ([x, y, z]) => { const [a, b] = R(x, z); return [a, y, b]; };
  const caixa = ix.caixa && (() => { const [a, b, c, d, e, f] = ix.caixa, q = [[a, c], [a, f], [d, c], [d, f]].map(([x, z]) => R(x, z)), xs = q.map((p) => p[0]), zs = q.map((p) => p[1]); return a > d ? ix.caixa : [Math.min(...xs), b + dy, Math.min(...zs), Math.max(...xs), e + dy, Math.max(...zs)]; })();
  return { ...ix, giro, base: ix.origem, origem: [ox + dx, ix.origem[1] + dy, oz + dz], pavs: ix.pavs.map((p) => ({ ...p, z: p.z + dy })), ...(caixa ? { caixa } : {}), ...(ix.ambientes ? { ambientes: ix.ambientes.map(([n, p, x, z]) => [n, p, ...R(x, z)]) } : {}), ...(ix.soltas ? { soltas: ix.soltas.map(([id, nome, pav, p]) => [id, nome, pav, P(p).map((v, a) => v + [dx, dy, dz][a])]) } : {}) };
}
const TIPOS = { Float32Array, Uint16Array, Uint32Array, Uint8Array };
// Prédio que não cabe nem resumido: de longe, as peças miúdas (parafuso, luva, caixinha) deixam de ser desenhadas. Continuam na lista e voltam quando a pessoa chega perto.
export const semMiudas = (d, lado = 0.3) => { for (const e of d.elementos) if (e.max.every((v, a) => v - e.min[a] < lado)) e.ni = 0; return d; };
export function desmontar(buf, desloca = [0, 0, 0], giro = 0) {
  const n = new DataView(buf).getUint32(0, true), cab = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); let o = 4 + par4(n);
  const [cx, q, ci, il] = cab.partes.map(([t, k]) => { const a = new TIPOS[t](buf, o, k); o += par4(a.byteLength); return a; });
  const nv = q.length / 3, pos = new Float32Array(nv * 3), cor = new Uint8Array(nv * 4), idx = new (nv > 65535 ? Uint32Array : Uint16Array)(il.length), elementos = [], R = giro ? girar(giro) : null, tons = Uint8Array.from(cab.cores.flat()), [dx, dy, dz] = desloca; let v0 = 0, i0 = 0; // são milhões de voltas no celular: contas soltas, sem criar nada dentro do laço
  cab.els.forEach(([id, tipo, nome, longo, kv, ki, sis], e) => {
    const b = e * 6, min = [cx[b] + dx, cx[b + 1] + dy, cx[b + 2] + dz], max = [cx[b + 3] + dx, cx[b + 4] + dy, cx[b + 5] + dz], [x0, y0, z0] = min, kx = (max[0] - x0) / 65535, ky = (max[1] - y0) / 65535, kz = (max[2] - z0) / 65535;
    for (let v = v0, p = v0 * 3, c = v0 * 4, f = v0 + kv; v < f; v++, p += 3, c += 4) { pos[p] = x0 + q[p] * kx; pos[p + 1] = y0 + q[p + 1] * ky; pos[p + 2] = z0 + q[p + 2] * kz; const t = ci[v] * 4; cor[c] = tons[t]; cor[c + 1] = tons[t + 1]; cor[c + 2] = tons[t + 2]; cor[c + 3] = tons[t + 3]; }
    if (R) { min[0] = min[2] = Infinity; max[0] = max[2] = -Infinity; for (let v = v0 * 3; v < (v0 + kv) * 3; v += 3) { const [x, z] = R(pos[v] - desloca[0], pos[v + 2] - desloca[2]); pos[v] = x + desloca[0]; pos[v + 2] = z + desloca[2]; for (const a of [0, 2]) { if (pos[v + a] < min[a]) min[a] = pos[v + a]; if (pos[v + a] > max[a]) max[a] = pos[v + a]; } } }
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
// iPad e iPhone com iOS até 16.3 não sabem abrir gzip: aí entra o descompactador que já vem com o three.
export const abrirGzip = async (dados) => { const b = new Blob([dados]); if (globalThis.DecompressionStream) return new Response(b.stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); const { gunzipSync } = await import('three/examples/jsm/libs/fflate.module.js'); return gunzipSync(new Uint8Array(await b.arrayBuffer())).slice().buffer; };
