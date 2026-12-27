// O que aparece no modelo: disciplinas, sistemas dentro delas, transparência, isolamento, cores e filtros salvos.
import { CAMADAS, INSTALACOES, FILTROS_PADRAO, camadaDe } from './camadas.js';
import { grupoDe, PALETA } from './grupos.js'; import { LIDERES, codigoDe } from './acompanha.js';
import { $, h, avisar, abrirPainel, fechar, campo, acoes, bt, seletor, ui, depois } from './ui.js';
const NOME = Object.fromEntries(CAMADAS.map((c) => [c.id, c.nome])), n0 = (n) => n.toLocaleString('pt-BR'), pecas = (n) => `${n0(n)} ${n === 1 ? 'peça' : 'peças'}`;
const hsl = (i) => { const a = ((i * 137.5) % 360) / 60, c = 0.62, x = c * (1 - Math.abs((a % 2) - 1)), m = 0.16, q = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][a | 0]; return '#' + q.map((v) => Math.round((v + m) * 255).toString(16).padStart(2, '0')).join(''); };
const corN = (i) => PALETA[i] ?? hsl(i);
export function criarFiltros(ctx, { ler, guardar, livro }) {
  const { cena, planta } = ctx; let olhar = null, est = { camadas: new Set(CAMADAS.map((c) => c.id)), transp: new Set(), fora: new Set(), cor: '' }, disp = new Map(), certo = true, meus = ler('filtros', []), isolado = null, legenda = []; const abertos = new Set();
  const tem = (c) => disp.has(c), quantos = (m, pav) => (pav == null ? [...m.values()].reduce((a, b) => a + b, 0) : m.get(pav) ?? 0), ondeVer = () => (cena.modo === 'predio' ? null : cena.pav);
  const total = (c, pav) => [...(disp.get(c)?.values() ?? [])].reduce((s, m) => s + quantos(m, pav), 0);
  const soma = (camada, grupo, pav, n = 1) => { const g = disp.get(camada) ?? disp.set(camada, new Map()).get(camada), m = g.get(grupo) ?? g.set(grupo, new Map()).get(grupo); m.set(pav, (m.get(pav) ?? 0) + n); };
  // Levanta o que o projeto tem de verdade, sem precisar baixar os pavimentos: vem do índice de cada modelo.
  function catalogar(lidos) {
    disp = new Map(); certo = true; for (const [i, l] of lidos.entries()) {
      if (l.catalogo) for (const [t, , s, por, orig] of l.catalogo) { const c = camadaDe(t, l.disciplina), g = grupoDe(t, orig, s, c); for (const [p, n] of Object.entries(por)) soma(c, g, l.mapa[p] ?? 0, n); }
      else if (l.leve) certo = false; else for (const e of cena.elementos) if (e.arq === i) soma(e.camada, e.grupo, e.pav);
    }
    if (!certo) for (const l of lidos) if (l.leve && !l.catalogo) for (const c of l.disciplina === 'arq' ? ['alvenaria', 'arquitetura'] : l.disciplina === 'auto' ? CAMADAS.map((x) => x.id) : [l.disciplina]) if (!disp.has(c)) disp.set(c, new Map());
  }
  const norma = (f) => ({ camadas: new Set((f.camadas ?? []).filter((c) => NOME[c])), transp: new Set((f.transp ?? []).filter((c) => NOME[c])), fora: new Set(f.fora ?? []), cor: f.cor ?? '' });
  const chave = (f) => { const s = (x) => [...x].filter((k) => tem(k.split('|')[0])).sort().join(); return [s(f.camadas), s(f.transp), s(f.fora), f.cor ?? ''].join('/'); };
  // Filtro que promete estrutura num projeto sem estrutura aparece apagado e explica o motivo.
  const falta = (f) => { const base = f.camadas.filter((c) => !INSTALACOES.includes(c) && c !== 'arquitetura'), ins = f.camadas.filter((c) => INSTALACOES.includes(c)); return f.id === 'tudo' ? [] : [...base.filter((c) => !tem(c)), ...(ins.length && !ins.some(tem) ? ins : [])]; };
  const doProjeto = () => (ctx.regs?.lista('filtro') ?? []).map((r) => ({ ...r.dados, id: r.id, reg: r }));
  const atual = () => ({ camadas: [...est.camadas], transp: [...est.transp], fora: [...est.fora], cor: est.cor });

  // ---- quem manda na planta: a última disciplina ligada (ou a única) ----
  let ordem = []; const subir = (c) => { if (c === 'arq' || LIDERES.includes(c)) ordem = [...ordem.filter((x) => x !== c), c]; }, descer = (c) => (ordem = ordem.filter((x) => x !== c));
  const ligada = (c) => tem(c) && (est.camadas.has(c) || est.transp.has(c)), ligadas = () => LIDERES.filter(ligada);
  // Devolve a disciplina, null (nenhuma instalação ligada) ou '' (várias ligadas e a pessoa ainda não escolheu).
  function lider() {
    if (isolado) { const n = new Map(); for (const e of cena.elementos) if (e.pav === cena.pav && LIDERES.includes(e.camada) && isolado.f(e)) n.set(e.camada, (n.get(e.camada) ?? 0) + 1); const m = [...n].sort((a, b) => b[1] - a[1])[0]; if (m) return m[0]; }
    const at = ligadas(), u = ordem.findLast((c) => c === 'arq' || !tem(c) || at.includes(c)); if (u) return u; const inst = at.filter((c) => c !== 'furos'); return inst.length === 1 ? inst[0] : inst.length ? '' : at[0] ?? null;
  }
  // Prancha escolhida à mão: o 3D acompanha. Com uma só disciplina ligada, troca uma pela outra; com várias, só acende a que faltava.
  function focar(c) { if (c !== 'arq' && tem(c) && !ligada(c)) { const at = ligadas(); if (at.length === 1) { est.camadas.delete(at[0]); est.transp.delete(at[0]); descer(at[0]); } est.camadas.add(c); isolado = null; subir(c); return aplicar(); } subir(c); }
  // Códigos dos modelos que têm peça à vista neste pavimento (HID, SAN, SPK…). Vazio enquanto o pavimento não carregou.
  function codigos(c) { const a = new Set(), b = new Set(); for (const e of cena.elementos) if (e.pav === cena.pav && e.camada === c) { const s = cena.situacao(e); if (s) (s === 1 ? a : b).add(e.arq); } return new Set([...(a.size ? a : b)].map((i) => codigoDe(ctx.proj.arqs[i].nome)).filter(Boolean)); }

  function aplicar(novo) {
    cena.mudarRegras({ ativas: est.camadas, transp: est.transp, fora: est.fora, so: isolado?.f ?? null }); planta.pedir(); cena.selecionar(null); desenhar(); faixa(); ctx.mudouFiltro?.(novo === true);
  }
  function usar(f) { est = norma(f); isolado = null; const l = LIDERES.filter((c) => est.camadas.has(c) || est.transp.has(c)); ordem = ordem.filter((c) => l.includes(c) && tem(c)); if (l.length === 1) subir(l[0]); if (f.lider && (f.lider === 'arq' || l.includes(f.lider))) subir(f.lider); const c = colorir(); aplicar(true); c.then(() => { desenhar(); faixa(); }, (e) => avisar('As cores deste filtro não carregaram: ' + e.message)); } // as disciplinas mudam na hora; a cor pode depender de download
  // Acende disciplinas que a tela pedida precisa, sem apagar as outras.
  const acender = (l) => { const u = l.findLast((c) => LIDERES.includes(c)); if (u) subir(u); const f = l.filter((c) => tem(c) && !est.camadas.has(c)); if (!f.length && !isolado) return ctx.mudouFiltro?.(true); for (const c of f) { est.camadas.add(c); est.transp.delete(c); } isolado = null; aplicar(true); };
  const trocar = (c) => { est.transp.delete(c) || (est.camadas.has(c) ? est.camadas.delete(c) : est.camadas.add(c)); est.camadas.has(c) ? subir(c) : descer(c); isolado = null; aplicar(); };

  // ---- cores ----
  // Lente: cores emprestadas por um tempo (comparar revisões) sem mexer no filtro de quem está usando.
  function lente(l) { olhar = l; planta.lente = !!l; if (l) { cena.mudarRegras({ cor: l.cor }); planta.cor = l.cor; planta.pedir(); } else colorir(); faixa(); }
  async function colorir() {
    if (olhar) return lente(olhar); const m = est.cor; legenda = []; let f = null; if (m.startsWith('prop:')) { const p = cena.pav, { valores, conta, de } = await (await livro()).valor(m.slice(5)); if (est.cor !== m || cena.pav !== p || olhar) return; const l = valores.map((k, q) => [k, conta[q], q]).filter(([, n]) => n).sort((a, b) => b[1] - a[1]), cores = []; l.forEach(([, , q], i) => (cores[q] = corN(i))); f = (e) => cores[de.get(e.ch)]; legenda = l.slice(0, 60).map(([k, n, q]) => ({ nome: k || 'Sem valor', cor: cores[q], n, f: (e) => de.get(e.ch) === q })); }
    else if (m) {
      const cont = new Map(), k = m === 'disciplina' ? (c) => c : m === 'sistema' ? (c, g) => c + '|' + g : null;
      if (k) { for (const [c, gs] of disp) for (const [g, q] of gs) { const x = k(c, g); cont.set(x, (cont.get(x) ?? 0) + quantos(q, null)); } } else ctx.proj.arqs.forEach((a, i) => cont.set(i, 0));
      const l = [...cont].sort((a, b) => b[1] - a[1]), cores = new Map(l.map(([x], i) => [x, m === 'disciplina' ? CAMADAS.find((c) => c.id === x).cor : corN(i)])), de = m === 'disciplina' ? (e) => e.camada : m === 'sistema' ? (e) => e.camada + '|' + e.grupo : (e) => e.arq; f = (e) => cores.get(de(e)) ?? null;
      legenda = l.map(([x, n]) => ({ nome: m === 'disciplina' ? NOME[x] : m === 'sistema' ? x.split('|')[1] : ctx.proj.arqs[x].nome.replace(/\.ifc$/i, ''), cor: cores.get(x), n, f: (e) => de(e) === x }));
    }
    cena.mudarRegras({ cor: f }); planta.cor = f; planta.pedir();
  }
  const mudouPav = () => { if (est.cor.startsWith('prop:')) colorir().catch((e) => avisar(e.message)); if (!$('painel').hidden && $('painel').dataset.qual === 'disciplinas') painel(); };
  async function mudarCor(v) { est.cor = v; try { await colorir(); } catch (e) { est.cor = ''; await colorir(); avisar(e.message); } desenhar(); faixa(); }

  // ---- isolar e ocultar ----
  function isolar(nome, f) { isolado = f ? { nome, f } : null; aplicar(); }
  function faixa() {
    const o = cena.ocultos.size, tira = (t, f) => h('button', { onclick: f, title: t }, h('span', {}, t), h('i', { 'aria-hidden': 'true' }, '×')), l = [ctx.voltar && h('button', { onclick: () => { const v = ctx.voltar; ctx.voltar = null; faixa(); v.f(); } }, h('span', {}, '‹ ' + ctx.voltar.nome)), isolado && tira('Só ' + isolado.nome, () => isolar(null)), isolado && h('button', { className: 'claro', onclick: () => { cena.soSozinho = !cena.soSozinho; ctx.guardarResto?.(cena.soSozinho); aplicar(); } }, cena.soSozinho ? 'Ver o resto apagado' : 'Esconder o resto'), o > 0 && tira(o === 1 ? '1 peça oculta' : `${o} peças ocultas`, () => { cena.ocultos.clear(); aplicar(); }), olhar && tira('Mudanças ' + olhar.nome, olhar.sair), est.cor && !isolado && !olhar && h('button', { onclick: painel }, h('span', {}, 'Cores por ' + (est.cor.startsWith('prop:') ? est.cor.slice(5) : est.cor))), ...ctx.etiquetasCorte().map(([t, f]) => tira(t, f))].filter(Boolean); // o nome comprido encolhe; o × de desfazer continua à vista
    $('estado-vista').replaceChildren(...l); $('estado-vista').hidden = !l.length;
  }

  // ---- barra ----
  function desenhar() {
    const prontos = FILTROS_PADRAO.filter((f) => !falta(f).length), todos = [...prontos, ...doProjeto(), ...meus, ...FILTROS_PADRAO.filter((f) => !prontos.includes(f))], ch = chave(est), at = todos.find((f) => !falta(f).length && chave(norma(f)) === ch), F = $('filtros'), x = F.scrollLeft;
    F.replaceChildren(h('button', { className: 'chip novo', onclick: painel }, 'Sistemas e cores'), ...todos.map((f) => { const s = falta(f); return h('button', { className: 'chip' + (s.length ? ' sem' : ''), 'aria-pressed': f === at, title: s.length ? 'Sem modelo de ' + s.map((c) => NOME[c]).join(', ') : f.nome, onclick: () => { usar(f); if (s.length) avisar(`Este projeto ainda não tem modelo de ${s.map((c) => NOME[c].toLowerCase()).join(' e ')}.`); } }, f.nome); }), h('button', { className: 'chip novo', onclick: painelSalvos }, at ? 'Meus filtros' : 'Salvar este filtro'));
    F.scrollLeft = x; const a = F.querySelector('[aria-pressed=true]'); if (a && F.clientWidth && (a.offsetLeft < x + F.offsetLeft || a.offsetLeft + a.offsetWidth > x + F.offsetLeft + F.clientWidth)) F.scrollLeft = a.offsetLeft - F.offsetLeft - 40;
    $('camadas').replaceChildren(...CAMADAS.map((c) => {
      const ha = tem(c.id), tr = est.transp.has(c.id), on = ha && (tr || est.camadas.has(c.id)), parte = on && [...est.fora].some((k) => k.startsWith(c.id + '|')), b = h('button', { className: 'camada', 'aria-pressed': on, 'data-e': !ha ? 'sem' : tr ? 'transp' : parte ? 'parte' : on ? 'on' : 'off', title: ha ? c.nome : c.nome + ': sem modelo neste projeto', onclick: () => (ha ? trocar(c.id) : semModelo(c)) }, h('b'), h('span', { className: 'longo' }, c.nome), h('span', { className: 'curto' }, c.curto), !ha && h('small', {}, 'sem modelo')); b.style.setProperty('--c', c.cor); return b;
    }));
  }
  function semModelo(c) {
    const eq = ctx.proj.remoto && ctx.eu.papel !== 'obra'; abrirPainel(c.nome, h('p', {}, `Este projeto ainda não tem modelo de ${c.nome.toLowerCase()} carregado. Por isso ele não aparece na planta nem no 3D.`), h('p', {}, eq ? 'Envie o IFC desta disciplina, ou ligue a pasta do Google Drive, em Arquivos do projeto.' : 'Peça à Thórus o modelo desta disciplina.'), eq && acoes(bt('Arquivos do projeto', () => ctx.arquivos(), 'cheio')));
  }

  // ---- painel de disciplinas e sistemas ----
  function painel() {
    const manter = $('painel').dataset.qual === 'disciplinas' && !$('painel').hidden ? $('painel').scrollTop : 0, pav = ondeVer(), locais = ctx.proj.arqs.some((a) => !a.leve), props = est.cor.startsWith('prop:');
    const op = (c, v, t) => h('button', { 'aria-pressed': (est.transp.has(c) ? 't' : est.camadas.has(c) ? 'v' : 'o') === v, onclick: () => { isolado = null; est.transp.delete(c); est.camadas.delete(c); if (v === 't') est.transp.add(c); if (v === 'v') est.camadas.add(c); v === 'v' ? subir(c) : descer(c); aplicar(); painel(); } }, t);
    const cor = seletor([['', 'Cores do projeto'], ['disciplina', 'Disciplina'], ['sistema', 'Sistema'], ['arquivo', 'Arquivo'], ...(props ? [[est.cor, est.cor.slice(5)]] : []), ...(locais ? [] : [['?', props ? 'Outra propriedade…' : 'Propriedade do modelo…']])], est.cor); cor.onchange = () => (cor.value === '?' ? escolherProp().catch((e) => { painel(); avisar(e.message); }) : mudarCor(cor.value).then(painel));
    const bloco = (c) => {
      const gs = [...disp.get(c.id)].map(([g, m]) => [g, quantos(m, pav), quantos(m, null)]).sort((a, b) => b[1] - a[1] || b[2] - a[2]), nT = total(c.id, pav), pt = h('i', { className: 'cor' }); pt.style.background = c.cor;
      const lista = h('details', { open: abertos.has(c.id), ontoggle: (e) => (e.target.open ? abertos.add(c.id) : abertos.delete(c.id)) }, h('summary', {}, `${gs.length} ${gs.length === 1 ? 'sistema' : 'sistemas'}`), ...gs.map(([g, n, nt]) => { const k = c.id + '|' + g, cx = h('input', { type: 'checkbox', checked: !est.fora.has(k), onchange: () => { cx.checked ? est.fora.delete(k) : est.fora.add(k); isolado = null; if (cx.checked && !est.camadas.has(c.id) && !est.transp.has(c.id)) est.camadas.add(c.id); aplicar(); painel(); } }); return h('div', { className: 'sistema' + (n ? '' : ' vazio') }, h('label', { className: 'check' }, cx, h('span', {}, g, h('small', {}, n ? pecas(n) : pav == null ? '' : `nenhuma aqui, ${n0(nt)} no prédio`))), h('button', { className: 'so', onclick: () => { isolar(g, (e) => e.camada === c.id && e.grupo === g); painel(); } }, 'Só este')); }));
      return h('section', { className: 'disc' }, h('div', { className: 'cab' }, pt, h('h3', {}, c.nome, h('small', {}, nT ? pecas(nT) : pav == null || !certo ? '' : 'nada neste pavimento'))), h('div', { className: 'modos fixo', role: 'group', 'aria-label': c.nome }, op(c.id, 'v', 'Ver'), op(c.id, 't', 'Transparente'), op(c.id, 'o', 'Ocultar')), gs.length > 0 && lista);
    };
    const sem = CAMADAS.filter((c) => !tem(c.id));
    abrirPainel('Sistemas e cores', h('p', { className: 'nota' }, pav == null ? 'Contagem do prédio inteiro' : 'Contagem de ' + ctx.proj.pavs[pav].nome), campo('Colorir por', cor),
      legenda.length > 0 && h('div', { className: 'legenda' }, ...legenda.map((x) => { const i = h('i', { className: 'cor' }); i.style.background = x.cor; return h('button', { onclick: () => { isolar(x.nome, x.f); painel(); } }, i, h('span', {}, x.nome), x.n > 0 && h('small', {}, n0(x.n))); })),
      isolado && acoes(bt(`Mostrar tudo de novo (só ${isolado.nome})`, () => { isolar(null); painel(); }, 'cheio')), ...CAMADAS.filter((c) => tem(c.id)).map(bloco), sem.length > 0 && h('p', { className: 'nota' }, 'Sem modelo neste projeto: ' + sem.map((c) => c.nome.toLowerCase()).join(', ') + '.'), acoes(bt('Salvar como filtro', painelSalvos, 'cheio'), bt('Voltar ao padrão', () => { usar(FILTROS_PADRAO[0]); setTimeout(painel, 30); })));
    $('painel').dataset.qual = 'disciplinas'; $('painel').scrollTop = manter;
  }
  async function escolherProp() {
    abrirPainel('Colorir por propriedade', h('p', {}, 'Lendo as propriedades deste pavimento…')); const l = (await (await livro()).nomes()).filter(([, n, d]) => d > 1 && n > 3).sort((a, b) => (a[2] <= 40 ? 0 : 1) - (b[2] <= 40 ? 0 : 1) || b[1] - a[1]), busca = h('input', { type: 'text', placeholder: 'Procurar propriedade' }), cx = h('div', { className: 'legenda' });
    const pintar = () => { const q = busca.value.trim().toLowerCase(); cx.replaceChildren(...l.filter(([k]) => k.toLowerCase().includes(q)).slice(0, 80).map(([k, n, d]) => h('button', { onclick: () => mudarCor('prop:' + k).then(painel) }, h('span', {}, k), h('small', {}, `${d} valores em ${pecas(n)}`)))); if (!cx.children.length) cx.append(h('p', {}, 'Nenhuma propriedade com valores diferentes neste pavimento.')); }; busca.oninput = pintar; pintar(); abrirPainel('Colorir por propriedade', busca, cx);
  }

  // ---- filtros salvos ----
  const resumo = (f) => [f.camadas.map((c) => NOME[c]).join(', '), f.transp?.length && 'transparente: ' + f.transp.map((c) => NOME[c]).join(', '), f.fora?.length && `sem ${f.fora.map((k) => k.split('|')[1]).join(', ')}`, f.cor && 'cores por ' + f.cor.replace('prop:', '')].filter(Boolean).join(' · ') || 'nenhuma disciplina';
  function painelSalvos() {
    const nome = h('input', { type: 'text', maxLength: 40, placeholder: 'Ex.: Esgoto sobre estrutura' }), comp = h('input', { type: 'checkbox' }), lista = [...doProjeto(), ...meus];
    const salvar = async () => { const n = nome.value.trim(); if (!n) return nome.focus(); if (!est.camadas.size && !est.transp.size) return avisar('Ligue ao menos uma disciplina.'); const d = { nome: n, ...atual() }; if (!comp.checked) { meus = [...meus.filter((f) => f.nome !== n), { id: 'u' + Date.now(), ...d }]; guardar('filtros', meus); } await depois(comp.checked && ctx.regs.salvar('filtro', d), painelSalvos); desenhar(); avisar(`Filtro "${n}" salvo`); };
    abrirPainel('Meus filtros', campo('Nome do filtro', nome), h('p', { className: 'nota' }, 'O que está ligado agora: ' + resumo(atual())), ctx.proj.remoto && h('label', { className: 'check' }, comp, 'Mostrar para todos do projeto'), acoes(bt('Salvar filtro', salvar, 'cheio')), ...lista.map((f) => h('div', { className: 'item' }, h('button', { onclick: () => usar(f) }, f.nome, h('small', {}, (f.reg ? 'Do projeto · ' : '') + resumo(f))), (!f.reg || ctx.regs.podeAlterar(f.reg)) && h('button', { className: 'x', onclick: () => { if (!f.reg) { meus = meus.filter((q) => q !== f); guardar('filtros', meus); } depois(f.reg && ctx.regs.excluir(f.reg.id), painelSalvos).then(desenhar, (e) => avisar(e.message)); } }, 'Excluir'))));
  }
  return { lider, focar, ligadas, codigos, filtrou: () => !!isolado || est.fora.size > 0, fixar: subir, lente, acender, catalogar, aplicar, usar, atual, desenhar, painel, painelSalvos, isolar, faixa, mudouPav, zerar: () => { ordem = []; isolado = null; est.cor = ''; est.fora = new Set(); legenda = []; cena.cor = planta.cor = null; }, tem, NOME, get isolado() { return isolado; }, get disp() { return disp; } };
}
