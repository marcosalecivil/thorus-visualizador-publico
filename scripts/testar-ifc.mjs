import { readFileSync, readdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { IfcAPI } from 'web-ifc';
import { lerIfc, lerPropriedades, unificarPavimentos } from '../src/ifc-leitor.js';
import { camadaDe, disciplinaDoArquivo } from '../src/camadas.js';
const pasta = new URL('../public/modelos/', import.meta.url), api = new IfcAPI(); await api.Init();
let origem = null; const arqs = [], cont = {};
for (const f of readdirSync(pasta).filter((f) => f.endsWith('.ifc'))) {
  const t = performance.now(), d = disciplinaDoArquivo(f), r = lerIfc(api, new Uint8Array(readFileSync(new URL(f, pasta))), origem); origem = r.origem;
  const b = [0, 1, 2].map((e) => [Math.min(...r.corpo.elementos.map((x) => x.min[e])).toFixed(2), Math.max(...r.corpo.elementos.map((x) => x.max[e])).toFixed(2)].join('..'));
  console.log(f.padEnd(8), d.padEnd(10), String(r.corpo.elementos.length).padStart(4), 'elementos', String(r.espacos.elementos.length).padStart(3), 'ambientes', String(r.corpo.idx.length / 3).padStart(6), 'triângulos', b.join(' | '), (performance.now() - t).toFixed(0) + ' ms');
  assert.ok(r.corpo.elementos.every((e) => e.pav >= 0), 'elemento sem pavimento em ' + f);
  for (const e of r.corpo.elementos) { const c = camadaDe(e.tipo, d); cont[c] = (cont[c] ?? 0) + 1; }
  arqs.push({ f, ...r, prioridade: d === 'arq' ? 1 : 0 });
}
const pv = unificarPavimentos(arqs); console.log('pavimentos:', pv.map((p) => `${p.nome} (${p.z.toFixed(2)})`).join(', ')); console.log('camadas:', cont);
assert.equal(pv.length, 7); assert.equal(pv[1].nome, '1º Pavimento');
const est = arqs.find((a) => a.f === 'EST.ifc'), pilar = est.corpo.elementos.find((e) => e.tipo === 'IfcColumn');
console.log(pilar.nome, JSON.stringify(await lerPropriedades(api, est.modelo, pilar.id)));
const amb = arqs.find((a) => a.f === 'ARQ.ifc').espacos.elementos.slice(0, 5); console.log('ambientes:', amb.map((e) => e.nome).join('; '));
console.log('OK');
