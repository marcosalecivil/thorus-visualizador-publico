import { guarda } from './guarda.js';
import { abrirGzip } from './leve.js';
// No modo link (versão para avaliar no celular) não há servidor: os dados ficam ao lado da página, um arquivo por modelo e por prancha.
export const LINK = import.meta.env?.MODE === 'link'; const pacotes = new Map();
const pacoteLink = (a) => pacotes.get(a.id) ?? pacotes.set(a.id, (async () => { const b = await (await trazer(a.arquivo, a.nome)).arrayBuffer(), n = new DataView(b).getUint32(0, true); return { b, ini: 4 + n, partes: JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))) }; })().catch((e) => { pacotes.delete(a.id); throw e; })).get(a.id);
export class SemRede extends Error { constructor() { super('Sem internet agora.'); } }
// Sinal fraco na obra não dá erro: a ligação fica aberta para sempre. Se nada chega em nenhum pedido durante este tempo, conta como sem internet.
let chegou = 0, caiu = -1e9; const viu = () => { caiu = -1e9; return (chegou = Date.now()); };
const vigia = (ms) => { const c = new AbortController(), t0 = Date.now(), t = setInterval(() => Date.now() - Math.max(t0, chegou) > ms && c.abort(), 1000); return { signal: c.signal, fim: () => clearInterval(t) }; };
// Na obra o sinal vai e volta: tenta de novo sozinho antes de incomodar a pessoa. Recusa do servidor não se repete. Se acabou de desistir de um pedaço, os próximos não repetem a espera.
async function insistir(f) { for (let n = 0; ; n++) { const v = vigia(15000); try { return await f(v); } catch (e) { v.fim(); if (!(e instanceof SemRede)) throw e; if (n === 2 || navigator.onLine === false || Date.now() - caiu < 8000) { caiu = Date.now(); throw e; } await new Promise((s) => setTimeout(s, 700 * 3 ** n)); } } }
async function pegar(url, nome, signal, headers) { let r; try { r = await fetch(url, { credentials: 'same-origin', signal, headers }); } catch { throw new SemRede(); } viu(); if (r.status >= 502 && r.status <= 504) throw new SemRede(); if (!r.ok) throw Object.assign(new Error('Não consegui baixar ' + nome + '.'), { st: r.status }); return r; }
async function receber(r, v, prog = () => {}) {
  const partes = []; let n = 0; try { for (const l = r.body.getReader(); ; ) { const { done, value } = await l.read(); if (done) break; viu(); partes.push(value); n += value.length; prog(n); } } catch { throw new SemRede(); }
  v.fim(); return new Blob(partes, { type: r.headers.get('content-type') ?? '' });
}
const trazer = (url, nome, prog) => insistir(async (v) => receber(await pegar(url, nome, v.signal), v, prog));
// Quem está usando esta página. Vai junto do que é gravado: se outra pessoa entrou em outra aba, o servidor recusa, em vez de gravar no nome dela.
export const sessao = { id: '' }; const quem = () => (sessao.id ? { 'X-Pessoa': sessao.id } : {});
let fora = 0; export const desvio = () => fora; // quanto o relógio do servidor está à frente do deste aparelho: celular com a hora errada não pode decidir quem mexeu por último
export async function api(met, cam, corpo) {
  const v = vigia(met === 'GET' && !cam.startsWith('/drive') ? 20000 : 60000); let r, j;
  try { r = await fetch('/api' + cam, { method: met, headers: { 'X-Thorus': '1', ...(met === 'GET' ? {} : quem()), ...(corpo ? { 'Content-Type': 'application/json' } : {}) }, body: corpo ? JSON.stringify(corpo) : undefined, credentials: 'same-origin', signal: v.signal }); viu(); const la = Date.parse(r.headers?.get('date') ?? ''); if (la) fora = Math.abs(la - Date.now()) > 5000 ? la - Date.now() : 0; if (r.status < 502 || r.status > 504) j = await r.json().catch((e) => { if (e.name === 'SyntaxError') return null; throw e; }); } catch { throw new SemRede(); } finally { v.fim(); }
  if (r.status >= 502 && r.status <= 504) throw new SemRede();
  if (r.ok && j) return j; const e = new Error(j?.erro ?? 'O servidor não respondeu como esperado.'); e.st = r.status; e.dados = j; e.semServidor = !j; throw e;
}
// "esperar": acabou de gravar algo no servidor e precisa ver o resultado, a cópia do aparelho só serve sem internet.
// Quem já tem a resposta guardada não fica esperando o sinal: passados 4 s, usa a do aparelho. A que chegar depois fica guardada e, se trouxer novidade, aoMudar avisa.
let lenta = false; const DAQUI = Symbol('daqui'); export const veioDaqui = (d) => !!d?.[DAQUI]; // a resposta é a do aparelho, não a do servidor
export async function comCache(cam, aoMudar, esperar) {
  let usei = null; const rede = api('GET', cam).then(async (j) => { lenta = false; await guarda.gravar('json', cam, j).catch(() => {}); if (usei && JSON.stringify(usei) !== JSON.stringify(j)) aoMudar?.(j); return j; }); rede.catch(() => {});
  const g = await guarda.ler('json', cam).catch(() => null); if (!g) return rede; if (typeof g === 'object') g[DAQUI] = true; let t;
  try { const j = await (esperar ? rede : Promise.race([rede, new Promise((s) => (t = setTimeout(s, lenta ? 1200 : 4000)))])); if (j) return j; lenta = true; return (usei = g); } catch (e) { if (e instanceof SemRede) return g; throw e; } finally { clearTimeout(t); }
}
// ---- o que já foi baixado fica no aparelho ----
export const chaveParte = (a, parte) => `${a.id}/${a.lv > 1 ? a.lv + ':' : ''}${parte}`, chaveFolha = (a, pagina = 1) => a.id + '/f' + pagina;
// Entrega o que está guardado, já conferido; se estragou, apaga e baixa outra vez. "exige": falha se não couber no aparelho (guardar para usar sem internet não pode mentir).
async function guardado(ch, ler) { const g = await guarda.ler('arquivos', ch).catch(() => null); if (!g) return; try { return { ok: await ler(g) }; } catch { await guarda.apagar('arquivos', ch).catch(() => {}); } }
const por = (ch, b, exige) => guarda.gravar('arquivos', ch, b).catch((e) => { if (exige) throw e; });
export async function baixar(a, prog = () => {}, exige) {
  const g = await guardado(a.id, (b) => b.arrayBuffer()); if (g) return g.ok; const b = await trazer('/api/arquivos/' + a.id, a.nome, (n) => prog(a.tamanho ? Math.min(1, n / a.tamanho) : 0)); await por(a.id, b, exige); return b.arrayBuffer();
}
// Pedaços da versão leve do modelo.
export async function baixarParte(a, parte, exige) {
  if (LINK) { const { b, ini, partes } = await pacoteLink(a), [o, t] = partes[parte]; return abrirGzip(new Uint8Array(b, ini + o, t)); }
  const ch = chaveParte(a, parte), g = await guardado(ch, abrirGzip); if (g) return g.ok; const b = await trazer(`/api/arquivos/${a.id}/leve/${parte}${a.lv > 1 ? '?v=' + a.lv : ''}`, 'parte de ' + a.nome), d = await abrirGzip(b); await por(ch, b, exige); return d;
}
// Cruzamento dos modelos (pilares, furos, passagens e o que mudou): fica guardado no aparelho pela chave, que muda quando algum modelo muda.
export async function baixarCruzamento(proj, chave) {
  const ler = (b) => abrirGzip(b).then((x) => JSON.parse(new TextDecoder().decode(x))); if (LINK) return ler(await trazer(chave, 'o cruzamento'));
  const ch = `cruz:${proj}:${chave}`, g = await guardado(ch, ler); if (g) return g.ok; const b = await trazer(`/api/projetos/${proj}/cruzamento`, 'o cruzamento'), d = await ler(b); await por(ch, b); return d;
}
// Prancha leve: entrega a visão geral assim que ela chega. O detalhe pesa até dez vezes mais e disputaria o sinal com o andar: "fatia" busca só um pedaço, para quem aproxima a folha, e "resto" busca tudo, depois que o andar chegou.
const GERAL = 262144; // a visão geral de quase toda prancha cabe neste tanto
export async function baixarFolha(a, pagina = 1, exige) {
  const ch = chaveFolha(a, pagina), url = LINK ? a.arquivo : `/api/arquivos/${a.id}/leve/f${pagina}`, inicio = async (b) => 4 + new DataView(await b.slice(0, 4).arrayBuffer()).getUint32(0, true), lerCab = async (b, ini) => JSON.parse(await b.slice(4, ini).text());
  const abre = async (b) => { const ini = await inicio(b), cab = await lerCab(b, ini); return { ini, cab, geral: b.slice(ini, ini + cab.geral[3], 'image/webp') }; }, inteira = async (b) => { const { ini, ...f } = await abre(b), corpo = b.slice(ini); return { ...f, resto: async () => corpo }; };
  const g = await guardado(ch, inteira); if (g) return g.ok; if (exige) { const b = await trazer(url, a.nome), f = await inteira(b); await por(ch, b, true); return f; }
  return insistir(async (v) => {
    const r = await pegar(url, a.nome, v.signal, { Range: `bytes=0-${GERAL - 1}` });
    if (r.status === 206) {
      const total = +r.headers.get('content-range').split('/')[1], marca = r.headers.get('etag'); let b = await receber(r, v), p = null;
      const trecho = (de, ate = '') => insistir(async (w) => { const q = await pegar(url, a.nome, w.signal, { Range: `bytes=${de}-${ate}`, ...(marca ? { 'If-Range': marca } : {}) }), m = await receber(q, w); if (q.status === 206) return m; await por(ch, m); throw new Error('Esta prancha acabou de ser atualizada. Abra de novo.'); }), mais = async (de, ate) => new Blob([de, await trecho(de.size, ate)]); // a folha foi refeita no meio do caminho: metade de uma com metade da outra não serve
      const ini = await inicio(b), fim = ini + (await lerCab(b, ini)).geral[3]; if (b.size < fim) b = await mais(b, fim - 1); const { cab, geral } = await abre(b);
      return { cab, geral, fatia: async (de, tam) => (b.size >= ini + de + tam ? b.slice(ini + de, ini + de + tam) : trecho(ini + de, ini + de + tam - 1)), resto: () => (p ??= (async () => { if (b.size < total) b = await mais(b); await por(ch, b); return b.slice(ini); })().catch((e) => { p = null; throw e; })) };
    }
    // Servidor que não entrega pedaços: usa a visão geral assim que ela passa e deixa o resto vir atrás.
    const l = r.body.getReader(), partes = []; let n = 0;
    const mais = async () => { let q; try { q = await l.read(); } catch { throw new SemRede(); } if (q.done) return false; viu(); partes.push(q.value); n += q.value.length; return true; }, ate = async (t) => { while (n < t) if (!(await mais())) throw new SemRede(); return new Blob(partes); };
    const ini = await inicio(await ate(4)), cab = await lerCab(await ate(ini), ini), geral = (await ate(ini + cab.geral[3])).slice(ini, ini + cab.geral[3], 'image/webp');
    const resto = (async () => { let b; try { while (await mais()); b = new Blob(partes); } catch { b = await trazer(url, a.nome); } finally { v.fim(); } await por(ch, b); return b.slice(ini); })(); resto.catch(() => {}); return { cab, geral, resto: () => resto }; // caiu no meio do detalhe: recomeça
  });
}
export const enviar = (projeto, corpo, { tipo, nome, meta = {} }, prog = () => {}) => new Promise((sim, nao) => {
  const x = new XMLHttpRequest(); let t; const anda = () => { clearTimeout(t); t = setTimeout(() => x.abort(), 90000); }; x.open('POST', `/api/projetos/${projeto}/arquivos?${new URLSearchParams({ tipo, nome, meta: JSON.stringify(meta) })}`); x.setRequestHeader('X-Thorus', '1'); for (const [k, v] of Object.entries(quem())) x.setRequestHeader(k, v); x.setRequestHeader('Content-Type', 'application/octet-stream');
  x.upload.onprogress = (e) => { anda(); if (e.lengthComputable) prog(e.loaded / e.total); }; x.onloadend = () => clearTimeout(t); x.onerror = x.onabort = () => nao(new SemRede()); x.onload = () => { let j; try { j = JSON.parse(x.responseText); } catch { /* resposta sem JSON */ } if (x.status === 200 && j) return sim(j); if (x.status >= 502 && x.status <= 504) return nao(new SemRede()); const e = new Error(j?.erro ?? 'Falha no envio.'); e.st = x.status; e.dados = j; nao(e); }; anda(); x.send(corpo);
});
