// Comentários, tarefas, checklists, favoritos e filtros do projeto. Grava primeiro no aparelho e envia quando houver internet.
import { guarda } from './guarda.js';
import { api, enviar, SemRede, LINK } from './api.js';
export class Registros {
  constructor(projeto, eu, remoto, { mudou = () => {}, aviso = () => {}, entrar = () => {} } = {}) { Object.assign(this, { projeto, eu, remoto, mudou, aviso, entrar, versao: 0, itens: new Map(), pendentes: 0, online: remoto }); }
  async abrir() {
    const g = await guarda.ler('registros', this.projeto).catch(() => null); if (g) { this.versao = g.versao; this.itens = new Map(g.itens); } await this.contar();
    if (this.remoto) { this.aoVoltar = () => this.sincronizar(); addEventListener('online', this.aoVoltar); this.relogio = setInterval(() => document.visibilityState === 'visible' && this.sincronizar(), 20000); await this.sincronizar(); } this.mudou(); if (LINK) this.ligarNuvem();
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
  fechar() { this.parar?.(); clearInterval(this.relogio); removeEventListener('online', this.aoVoltar); this.fechado = true; }
  lista(tipo) { return [...this.itens.values()].filter((r) => r.tipo === tipo && !r.excluido).sort((a, b) => (a.criado < b.criado ? -1 : 1)); }
  // Numeração estável: conta também os excluídos, para o "pedido 5" continuar sendo o 5.
  numeraveis() { return [...this.itens.values()].filter((r) => r.tipo === 'comentario' || r.tipo === 'tarefa').sort((a, b) => (a.criado < b.criado ? -1 : 1)); }
  podeAlterar(r) { return !this.remoto || this.eu.papel !== 'obra' || r.autor === this.eu.id; }
  persistir() { return guarda.gravar('registros', this.projeto, { versao: this.versao, itens: [...this.itens] }); }
  async minhas() { return (await guarda.chaves('fila')).filter((k) => k.startsWith(this.projeto + '|')); }
  async contar() { this.pendentes = this.remoto ? (await this.minhas().catch(() => [])).length : 0; }
  async salvar(tipo, dados, id = crypto.randomUUID()) {
    const t = new Date().toISOString(), a = this.itens.get(id), r = { ...(a ?? { id, tipo, autor: this.eu.id, nomeAutor: this.eu.nome, criado: t, versao: 0, excluido: false }), dados, atualizado: t }; this.itens.set(id, r); await this.persistir();
    if (this.remoto) await guarda.gravar('fila', this.projeto + '|' + id, { met: 'PUT', id, tipo, dados, marca: crypto.randomUUID(), ordem: (await guarda.ler('fila', this.projeto + '|' + id))?.ordem ?? Date.now() });
    await this.contar(); this.mudou(); this.sincronizar(); if (LINK) this.subir(id); return r;
  }
  async excluir(id) {
    const a = this.itens.get(id); if (!a) return; const nunca = a.versao === 0 && !LINK; if (LINK) a.atualizado = new Date().toISOString(); if (nunca) this.itens.delete(id); else a.excluido = true; await this.persistir();
    if (this.remoto) { if (nunca && !this.ocupado) await guarda.apagar('fila', this.projeto + '|' + id); else await guarda.gravar('fila', this.projeto + '|' + id, { met: 'DELETE', id, marca: crypto.randomUUID(), ordem: Date.now() }); } await this.contar(); this.mudou(); this.sincronizar(); if (LINK) this.subir(id);
  }
  async sincronizar() { if (!this.remoto || this.fechado) return; if (this.ocupado) { this.denovo = true; return; } this.ocupado = true; try { do { this.denovo = false; await this.rodada(); } while (this.denovo && !this.fechado); this.online = true; } catch (e) { this.online = !(e instanceof SemRede); if (e.st === 401) this.entrar(); else if (this.online) this.aviso('Não consegui sincronizar: ' + e.message); } finally { this.ocupado = false; await this.contar().catch(() => {}); if (!this.fechado) this.mudou(); } }
  async rodada() {
    const fila = (await Promise.all((await this.minhas()).map(async (k) => ({ k, ...(await guarda.ler('fila', k)) })))).sort((a, b) => a.ordem - b.ordem), base = `/projetos/${this.projeto}/registros`;
    for (const o of fila) {
      try {
        if (o.met === 'PUT') for (const [i, f] of (o.dados.fotos ?? []).entries()) if (f.startsWith('local:')) { // a foto sobe antes do registro que a cita
          const b = await guarda.ler('arquivos', f); if (!b) continue; const s = await enviar(this.projeto, b, { tipo: 'foto', nome: f.slice(6) + '.jpg' }); await guarda.gravar('arquivos', s.id, b); o.dados.fotos[i] = s.id; const at = await guarda.ler('fila', o.k); if (at?.dados?.fotos) { at.dados.fotos = at.dados.fotos.map((x) => (x === f ? s.id : x)); await guarda.gravar('fila', o.k, at); } const it = this.itens.get(o.id); if (it?.dados.fotos) it.dados.fotos = it.dados.fotos.map((x) => (x === f ? s.id : x)); await guarda.apagar('arquivos', f); }
        const r = o.met === 'PUT' ? await api('PUT', `${base}/${o.id}`, { tipo: o.tipo, dados: o.dados }) : await api('DELETE', `${base}/${o.id}`); const at = await guarda.ler('fila', o.k); if (at?.marca === o.marca) { await guarda.apagar('fila', o.k); this.itens.set(r.id, r); } else if (this.itens.has(r.id)) this.itens.get(r.id).versao = r.versao;
      } catch (e) { if (e instanceof SemRede || !e.st || e.st === 401 || e.st === 429 || e.st >= 500) throw e; await guarda.apagar('fila', o.k); if (!(o.met === 'DELETE' && e.st === 404)) this.aviso('Uma alteração não foi aceita: ' + e.message); this.versao = 0; }
    }
    const r = await api('GET', `${base}?desde=${this.versao}`), esperando = new Set((await this.minhas()).map((k) => k.split('|')[1])); if (this.versao === 0) for (const k of [...this.itens.keys()]) if (!esperando.has(k)) this.itens.delete(k);
    for (const i of r.itens) if (!esperando.has(i.id)) { if (i.excluido) this.itens.delete(i.id); else this.itens.set(i.id, i); } this.versao = r.versao; await this.persistir();
  }
}
