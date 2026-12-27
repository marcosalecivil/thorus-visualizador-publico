// Busca única: ambientes, pranchas, peças e sistemas do prédio inteiro, propriedades do pavimento aberto, tarefas e comentários.
import { h, abrirPainel, acoes, bt, ui } from './ui.js';
import { nomePrancha, CAMADAS } from './camadas.js';
const NOME = Object.fromEntries(CAMADAS.map((c) => [c.id, c.nome])), limpo = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), bate = (t, ps) => ps.every((p) => t.includes(p));
// Tirar acento e maiúscula de milhares de textos a cada letra travava o celular: cada item é preparado uma vez.
const prontos = new WeakMap(), texto = (o, f) => prontos.get(o) ?? prontos.set(o, limpo(f())).get(o);
export function painelBusca(ctx, ir, inicial = '') {
  const e = h('input', { type: 'search', value: inicial, placeholder: 'Ambiente, prancha, peça, sistema ou tarefa', 'aria-label': 'Buscar no projeto', autocomplete: 'off' }), saida = h('div', { className: 'achados' }); let vez = 0, t;
  const linha = (nome, sub, f) => h('div', { className: 'item' }, h('button', { onclick: () => { ctx.ultimaBusca = e.value; f(); } }, nome, sub && h('small', {}, sub))), MAX = 8, bloco = (nome, l, total = l.length) => l.length ? [h('h3', {}, nome), ...l.slice(0, MAX), total > MAX && h('p', { className: 'nota' }, `Mais ${total - MAX}. Escreva mais uma palavra para reduzir.`)] : [];
  const pavs = (m) => { const l = [...m.keys()].sort((a, b) => a - b); return l.length > 3 ? `${l.length} pavimentos` : l.map((p) => ctx.proj.pavs[p]?.nome).join(', '); }, soma = (m) => [...m.values()].reduce((a, b) => a + b, 0);
  const buscar = async () => {
    const q = e.value.trim(), v = ++vez; if (q.length < 2) return saida.replaceChildren(h('p', { className: 'nota' }, 'Escreva ao menos duas letras. Exemplos: suíte, esgoto, quadro, pilar, 302.'));
    const { pecas, sistemas, ambientes } = ctx.indice, ps = limpo(q).split(/\s+/).filter(Boolean), amb = ambientes.filter((a) => bate(texto(a, () => a.nome + ' ' + ctx.proj.pavs[a.pav].nome), ps)).map((a) => linha(a.nome, ctx.proj.pavs[a.pav].nome, () => ir.ambiente(a)));
    const pr = ctx.proj.arquivos.filter((a) => a.tipo === 'prancha' && a.meta.m && bate(limpo(a.nome + ' ' + nomePrancha(a)), ps)).map((a) => linha(nomePrancha(a), a.nome, () => ir.prancha(a)));
    const si = sistemas.filter((s) => bate(texto(s, () => s.grupo + ' ' + NOME[s.camada]), ps)).map((s) => linha(s.grupo, `${NOME[s.camada]} · ${soma(s.pavs).toLocaleString('pt-BR')} peças · ${pavs(s.pavs)}`, () => onde(s.grupo, s.pavs, (p) => ir.sistema(s, p))));
    const pe = pecas.filter((s) => bate(texto(s, () => s.nome + ' ' + s.grupo), ps)).sort((a, b) => soma(b.pavs) - soma(a.pavs)).map((s) => linha(s.nome, `${NOME[s.camada]} · ${soma(s.pavs).toLocaleString('pt-BR')} peças · ${pavs(s.pavs)}`, () => onde(s.nome, s.pavs, (p) => ir.peca(s, p))));
    const re = ['tarefa', 'comentario', 'favorito'].flatMap((k) => ctx.regs?.lista(k) ?? []).filter((r) => bate(limpo(r.dados.texto ?? r.dados.nome ?? ''), ps)).map((r) => linha(r.dados.texto ?? r.dados.nome, { tarefa: 'Tarefa', comentario: 'Comentário', favorito: 'Favorito' }[r.tipo], () => ir.registro(r)));
    const tudo = [...bloco('Ambientes', amb), ...bloco('Sistemas', si), ...bloco('Peças', pe), ...bloco('Pranchas', pr), ...bloco('Tarefas, comentários e favoritos', re)], extra = h('div', { className: 'achados' }, q.length > 2 && h('p', { className: 'nota', role: 'status' }, 'Procurando nas propriedades deste pavimento…')); saida.replaceChildren(...tudo.filter(Boolean), extra); const nada = () => saida.replaceChildren(h('p', {}, 'Nada encontrado com essas palavras.'));
    if (q.length < 3) return tudo.length || nada(); const pv = ctx.cena.pav, { l, total } = (await ir.propriedades(ps, MAX).catch(() => null)) ?? { l: [], total: 0 }; if (v !== vez) return;
    extra.replaceChildren(...bloco('Propriedades neste pavimento', l.map((o) => linha(`${o.k}: ${o.x}`, `${o.n.toLocaleString('pt-BR')} ${o.n === 1 ? 'peça' : 'peças'} em ${ctx.proj.pavs[pv].nome}`, () => ir.propriedade(o))), total).filter(Boolean)); if (!tudo.length && !l.length) nada();
  };
  const onde = (nome, m, f) => { const l = [...m].sort((a, b) => b[0] - a[0]); if (l.length === 1) return f(l[0][0]); const aqui = m.get(ctx.cena.pav); abrirPainel(nome, acoes(bt('Voltar à busca', () => painelBusca(ctx, ir, ctx.ultimaBusca))), aqui && acoes(bt(`Ver neste pavimento (${aqui})`, () => f(ctx.cena.pav), 'cheio')), h('h3', {}, 'Em qual pavimento?'), ...l.map(([p, n]) => linha(ctx.proj.pavs[p].nome, `${n.toLocaleString('pt-BR')} ${n === 1 ? 'peça' : 'peças'}`, () => f(p)))); };
  e.oninput = () => { clearTimeout(t); t = setTimeout(buscar, 160); }; abrirPainel('Buscar', e, saida); buscar(); if (matchMedia('(pointer:fine)').matches || !inicial) e.focus(); ui.refazer = null;
}
