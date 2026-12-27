// Guarda local (IndexedDB): é o que permite usar o projeto sem internet.
const LOJAS = ['json', 'arquivos', 'registros', 'fila']; let bd = null;
// O iPhone às vezes derruba o banco quando o aplicativo volta do fundo, ou não responde ao abrir: a ligação velha é jogada fora e a próxima leitura abre outra.
const abrir = () => (bd ??= new Promise((sim, nao) => {
  const t = setTimeout(() => nao(new Error('O armazenamento deste aparelho não respondeu.')), 8000), r = indexedDB.open('thorus-visualizador', 1); r.onupgradeneeded = () => LOJAS.forEach((l) => r.result.createObjectStore(l));
  r.onsuccess = () => { clearTimeout(t); const d = r.result; d.onclose = () => (bd = null); d.onversionchange = () => { d.close(); bd = null; }; sim(d); }; r.onerror = () => { clearTimeout(t); nao(r.error); };
}).catch((e) => { bd = null; throw e; }));
const memoria = {}, naMemoria = (loja) => { const m = (memoria[loja] ??= new Map()), r = (v) => ({ result: v }); return { get: (k) => r(m.get(k)), put: (v, k) => r(void m.set(k, v)), delete: (k) => r(void m.delete(k)), getAllKeys: () => r([...m.keys()]), clear: () => r(void m.clear()) }; };
const ESPACO = 'Não consegui guardar neste aparelho. Veja se há espaço livre.', falha = (e) => (e?.name === 'QuotaExceededError' || !e ? Object.assign(new Error(ESPACO), { name: 'QuotaExceededError' }) : e);
// Navegação privada ou página embutida podem negar o IndexedDB: aí guarda só enquanto a página está aberta.
const existe = () => { try { return !!globalThis.indexedDB; } catch { return false; } }; // há navegador que nega já na leitura do nome
let negado = false; const op = async (loja, modo, f, de = 0) => {
  let d; if (!negado) try { d = await abrir(); } catch { negado = !existe() || !!de; } if (!d) return negado || de ? f(naMemoria(loja))?.result : op(loja, modo, f, 1);
  try { return await new Promise((sim, nao) => { const t = d.transaction(loja, modo), r = f(t.objectStore(loja)); t.oncomplete = () => sim(r?.result); t.onerror = (ev) => nao(falha(ev.target?.error ?? t.error)); t.onabort = () => nao(falha(t.error)); /* no erro, o motivo ainda está no pedido, e não na transação */ }); }
  catch (e) { if (de || !/InvalidState|Unknown|Abort/.test(e.name)) throw e; bd = null; return op(loja, modo, f, 1); }
};
// Faltou espaço para algo que a pessoa escreveu ou fotografou: os pedaços de modelo guardados dão lugar, porque dá para baixar de novo.
const dela = (l, k) => l !== 'arquivos' || String(k).startsWith('local:');
const abrirEspaco = async () => { const l = (await op('arquivos', 'readonly', (s) => s.getAllKeys())).filter((k) => !dela('arquivos', k)); if (l.length) await op('arquivos', 'readwrite', (s) => { for (const k of l.slice(0, 60)) s.delete(k); }); return l.length > 0; };
const direto = (l, k, v) => op(l, 'readwrite', (s) => s.put(v, k)), por = async (l, k, v) => { for (;;) try { return await direto(l, k, v); } catch (e) { if (e.name !== 'QuotaExceededError' || !dela(l, k) || !(await abrirEspaco().catch(() => false))) throw e; } };
// O Safari em aba anônima não aceita imagem (Blob) no banco: guarda os bytes e devolve como imagem na leitura.
const solta = (v) => (v?.bytes instanceof ArrayBuffer ? new Blob([v.bytes], { type: v.tipo }) : v);
export const guarda = {
  get negado() { return negado; }, // nada fica no aparelho depois que a página fecha
  ler: async (l, k) => solta(await op(l, 'readonly', (s) => s.get(k))), gravar: async (l, k, v) => { try { return await por(l, k, v); } catch (e) { if (v instanceof Blob && e.name !== 'QuotaExceededError') return por(l, k, { bytes: await v.arrayBuffer(), tipo: v.type }); throw e; } }, apagar: (l, k) => op(l, 'readwrite', (s) => s.delete(k)),
  chaves: (l) => op(l, 'readonly', (s) => s.getAllKeys()), apagarVarias: (l, ks) => op(l, 'readwrite', (s) => { let r; for (const k of ks) r = s.delete(k); return r; }), limpar: async () => { for (const l of LOJAS) await op(l, 'readwrite', (s) => s.clear()); },
};
