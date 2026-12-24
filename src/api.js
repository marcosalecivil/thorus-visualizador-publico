import { guarda } from './guarda.js';
import { abrirGzip } from './leve.js';
// No modo link (versão para avaliar no celular) não há servidor: os dados ficam ao lado da página, um arquivo por modelo e por prancha.
export const LINK = import.meta.env?.MODE === 'link'; const pacotes = new Map();
const pacoteLink = (a) => pacotes.get(a.id) ?? pacotes.set(a.id, (async () => { const b = await (await pegar(a.arquivo, a.nome)).arrayBuffer(), n = new DataView(b).getUint32(0, true); return { b, ini: 4 + n, partes: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))) }; })().catch((e) => { pacotes.delete(a.id); throw e; })).get(a.id);
async function pegar(url, nome) { let r; try { r = await fetch(url, { credentials: 'same-origin' }); } catch { throw new SemRede(); } if (!r.ok) throw new Error('Não consegui baixar parte de ' + nome + '.'); return r; }
export class SemRede extends Error { constructor() { super('Sem internet agora.'); } }
export async function api(met, cam, corpo) {
  let r; try { r = await fetch('/api' + cam, { method: met, headers: { 'X-Thorus': '1', ...(corpo ? { 'Content-Type': 'application/json' } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined, credentials: 'same-origin' }); } catch { throw new SemRede(); }
  if (r.status >= 502 && r.status <= 504) throw new SemRede();
  const j = await r.json().catch(() => null); if (r.ok && j) return j; const e = new Error(j?.erro ?? 'O servidor não respondeu como esperado.'); e.st = r.status; e.semServidor = !j; throw e;
}
export async function comCache(cam) { try { const j = await api('GET', cam); await guarda.gravar('json', cam, j).catch(() => {}); return j; } catch (e) { if (e instanceof SemRede) { const c = await guarda.ler('json', cam); if (c) return c; } throw e; } }
export async function baixar(a, prog = () => {}) {
  const g = await guarda.ler('arquivos', a.id).catch(() => null); if (g) return g.arrayBuffer();
  let r; try { r = await fetch('/api/arquivos/' + a.id, { credentials: 'same-origin' }); } catch { throw new SemRede(); } if (!r.ok) throw new Error('Não consegui baixar ' + a.nome + '.');
  const partes = []; let n = 0; try { for (const l = r.body.getReader(); ; ) { const { done, value } = await l.read(); if (done) break; partes.push(value); n += value.length; prog(a.tamanho ? n / a.tamanho : 0); } } catch { throw new SemRede(); }
  const b = new Blob(partes, { type: r.headers.get('content-type') ?? '' }); await guarda.gravar('arquivos', a.id, b).catch(() => {}); return b.arrayBuffer();
}
// Pedaços da versão leve do modelo: o que já foi visto fica guardado no aparelho.
export async function baixarParte(a, parte) {
  if (LINK) { const { b, ini, partes } = await pacoteLink(a), [o, t] = partes[parte]; return abrirGzip(new Uint8Array(b, ini + o, t)); }
  const ch = `${a.id}/${a.lv > 1 ? a.lv + ':' : ''}${parte}`, g = await guarda.ler('arquivos', ch).catch(() => null); if (g) return abrirGzip(g);
  const r = await pegar(`/api/arquivos/${a.id}/leve/${parte}${a.lv > 1 ? '?v=' + a.lv : ''}`, a.nome), b = await r.arrayBuffer().catch(() => { throw new SemRede(); }); await guarda.gravar('arquivos', ch, new Blob([b])).catch(() => {}); return abrirGzip(b);
}
// Cruzamento dos modelos (pilares, furos, passagens e o que mudou): fica guardado no aparelho pela chave, que muda quando algum modelo muda.
export async function baixarCruzamento(proj, chave) {
  const ler = (b) => abrirGzip(b).then((x) => JSON.parse(new TextDecoder().decode(x))); if (LINK) return ler(new Uint8Array(await (await pegar(chave, 'o cruzamento')).arrayBuffer()));
  const ch = `cruz:${proj}:${chave}`, g = await guarda.ler('arquivos', ch).catch(() => null); if (g) return ler(g); const b = await (await pegar(`/api/projetos/${proj}/cruzamento`, 'o cruzamento')).blob(); await guarda.gravar('arquivos', ch, b).catch(() => {}); return ler(b);
}
// Prancha leve: entrega a visão geral assim que ela chega e continua baixando o detalhe ("resto").
export async function baixarFolha(a, pagina = 1) {
  const ch = a.id + '/f' + pagina, ler = async (bl) => { const n = new DataView(await bl.slice(0, 4).arrayBuffer()).getUint32(0, true), cab = JSON.parse(await bl.slice(4, 4 + n).text()), corpo = bl.slice(4 + n); return { cab, geral: corpo.slice(0, cab.geral[3], 'image/webp'), resto: Promise.resolve(corpo) }; };
  const g = await guarda.ler('arquivos', ch).catch(() => null); if (g) return ler(g);
  const r = await pegar(LINK ? a.arquivo : `/api/arquivos/${a.id}/leve/f${pagina}`, a.nome), l = r.body.getReader(), partes = []; let n = 0, cab = null, ini = 0;
  const mais = async () => { let q; try { q = await l.read(); } catch { throw new SemRede(); } if (q.done) return false; partes.push(q.value); n += q.value.length; return true; }, ate = async (t) => { while (n < t) if (!(await mais())) throw new SemRede(); return new Blob(partes); };
  const tam = new DataView(await (await ate(4)).slice(0, 4).arrayBuffer()).getUint32(0, true); ini = 4 + tam; cab = JSON.parse(await (await ate(ini)).slice(4, ini).text()); const geral = (await ate(ini + cab.geral[3])).slice(ini, ini + cab.geral[3], 'image/webp');
  const resto = (async () => { while (await mais()); const b = new Blob(partes); await guarda.gravar('arquivos', ch, b).catch(() => {}); return b.slice(ini); })(); resto.catch(() => {}); return { cab, geral, resto };
}
export const enviar = (projeto, corpo, { tipo, nome, meta = {} }, prog = () => {}) => new Promise((sim, nao) => {
  const x = new XMLHttpRequest(); x.open('POST', `/api/projetos/${projeto}/arquivos?${new URLSearchParams({ tipo, nome, meta: JSON.stringify(meta) })}`); x.setRequestHeader('X-Thorus', '1'); x.setRequestHeader('Content-Type', 'application/octet-stream');
  x.upload.onprogress = (e) => e.lengthComputable && prog(e.loaded / e.total); x.onerror = () => nao(new SemRede()); x.onload = () => { let j; try { j = JSON.parse(x.responseText); } catch { /* resposta sem JSON */ } if (x.status === 200 && j) return sim(j); if (x.status >= 502 && x.status <= 504) return nao(new SemRede()); const e = new Error(j?.erro ?? 'Falha no envio.'); e.st = x.status; nao(e); }; x.send(corpo);
});
