// Confere a origem dos modelos de um projeto: node servidor/alinhar.mjs lista.json (lista = [{ id, nome, disciplina, pasta }]). Escreve o resultado em JSON.
import { readFileSync } from 'node:fs'; import { gunzipSync } from 'node:zlib'; import { conferir } from './posicao.mjs'; import { ajustar, girar } from '../src/leve.js';
const TIPOS = { Float32Array, Uint8Array }, par4 = (n) => (n + 3) & ~3, abrir = (f) => { const z = gunzipSync(readFileSync(f)); return z.buffer.slice(z.byteOffset, z.byteOffset + z.length); };
const partes = (b) => { const n = new DataView(b).getUint32(0, true), c = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); let o = 4 + par4(n); return c.partes.map(([t, k]) => { const a = new TIPOS[t](b, o, k); o += par4(a.byteLength); return a; }); };
// Com giro, só o resumo das caixas está à mão: o centro gira exato, e os lados saem da conta inversa, supondo a peça alinhada com o prédio depois de girada.
function girarCaixas(cx, g) {
  const R = girar(g), c = Math.abs(Math.cos((g * Math.PI) / 180)), s = Math.abs(Math.sin((g * Math.PI) / 180)), det = c * c - s * s, r = Float32Array.from(cx);
  for (let i = 0; i < r.length; i += 6) { const A = cx[i + 3] - cx[i], B = cx[i + 5] - cx[i + 2], [x, z] = R((cx[i] + cx[i + 3]) / 2, (cx[i + 2] + cx[i + 5]) / 2); let X = (A * c - B * s) / det, Z = (B * c - A * s) / det; if (!(X > 0 && Z > 0)) { X = A * c + B * s; Z = A * s + B * c; } r[i] = x - X / 2; r[i + 3] = x + X / 2; r[i + 2] = z - Z / 2; r[i + 5] = z + Z / 2; } return r;
}
export const carregar = ({ id, nome, disciplina, pasta, ajuste }) => { const i = ajustar(JSON.parse(new TextDecoder().decode(abrir(pasta + '/indice'))), ajuste), [caixas, classes] = partes(abrir(pasta + '/pos')), dy = ajuste?.[1] ?? 0; return { id, nome, disciplina, origem: i.origem, pavs: i.pavs.map((p) => ({ ...p, z: p.z - dy })), caixas: i.giro ? girarCaixas(caixas, i.giro) : caixas, classes }; };
if (process.argv[1]?.endsWith('alinhar.mjs') && process.argv[2]) process.stdout.write(JSON.stringify(conferir(JSON.parse(readFileSync(process.argv[2], 'utf8')).map(carregar))));
