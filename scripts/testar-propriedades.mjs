// Propriedades de um pavimento: o ajudante tem de responder o mesmo que uma leitura simples, peça por peça.
import assert from 'node:assert/strict'; import { atendente } from '../src/livro.js';
const T = (o) => new TextEncoder().encode(JSON.stringify(o)).buffer, conj = (nome, ...itens) => ({ nome, itens });
const A = { conj: [conj('Tubo', ['Diâmetro', '50 mm'], ['Sistema', 'Esgoto']), conj('Tubo', ['Diâmetro', '100 mm'], ['Sistema', 'Esgoto']), conj('Outros', ['Sistema', 'Outro nome'], ['Família', 'Ligação à rede'])], por: { 1: [0, 2], 2: [1], 3: [1] } }, B = { conj: [conj('Peça', ['Diâmetro', '50 mm'])], por: { 1: [0] } };
const atende = atendente(), pede = (acao, x, ch = 'a') => { const r = atende({ id: 1, acao, ch, x }); assert.equal(r.erro, undefined); return r.ok; };
pede('abrir', [{ i: 0, b: T(A) }, { i: 4, b: T(B) }, { i: 0, b: T({ conj: [conj('Tubo', ['Diâmetro', 'trecho de cima'])], por: { 1: [0] } }) }]);
assert.deepEqual(pede('nomes'), [['Diâmetro', 4, 2], ['Sistema', 3, 1], ['Família', 1, 1]], 'valor que nenhuma peça usa não conta, nem a mesma peça duas vezes');
const v = pede('valor', 'Diâmetro'); assert.deepEqual([...v.de].map(([c, q]) => [c, v.valores[q]]), [['0:1', '50 mm'], ['0:2', '100 mm'], ['0:3', '100 mm'], ['4:1', '50 mm']]); assert.equal(v.conta[v.valores.indexOf('50 mm')], 2);
const s = pede('valor', 'Sistema'); assert.equal(s.valores[s.de.get('0:1')], 'Esgoto', 'propriedade repetida: vale a primeira'); assert.equal(pede('valor', 'não existe').de.size, 0);
assert.deepEqual(pede('procurar', { ps: ['ligacao', 'rede'], max: 8 }), { total: 1, l: [{ k: 'Família', x: 'Ligação à rede', n: 1 }] }, 'sem acento e em qualquer ordem'); assert.deepEqual(pede('procurar', { ps: ['diametro'], max: 1 }), { total: 2, l: [{ k: 'Diâmetro', x: '50 mm', n: 2 }] }); assert.equal(pede('procurar', { ps: ['outro nome'], max: 8 }).total, 0);
assert.equal(pede('nomes', null, 'outro andar'), null, 'pergunta de um andar que já não está aberto'); assert.equal(pede('peca', '1', 't'), null); pede('trecho', T(A), 't'); assert.deepEqual(pede('peca', '1', 't').map((c) => c.nome), ['Tubo', 'Outros']); assert.deepEqual(pede('peca', '99', 't'), []); assert.match(atende({ id: 2, acao: 'abrir', ch: 'x', x: [{ i: 0, b: new ArrayBuffer(3) }] }).erro, /./);
console.log('Propriedades OK');
