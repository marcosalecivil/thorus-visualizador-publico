// Propriedades das peças. O texto de um andar de torre passa de 16 MB: lido na tela, travava a digitação da busca por mais de um segundo. Quem lê, guarda e procura é um ajudante à parte, que sai da memória depois de um minuto parado.
let ajuda = null, n = 0, fim = 0, baixando = 0, livro = {}, trecho = {}; const fila = new Map(), armar = () => { clearTimeout(fim); fim = setTimeout(() => (fila.size || baixando ? armar() : largar()), 60000); };
const trazer = async (f) => { baixando++; try { return await f(); } finally { baixando--; armar(); } }; // com sinal fraco o download passa de um minuto: o ajudante espera por ele
const receber = ({ id, ok, erro }) => { const p = fila.get(id); fila.delete(id); armar(); erro ? p?.nao(new Error(erro)) : p?.sim(ok); };
function largar(erro) { ajuda?.then((w) => w.terminate()); ajuda = null; livro = {}; trecho = {}; const l = [...fila.values()]; fila.clear(); for (const p of l) p.nao(erro); }
const naTela = async () => { const f = (await import('./livro.js')).atendente(); return { postMessage: (m) => receber(f(m)), terminate() {} }; };
const abrir = () => new Promise((sim) => { let w; try { w = new Worker(new URL('./livro.worker.js', import.meta.url), { type: 'module' }); } catch { return sim(naTela()); } w.onerror = () => { w.terminate(); sim(naTela()); }; w.onmessage = ({ data }) => { if (!data.oi) return receber(data); w.onerror = () => largar(new Error('Não consegui ler as propriedades.')); sim(w); }; });
const pedir = async (acao, ch, x, vai = []) => { const w = await (ajuda ??= abrir()); return new Promise((sim, nao) => { fila.set(++n, { sim, nao }); w.postMessage({ id: n, acao, ch, x }, vai); }); };
// O pavimento "ch", feito de partes [{ i: número do arquivo, ler: busca os bytes }]. Quem já trocou de pavimento não espera pelo anterior.
export async function doPavimento(ch, partes) {
  if (livro.ch !== ch) { const eu = (livro = { ch }); eu.p = Promise.all(partes.map(async ({ i, ler }) => ({ i, b: await trazer(ler) }))).then((l) => eu === livro && pedir('abrir', ch, l, l.map((x) => x.b))); eu.p.catch(() => { if (livro === eu) livro = {}; }); }
  await livro.p; return { nomes: async () => (await pedir('nomes', ch)) ?? [], valor: async (k) => (await pedir('valor', ch, k)) ?? { valores: [], conta: [], de: new Map() }, procurar: (ps, max) => pedir('procurar', ch, { ps, max }) };
}
// Os conjuntos de uma peça só. Tocar em várias do mesmo trecho não lê o arquivo de novo.
export async function daPeca(ch, ler, id) {
  if (trecho.ch !== ch) { const eu = (trecho = { ch }); eu.p = trazer(ler).then((b) => eu === trecho && pedir('trecho', ch, b, [b])); eu.p.catch(() => { if (trecho === eu) trecho = {}; }); }
  await trecho.p; return (await pedir('peca', ch, id)) ?? [];
}
