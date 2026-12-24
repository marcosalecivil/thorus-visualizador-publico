// Peça perdida longe do prédio sai do enquadramento; torre alta e prédio espalhado não perdem nada.
import assert from 'node:assert/strict'; import { semSoltas } from '../src/leve.js';
const e = (x, y, z, t = 3) => ({ min: [x, y, z], max: [x + t, y + t, z + t] }), torre = Array.from({ length: 400 }, (_, i) => e((i % 10) * 4, Math.floor(i / 10) * 3, 0));
assert.equal(semSoltas(torre).size, 0); const perdida = e(5, 245, 0, 0.1); assert.deepEqual([...semSoltas([...torre, perdida])], [perdida]);
const abaixo = e(-300, 0, 0); assert.deepEqual([...semSoltas([...torre, abaixo])], [abaixo]); const anexo = Array.from({ length: 40 }, (_, i) => e(120 + i, 0, 0)); assert.equal(semSoltas([...torre, ...anexo]).size, 0); console.log('Peças soltas OK');
