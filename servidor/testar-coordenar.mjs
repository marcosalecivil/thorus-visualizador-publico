// Contas da coordenação conferidas em peças simples, com resposta conhecida.
import test from 'node:test'; import assert from 'node:assert/strict'; import { ajustar, desmontar, montar } from '../src/leve.js'; import { nomePilar, pilaresDe, endereco, eixoDe, passagens, quadroFuros, comparar } from '../src/coordenar.js';
let n = 0; const malha = (pontos, faces) => ({ pos: Float32Array.from(pontos.flat()), idx: Uint32Array.from(faces.flat()), i0: 0, ni: faces.length * 3 });
const F = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [2, 3, 7], [2, 7, 6], [1, 2, 6], [1, 6, 5], [3, 0, 4], [3, 4, 7]];
const caixa = (tipo, nome, camada, [x0, y0, z0], [x1, y1, z1]) => ({ el: { id: ++n, ch: 'a:' + n, tipo, nome, camada, pav: 0, min: [x0, y0, z0], max: [x1, y1, z1] }, ...malha([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], F) });
// tubo de 16 lados entre dois pontos
function tubo(nome, camada, a, b, diam) { const d = b.map((v, k) => v - a[k]), L = Math.hypot(...d), e = d.map((v) => v / L), s = Math.abs(e[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], u0 = [s[1] * e[2] - s[2] * e[1], s[2] * e[0] - s[0] * e[2], s[0] * e[1] - s[1] * e[0]], U = Math.hypot(...u0), u = u0.map((v) => v / U), w = [e[1] * u[2] - e[2] * u[1], e[2] * u[0] - e[0] * u[2], e[0] * u[1] - e[1] * u[0]], ps = [], fs = []; for (const o of [a, b]) for (let i = 0; i < 16; i++) { const t = (i * Math.PI) / 8; ps.push(o.map((v, k) => v + ((u[k] * Math.cos(t) + w[k] * Math.sin(t)) * diam) / 2)); } for (let i = 0; i < 16; i++) { const j = (i + 1) % 16; fs.push([i, j, i + 16], [j, j + 16, i + 16]); }
  const m = [0, 1, 2].map((k) => Math.min(...ps.map((p) => p[k]))), x = [0, 1, 2].map((k) => Math.max(...ps.map((p) => p[k]))); return { el: { id: ++n, ch: 'b:' + n, tipo: 'IfcFlowSegment', nome, camada, pav: 0, min: m, max: x }, ...malha(ps, fs) }; }
const pil = (nome, x, z, l = 0.2) => caixa('IfcColumn', nome, 'estrutura', [x, 0, z], [x + l, 3, z + 0.4]), perto = (a, b, t = 0.002) => assert.ok(Math.abs(a - b) <= t, `${a} ≠ ${b}`);

test('nome do pilar', () => { assert.equal(nomePilar('P12:123'), 'P12'); assert.equal(nomePilar('P 7'), 'P7'); assert.equal(nomePilar('PAR3'), 'PAR3'); for (const x of ['V12', 'Pilar metálico', 'P', 'PLATIBANDA']) assert.equal(nomePilar(x), null); });
test('endereço: entre dois pilares, junto, no vão do poço e longe de tudo', () => {
  const p = pilaresDe([pil('P1', 0, 0).el, pil('P2', 5, 0).el, { ...pil('P9', 20, 0).el, min: [20, 0, 0], max: [24, 3, 3] }, { ...pil('P5', 9, 9).el, min: [9, 6, 9], max: [9.2, 9, 9.4] }], 0); assert.deepEqual(p.map((x) => x.n), ['P1', 'P2', 'P9']);
  assert.equal(endereco(p, 1.2, 0.2).texto, 'Entre P1 e P2, a 1,00 m do P1'); assert.equal(endereco(p, 0.25, 0.1).texto, 'Junto ao P1'); assert.equal(endereco(p, 22, 1.5).texto, 'No vão do P9'); assert.equal(endereco(p, 22, 60), null); assert.equal(endereco([{ ...p[0], b: true }, p[1]], 1.2, 0.2).texto, 'Entre P1 (de baixo) e P2, a 1,00 m do P1');
});
test('eixo e diâmetro de tubo inclinado', () => { const x = eixoDe(tubo('T', 'hidraulica', [0, 0, 0], [3, 0.09, 1], 0.1)); perto(x.diam, 0.1); perto(x.L, Math.hypot(3, 0.09, 1), 0.02); });
test('passagens: com furo, furo pequeno, sem furo, embutido e tubo que só encosta', () => {
  const laje = caixa('IfcSlab', 'L1', 'estrutura', [0, 2.8, 0], [10, 3, 10]), viga = caixa('IfcBeam', 'V1', 'estrutura', [4, 2.3, 0], [4.2, 2.8, 10]), desce = (x, d, c = 'hidraulica') => tubo('T' + x, c, [x, 2, 1], [x, 3.5, 1], d);
  const furo = (nome, a, b) => caixa('IfcBuildingElementProxy', nome, 'furos', a, b), ps = [laje, viga, desce(1, 0.1), furo('FURO LAJE', [0.92, 2.8, 0.92], [1.08, 3, 1.08]), desce(2, 0.1), furo('FURO LAJE', [1.96, 2.8, 0.96], [2.04, 3, 1.04]), desce(3, 0.1), desce(3.5, 0.032, 'eletrica'), tubo('H', 'hidraulica', [3, 2.5, 5], [6, 2.5, 5], 0.05), tubo('fora', 'hidraulica', [0, 2.75, 7], [3, 2.75, 7], 0.05)];
  const r = passagens(ps).lista, sit = Object.fromEntries(r.map((q) => [q.p.el.nome, q.sit])); assert.deepEqual(sit, { T1: 'ok', T2: 'menor', T3: 'sem', 'T3.5': 'embutir', H: 'sem' }); const h = r.find((q) => q.p.el.nome === 'H'); assert.equal(h.h.el.nome, 'V1'); perto(h.esp, 0.2); perto(h.em[0], 4.1); perto(h.diam, 0.05);
});
test('quadro de furos: peça, medida, altura na viga e pilar', () => {
  const ps = [caixa('IfcBeam', 'V7', 'estrutura', [4, 2.3, 0], [4.2, 2.8, 10]), caixa('IfcBuildingElementProxy', 'FURO VIGA', 'furos', [3.95, 2.45, 2], [4.25, 2.57, 2.3])], [q] = quadroFuros(ps, pilaresDe([pil('P1', 4, 0).el], 0)); assert.equal(q.dono.nome, 'V7'); assert.equal(q.eixo, 0); perto(q.larg, 0.3); perto(q.alt, 0.12); perto(q.fundo, 0.15); perto(q.topo, 0.23); perto(q.esp, 0.2); assert.equal(q.end.pilar.n, 'P1');
});
test('revisões: nova, alterada, retirada, só o nome e igual', () => {
  const v = (nome, x, l, y = 2.3) => caixa('IfcBeam', nome, 'estrutura', [x, y, 0], [x + 0.2, 2.8, l]).el, r = comparar([v('V1', 0, 5), v('V2', 4, 5), v('V3', 8, 5), v('V4', 12, 5)], [v('V1', 0, 5), v('V2', 4, 5, 2.2), v('V9', 12, 5), v('V8', 30, 2)]);
  assert.equal(r.iguais, 2); assert.deepEqual(r.novos.map((e) => e.nome), ['V8']); assert.deepEqual(r.sairam.map((e) => e.nome), ['V3']); assert.deepEqual(r.mudaram.map((m) => [m.depois.nome, ...m.texto]), [['V2', 'altura 50 → 60 cm']]); assert.deepEqual(r.renomeadas.map((m) => m.texto[0]), ['Era V4']);
});
test('correção de posição: move origem, andares e altura da caixa, e lembra a origem do arquivo', () => {
  const ix = { origem: [700, 0, -20], pavs: [{ nome: 'T', z: 0 }], caixa: [0, 0, 0, 5, 9, 5], soltas: [[7, 'x', 0, [1, 2, 3]]], blocos: [] }, r = ajustar(ix, [3.5, 1, -0.5]);
  assert.deepEqual([r.base, r.origem, r.pavs[0].z, r.caixa, r.soltas[0][3]], [[700, 0, -20], [703.5, 1, -20.5], 1, [0, 1, 0, 5, 10, 5], [4.5, 3, 2.5]]); assert.deepEqual(ajustar(ix).origem, ix.origem); assert.equal(ix.pavs[0].z, 0);
});
test('correção com giro: gira em volta do zero do arquivo, no sentido horário visto de cima, e depois desloca', () => {
  const ix = { origem: [10, 5, 0], pavs: [{ nome: 'T', z: 0 }], caixa: [0, 0, 0, 4, 9, 2], ambientes: [['Sala', 0, 1, 0]], blocos: [] }, r = ajustar(ix, [1, 0, 2, 90]), perto = (a, b) => a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-9, `${a} ≠ ${b}`));
  perto(r.origem, [1, 5, 12]); perto(r.caixa, [-2, 0, 0, 0, 9, 4]); perto(r.ambientes[0].slice(2), [0, 1]); assert.equal(r.giro, 90); // leste vira sul
});
