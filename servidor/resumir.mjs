// Versão para ver de longe: as mesmas peças de cada pavimento, com muito menos triângulos. É o que faz o prédio inteiro caber no tablet e no celular.
// Sai do que já está pronto (c1, c2… viram l1, l2…), sem precisar do IFC. Uso: node servidor/resumir.mjs pasta-leve [outra-pasta…]
import { existsSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'; import { join } from 'node:path'; import { pathToFileURL } from 'node:url'; import { gunzipSync, gzipSync } from 'node:zlib';
import { MeshoptSimplifier as S } from 'meshoptimizer'; import { montar } from '../src/leve.js';
const par4 = (n) => (n + 3) & ~3, TIPOS = { Float32Array, Uint16Array, Uint32Array, Uint8Array };
const OBRA = /^Ifc(Slab|Beam|Column|Wall|Stair|Ramp|Footing|Pile|Member|Plate|Roof|Covering|CurtainWall)/i; // a construção em si: continua exata, só perde o que passa de 1 cm quando é muito detalhada
const CAIXA = [0, 1, 3, 0, 3, 2, 4, 6, 7, 4, 7, 5, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 0, 2, 6, 0, 6, 4, 1, 5, 7, 1, 7, 3];

// Uma peça: p = posições em metros a partir do canto dela, il = triângulos, tam = lados da caixa. Devolve os triângulos que ficam, ou "caixa" quando ela é tão pequena que uma caixinha basta.
export function resumirPeca(p, il, tam, tipo) {
  const obra = OBRA.test(tipo); if (il.length <= (obra ? 300 : 36)) return il; let vol = 0, area = 0;
  for (let i = 0; i < il.length; i += 3) { const [a, b, c] = [il[i] * 3, il[i + 1] * 3, il[i + 2] * 3], ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; area += Math.hypot(nx, ny, nz) / 2; vol += (p[a] * nx + p[a + 1] * ny + p[a + 2] * nz) / 6; }
  // Grossura da peça: o menor lado da caixa engana quando o tubo corre na diagonal, e a conta de volume por área corrige.
  const lados = [...tam].sort((a, b) => a - b), porVolume = area ? (4 * Math.abs(vol)) / area : 0, grossura = porVolume > 0.008 ? Math.min(lados[0], porVolume * 2) : lados[0], pequena = !obra && lados[2] < 0.35, mini = !obra && lados[2] < 0.12;
  // Toda peça continua do tamanho dela: se a simplificação comeu uma ponta (a haste de uma placa, por exemplo), tenta de novo com mais cuidado.
  const inteira = (r) => { const m = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const v of r) for (let a = 0; a < 3; a++) { const x = p[v * 3 + a]; if (x < m[a]) m[a] = x; if (x > m[a + 3]) m[a + 3] = x; } return [0, 1, 2].every((a) => m[a] < 0.04 && m[a + 3] > tam[a] - 0.04); };
  for (const [err, op] of obra ? [[0.01, []]] : [[Math.min(0.03, Math.max(0.008, grossura * 0.3)), ['Prune']], [0.004, ['Prune']], [0.004, []]]) {
    const l = [S.simplify(il, p, 3, 0, err, ['ErrorAbsolute', ...op])[0]]; if (l[0].length > 72 && !obra) l.unshift(S.simplifySloppy(il, p, 3, null, 0, err / (S.getScale(p, 3) || 1))[0]);
    const r = l.filter((x) => x.length >= 12 && x.length < il.length && inteira(x)).sort((x, y) => x.length - y.length)[0]; if (mini && !(r?.length <= 36)) return 'caixa'; if (r) return r; if (pequena) return 'caixa';
  } return il;
}
export function resumirBloco(buf) {
  const n = new DataView(buf).getUint32(0, true), cab = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); let o = 4 + par4(n); const [cx, q, ci, il] = cab.partes.map(([t, k]) => { const a = new TIPOS[t](buf, o, k); o += par4(a.byteLength); return a; });
  const Q = [], C = [], I = []; let v0 = 0, i0 = 0, tri = 0, grande = false;
  const els = cab.els.map(([id, tipo, nome, longo, kv, ki, sis], e) => {
    const tam = [0, 1, 2].map((a) => cx[e * 6 + 3 + a] - cx[e * 6 + a]), k = tam.map((t) => t / 65535), junto = new Map(), dono = [], p = [], ix = new Uint32Array(ki), conta = new Map();
    for (let i = 0; i < ki; i++) { const v = v0 + il[i0 + i], ch = [0, 1, 2].map((a) => Math.round(q[v * 3 + a] * k[a] * 2000)).join(); let m = junto.get(ch); if (m === undefined) { m = dono.length; junto.set(ch, m); dono.push(v); for (let a = 0; a < 3; a++) p.push(q[v * 3 + a] * k[a]); } ix[i] = m; conta.set(ci[v], (conta.get(ci[v]) ?? 0) + 1); }
    const r = ki ? resumirPeca(new Float32Array(p), ix, tam, cab.textos[tipo]) : ix, cor = [...conta].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 0, igual = r === ix; let nv = 0, ni = 0;
    if (r === 'caixa') { for (let v = 0; v < 8; v++) { Q.push(v & 1 ? 65535 : 0, v & 2 ? 65535 : 0, v & 4 ? 65535 : 0); C.push(cor); } for (const i of CAIXA) I.push(i); nv = 8; ni = 36; }
    else if (igual) { for (let v = v0; v < v0 + kv; v++) { Q.push(q[v * 3], q[v * 3 + 1], q[v * 3 + 2]); C.push(ci[v]); } for (let i = i0; i < i0 + ki; i++) I.push(il[i]); nv = kv; ni = ki; }
    else { const usa = new Map(); for (const m of r) { let i = usa.get(m); if (i === undefined) { i = usa.size; usa.set(m, i); const v = dono[m]; Q.push(q[v * 3], q[v * 3 + 1], q[v * 3 + 2]); C.push(ci[v]); } I.push(i); } nv = usa.size; ni = r.length; }
    v0 += kv; i0 += ki; tri += ni / 3; grande ||= nv > 65535; return [id, tipo, nome, longo, nv, ni, sis];
  }); const { partes, ...resto } = cab; return { bloco: montar({ ...resto, els }, [cx, Uint16Array.from(Q), Uint16Array.from(C), grande ? Uint32Array.from(I) : Uint16Array.from(I)]), tri };
}
// A marca "longe" só aparece com todos os pavimentos prontos: antes disso o visualizador usa a versão completa.
export async function resumirPasta(dir) {
  await S.ready; let bytes = 0, tri = 0; for (const f of readdirSync(dir).filter((x) => /^c\d+$/.test(x))) { const b = gunzipSync(readFileSync(join(dir, f))), r = resumirBloco(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)), z = gzipSync(r.bloco, { level: 7 }), saida = join(dir, 'l' + f.slice(1)); writeFileSync(saida + '.parte', z); renameSync(saida + '.parte', saida); bytes += z.length; tri += r.tri; }
  writeFileSync(join(dir, 'longe'), ''); return { bytes, tri };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) for (const d of process.argv.slice(2)) if (existsSync(join(d, 'indice'))) console.log(JSON.stringify(await resumirPasta(d)));
