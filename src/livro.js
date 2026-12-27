// As propriedades de um pavimento, separadas: nome da propriedade → valores diferentes e, para cada peça, qual deles é o dela. Roda no ajudante (livro.worker.js) ou, onde o navegador não deixa abri-lo, na própria tela.
const limpo = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), bate = (t, ps) => ps.every((p) => t.includes(p));
const lerTexto = (b) => JSON.parse(new TextDecoder().decode(b));
// partes: [{ i: número do arquivo no projeto, b: bytes de { conj: conjuntos de propriedades, por: peça → conjuntos } }]
function abrirLivro(partes) {
  const props = new Map(), chaves = [], vistas = new Set(), prop = (k) => props.get(k) ?? props.set(k, { num: new Map(), valores: [], conta: [], pecas: [], qual: [], ult: -1 }).get(k);
  for (const { i, b } of partes) {
    const d = lerTexto(b), conj = d.conj.map((c) => c.itens.map(([k, x]) => { const p = prop(k); let q = p.num.get(x); if (q === undefined) { q = p.valores.push(x) - 1; p.conta.push(0); p.num.set(x, q); } return [p, q]; }));
    for (const [id, cs] of Object.entries(d.por)) { const ch = i + ':' + id; if (vistas.has(ch)) continue; /* a mesma peça, em dois trechos do andar */ vistas.add(ch); const n = chaves.push(ch) - 1; for (const c of cs) for (const [p, q] of conj[c]) if (p.ult !== n) { p.ult = n; p.pecas.push(n); p.qual.push(q); p.conta[q]++; } } // propriedade repetida em dois conjuntos: vale a primeira
  }
  for (const p of props.values()) p.num = null;
  return {
    nomes: () => [...props].map(([k, p]) => [k, p.pecas.length, p.conta.filter(Boolean).length]),
    valor(k) { const p = props.get(k); return p ? { valores: p.valores, conta: p.conta, de: new Map(p.pecas.map((n, j) => [chaves[n], p.qual[j]])) } : { valores: [], conta: [], de: new Map() }; },
    // Os achados mais raros vêm antes. "max" é o que cabe na lista; o total vai junto.
    procurar({ ps, max }) {
      const l = []; for (const [k, p] of props) { p.t ??= limpo(k); p.ts ??= p.valores.map(limpo); const nome = bate(p.t, ps); for (let q = 0; q < p.ts.length; q++) if (p.conta[q] && (bate(p.ts[q], ps) || (nome && p.ts[q].length < 60))) l.push({ k, x: p.valores[q], n: p.conta[q] }); if (l.length > 400) break; }
      return { total: l.length, l: l.sort((a, b) => a.n - b.n).slice(0, max) };
    },
  };
}
// Quem responde aos pedidos. Guarda só um pavimento e um trecho por vez.
export function atendente() {
  let aberto = null, trecho = null; return ({ id, acao, ch, x }) => { let ok = null; try {
    if (acao === 'abrir') { aberto = null; aberto = { ch, l: abrirLivro(x) }; } else if (acao === 'trecho') trecho = { ch, d: lerTexto(x) };
    else if (acao === 'peca') ok = trecho?.ch === ch ? (trecho.d.por[x] ?? []).map((i) => trecho.d.conj[i]) : null; else if (aberto?.ch === ch) ok = aberto.l[acao](x);
    return { id, ok }; } catch (e) { return { id, erro: String(e?.message ?? e) }; } };
}
