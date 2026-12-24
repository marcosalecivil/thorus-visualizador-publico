// Guarda local (IndexedDB): é o que permite usar o projeto sem internet.
const LOJAS = ['json', 'arquivos', 'registros', 'fila']; let bd;
const abrir = () => (bd ??= new Promise((sim, nao) => { const r = indexedDB.open('thorus-visualizador', 1); r.onupgradeneeded = () => LOJAS.forEach((l) => r.result.createObjectStore(l)); r.onsuccess = () => sim(r.result); r.onerror = () => nao(r.error); }));
const memoria = {}, naMemoria = (loja) => { const m = (memoria[loja] ??= new Map()), r = (v) => ({ result: v }); return { get: (k) => r(m.get(k)), put: (v, k) => r(void m.set(k, v)), delete: (k) => r(void m.delete(k)), getAllKeys: () => r([...m.keys()]), clear: () => r(void m.clear()) }; };
// Navegação privada ou página embutida podem negar o IndexedDB: aí guarda só enquanto a página está aberta.
const op = async (loja, modo, f) => { let d; try { d = await abrir(); } catch { return f(naMemoria(loja))?.result; } return new Promise((sim, nao) => { const t = d.transaction(loja, modo), r = f(t.objectStore(loja)); t.oncomplete = () => sim(r?.result); t.onerror = t.onabort = () => nao(t.error ?? new Error('Não consegui guardar neste aparelho. Veja se há espaço livre.')); }); };
// O Safari em aba anônima não aceita imagem (Blob) no banco: guarda os bytes e devolve como imagem na leitura.
const por = (l, k, v) => op(l, 'readwrite', (s) => s.put(v, k)), solta = (v) => (v?.bytes instanceof ArrayBuffer ? new Blob([v.bytes], { type: v.tipo }) : v);
export const guarda = {
  ler: async (l, k) => solta(await op(l, 'readonly', (s) => s.get(k))), gravar: async (l, k, v) => { try { return await por(l, k, v); } catch (e) { if (v instanceof Blob) return por(l, k, { bytes: await v.arrayBuffer(), tipo: v.type }); throw e; } }, apagar: (l, k) => op(l, 'readwrite', (s) => s.delete(k)),
  chaves: (l) => op(l, 'readonly', (s) => s.getAllKeys()), limpar: async () => { for (const l of LOJAS) await op(l, 'readwrite', (s) => s.clear()); },
};
