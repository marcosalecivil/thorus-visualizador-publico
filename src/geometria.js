// Contas do 3D feitas direto nos vetores do modelo, sem objeto por triângulo: arestas que aparecem, o que uma reta encontra e o índice só com as peças ligadas.
const COS = Math.cos((32 * Math.PI) / 180), potencia = (n) => 1 << (32 - Math.clz32(Math.max(15, n)));
const vazio = () => ({ n: 0, m: 0, cabV: null, proxV: null, igual: null, qx: null, qy: null, qz: null, cabE: null, proxE: null, ea: null, eb: null, ia: null, ib: null, nt: null, nE: null, viva: null }); let W = vazio();
export const largarRascunho = () => { W = vazio(); }; // terminou a fila: devolve a memória de trabalho
const caber = (nv, ni) => {
  if (nv >= W.n) { const k = potencia(nv), I = () => new Int32Array(k); Object.assign(W, { n: k, cabV: new Int32Array(k * 2), proxV: I(), igual: I(), qx: I(), qy: I(), qz: I() }); }
  if (ni >= W.m) { const k = potencia(ni), I = () => new Int32Array(k); Object.assign(W, { m: k, cabE: I(), proxE: I(), ea: I(), eb: I(), ia: I(), ib: I(), nt: I(), nE: new Float32Array(k), viva: new Uint8Array(k) }); }
};
// Arestas de uma peça: quinas (faces a mais de 32° uma da outra) e bordas soltas. Vértices no mesmo décimo de milímetro contam como um. Entrega pares de vértices em poe(a, b).
export function quinas(pos, idx, v0, nv, i0, ni, poe) {
  caber(nv, ni); const { cabV, proxV, igual, qx, qy, qz, cabE, proxE, ea, eb, ia, ib, nt, nE, viva } = W, mv = potencia(nv) * 2 - 1, me = potencia(ni) - 1; cabV.fill(-1, 0, mv + 1); cabE.fill(-1, 0, me + 1); let tri = 0, k = 0;
  for (let v = 0, p = v0 * 3; v < nv; v++, p += 3) {
    const x = Math.round(pos[p] * 1e4), y = Math.round(pos[p + 1] * 1e4), z = Math.round(pos[p + 2] * 1e4), h = (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & mv; let q = cabV[h]; while (q >= 0 && (qx[q] !== x || qy[q] !== y || qz[q] !== z)) q = proxV[q];
    if (q >= 0) { igual[v] = q; continue; } qx[v] = x; qy[v] = y; qz[v] = z; igual[v] = v; proxV[v] = cabV[h]; cabV[h] = v;
  }
  const casa = (a, b) => (Math.imul(a, 73856093) ^ Math.imul(b, 19349663)) & me, acha = (a, b) => { let e = cabE[casa(a, b)]; while (e >= 0 && (ea[e] !== a || eb[e] !== b)) e = proxE[e]; return e; };
  for (let t = i0, f = i0 + ni; t < f; t += 3) {
    const A = idx[t], B = idx[t + 1], C = idx[t + 2], a = igual[A - v0], b = igual[B - v0], c = igual[C - v0]; if (a === b || b === c || c === a) continue;
    const bx = pos[B * 3], by = pos[B * 3 + 1], bz = pos[B * 3 + 2], ux = pos[C * 3] - bx, uy = pos[C * 3 + 1] - by, uz = pos[C * 3 + 2] - bz, wx = pos[A * 3] - bx, wy = pos[A * 3 + 1] - by, wz = pos[A * 3 + 2] - bz;
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const L = Math.sqrt(nx * nx + ny * ny + nz * nz); if (L > 0) { nx /= L; ny /= L; nz /= L; } nE[tri] = nx; nE[tri + 1] = ny; nE[tri + 2] = nz;
    for (let j = 0; j < 3; j++) {
      const p = j === 0 ? a : j === 1 ? b : c, q = j === 0 ? b : j === 1 ? c : a, P = j === 0 ? A : j === 1 ? B : C, Q = j === 0 ? B : j === 1 ? C : A, r = acha(q, p); // na face vizinha a mesma aresta anda no sentido contrário
      if (r >= 0 && viva[r]) { const m = nt[r]; if (nx * nE[m] + ny * nE[m + 1] + nz * nE[m + 2] <= COS) poe(P, Q); viva[r] = 0; }
      else if (acha(p, q) < 0) { const h = casa(p, q); ea[k] = p; eb[k] = q; ia[k] = P; ib[k] = Q; nt[k] = tri; viva[k] = 1; proxE[k] = cabE[h]; cabE[h] = k++; }
    } tri += 3;
  }
  for (let e = 0; e < k; e++) if (viva[e]) poe(ia[e], ib[e]);
}
// Copia para "saida" só os trechos das peças com a situação pedida. ini[i] é onde começa a peça i. Devolve quantos índices entraram.
export function compor(ix, ini, st, qual, saida) {
  let n = 0; for (let i = 0; i < st.length; ) { if (st[i] !== qual) { i++; continue; } let f = i + 1; while (f < st.length && st[f] === qual) f++; const a = ini[i], b = ini[f]; saida.set(ix.subarray(a, b), n); n += b - a; i = f; } return n;
}
// Peça de muitos triângulos (bomba, transformador) é procurada em pedaços, cada um com a sua caixa. A conta é feita uma vez, no primeiro toque que chega nela.
const PEDACO = 1536;
function pedacos(g, i) {
  const m = (g.peds ??= new Map()), ja = m.get(i); if (ja) return ja; const { ix, pos } = g, a = g.ini[i], b = g.ini[i + 1], c = new Float32Array(Math.ceil((b - a) / PEDACO) * 6);
  for (let k = 0, t = a; t < b; k += 6, t += PEDACO) { let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity; for (let q = t, f = Math.min(b, t + PEDACO); q < f; q++) { const p = ix[q] * 3, x = pos[p], y = pos[p + 1], z = pos[p + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; } c[k] = x0 - 0.002; c[k + 1] = y0 - 0.002; c[k + 2] = z0 - 0.002; c[k + 3] = x1 + 0.002; c[k + 4] = y1 + 0.002; c[k + 5] = z1 + 0.002; }
  m.set(i, c); return c;
}
// Primeira coisa que uma reta encontra. Olha antes a caixa de cada peça, da mais próxima para a mais distante, e só conta triângulo onde a reta passa.
// grupos: { ix, ini, cx, st, pos, tudo: [6 números] }. passa(x, y, z, g) recusa o que está cortado. Devolve { g, i, t, d, p, n } ou null.
export function raiar(grupos, o, dir, { min = 0, max = Infinity, passa = null, apagadas = false } = {}) {
  const [ox, oy, oz] = o, [dx, dy, dz] = dir, inv = (v) => 1 / (Math.abs(v) < 1e-20 ? 1e-20 : v), ux = inv(dx), uy = inv(dy), uz = inv(dz), l = []; let perto = max, r = null;
  const entra = (c, k) => { // distância até a caixa, ou -1 se a reta passa fora
    let a = (c[k] - ox) * ux, b = (c[k + 3] - ox) * ux, t0 = a < b ? a : b, t1 = a < b ? b : a; a = (c[k + 1] - oy) * uy; b = (c[k + 4] - oy) * uy; if (a > b) { const q = a; a = b; b = q; } if (a > t0) t0 = a; if (b < t1) t1 = b; if (t0 > t1) return -1;
    a = (c[k + 2] - oz) * uz; b = (c[k + 5] - oz) * uz; if (a > b) { const q = a; a = b; b = q; } if (a > t0) t0 = a; if (b < t1) t1 = b; return t0 > t1 || t1 < 0 ? -1 : t0 > 0 ? t0 : 0;
  };
  for (const g of grupos) { if (entra(g.tudo, 0) < 0) continue; for (let i = 0, k = 0; i < g.st.length; i++, k += 6) { if (!apagadas && g.st[i] !== 1) continue; const t = entra(g.cx, k); if (t >= 0 && t <= perto) l.push({ t, g, i }); } }
  l.sort((a, b) => a.t - b.t);
  const trecho = (g, i, a, b) => {
    const { ix, pos } = g;
    for (let t = a; t < b; t += 3) {
      const A = ix[t] * 3, B = ix[t + 1] * 3, C = ix[t + 2] * 3, ax = pos[A], ay = pos[A + 1], az = pos[A + 2], ex = pos[B] - ax, ey = pos[B + 1] - ay, ez = pos[B + 2] - az, fx = pos[C] - ax, fy = pos[C + 1] - ay, fz = pos[C + 2] - az, nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx;
      let D = dx * nx + dy * ny + dz * nz, s = 1; if (D < 0) { s = -1; D = -D; } else if (!(D > 0)) continue; const qx = ox - ax, qy = oy - ay, qz = oz - az;
      const u = s * (dx * (qy * fz - qz * fy) + dy * (qz * fx - qx * fz) + dz * (qx * fy - qy * fx)); if (u < 0) continue; const v = s * (dx * (ey * qz - ez * qy) + dy * (ez * qx - ex * qz) + dz * (ex * qy - ey * qx)); if (v < 0 || u + v > D) continue;
      const d = (-s * (qx * nx + qy * ny + qz * nz)) / D; if (!(d > min) || !(d < perto)) continue; const x = ox + dx * d, y = oy + dy * d, z = oz + dz * d; if (passa && !passa(x, y, z, g)) continue; perto = d; const L = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; r = { g, i, t, d, p: [x, y, z], n: [nx / L, ny / L, nz / L] };
    }
  };
  for (const { t, g, i } of l) { if (t > perto) break; const a = g.ini[i], b = g.ini[i + 1]; if (b - a <= PEDACO * 2) { trecho(g, i, a, b); continue; } const c = pedacos(g, i); for (let k = 0, q = a; q < b; k += 6, q += PEDACO) { const e = entra(c, k); if (e >= 0 && e <= perto) trecho(g, i, q, Math.min(b, q + PEDACO)); } }
  return r;
}
