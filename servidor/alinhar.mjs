// Confere a origem dos modelos de um projeto: node servidor/alinhar.mjs lista.json (lista = [{ id, nome, disciplina, pasta }]). Escreve o resultado em JSON.
import { readFileSync } from 'node:fs'; import { gunzipSync } from 'node:zlib'; import { conferir } from './posicao.mjs';
const TIPOS = { Float32Array, Uint8Array }, par4 = (n) => (n + 3) & ~3, abrir = (f) => { const z = gunzipSync(readFileSync(f)); return z.buffer.slice(z.byteOffset, z.byteOffset + z.length); };
const partes = (b) => { const n = new DataView(b).getUint32(0, true), c = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); let o = 4 + par4(n); return c.partes.map(([t, k]) => { const a = new TIPOS[t](b, o, k); o += par4(a.byteLength); return a; }); };
export const carregar = ({ id, nome, disciplina, pasta }) => { const i = JSON.parse(new TextDecoder().decode(abrir(pasta + '/indice'))), [caixas, classes] = partes(abrir(pasta + '/pos')); return { id, nome, disciplina, origem: i.origem, pavs: i.pavs, caixas, classes }; };
if (process.argv[1]?.endsWith('alinhar.mjs') && process.argv[2]) process.stdout.write(JSON.stringify(conferir(JSON.parse(readFileSync(process.argv[2], 'utf8')).map(carregar))));
