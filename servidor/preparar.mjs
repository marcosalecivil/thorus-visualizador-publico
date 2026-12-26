// Converte um IFC na versão leve: node servidor/preparar.mjs entrada.ifc pasta-de-saida
import { openSync, readSync, closeSync, fstatSync, writeFileSync, mkdirSync, rmSync, renameSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { IfcAPI, LogLevel } from 'web-ifc';
import * as W from 'web-ifc';
import { MeshoptSimplifier as S } from 'meshoptimizer';
import { lerIfc } from '../src/ifc-leitor.js';
import { montar, semSoltas, fatiar, cotasDeCorte } from '../src/leve.js';
import { nomeLimpo } from '../src/grupos.js'; import { resumirPasta } from './resumir.mjs';

const [, , entrada, saida] = process.argv, t0 = Date.now(), ERRO = 0.003, VERSAO = 5; // 3 mm: não se vê na obra e tira a maior parte dos triângulos
const lista = (v) => Array.from({ length: v.size() }, (_, i) => v.get(i)), val = (x) => (x && typeof x === 'object' && 'value' in x ? x.value : x);
const api = new IfcAPI(); await api.Init(undefined, true); api.SetLogLevel(LogLevel.LOG_LEVEL_OFF); await S.ready;
const f = openSync(entrada, 'r'), tam = fstatSync(f).size;
// Lê aos pedaços: arquivos de centenas de MB não passam duas vezes pela memória.
const fonte = (o, n) => { const b = Buffer.allocUnsafe(Math.min(n, Math.max(0, tam - o))); const k = readSync(f, b, 0, b.length, o); return new Uint8Array(b.buffer, b.byteOffset, k); };
const abrir = api.OpenModel.bind(api); api.OpenModel = (_, op) => api.OpenModelFromCallback(fonte, { ...op, MEMORY_LIMIT: 3500 * 1048576 }) ?? abrir(_, op);
let tri0 = 0, tri1 = 0;
const r = lerIfc(api, null, null, undefined, (e, c) => { tri0 += e.ni / 3; e.g = reduzir(c, e); }), m = r.modelo;

function reduzir(c, e) { // junta vértices iguais e simplifica cada elemento em separado; guarda só o que sobra
  const mapa = new Map(), org = [], idx = new Uint32Array(e.ni);
  for (let i = 0; i < e.ni; i++) { const v = c.idx[i], k = `${Math.round(c.pos[v * 3] * 5000)},${Math.round(c.pos[v * 3 + 1] * 5000)},${Math.round(c.pos[v * 3 + 2] * 5000)},${c.cor[v * 4] << 16 | c.cor[v * 4 + 1] << 8 | c.cor[v * 4 + 2]},${c.cor[v * 4 + 3]}`; let n = mapa.get(k); if (n === undefined) { n = org.length; mapa.set(k, n); org.push(v); } idx[i] = n; }
  let fim = idx; if (e.ni > 180) { const p = new Float32Array(org.length * 3); org.forEach((v, n) => { for (let a = 0; a < 3; a++) p[n * 3 + a] = c.pos[v * 3 + a] - e.min[a]; }); [fim] = S.simplify(idx, p, 3, 0, ERRO, ['ErrorAbsolute']); if (!fim.length) fim = idx; }
  const usa = new Map(), vs = [], il = []; for (let i = 0; i < fim.length; i += 3) { const [a, b, d] = [fim[i], fim[i + 1], fim[i + 2]]; if (a === b || b === d || a === d) continue; for (const x of [a, b, d]) { let n = usa.get(x); if (n === undefined) { n = vs.length; usa.set(x, n); vs.push(org[x]); } il.push(n); } }
  const q = new Uint16Array(vs.length * 3), cor = new Uint32Array(vs.length), k = [0, 1, 2].map((a) => 65535 / (e.max[a] - e.min[a] || 1)); vs.forEach((v, n) => { for (let a = 0; a < 3; a++) q[n * 3 + a] = Math.round((c.pos[v * 3 + a] - e.min[a]) * k[a]); cor[n] = (c.cor[v * 4] << 24 | c.cor[v * 4 + 1] << 16 | c.cor[v * 4 + 2] << 8 | c.cor[v * 4 + 3]) >>> 0; });
  return { q, cor, il: Uint32Array.from(il) };
}
function bloco(els, pav) {
  const textos = [], tx = new Map(), cores = [], cr = new Map(), txt = (s) => { let i = tx.get(s); if (i === undefined) { i = textos.push(s) - 1; tx.set(s, i); } return i; }, uso = els.filter((e) => e.g.il.length), nv = uso.reduce((s, e) => s + e.g.cor.length, 0), ni = uso.reduce((s, e) => s + e.g.il.length, 0);
  if (!uso.length) return null; const cab = [], cx = new Float32Array(uso.length * 6), q = new Uint16Array(nv * 3), ci = new Uint16Array(nv), il = new (uso.some((e) => e.g.cor.length > 65535) ? Uint32Array : Uint16Array)(ni); let v0 = 0, i0 = 0;
  uso.forEach((e, n) => { const g = e.g; cab.push([e.id, txt(e.tipo), txt(e.nome), txt(e.longo), g.cor.length, g.il.length, txt(e.sis ?? '')]); cx.set(e.min, n * 6); cx.set(e.max, n * 6 + 3); q.set(g.q, v0 * 3); g.cor.forEach((p, v) => { let i = cr.get(p); if (i === undefined) { i = cores.push([p >>> 24, p >>> 16 & 255, p >>> 8 & 255, p & 255]) - 1; cr.set(p, i); } ci[v0 + v] = i; }); il.set(g.il, i0); v0 += g.cor.length; i0 += g.il.length; }); tri1 += ni / 3;
  return montar({ pav, textos, cores, els: cab }, [cx, q, ci, il]);
}
// Propriedades: percorre as relações uma única vez, em vez de uma busca por elemento.
function propriedades() {
  const de = new Map(), por = (o, p) => (de.get(o) ?? de.set(o, new Set()).get(o)).add(p), guardado = new Map();
  for (const id of lista(api.GetLineIDsWithType(m, W.IFCRELDEFINESBYPROPERTIES))) { const l = api.GetLine(m, id), p = [l.RelatingPropertyDefinition].flat().map(val); for (const o of l.RelatedObjects ?? []) p.forEach((x) => por(val(o), x)); }
  for (const id of lista(api.GetLineIDsWithType(m, W.IFCRELDEFINESBYTYPE))) { const l = api.GetLine(m, id), p = (api.GetLine(m, val(l.RelatingType))?.HasPropertySets ?? []).map(val); for (const o of l.RelatedObjects ?? []) p.forEach((x) => por(val(o), x)); }
  const ler = (id) => { if (guardado.has(id)) return guardado.get(id); let g = null; try { const ps = api.GetLine(m, id), it = (ps.HasProperties ?? ps.Quantities ?? []).map((h) => { const p = api.GetLine(m, val(h)), ch = Object.keys(p).find((k) => /Value$/.test(k) && p[k] != null), v = ch && val(p[ch]); return v == null || typeof v === 'object' || v === '' ? null : [String(val(p.Name)), typeof v === 'number' ? v.toLocaleString('pt-BR', { maximumFractionDigits: 3 }) : String(v)]; }).filter(Boolean); if (it.length) g = { nome: String(val(ps.Name) ?? 'Propriedades'), itens: it }; } catch { /* conjunto ilegível: fica de fora */ } guardado.set(id, g); return g; };
  return (els) => { const conj = [], ic = new Map(), por = {}; for (const e of els) { const l = []; for (const id of de.get(e.id) ?? []) { const g = ler(id); if (!g) continue; let i = ic.get(id); if (i === undefined) { i = conj.push(g) - 1; ic.set(id, i); } l.push(i); } if (l.length) por[e.id] = l; } return { conj, por }; };
}
if (!r.corpo.elementos.length) { console.error('o modelo não tem nenhuma peça desenhada'); process.exit(1); } // vazio nunca entra no lugar de um modelo bom
const tmp = saida + '.parte'; rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp, { recursive: true });
const soltas = semSoltas(r.corpo.elementos), caixa = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const e of r.corpo.elementos) if (!soltas.has(e)) for (let a = 0; a < 3; a++) { caixa[a] = Math.min(caixa[a], e.min[a]); caixa[a + 3] = Math.max(caixa[a + 3], e.max[a]); }
const pavs = r.pavs, onde = (e) => { if (e.pav >= 0) return e.pav; let p = 0, z = -1e9; pavs.forEach((q, i) => { if (q.z <= e.min[1] + 0.3 && q.z > z) { z = q.z; p = i; } }); return p; };
// Prumada, duto ou pilar desenhado como peça única: cada andar recebe o seu trecho, com a mesma identidade.
const cortes = cotasDeCorte(pavs), grupos = new Map(); for (const [t, c] of [['c', r.corpo], ['e', r.espacos]]) for (const e of c.elementos) for (const f of t === 'c' && !soltas.has(e) ? fatiar(e, onde(e), pavs, cortes) : [{ e, pav: onde(e) }]) { const g = grupos.get(f.pav) ?? grupos.set(f.pav, { c: [], e: [] }).get(f.pav); g[t].push(f.e); }
const props = propriedades(), blocos = []; let bytes = 0;
for (const [p, g] of [...grupos].sort((a, b) => a[0] - b[0])) {
  const c = bloco(g.c, p), e = bloco(g.e, p), it = { pav: p, elementos: g.c.length };
  const grava = (nome, d) => { const z = gzipSync(d, { level: 7 }); writeFileSync(`${tmp}/${nome}`, z); bytes += z.length; return z.length; };
  if (c) it.c = grava(`c${p}`, c); if (e) it.e = grava(`e${p}`, e); it.p = grava(`p${p}`, JSON.stringify(props(g.c))); blocos.push(it);
}
// Resumo das posições: a caixa de cada elemento e se é parede (1), pilar (2), peça de teto (3) ou outro. É o que a conferência de origem lê.
{ const el = r.corpo.elementos, cx = new Float32Array(el.length * 6), cl = new Uint8Array(el.length); el.forEach((e, i) => { cx.set(e.min, i * 6); cx.set(e.max, i * 6 + 3); cl[i] = /^IfcWall/i.test(e.tipo) ? 1 : /^IfcColumn/i.test(e.tipo) ? 2 : /^Ifc(LightFixture|Lamp|AirTerminal|FireSuppression|Covering)/i.test(e.tipo) ? 3 : 0; }); writeFileSync(`${tmp}/pos`, gzipSync(montar({}, [cx, cl]))); }
// Catálogo: o que existe em cada pavimento, sem precisar baixar o modelo. Alimenta a busca e a lista de sistemas.
const cat = new Map(); for (const e of r.corpo.elementos) { const n = nomeLimpo(e.nome), k = `${e.tipo}|${e.sis}|${n}`, c = cat.get(k) ?? cat.set(k, [e.tipo, n, e.sis ?? '', {}, e.nome]).get(k), p = onde(e); c[3][p] = (c[3][p] ?? 0) + 1; }
const ambientes = r.espacos.elementos.map((e) => [e.longo || e.nome, onde(e), +((e.min[0] + e.max[0]) / 2).toFixed(2), +((e.min[2] + e.max[2]) / 2).toFixed(2)]);
writeFileSync(`${tmp}/indice`, gzipSync(JSON.stringify({ versao: VERSAO, origem: r.origem, caixa, pavs, blocos, elementos: r.corpo.elementos.length, triangulos: tri1, catalogo: [...cat.values()], ambientes, soltas: [...soltas].slice(0, 200).map((e) => [e.id, e.nome, onde(e), e.min.map((v, a) => +((v + e.max[a]) / 2).toFixed(1))]) }))); writeFileSync(`${tmp}/v${VERSAO}`, '');
try { await resumirPasta(tmp); } catch (e) { console.error('sem a versão resumida: ' + e.message); } // sem ela o modelo abre do mesmo jeito, só pesa mais no prédio inteiro
rmSync(saida, { recursive: true, force: true }); renameSync(tmp, saida); closeSync(f);
console.log(JSON.stringify({ mb: +(tam / 1048576).toFixed(1), leveMB: +(bytes / 1048576).toFixed(2), elementos: r.corpo.elementos.length, triangulos: [tri0, tri1], pavs: pavs.length, segundos: +((Date.now() - t0) / 1000).toFixed(1), memoriaMB: Math.round(process.resourceUsage().maxRSS / 1024) }));
