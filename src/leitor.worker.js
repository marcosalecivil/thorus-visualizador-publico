import { IfcAPI, LogLevel } from 'web-ifc';
import { lerIfc, lerPropriedades } from './ifc-leitor.js';
const api = new IfcAPI(); let pronto, origem = null, modelos = [];
self.onmessage = async ({ data }) => {
  const { id } = data;
  try {
    pronto ??= (async () => { api.SetWasmPath(data.wasm, true); await api.Init(undefined, true); api.SetLogLevel(LogLevel.LOG_LEVEL_OFF); })();
    await pronto;
    if (data.acao === 'zerar') { modelos.forEach((m) => api.CloseModel(m)); modelos = []; origem = data.origem ?? null; postMessage({ id, ok: true }); }
    if (data.acao === 'ler') {
      const r = lerIfc(api, new Uint8Array(data.bytes), origem, (p) => postMessage({ id, progresso: p }));
      origem = r.origem; modelos.push(r.modelo);
      postMessage({ id, ok: r }, [r.corpo, r.espacos].flatMap((c) => [c.pos.buffer, c.nor.buffer, c.cor.buffer, c.idx.buffer]));
    }
    if (data.acao === 'props') postMessage({ id, ok: await lerPropriedades(api, data.modelo, data.el) });
  } catch (e) { postMessage({ id, erro: String(e?.message ?? e) }); }
};
