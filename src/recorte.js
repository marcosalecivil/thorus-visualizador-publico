// Ferramentas sempre à mão no pé do 3D e da planta: faixa de vista, caixa de corte e seleção de peças para isolar.
// A barra de botões e a barra da ferramenta em uso ocupam o mesmo lugar: em tela pequena só cabe uma linha.
import { $, h, avisar } from './ui.js';
import { TIPOS_MEDIDA } from './medir.js';
const cota = (v) => (v < -0.004 ? '−' : '+') + Math.abs(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const DIZ = { faixa: 'Arraste a régua à direita', corte: 'Arraste as setas ou risque na planta', isolar: 'Toque nas peças', comentar: 'Toque no ponto do ajuste', medir: '', face: 'Toque na face onde o corte deve passar' };
const TITULO = { faixa: 'Faixa', corte: 'Corte', isolar: 'Isolar', comentar: 'Ajuste', medir: 'Medir', face: 'Corte' };
export function criarRecorte(ctx, { cortar, usar, irPav, foco, F, opcoesCorte, pedirSemPonto }) {
  const { cena, planta } = ctx, tira = $('tira'), sub = $('subida'); let atual = null, escolhidas = [], tPlanta = 0;
  const pav = () => ctx.proj.pavs[cena.pav], z = () => pav()?.z ?? 0, teto = () => ctx.proj.pavs[cena.pav + 1]?.z ?? cena.forro(cena.pav), fx = () => cena.corte.fx;
  const mudar = (novo) => { const c = { ...cena.corte, ...novo }; for (const k of Object.keys(c)) if (c[k] == null) delete c[k]; delete c.caixa; cortar(c); desenhar(); };

  // ---- faixa de vista: só aparece o que está entre duas alturas ----
  const Z = (i) => ctx.proj.pavs[i]?.z ?? 0, PRONTAS = [['Andar todo', (i = cena.pav) => [Z(i) - 0.3, cena.forro(i)]], ['Piso', (i = cena.pav) => [Z(i) - 0.3, Z(i) + 0.6]], ['Paredes', (i = cena.pav) => [Z(i) + 0.1, cena.forro(i) - 0.5]], ['Teto', (i = cena.pav) => [cena.forro(i) - 0.8, cena.forro(i)]]];
  const igual = (q) => { const v = q(), a = fx(); return !!a && Math.abs(a[0] - v[0]) < 0.02 && Math.abs(a[1] - v[1]) < 0.02; };
  const limites = () => (cena.modo === 'predio' ? [cena.caixa.min.y - 0.5, cena.caixa.max.y + 0.5] : [Math.min(z() - 1.2, (fx()?.[0] ?? z()) - 0.2), Math.max(teto() + 1.2, (fx()?.[1] ?? z()) + 0.2)]);
  let lim = [0, 1]; const trilho = h('div', { className: 'trilho' }), pista = h('div', { className: 'pista', title: 'Arraste para subir e descer a faixa' }), miolo = h('div', { className: 'miolo' }), marcas = h('div', { className: 'niveis' });
  const pegador = (i, nome) => h('div', { className: 'pegador ' + (i ? 'cima' : 'baixo'), tabIndex: 0, role: 'slider', 'aria-label': nome, 'aria-orientation': 'vertical' }, h('b')), topo = pegador(1, 'Altura de cima da faixa'), base = pegador(0, 'Altura de baixo da faixa'); trilho.append(pista, marcas, miolo, topo, base); sub.append(trilho);
  let pronta = null; // faixa pronta em uso: refeita quando muda de andar e quando o andar de cima termina de carregar
  const MIN = 0.1, porFaixa = (a, b, p = null) => { const f = [+a.toFixed(3), +b.toFixed(3)]; mudar({ fx: f }); pronta = p && { p, f: f.join() }; }, porPronta = (p, i) => porFaixa(...p[1](i), p), emPronta = () => (pronta && fx()?.join() === pronta.f ? pronta.p : null);
  const ajeitar = () => { const p = emPronta(); if (p && !igual(p[1])) porPronta(p); };
  function arrastar(el, fn) {
    let y0 = null, ini, l; el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); el.setPointerCapture(e.pointerId); y0 = e.clientY; ini = [...fx()]; l = [...lim]; sub.dataset.preso = ''; });
    el.addEventListener('pointermove', (e) => { if (y0 == null) return; const d = ((y0 - e.clientY) / trilho.clientHeight) * (l[1] - l[0]); fn(ini, d, l); });
    for (const ev of ['pointerup', 'pointercancel']) el.addEventListener(ev, () => { if (y0 == null) return; y0 = null; delete sub.dataset.preso; desenhar(); });
  }
  arrastar(topo, ([a, b], d, l) => porFaixa(a, Math.max(a + MIN, Math.min(l[1], b + d)))); arrastar(base, ([a, b], d, l) => porFaixa(Math.min(b - MIN, Math.max(l[0], a + d)), b));
  arrastar(pista, ([a, b], d, l) => { const k = Math.max(l[0] - a, Math.min(l[1] - b, d)); porFaixa(a + k, b + k); });
  for (const [el, i] of [[topo, 1], [base, 0]]) el.addEventListener('keydown', (e) => { const p = { ArrowUp: 0.05, ArrowDown: -0.05, PageUp: 0.5, PageDown: -0.5 }[e.key]; if (!p) return; e.preventDefault(); e.stopPropagation(); const q = [...fx()]; q[i] = i ? Math.max(q[0] + MIN, q[1] + p) : Math.min(q[1] - MIN, q[0] + p); porFaixa(...q); });
  function reguaFaixa() {
    const f = fx(), ver = atual === 'faixa' && f && !cena.reta; sub.hidden = !ver; if (!ver) return; if (sub.dataset.preso == null) lim = limites(); const [a, b] = lim, pc = (v) => ((v - a) / (b - a)) * 100, predio = cena.modo === 'predio', zero = predio ? 0 : z();
    miolo.style.bottom = pc(f[0]) + '%'; miolo.style.height = pc(f[1]) - pc(f[0]) + '%'; topo.style.bottom = pc(f[1]) + '%'; base.style.bottom = pc(f[0]) + '%'; topo.firstChild.textContent = cota(f[1] - zero); base.firstChild.textContent = cota(f[0] - zero);
    for (const [el, v] of [[topo, f[1]], [base, f[0]]]) { el.setAttribute('aria-valuenow', (v - zero).toFixed(2)); el.setAttribute('aria-valuetext', cota(v - zero) + ' m do piso'); }
    marcas.replaceChildren(...ctx.proj.pavs.filter((p) => p.z > a && p.z < b).map((p) => { const i = h('i', { title: p.nome }); i.style.bottom = pc(p.z) + '%'; return i; }));
  }
  // Trocar de andar leva a faixa junto. Faixa pronta (teto, piso...) é refeita com a altura do andar novo; faixa livre só muda de cota.
  function subir(i) { const f = fx(), dz = Z(i) - z(); if (!f || i === cena.pav) return; const p = emPronta(); if (p) porPronta(p, i); else porFaixa(f[0] + dz, f[1] + dz); }
  const soltarFaixa = () => { mudar({ fx: null }); };

  // ---- caixa de corte: setas no 3D, bordas na planta ----
  const EIXOS = [['x', 0, 0], ['x', 1, 0], ['z', 0, 2], ['z', 1, 2], ['y', 0, 1], ['y', 1, 1]];
  function abrirCaixa() {
    if (cena.corte.pl) return; const b = cena.extensao(), dentro = cena.modo === 'ambiente', p = cena.voo?.pos ?? cena.cam.position, m = 0.15;
    const pl = dentro ? [p.x - 3.5, p.z - 3.5, p.x + 3.5, p.z + 3.5] : [b.min.x - m, b.min.z - m, b.max.x + m, b.max.z + m], alt = fx() ?? (cena.modo === 'predio' ? [b.min.y - m, b.max.y + m] : [z() - 0.3, cena.forro(cena.pav)]); mudar({ pl, fx: alt });
    if (dentro) { cena.modo = 'pavimento'; cena.atualizar(); cena.enquadrar(); ctx.refletir(); } // de dentro do cômodo as setas ficam atrás da pessoa: mostra o trecho por fora
  }
  function porCaixa(pl, alt) { mudar({ pl, ...(alt ? { fx: alt } : {}) }); }
  const eixoTela = (i, p) => { const a = cena.tela(p), q = p.clone(); q.setComponent(i, q.getComponent(i) + 0.5); const b = cena.tela(q); return [(b[0] - a[0]) * 2, (b[1] - a[1]) * 2]; }; // pixels por metro ao longo do eixo
  function alcas() {
    for (const [e, l] of EIXOS) cena.desmarcar('alca' + e + l); const cx = cena.corte.caixa, ver = atual === 'corte' && cx && !cena.reta; cena.contornar(ver ? cx : null); planta.quadro = ver ? cena.corte.pl : null; planta.pedir(); if (!ver) return;
    for (const [e, l, i] of EIXOS) {
      const p = cena.cam.position.clone().set((cx[0][0] + cx[1][0]) / 2, (cx[0][1] + cx[1][1]) / 2, (cx[0][2] + cx[1][2]) / 2); p.setComponent(i, cx[l][i]); const b = cena.marcar('alca' + e + l, p, 'alca', 'button'), M = cena.marcas.at(-1); M.preso = true; M.eixo = i; b.append(h('i')); b.setAttribute('aria-label', { x: ['Borda esquerda', 'Borda direita'], z: ['Borda de cima na planta', 'Borda de baixo na planta'], y: ['Base da caixa', 'Topo da caixa'] }[e][l] + ': arraste');
      let ini = null; b.addEventListener('pointerdown', (ev) => { ev.preventDefault(); ev.stopPropagation(); b.setPointerCapture(ev.pointerId); const v = eixoTela(i, M.pos); let n = Math.hypot(...v); if (n < 12) { v[0] = n ? (v[0] / n) * 12 : 0; v[1] = n ? (v[1] / n) * 12 : -12; n = 12; } ini = { x: ev.clientX, y: ev.clientY, v, n, a: cena.corte.caixa[0][i], b: cena.corte.caixa[1][i] }; });
      b.addEventListener('pointermove', (ev) => { if (!ini) return; const d = ((ev.clientX - ini.x) * ini.v[0] + (ev.clientY - ini.y) * ini.v[1]) / (ini.n * ini.n), v = l ? Math.max(ini.a + 0.2, ini.b + d) : Math.min(ini.b - 0.2, ini.a + d); mover(e, l, v); });
      for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, () => { if (ini) { ini = null; alcas(); } });
    }
  }
  function mover(e, l, v) { // enquanto arrasta, só muda números: os botões ficam os mesmos debaixo do dedo
    const c = { ...cena.corte }; if (e === 'y') { c.fx = [...(c.fx ?? [cena.corte.caixa[0][1], cena.corte.caixa[1][1]])]; c.fx[l] = v; } else { c.pl = [...c.pl]; c.pl[l * 2 + (e === 'z' ? 1 : 0)] = v; } delete c.caixa; cortar(c); acompanhar();
  }
  function acompanhar() { const cx = cena.corte.caixa; if (!cx) return; cena.contornar(cx); planta.quadro = cena.corte.pl; for (const [e, l, i] of EIXOS) { const M = cena.marcas.find((m) => m.chave === 'alca' + e + l); if (M) { M.pos.set((cx[0][0] + cx[1][0]) / 2, (cx[0][1] + cx[1][1]) / 2, (cx[0][2] + cx[1][2]) / 2); M.pos.setComponent(i, cx[l][i]); } } }
  planta.aoQuadro = (q) => { cortar({ ...cena.corte, pl: q, caixa: undefined }); acompanhar(); };
  planta.aoQuadroFim = () => { if (cena.modo !== 'ambiente') cena.enquadrar(); }; // solta a borda na planta e o 3D aproxima do trecho
  // Gira cada seta para o lado em que ela anda na tela e afasta o par que ficou um em cima do outro (caixa baixa vista de longe).
  cena.aoQuadro = () => {
    const l = cena.marcas.filter((m) => m.eixo != null); if (!l.length) return; const v = l.map((M) => eixoTela(M.eixo, M.pos)), n = v.map((q) => Math.hypot(...q)), maior = Math.max(...n), lugar = l.map((M) => M.el.style.transform.match(/^translate\((-?[\d.e-]+)px, ?(-?[\d.e-]+)px\)/)?.slice(1).map(Number) ?? [0, 0]);
    l.forEach((M, i) => { if (n[i] > 0.01) M.el.firstChild.style.transform = `rotate(${Math.atan2(v[i][1], v[i][0])}rad)`; M.el.toggleAttribute('data-ponta', n[i] < maior * 0.14); });
    for (let i = 0; i < l.length; i += 2) { const [a, b] = [lugar[i], lugar[i + 1]], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d >= 48 || l[i].eixo !== l[i + 1]?.eixo) continue; const k = (48 - d) / 2, u = n[i] > 0.01 ? [v[i][0] / n[i], v[i][1] / n[i]] : [0, -1]; for (const [M, p, s] of [[l[i], a, -1], [l[i + 1], b, 1]]) M.el.style.transform = `translate(${p[0] + u[0] * k * s}px,${p[1] + u[1] * k * s}px) translate(-50%,-50%)`; }
  };
  // Riscar na planta o trecho que interessa: o 3D fica só com ele.
  function riscar() {
    if (document.body.dataset.foco === 'vista') foco('dividida'); $('dica').hidden = true; avisar('Arraste na planta de um canto ao outro do trecho'); if (atual !== 'corte') usar('corte', { semCaixa: true }); tira.dataset.riscando = '';
    planta.riscar = (r, fim) => { if (fim && (r[2] - r[0] < 0.4 || r[3] - r[1] < 0.4)) { planta.caixaCorte = null; planta.pedir(); return avisar('Trecho pequeno demais. Arraste de um canto ao outro.'); } if (!fim) { planta.caixaCorte = [[r[0], 0, r[1]], [r[2], 0, r[3]]]; return planta.pedir(); } planta.riscar = null; delete tira.dataset.riscando; $('aviso').hidden = true; if (cena.modo === 'predio') { cena.modo = 'pavimento'; } porCaixa(r, fx() ?? [z() - 0.3, cena.forro(cena.pav)]); cena.atualizar(); if (cena.modo === 'ambiente') { cena.modo = 'pavimento'; cena.atualizar(); } alcas(); cena.enquadrar(); ctx.mostrar3d?.(); ctx.refletir(); };
  }

  // ---- isolar: escolher uma ou várias peças e decidir o que fazer com elas ----
  function escolher(ref) { if (ref == null) return; const i = escolhidas.indexOf(ref); i < 0 ? escolhidas.push(ref) : escolhidas.splice(i, 1); cena.realcar(escolhidas); planta.marcar(els()); desenhar(); }
  function soltar() { if (!escolhidas.length) return; escolhidas = []; cena.realcar(null); planta.marcar(null); }
  const els = () => escolhidas.map((r) => cena.elementos[r]), nomeDe = (l) => (l.length === 1 ? l[0].nome : `${l.length} peças`);
  function isolar(quais) {
    const l = els(); if (!l.length) return avisar('Toque antes nas peças, no 3D ou na planta'); const chs = new Set(l.map((e) => e.ch)), sis = new Set(l.map((e) => e.camada + '|' + e.grupo)), dis = new Set(l.map((e) => e.camada)); soltar();
    if (quais === 'ocultar') { for (const c of chs) cena.ocultos.add(c); cena.regra++; cena.atualizar(); planta.pedir(); F.faixa(); return desenhar(); }
    if (quais === 'sistema') F.isolar([...sis].map((s) => s.split('|')[1]).join(', '), (e) => sis.has(e.camada + '|' + e.grupo)); else if (quais === 'disciplina') F.isolar([...dis].map((d) => F.NOME[d]).join(', '), (e) => dis.has(e.camada)); else { F.isolar(nomeDe(l), (e) => chs.has(e.ch)); if (cena.modo !== 'ambiente' && !cena.corte.pl) { const c = cena.caixa.clone().makeEmpty(), v = cena.cam.position.clone(); for (const e of l) c.expandByPoint(v.fromArray(e.min)).expandByPoint(v.fromArray(e.max)); cena.enquadrarCaixa(c.expandByScalar(1.2)); } } usar(null);
  }

  // ---- barra da ferramenta em uso ----
  const b = (t, f, at = {}) => h('button', { type: 'button', onclick: f, ...at }, t);
  function desenhar() {
    reguaFaixa(); const f = atual; tira.hidden = !f || !!cena.reta; $('doca').hidden = !!f || !!cena.reta; if (!f) return; const x = tira.querySelector('.rolo')?.scrollLeft ?? 0;
    const corpo = { faixa: () => [...PRONTAS.map((p) => b(p[0], () => porPronta(p), { 'aria-pressed': igual(p[1]) })), b('▲ Subir', () => andar(1), { 'aria-label': 'Subir um andar com a mesma faixa', title: 'Subir um andar' }), b('▼ Descer', () => andar(-1), { 'aria-label': 'Descer um andar com a mesma faixa', title: 'Descer um andar' }), b('Tirar', () => { soltarFaixa(); usar(null); })],
      corte: () => [b('Riscar na planta', riscar), b('Numa face', () => usar('face')), b('Opções', opcoesCorte), b('Tirar', () => { cortar({}); usar(null); })], face: () => [h('span', { className: 'so-mesa' }, 'Toque na face onde o corte deve passar'), b('Voltar', () => usar('corte'))],
      isolar: () => (escolhidas.length ? [h('span', { className: 'so-mesa' }, nomeDe(els())), b('Só isto', () => isolar('pecas'), { className: 'forte' }), b('Ocultar', () => isolar('ocultar')), b('O sistema', () => isolar('sistema')), b('A disciplina', () => isolar('disciplina')), b('Limpar', () => { soltar(); desenhar(); })] : [h('span', { className: 'so-mesa' }, 'Toque nas peças, no 3D ou na planta'), (F.isolado || cena.ocultos.size > 0) && b('Mostrar tudo', () => { cena.ocultos.clear(); F.isolar(null); usar(null); })]),
      comentar: () => [h('span', { className: 'so-mesa' }, 'Toque no ponto, no 3D ou na planta'), b('Sem ponto', pedirSemPonto)], medir: () => TIPOS_MEDIDA.map(([k, n, d]) => b(n, () => { cena.med.usar(k); desenhar(); avisar(d); }, { 'aria-pressed': cena.med.tipo === k })) }[f]();
    const nome = f === 'comentar' && ctx.tipoNovo === 'comentario' ? 'Comentário' : TITULO[f]; tira.replaceChildren(h('button', { type: 'button', className: 'sair', 'aria-label': 'Fechar ' + nome, onclick: () => usar(null) }, '×', h('b', {}, nome)), h('p', { className: 'diz' }, h('b', {}, nome), f === 'isolar' && escolhidas.length ? nomeDe(els()) : f === 'medir' ? TIPOS_MEDIDA.find((t) => t[0] === cena.med.tipo)?.[2] ?? '' : DIZ[f]), h('button', { type: 'button', className: 'pronto', onclick: () => usar(null) }, 'Pronto'), h('div', { className: 'rolo' }, ...corpo.filter(Boolean))); const R = tira.querySelector('.rolo'), m = R.querySelector('[aria-pressed=true]'); R.scrollLeft = x; if (m && (m.offsetLeft < R.scrollLeft + R.offsetLeft || m.offsetLeft + m.offsetWidth > R.scrollLeft + R.offsetLeft + R.clientWidth)) R.scrollLeft = m.offsetLeft - R.offsetLeft - 30;
  }
  function andar(d) { const i = cena.pav + d; if (!ctx.proj.pavs[i]) return avisar(d > 0 ? 'Este é o último pavimento' : 'Este é o primeiro pavimento'); irPav(i).catch?.(() => {}); }
  // Chamada por usar(): entra e sai das ferramentas.
  function entrar(f, { semCaixa } = {}) { if (f !== 'isolar') soltar(); if (planta.riscar && f !== 'corte') { planta.riscar = null; planta.caixaCorte = cena.corte.caixa ?? null; } delete tira.dataset.riscando; atual = f; if (f === 'faixa' && !fx()) porPronta(PRONTAS[0]); if (f === 'corte' && !semCaixa) abrirCaixa(); alcas(); desenhar(); }
  // Etiquetas do que está cortando a vista, com um toque para desfazer cada uma.
  function etiquetas() {
    const c = cena.corte, r = [], tirar = (o) => () => { mudar(o); alcas(); }; if (c.pl) r.push(['Trecho recortado', tirar({ pl: null, ...(c.fx ? { fx: null } : {}) })]); else if (c.fx) { const q = cena.modo === 'predio' ? 0 : z(); r.push([`De ${cota(c.fx[0] - q)} a ${cota(c.fx[1] - q)} m`, tirar({ fx: null })]); }
    if (c.face) r.push(['Corte numa face', tirar({ face: null })]); if (['x', 'y', 'z'].some((e) => c[e] != null)) r.push(['Corte ligado', tirar({ x: null, y: null, z: null, ix: null, iy: null, iz: null })]); return r;
  }
  planta.regra = (e) => { const f = !cena.reta && fx(); if (f && (e.max[1] < f[0] || e.min[1] > f[1]) && !['estrutura', 'alvenaria', 'arquitetura'].includes(e.camada)) return 0; return cena.situacao(e); };
  planta.versao = () => cena.regra + '|' + (cena.reta ? '' : (fx() ?? []).map((v) => v.toFixed(2)).join()); planta.vizinhos = () => (fx() && cena.modo !== 'predio' && !cena.reta ? [cena.pav - 1, cena.pav + 1].filter((i) => cena.naFaixa(i)) : []);
  const pedirPlanta = () => { if (tPlanta) return; tPlanta = setTimeout(() => { tPlanta = 0; planta.pedir(); }, 90); };
  return { entrar, desenhar, escolher, soltar, subir, ajeitar, riscar, porCaixa, abrirCaixa, alcas, etiquetas, pedirPlanta, mudar, get atual() { return atual; } };
}
