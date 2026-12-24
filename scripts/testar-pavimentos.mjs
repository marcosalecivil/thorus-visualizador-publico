// Junção dos pavimentos de vários modelos: um modelo deslocado na altura não pode criar andares repetidos.
import assert from 'node:assert/strict'; import { unificarPavimentos } from '../src/ifc-leitor.js';
const P = (l, dy = 0) => l.map(([nome, z]) => ({ nome, z: z + dy })), base = [['Térreo', 0], ['1º Pavimento', 3], ['2º Pavimento', 6], ['Cobertura', 9]], arq = () => ({ disciplina: 'arq', prioridade: 1, pavs: P(base) });
for (const dy of [1, 3, -2.4, 0.08]) { const m = { disciplina: 'clima', pavs: P(base, dy) }, r = unificarPavimentos([arq(), m]); assert.equal(r.length, 4, `desvio ${dy}`); assert.deepEqual(m.mapa, [0, 1, 2, 3]); }
{ const m = { disciplina: 'clima', pavs: P([['Casa de máquinas', 12], ['Térreo', 0]]) }, r = unificarPavimentos([arq(), m]); assert.equal(r.length, 5); assert.deepEqual(m.mapa, [4, 0]); }
{ const m = { disciplina: 'eletrica', pavs: P([['NÍVEL GEOREFERENCIADO A 682 DO TÉRREO', -6.82], ['.NÍVEL DA RUA', 5], ['Térreo', 0]]) }, r = unificarPavimentos([arq(), m]); assert.equal(r.length, 4); assert.deepEqual(m.mapa, [0, 1, 0]); }
{ const m = { disciplina: 'incendio', pavs: P([['Origem - Zero', 0], ['01. Térreo', 1.04], ['02. Tipo', 4]]) }, r = unificarPavimentos([m]); assert.deepEqual(r.map((p) => p.nome), ['01. Térreo', '02. Tipo']); assert.deepEqual(m.mapa, [0, 0, 1]); }
console.log('Pavimentos OK');
