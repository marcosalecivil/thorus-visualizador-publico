// Comentários, tarefas, checklists, favoritos e filtros do projeto. Grava primeiro no aparelho e envia quando houver internet.
import { guarda } from './guarda.js';
import { api, enviar, desvio, SemRede, LINK } from './api.js'; import { igual, mesclar } from './mesclar.js';
const NUMERADOS = ['comentario', 'tarefa'];
export class Registros {
  // projeto null: nenhum projeto aberto, só leva ao servidor o que ficou na fila (lista de projetos).
  constructor(projeto, eu, remoto, { mudou = () => {}, aviso = () => {}, entrar = () => {} } = {}) { Object.assign(this, { projeto, eu, remoto, mudou, aviso, entrar, versao: 0, itens: new Map(), recusados: new Map(), pendentes: 0, online: remoto }); }
  async abrir() {
    const g = await guarda.ler('registros', this.projeto).catch(() => null); if (g) { this.versao = g.versao; this.itens = new Map(g.itens); }
    if (this.remoto && [...this.itens.values()].some((r) => r.versao > 0 && !r.excluido && r.numero == null && NUMERADOS.includes(r.tipo))) this.versao = 0; // guardado antes de o servidor dar o número: lê tudo de novo
    if (this.remoto) for (const o of await this.fila().catch(() => [])) { if (o.recusado && o.st === 404) { const { k, proj, recusado, st, ...x } = o; await guarda.gravar('fila', k, x).catch(() => {}); } else if (o.recusado) this.recusados.set(o.id, o.recusado); /* o projeto estava fora do alcance da pessoa: agora que abriu, tenta outra vez */ const a = this.itens.get(o.id); if (o.met === 'PUT') this.itens.set(o.id, { id: o.id, tipo: o.tipo, autor: o.autor ?? this.eu.id, nomeAutor: o.nomeAutor ?? this.eu.nome, criado: o.criado ?? new Date(o.ordem).toISOString(), atualizado: new Date().toISOString(), versao: o.base ?? 0, excluido: false, ...a, dados: o.dados }); else if (a) a.excluido = true; } /* a fila manda: é o que esta pessoa fez por último */ await this.contar();
    if (this.remoto) { this.aoVoltar = () => document.visibilityState === 'visible' && this.sincronizar(); addEventListener('online', this.aoVoltar); document.addEventListener('visibilitychange', this.aoVoltar); this.relogio = setInterval(this.aoVoltar, 20000); } this.mudou(); if (this.remoto) this.sincronizar(); /* sem esperar: quem veio pelo QR code vai direto ao lugar, mesmo com sinal ruim */ if (LINK) this.ligarNuvem();
  }
  // Versão em link: sem servidor, os registros ficam no banco do próprio link, com o mesmo alcance de quem pode abri-lo. Sem esse banco, ficam só no aparelho.
  async ligarNuvem() {
    this.situacao = 'Guardado só neste aparelho.'; const usar = async (n) => { try { return (await globalThis.claude?.use?.(n)) ?? null; } catch { return null; } }, db = await usar('db'); if (!db || this.fechado) return this.mudou(); this.fotosNuvem = await usar('assets'); if (this.fechado) return;
    this.col = db.collection(`registros/${this.projeto}/itens`); this.filaN = Promise.resolve(); this.parar = this.col.onSnapshot((q) => {
      let muda = false; for (const d of q.docs) { const r = structuredClone(d.data()), a = this.itens.get(d.id); if (!r?.tipo || !r.dados || typeof r.dados !== 'object' || (a && a.atualizado >= r.atualizado)) continue; this.itens.set(d.id, r); muda = true; }
      if (!q.metadata.fromCache && !this.conferida) { this.conferida = true; this.situacao = 'Guardado junto do link: aparece em todos os seus aparelhos.'; const la = new Map(q.docs.map((d) => [d.id, d.data()])); for (const r of [...this.itens.values()]) if (r.excluido && !la.has(r.id)) this.itens.delete(r.id); else if (!(la.get(r.id)?.atualizado >= r.atualizado)) this.subir(r.id); muda = true; }
      if (muda) { this.persistir().catch(() => {}); this.mudou(); }
    }, () => { this.col = null; this.situacao = 'Guardado só neste aparelho.'; this.mudou(); });
  }
  subir(id) { // um registro de cada vez; a foto sobe antes do registro que a cita
    if (!this.col) return; const col = this.col; this.filaN = this.filaN.then(async () => { const r = this.itens.get(id); if (!r) return; if (this.fotosNuvem && r.dados.fotos?.some((f) => f.startsWith('local:'))) { const l = []; for (const f of r.dados.fotos) { const b = f.startsWith('local:') ? await guarda.ler('arquivos', f) : null; if (!b) { l.push(f); continue; } try { l.push('nuvem:' + (await this.fotosNuvem.upload(b, { type: b.type || 'image/jpeg' })).id); await guarda.apagar('arquivos', f); } catch { l.push(f); } } r.dados = { ...r.dados, fotos: l }; await this.persistir(); } await col.doc(id).set(JSON.parse(JSON.stringify(r))); }).catch((e) => { this.situacao = 'Alguns registros ainda estão só neste aparelho.'; this.aviso(e?.code === 'quota_exceeded' ? 'O espaço do link acabou: este registro ficou só neste aparelho.' : 'Salvo neste aparelho. Ainda não foi para o link.'); });
  }
  fechar() { this.parar?.(); clearInterval(this.relogio); removeEventListener('online', this.aoVoltar); document.removeEventListener('visibilitychange', this.aoVoltar); this.fechado = true; }
  lista(tipo) { return [...this.itens.values()].filter((r) => r.tipo === tipo && !r.excluido).sort((a, b) => (a.criado < b.criado ? -1 : 1)); }
  // Quem dá o número é o servidor, uma vez só: o "pedido 5" é o 5 para todos, e fica sem número até ser enviado. Sem servidor, vale a ordem em que foram criados, contando os excluídos.
  numeraveis() { return [...this.itens.values()].filter((r) => NUMERADOS.includes(r.tipo)).sort((a, b) => (a.criado < b.criado ? -1 : 1)).map((r, i) => [r, this.remoto ? r.numero ?? 0 : i + 1]); }
  podeAlterar(r) { return !this.remoto || this.eu.papel !== 'obra' || r.autor === this.eu.id; }
  persistir() { return guarda.gravar('registros', this.projeto, { versao: this.versao, itens: [...this.itens] }); }
  // Tudo o que esta pessoa ainda não enviou, de todos os projetos. A chave é projeto|registro, e cada pedido leva o nome de quem fez: em aparelho dividido, o de uma pessoa nunca sai com a conta de outra.
  async todas() { return (await Promise.all((await guarda.chaves('fila')).map(async (k) => ({ k, proj: String(k).split('|')[0], ...(await guarda.ler('fila', k)) })))).filter((o) => o.id && (!o.dono || o.dono === this.eu.id)).sort((a, b) => a.ordem - b.ordem); }
  async fila() { return (await this.todas()).filter((o) => o.proj === this.projeto); }
  async contar() { this.pendentes = this.remoto ? (await this.todas().catch(() => [])).filter((o) => !o.recusado).length : 0; }
  // Uma gravação de cada vez, na ordem dos toques.
  emOrdem(f) { return (this.vez = (this.vez ?? Promise.resolve()).catch(() => {}).then(f)); }
  // A mudança vale na tela na hora, para dois toques seguidos não se atropelarem. A fila é gravada antes de qualquer envio: se o aplicativo fechar no meio, o pedido ainda está nela.
  async salvar(tipo, dados, id = crypto.randomUUID()) {
    const t = new Date().toISOString(), a = this.itens.get(id), marca = crypto.randomUUID(), r = { ...(a ?? { id, tipo, autor: this.eu.id, nomeAutor: this.eu.nome, criado: t, versao: 0, excluido: false }), dados, atualizado: t, marca }, k = this.projeto + '|' + id; this.itens.set(id, r);
    try { await this.emOrdem(async () => { if (this.remoto) { const f = await guarda.ler('fila', k), vale = f?.met === 'PUT'; await guarda.gravar('fila', k, { met: 'PUT', id, tipo, dados, marca, dono: this.eu.id, quando: Date.now(), ordem: f?.ordem ?? Date.now(), base: vale ? f.base : a?.versao ?? 0, de: vale ? f.de : a?.dados ?? null, foi: vale ? f.foi : undefined, criado: r.criado, autor: r.autor, nomeAutor: r.nomeAutor }); this.recusados.delete(id); } await this.persistir(); }); } catch (e) { if (this.itens.get(id) === r) a ? this.itens.set(id, a) : this.itens.delete(id); throw e; } // não coube no aparelho: a tela não finge que salvou
    await this.contar(); this.mudou(); this.sincronizar(); if (LINK) this.subir(id); return this.itens.get(id) ?? r;
  }
  async excluir(id) {
    const a = this.itens.get(id); if (!a) return; const nunca = a.versao === 0 && !LINK, k = this.projeto + '|' + id; if (LINK) a.atualizado = new Date().toISOString();
    if (this.remoto) await this.emOrdem(() => (nunca && !this.ocupado ? guarda.apagar('fila', k) : guarda.gravar('fila', k, { met: 'DELETE', id, marca: crypto.randomUUID(), dono: this.eu.id, ordem: Date.now() }))); this.recusados.delete(id); if (nunca) { this.itens.delete(id); this.soltarFotos(a.dados); } else a.excluido = true; await this.persistir(); await this.contar(); this.mudou(); this.sincronizar(); if (LINK) this.subir(id);
  }
  // Foto que só existe neste aparelho e perdeu o registro que a citava: ninguém mais vai abrir.
  soltarFotos(d) { for (const f of d?.fotos ?? []) if (f?.startsWith('local:')) guarda.apagar('arquivos', f).catch(() => {}); }
  retrato() { return [this.pendentes, this.online, this.recusados.size].join(); }
  async sincronizar() {
    if (!this.remoto || this.fechado || this.parado) return; if (this.ocupado) { this.denovo = true; return; } this.ocupado = true; this.mexeu = false; const antes = this.retrato();
    try { do { this.denovo = false; await this.rodada(); } while (this.denovo && !this.fechado); this.online = true; this.reclamou = false; }
    catch (e) { this.online = !(e instanceof SemRede); if (e.st === 401 || e.dados?.outra) this.entrar(e); else if (this.online && e.st !== 429 && !this.reclamou) { this.reclamou = true; this.aviso('Não consegui sincronizar: ' + e.message + ' Continuo tentando.'); } } // reclama uma vez só, até voltar a dar certo
    finally { this.ocupado = false; await this.contar().catch(() => {}); if (!this.fechado && (this.mexeu || antes !== this.retrato())) this.mudou(); } // sem novidade, a tela de quem está lendo não é refeita
  }
  async rodada() {
    let falhou = null; // vão os de todos os projetos: ninguém precisa voltar ao outro só para o pedido sair do aparelho
    const mandar = async () => { for (const o of await this.todas()) { if (this.fechado || this.parado) return; if (o.recusado) { if (o.proj === this.projeto) this.recusados.set(o.id, o.recusado); continue; } try { await this.enviarUm(o); this.mexeu = true; } catch (e) { if (e instanceof SemRede || e.st === 401 || e.st === 429 || e.dados?.outra) throw e; if (!e.st || e.st >= 500) falhou ??= e; /* este tropeçou, aqui ou no servidor: os outros seguem, e ele tenta de novo depois */ else await this.recusou(o, e); } } };
    await (navigator.locks ? navigator.locks.request('thorus-fila', { ifAvailable: true }, (vez) => vez && mandar()) : mandar()); // com o projeto aberto em duas abas, só uma envia
    if (!this.projeto || this.parado) { if (falhou) throw falhou; return; } const r = await api('GET', `/projetos/${this.projeto}/registros?desde=${this.versao}`); await this.vez?.catch(() => {}); const esperando = new Set((await this.fila()).map((o) => o.id)); if (this.versao === 0) { const vem = new Set(r.itens.map((i) => i.id)); for (const k of [...this.itens.keys()]) if (!esperando.has(k) && !vem.has(k)) { this.itens.delete(k); this.mexeu = true; } }
    for (const i of r.itens) if (!esperando.has(i.id)) { const a = this.itens.get(i.id); if (a?.versao === i.versao && a.numero === i.numero) continue; if (i.excluido) this.itens.delete(i.id); else this.itens.set(i.id, i); this.mexeu = true; } if (this.mexeu || this.versao !== r.versao) { this.versao = r.versao; await this.persistir(); } if (falhou) throw falhou;
  }
  // A lista do projeto aberto está na memória; a dos outros, só no aparelho.
  async naLista(proj, f, reler) { if (proj === this.projeto) { f(this.itens); if (reler) this.versao = 0; return; } const g = await guarda.ler('registros', proj).catch(() => null); if (!g) return; const l = new Map(g.itens); f(l); await guarda.gravar('registros', proj, { versao: reler ? 0 : g.versao, itens: [...l] }).catch(() => {}); }
  async enviarUm(o) {
    const base = `/projetos/${o.proj}/registros`, guardarFila = ({ k, proj, ...x }) => guarda.gravar('fila', k, x);
    if (o.dados?.fotos) o.dados.fotos = o.dados.fotos.filter((x) => typeof x === 'string'); if (o.met === 'PUT') for (const f of (o.dados.fotos ?? []).filter((x) => x.startsWith('local:'))) { // a foto sobe antes do registro que a cita
      const b = await guarda.ler('arquivos', f), s = b && (await enviar(o.proj, b, { tipo: 'foto', nome: f.slice(6) + '.jpg' })), troca = (l) => l?.flatMap((x) => (x !== f ? [x] : s ? [s.id] : [])); if (s) await guarda.gravar('arquivos', s.id, b).catch(() => {}); else this.aviso('Uma foto já não estava neste aparelho e ficou fora do registro.'); o.dados.fotos = troca(o.dados.fotos); await this.emOrdem(async () => { const at = await guarda.ler('fila', o.k); if (at?.dados?.fotos) { at.dados.fotos = troca(at.dados.fotos); await guarda.gravar('fila', o.k, at); } await this.naLista(o.proj, (l) => { const it = l.get(o.id); if (it?.dados?.fotos) it.dados.fotos = troca(it.dados.fotos); }); }); await guarda.apagar('arquivos', f); }
    // Anota o que está saindo: se a resposta se perder, na volta dá para saber que o que está no servidor é desta mesma pessoa, e não de outra.
    const foi = o.foi ?? []; if (o.met === 'PUT') await this.emOrdem(async () => { const at = await guarda.ler('fila', o.k); if (at?.met === 'PUT') await guarda.gravar('fila', o.k, { ...at, foi: [...foi.filter((x) => !igual(x, o.dados)), o.dados].slice(-6) }); });
    let r; for (let n = 0; ; n++) try { r = o.met === 'PUT' ? await api('PUT', `${base}/${o.id}`, { tipo: o.tipo, dados: o.dados, base: o.base, criado: o.criado }) : await api('DELETE', `${base}/${o.id}`); break; } catch (e) {
      const a = e.dados?.atual; if (e.st !== 409 || !a?.dados || n > 3) throw e; const meu = foi.some((x) => igual(x, a.dados)), velho = !meu && !!o.quando && Date.parse(a.atualizado) > o.quando + desvio(), j = meu ? o.dados : mesclar(o.de, o.dados, a.dados, velho); if (velho && !igual(j, mesclar(o.de, o.dados, a.dados))) this.aviso('Outra pessoa mexeu neste registro depois de você. No que os dois mudaram, ficou o dela.');
      if (await this.emOrdem(async () => { const at = await guarda.ler('fila', o.k); if (!at) return true; if (at.marca !== o.marca) { if (at.met === 'PUT') await guarda.gravar('fila', o.k, { ...at, dados: mesclar(o.dados, at.dados, j), base: a.versao, de: a.dados, foi: undefined }); return (this.denovo = true); } /* a pessoa mexeu de novo durante o envio: a próxima volta leva tudo */ Object.assign(o, { dados: j, base: a.versao, de: a.dados }); if (!igual(j, a.dados)) await guardarFila(o); })) return; if (igual(j, a.dados)) { r = a; break; } }
    // Conferir, comparar e apagar sem deixar um toque novo entrar no meio: ele seria apagado junto.
    await this.emOrdem(async () => { const at = await guarda.ler('fila', o.k); if (!at || at.marca === o.marca) { await guarda.apagar('fila', o.k); await this.naLista(o.proj, (l) => { const it = l.get(r.id); if (r.excluido) l.delete(r.id); else if (!it?.marca || it.marca === o.marca || o.met === 'DELETE') l.set(r.id, r); else Object.assign(it, { versao: r.versao, numero: r.numero }); /* a pessoa acabou de mexer de novo: na tela fica o dela */ }); } else { await guarda.gravar('fila', o.k, { ...at, base: r.versao, de: r.dados, foi: undefined }); await this.naLista(o.proj, (l) => { const it = l.get(r.id); if (it) Object.assign(it, { versao: r.versao, numero: r.numero }); }); } });
  }
  // O servidor não aceitou. O que a pessoa escreveu não some: fica no aparelho, marcado, para ela decidir.
  async recusou({ k, proj, ...o }, e) {
    if (o.met === 'DELETE' || e.st === 410) { await guarda.apagar('fila', k); await this.naLista(proj, (l) => l.delete(o.id), true); this.mexeu = true; if (e.st !== 404 && !(o.met === 'DELETE' && e.st === 410)) this.aviso(o.met === 'DELETE' ? 'Não foi possível excluir: ' + e.message : 'Outra pessoa excluiu este registro. Sua alteração não foi enviada.'); return; }
    if (await this.emOrdem(async () => { const at = await guarda.ler('fila', k); if (at && at.marca !== o.marca) return (this.denovo = true); await guarda.gravar('fila', k, { ...o, recusado: e.message, st: e.st }); })) return; if (proj === this.projeto) this.recusados.set(o.id, e.message); this.mexeu = true; this.aviso('Um registro não foi enviado: ' + e.message + ' Ele continua neste aparelho.');
  }
  async tentarDeNovo(id) { const k = this.projeto + '|' + id, { recusado, st, ...o } = (await guarda.ler('fila', k)) ?? {}; if (!o.id) return; await guarda.gravar('fila', k, o); this.recusados.delete(id); await this.contar(); this.mudou(); await this.sincronizar(); }
  async descartar(id) { const k = this.projeto + '|' + id; this.soltarFotos((await guarda.ler('fila', k))?.dados); await guarda.apagar('fila', k); this.recusados.delete(id); this.itens.delete(id); this.versao = 0; await this.persistir(); await this.contar(); this.mudou(); await this.sincronizar(); }
}
