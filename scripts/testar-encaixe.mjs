import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
const f = readFileSync(new URL('../src/folha.js', import.meta.url), 'utf8').split('export function encaixe')[1], encaixe = new Function('return function encaixe' + f)(), K = (1000 / 50) * (72 / 25.4);
const ap = ([m, n], [x, y]) => [m[0] * x - m[1] * y + n[0], m[1] * x + m[0] * y + n[1]], perto = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, `${a} x ${b}`));
const folha = ([x, z]) => [260 + x * K, 860 + z * K], e = encaixe([folha([0, 0]), folha([16, -10])], [[0, 0], [16, -10]]); perto(ap(e, folha([6.5, -4.2])), [6.5, -4.2]); assert.equal(Math.round((Math.hypot(...e[0]) * 1000) / (25.4 / 72)), 50);
const g = ([x, z]) => [900 - z * K, 100 + x * K], r = encaixe([g([0, 0]), g([16, -10])], [[0, 0], [16, -10]]); perto(ap(r, g([3, -8])), [3, -8]); assert.throws(() => encaixe([[0, 0], [0.1, 0]], [[0, 0], [1, 1]])); console.log('encaixe OK: escala 1:50, folha reta e folha girada 90°');
