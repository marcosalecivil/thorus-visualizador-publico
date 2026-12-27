// Celular: a planta e o 3D ocupam a tela inteira. Uma faixa fina de ferramentas no pé, três botões ao alcance do polegar e mais nada:
// o resto abre num painel que sobe do pé da tela, some enquanto o dedo mexe no desenho e fecha com o "voltar" do aparelho.
import { $, h, ui, avisar, abrirPainel, fechar, bt, acoes } from './ui.js'; import { LINK } from './api.js';
const MQ = matchMedia('(max-width:600px) and (orientation:portrait),(max-height:840px) and (orientation:portrait),(max-height:520px) and (orientation:landscape)'), TOQUE = matchMedia('(pointer:coarse)');
export const celular = () => MQ.matches;
export const APPLE = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent)); // o iPad se apresenta como Mac
export const nomeCurto = (n) => (celular() ? n.replace(/^((edif[ií]cio|residencial|condom[ií]nio|empreendimento)\s+)+(?=\S)/i, '') : n); // no alto da tela só cabe o que distingue uma obra da outra
export const vibrar = (ms = 10) => { try { navigator.vibrate?.(ms); } catch { /* sem motor de vibração */ } };
const D = {
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2M20 14v6h-6v-2M18 18h2', lupa: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M15.5 15.5 21 21', dividir: 'M4 4h16v16H4zM4 12h16', reta: 'M4 20V4h16v16zM4 9h16M9 9v11', favorito: 'm12 4 2.5 5 5.5.8-4 3.9 1 5.5-5-2.6-5 2.6 1-5.5-4-3.9 5.5-.8z', ajuste: 'M4 4h16v12H11l-5 4v-4H4zM12 7v4M12 13.2v.1', lista: 'M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2', papel: 'M6 3h9l4 4v14H6zM14 3v5h5', furo: 'M4 4h16v16H4zM12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7', mudou: 'M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5', cubo: 'm12 3 8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9', planta: 'M4 4h16v16H4zM4 11h7V4M11 15v5M15 11h5', giro: 'M8 3h8v18H8zM3 8v8M21 8v8', camera: 'M4 8h4l1.5-3h5L16 8h4v11H4zM12 10.5a3 3 0 1 0 0 6 3 3 0 0 0 0-6', piso: 'm3 14 9-5 9 5-9 5zM3 10l9-5 9 5', opcoes: 'M4 7h9M19 7h1M4 17h3M13 17h7M16 4.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5M10 14.500a2.5 2.500 0 1 0 0 5 2.5 2.500 0 0 0 0-5', sol: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.500 1.500M17.500 17.500 19 19M19 5l-1.500 1.500M6.500 17.500 5 19', mao: 'M7 12V6.500a1.500 1.500 0 0 1 3 0V11M10 11V4.500a1.500 1.500 0 0 1 3 0V11M13 11V6a1.500 1.500 0 0 1 3 0v6M16 12V9a1.500 1.500 0 0 1 3 0v6a6 6 0 0 1-6 6h-1c-3 0-4-1.500-5.500-4L4.500 14c-.8-1.500 1-2.500 2-1.500L8 14', tela: 'M7 2.500h10v19H7zM11 18.500h2', baixar: 'M12 4v11M7 11l5 5 5-5M4 20h16', elo: 'M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1', sair: 'M14 4h5v16h-5M10 8l-4 4 4 4M6 12h9', fala: 'M4 5h16v11H9l-5 4z', predio: 'M5 21V4h9v17M14 9h5v12M8 8h3M8 12h3M8 16h3M3 21h18', andar: 'm3 12 9-5 9 5-9 5zM3 16.500l9 5 9-5', casa: 'M4 11l8-7 8 7v9H4zM10 20v-6h4v6', regua: 'M3 16 16 3l5 5L8 21zM7 12l2 2M10 9l3 3M13 6l2 2', corte: 'M7 3v14h14M3 7h14v14', entrar: 'M12 3a4 4 0 0 1 4 4c0 3-4 7-4 7S8 10 8 7a4 4 0 0 1 4-4M5 15c-1.500.7-2 1.400-2 2 0 2 4 3.500 9 3.500s9-1.500 9-3.500c0-.6-.5-1.300-2-2' };
export const icone = (n) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = document.createElementNS(s.namespaceURI, 'path'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); p.setAttribute('d', D[n] ?? D.papel); s.append(p); return s; };
export const ladrilho = (nome, ic, f, { ligado, conta, cor } = {}) => { const b = h('button', { type: 'button', className: 'ladrilho' + (cor ? ' ' + cor : ''), onclick: async (e) => { try { await f(e); } catch (er) { avisar(er.message); } }, ...(ligado == null ? {} : { 'aria-pressed': ligado }) }, h('i', {}, icone(ic)), h('span', {}, nome)); if (conta) b.append(h('b', {}, conta)); return b; };

export function criarCelular(ctx, { foco, irPav, usar, sigla, ler, guardar, mais, buscar, medirPlanta, sairReta }) {
  const { cena, planta } = ctx, C = document.body, raiz = document.documentElement, P = $('painel'), G = $('gaveta'), dita = (k, v) => (v ? (C.dataset[k] = '') : delete C.dataset[k]), tem = (k) => k in C.dataset, deitado = () => innerWidth > innerHeight, visivel = (e) => e.getClientRects().length > 0, topoSeguro = () => parseFloat(getComputedStyle($('medida')).paddingTop) || 0;

  // ---- quanto do pé da tela está ocupado: a planta e o 3D ficam com todo o resto ----
  let pe = -1; function medir() {
    if (!celular()) { if (pe !== -1) { pe = -1; for (const v of ['--pe', '--alt', '--tec']) raiz.style.removeProperty(v); P.style.height = ''; } return; }
    const L = deitado(), m = Math.max(0, ...[$('tira'), $('reta'), $('sub-planta'), ...(L ? [] : [$('doca')])].filter(visivel).map((e) => e.offsetHeight)), g = tem('gaveta') && !L ? G.offsetHeight : 0, v = Math.round(!P.hidden && !L ? Math.max(m, repouso - 18) : m + g);
    if (v !== pe) { pe = v; raiz.style.setProperty('--pe', v + 'px'); }
  }
  const vigia = new ResizeObserver(() => medir()); for (const e of [$('tira'), $('reta'), $('sub-planta'), $('doca'), G]) vigia.observe(e);
  const antes = [cena.folga, planta.folga]; cena.folga = () => (!celular() ? antes[0]() : [(C.dataset.foco === 'dividida' && !deitado() ? 26 : topoSeguro() + 54), 14]); planta.folga = () => (celular() ? [topoSeguro() + 58, 26] : null);

  // ---- painel que sobe do pé: arrasta pela alça, para em duas alturas, desce para fechar ----
  let repouso = 0, alto = 0, det = 'medio', tec = 0, veio = false; const parado = matchMedia('(prefers-reduced-motion:reduce)'), ALT = { peca: 250, ponto: 330, pedido: 0.62 }, util = () => (window.visualViewport?.height ?? innerHeight);
  function acertar(nova) {
    if (!celular() || P.hidden || deitado()) { P.style.height = ''; return medir(); } const y = P.scrollTop, suave = !nova || veio; P.style.transition = 'none'; const h0 = P.offsetHeight; P.style.height = 'auto'; const nat = P.scrollHeight, H = util(), pedido = ALT[P.dataset.qual] ?? 0.5; P.style.height = h0 + 'px';
    alto = Math.min(nat, H - topoSeguro() - 12); repouso = Math.min(nat, Math.round(pedido > 1 ? pedido : H * pedido)); if (alto - repouso < 60) repouso = Math.min(alto, H * 0.7); if (nova) det = 'medio'; if (tec) det = 'alto'; P.offsetHeight; if (suave) P.style.transition = ''; P.style.height = Math.round(det === 'alto' ? alto : repouso) + 'px'; if (!suave) { P.offsetHeight; P.style.transition = ''; } P.scrollTop = y; P.toggleAttribute('data-cabe', alto - repouso < 4); medir();
  }
  ui.painel = (abriu, calado) => {
    if (!celular()) { veio = false; return medir(); } if (calado) return acertar();
    if (abriu) { fecharGaveta(); fecharAndares(); P.classList.remove('saindo'); acertar(true); if (!veio && !deitado() && !parado.matches) { P.classList.add('entrando'); P.addEventListener('animationend', () => P.classList.remove('entrando'), { once: true }); } veio = true; } else if (veio) { veio = false; P.classList.remove('entrando'); if (!parado.matches) { P.classList.add('saindo'); setTimeout(() => P.classList.remove('saindo'), 230); } medir(); }
  };
  new MutationObserver(() => { if (celular() && !P.hidden && !arr) acertar(); }).observe(P, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-qual'] });
  const fecharPainel = () => { ui.aoFechar(); fechar(); };
  let arr = null; const pegar = (y) => { arr = { y, h: P.offsetHeight, l: [[performance.now(), y]] }; P.style.transition = 'none'; }, puxar = (y) => { const q = arr.h + arr.y - y, m = Math.min(repouso, arr.h); arr.l.push([performance.now(), y]); if (arr.l.length > 6) arr.l.shift(); P.style.height = Math.max(m, q > alto ? alto + (q - alto) * 0.18 : q) + 'px'; P.style.transform = q < m ? `translateY(${m - q}px)` : ''; arr.q = q; };
  function largar() {
    if (!arr) return; const { l, q = arr.h } = arr, [t0, y0] = l[0], [t1, y1] = l.at(-1), v = performance.now() - t1 > 80 ? 0 : (y0 - y1) / Math.max(1, t1 - t0), alvo = q + v * 170; arr = null; P.style.transition = ''; const op = [0, repouso, alto], m = op.reduce((a, b) => (Math.abs(b - alvo) < Math.abs(a - alvo) ? b : a));
    if (!m) { P.style.setProperty('--de', getComputedStyle(P).transform === 'none' ? '0px' : new DOMMatrix(getComputedStyle(P).transform).f + 'px'); P.style.transform = ''; fecharPainel(); return; } det = m === alto && alto > repouso ? 'alto' : 'medio'; P.style.transform = ''; P.style.height = m + 'px';
  }
  P.addEventListener('pointerdown', (e) => { if (!celular() || deitado() || !e.target.closest('header') || e.target.closest('button')) return; P.setPointerCapture(e.pointerId); pegar(e.clientY); });
  P.addEventListener('pointermove', (e) => arr && !arr.toque && puxar(e.clientY)); for (const ev of ['pointerup', 'pointercancel']) P.addEventListener(ev, (e) => { if (!arr || arr.toque) return; if (ev === 'pointerup' && Math.abs(e.clientY - arr.y) < 6 && alto - repouso > 4) { arr = null; det = det === 'alto' ? 'medio' : 'alto'; P.style.transition = ''; P.style.height = (det === 'alto' ? alto : repouso) + 'px'; return; } largar(); });
  // Lista no topo e dedo descendo: desce o painel. Em qualquer outro caso a lista rola normalmente.
  let tq = null; P.addEventListener('touchstart', (e) => { tq = celular() && !deitado() && e.touches.length === 1 && !e.target.closest('header,input[type=range],textarea,select,.fila') ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, { passive: true });
  P.addEventListener('touchmove', (e) => { if (!tq) return; const { clientX: x, clientY: y } = e.touches[0]; if (!arr) { const dy = y - tq.y; if (Math.abs(dy) < 6 && Math.abs(x - tq.x) < 6) return; if (Math.abs(x - tq.x) > Math.abs(dy) || dy < 0 || P.scrollTop > 0) { tq = null; return; } pegar(y); arr.toque = true; } if (e.cancelable) e.preventDefault(); puxar(y); }, { passive: false });
  for (const ev of ['touchend', 'touchcancel']) P.addEventListener(ev, () => { tq = null; if (arr?.toque) largar(); });
  // Teclado aberto: o painel sobe junto e o campo que está sendo escrito continua à vista.
  addEventListener('resize', () => { const e = document.activeElement; if (e?.matches?.('textarea,input:not([type=checkbox],[type=range])')) setTimeout(() => e === document.activeElement && e.scrollIntoView({ block: 'center' }), 250); }); // há navegador em que o teclado encolhe a página inteira: o campo em uso continua à vista
  const VV = window.visualViewport; if (VV) { const f = () => { if (!celular() || VV.scale > 1.01) return; /* a página está ampliada: a altura menor não é teclado */ const k = Math.max(0, Math.round(innerHeight - VV.height - VV.offsetTop)), n = k > 90 ? k : 0; if (n === tec) return; tec = n; raiz.style.setProperty('--tec', n + 'px'); if (!P.hidden) { if (!n) det = 'medio'; acertar(); if (n) requestAnimationFrame(() => P.contains(document.activeElement) && document.activeElement.scrollIntoView({ block: 'center' })); } if (n && scrollY) scrollTo(0, 0); }; VV.addEventListener('resize', f); VV.addEventListener('scroll', f); }

  // ---- gaveta das disciplinas e lista de pavimentos ----
  const fecharGaveta = () => { if (tem('gaveta')) { dita('gaveta'); pintarDoca(); medir(); } }, abrirGaveta = () => { fechar(); usar(null); fecharAndares(); dita('gaveta', true); pintarDoca(); medir(); }, pintarDoca = () => $('doca').querySelector('[data-f=camadas]').setAttribute('aria-pressed', tem('gaveta'));
  const fecharAndares = () => { if (tem('andares')) { dita('andares'); B.setAttribute('aria-expanded', 'false'); } }, abrirAndares = () => { fecharGaveta(); dita('andares', true); B.setAttribute('aria-expanded', 'true'); $('elevador').querySelector('[aria-current=true]')?.scrollIntoView({ block: 'center' }); };
  addEventListener('pointerdown', (e) => { if (tem('andares') && !e.target.closest('#elevador,#bt-andar')) { fecharAndares(); if (e.target.tagName === 'CANVAS') e.stopPropagation(); } }, true); // o toque que fecha a lista não leva a pessoa para outro lugar
  $('elevador').addEventListener('click', () => { vibrar(); fecharAndares(); });
  $('gaveta-fecha').onclick = fecharGaveta; document.querySelector('.topo').addEventListener('click', (e) => { if (celular() && !e.target.closest('button,input')) $('projeto').click(); }); // a etiqueta inteira é o botão, não só o nome

  // Um botão só para o pavimento: tocar abre a lista, arrastar para cima ou para baixo percorre os andares.
  const B = $('bt-andar'), H = $('hud'); let an = null; const nomePav = (i) => ctx.proj.pavs[i]?.nome ?? '';
  B.addEventListener('pointerdown', (e) => { B.setPointerCapture(e.pointerId); an = { y: e.clientY, i: cena.pav, n: cena.pav, foi: false }; });
  B.addEventListener('pointermove', (e) => { if (!an) return; const d = an.y - e.clientY; if (!an.foi && Math.abs(d) < 12) return; an.foi = true; const n = Math.max(0, Math.min(ctx.proj.pavs.length - 1, an.i + Math.round((d - Math.sign(d) * 6) / 24))); H.hidden = false; if (n !== an.n || !H.childElementCount) { an.n = n; vibrar(6); H.replaceChildren(h('b', {}, sigla(nomePav(n), n)), h('span', {}, nomePav(n))); } });
  for (const ev of ['pointerup', 'pointercancel']) B.addEventListener(ev, () => { const a = an; an = null; H.hidden = true; H.replaceChildren(); if (!a || ev === 'pointercancel') return; if (a.foi) { if (a.n !== cena.pav) irPav(a.n); } else tem('andares') ? fecharAndares() : abrirAndares(); });
  B.addEventListener('click', (e) => { if (e.detail === 0) tem('andares') ? fecharAndares() : abrirAndares(); }); B.addEventListener('keydown', (e) => { const d = { ArrowUp: 1, ArrowDown: -1 }[e.key]; if (d && ctx.proj.pavs[cena.pav + d]) { e.preventDefault(); e.stopPropagation(); irPav(cena.pav + d); } });

  // ---- botões do lado do polegar ----
  const CX = $('bt-contexto'), O = $('bt-outra'), Z = $('bt-centro'); CX.onclick = () => $('modos').querySelector(`[data-modo=${CX.dataset.para}]`).click();
  O.onclick = () => { foco(C.dataset.foco === 'vista' ? 'planta' : 'vista', true); if (C.dataset.foco === 'vista' && cena.modo !== 'ambiente' && !ler('dica3d', false)) { guardar('dica3d', true); avisar('Toque duas vezes no piso para entrar ali'); } };
  $('bt-ajuste').onclick = () => { fechar(); fecharGaveta(); cena.selecionar(null); usar('comentar'); vibrar(); };
  Z.onclick = () => { if (C.dataset.foco !== 'vista' && planta.deslocada) planta.enquadrar(true); if (C.dataset.foco !== 'planta' && cena.modo !== 'ambiente' && !cena.quadroCx) cena.enquadrar(); setTimeout(centro, 700); };
  let saiu = null; function centro() { const s = celular() && ((C.dataset.foco !== 'vista' && planta.deslocada) || (C.dataset.foco !== 'planta' && !cena.quadroCx && !cena.voo && (cena.modo === 'pavimento' || cena.modo === 'predio'))); if (s !== saiu) Z.hidden = !(saiu = s); }
  planta.aoDesenhar = centro;

  // ---- os controles saem da frente enquanto o dedo mexe no desenho ----
  let tMx; const mexer = () => { clearTimeout(tMx); fecharAndares(); dita('mexendo', true); }, parar = () => { clearTimeout(tMx); tMx = setTimeout(() => { dita('mexendo'); centro(); }, 220); }; cena.aoMexer = planta.aoMexer = mexer; cena.aoParar = planta.aoParar = parar;

  // ---- alavanca para andar no 3D: quanto mais longe do centro, mais rápido ----
  const M = $('manche'), bola = M.lastElementChild; let mp = null; const andar = (e) => { const r = M.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / (R * 0.72), y = (e.clientY - r.top - R) / (R * 0.72); const n = Math.hypot(x, y); if (n > 1) { x /= n; y /= n; } bola.style.transform = `translate(${x * R * 0.55}px,${y * R * 0.55}px)`; const f = Math.min(1, n) < 0.16 ? 0 : 1.35 * Math.min(1, n); cena.anda = f ? [x * f, -y * f] : [0, 0]; cena.pedir(); };
  M.addEventListener('pointerdown', (e) => { e.preventDefault(); mp = e.pointerId; M.setPointerCapture(mp); vibrar(6); andar(e); }); M.addEventListener('pointermove', (e) => e.pointerId === mp && andar(e)); for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) M.addEventListener(ev, () => { mp = cena.anda = null; bola.style.transform = ''; });

  // ---- "voltar" do aparelho: fecha o que está aberto, uma camada por vez, em vez de sair do visualizador ----
  const abertas = () => [[() => document.querySelector('.risco'), () => document.querySelector('.risco [data-cancelar]')?.click()], [() => document.querySelector('dialog[open]'), () => document.querySelector('dialog[open]').close('')], [() => tem('andares'), fecharAndares], [() => !P.hidden, fecharPainel], [() => tem('gaveta'), fecharGaveta], [() => !!C.dataset.ferr, () => usar(null)], [() => !!planta.capturar, () => ctx.desistir?.()], [() => !!planta.med, () => medirPlanta('')], [() => cena.modo === 'reta', sairReta], [() => cena.modo === 'ambiente', () => $('modos').querySelector('[data-modo=pavimento]').click()]].filter(([s]) => s());
  // Sem nada aberto, o primeiro "voltar" só avisa: um toque sem querer não tira ninguém do projeto.
  let postas = 0, indo = 0, semHist = false, tV, avisou = false; const acertarVoltar = () => { clearTimeout(tV); tV = setTimeout(() => { if (semHist || (!celular() && !TOQUE.matches)) return; const n = abertas().length + (ctx.proj.remoto && !avisou ? 1 : 0); try { if (n > postas) while (postas < n) { history.pushState({ thorus: postas + 1 }, ''); postas++; } else if (n < postas) { const d = postas - n; postas = n; indo++; history.go(-d); } } catch { semHist = true; postas = 0; } // sem histórico próprio, não mexe mais nele: voltar por engano tiraria a pessoa do projeto
    }, 90); };
  addEventListener('popstate', (e) => { if (indo) { indo--; return; } const n = e.state?.thorus ?? 0; while (postas > n) { postas--; const a = abertas()[0]; if (a) a[1](); else if (!avisou) { avisou = true; avisar('Toque em voltar de novo para sair do projeto.'); addEventListener('pointerup', () => { avisou = false; acertarVoltar(); }, { once: true }); } } acertarVoltar(); });
  new MutationObserver(() => { acertarVoltar(); medir(); }).observe(C, { attributes: true, childList: true, attributeFilter: ['data-modo', 'data-ferr', 'data-andares', 'data-gaveta', 'data-foco'] }); for (const e of [P, $('sub-planta')]) new MutationObserver(acertarVoltar).observe(e, { attributes: true, attributeFilter: ['hidden'] });

  // ---- preferências deste aparelho ----
  const pref = { sol: ler('sol', false), esquerda: ler('esquerda', false), acesa: ler('acesa', false) }; let trava = null;
  const acender = async () => { if (!pref.acesa || trava || document.hidden) return; try { trava = await navigator.wakeLock.request('screen'); trava.addEventListener('release', () => (trava = null)); } catch { trava = null; } }; document.addEventListener('visibilitychange', acender); addEventListener('pointerup', acender, { once: true });
  const vestir = () => { dita('sol', pref.sol); dita('esquerda', pref.esquerda); cena.porSol(pref.sol); planta.sol = pref.sol; planta.pedir(); document.querySelector('meta[name=theme-color]')?.setAttribute('content', pref.sol ? '#000000' : '#1D0533'); }, trocar = (k, voltar = () => painelMais(P.scrollTop)) => { pref[k] = !pref[k]; guardar(k, pref[k]); vestir(); if (k === 'acesa') pref.acesa ? acender() : trava?.release(); voltar(); };

  // ---- "Mais": tudo o que não precisa ocupar a tela ----
  let convite = null; addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); convite = e; }); addEventListener('appinstalled', () => (convite = null)); const instalado = matchMedia('(display-mode:standalone)').matches || navigator.standalone, podeInstalar = () => !LINK && !instalado && (convite || APPLE);
  // No iPhone e no iPad não há botão de instalar: a página ensina o caminho. Instalado, o que foi guardado não é apagado pelo Safari.
  const instalar = async () => {
    if (!convite) return abrirPainel('Instalar no aparelho', h('p', {}, 'O visualizador fica com ícone próprio na tela, abre sem a barra do navegador e não perde os projetos guardados.'), h('ol', { className: 'passo' }, h('li', {}, 'Abra este endereço no Safari.'), h('li', {}, 'Toque no botão Compartilhar, o quadrado com uma seta para cima.'), h('li', {}, 'Escolha Adicionar à Tela de Início.')), acoes(bt('Entendi', fechar, 'cheio')));
    const c = convite; convite = null; c.prompt(); if ((await c.userChoice)?.outcome === 'accepted') avisar('Instalado. Procure o ícone Thórus Obra na tela do aparelho.'); if (celular() && P.dataset.qual === 'mais') painelMais();
  };
  // As mesmas escolhas no menu do tablet. Instalar vale também no computador.
  const doAparelho = (voltar) => [TOQUE.matches && [pref.sol ? 'Desligar o modo sol' : 'Modo sol: mais contraste', () => trocar('sol', voltar)], TOQUE.matches && 'wakeLock' in navigator && [pref.acesa ? 'Deixar a tela apagar sozinha' : 'Manter a tela acesa', () => trocar('acesa', voltar)], podeInstalar() && ['Instalar neste aparelho', instalar]].filter(Boolean);
  function painelMais(y = 0) {
    const secao = (t, l) => { l = l.filter(Boolean); return l.length > 0 && h('section', { className: 'bloco' }, h('h3', {}, t), h('div', { className: 'ladrilhos' }, ...l)); }, m = mais();
    abrirPainel('Mais', h('button', { type: 'button', className: 'procura', onclick: buscar }, icone('lupa'), 'Buscar ambiente, prancha ou peça'),
      secao('Ver', [ladrilho('Medir', 'regua', () => { fechar(); $('doca').querySelector('[data-f=medir]').click(); }), ladrilho('Planta e 3D juntos', 'dividir', () => { fechar(); foco('dividida', true); }, { ligado: C.dataset.foco === 'dividida' }), ...m.ver]), secao('Projeto', m.projeto),
      secao('Neste celular', [ladrilho('Modo sol', 'sol', () => trocar('sol'), { ligado: pref.sol }), ladrilho('Mão esquerda', 'mao', () => trocar('esquerda'), { ligado: pref.esquerda }), 'wakeLock' in navigator && ladrilho('Tela sempre acesa', 'tela', () => trocar('acesa'), { ligado: pref.acesa }), podeInstalar() && ladrilho('Instalar no celular', 'tela', instalar), ...m.aparelho]), m.nota && h('p', { className: 'nota' }, m.nota), m.fim); P.dataset.qual = 'mais'; if (y) { acertar(); P.scrollTop = y; }
  }

  // Chamado sempre que a cena muda de modo ou de pavimento.
  function refletir() {
    const p = cena.pav, s = sigla(nomePav(p), p); if (B.dataset.s !== s) { B.dataset.s = s; B.firstElementChild.textContent = s; } B.setAttribute('aria-label', `Pavimento: ${nomePav(p)}. Toque para escolher, arraste para subir ou descer.`);
    const [para, nome, ic] = cena.modo === 'ambiente' ? ['pavimento', 'Sair', 'sair'] : cena.modo === 'predio' ? ['pavimento', 'Andar', 'andar'] : ['predio', 'Prédio', 'predio']; if (CX.dataset.nome !== nome) { CX.dataset.para = para; CX.dataset.nome = nome; CX.setAttribute('aria-label', { Sair: 'Sair deste local e ver o pavimento', Andar: 'Ver só este pavimento', Prédio: 'Ver o prédio inteiro' }[nome]); CX.replaceChildren(icone(ic), h('span', {}, nome)); }
    const v = C.dataset.foco === 'vista'; O.setAttribute('aria-label', v ? 'Abrir a planta em tela cheia' : 'Abrir o 3D em tela cheia'); cena.escondida = celular() && C.dataset.foco === 'planta'; if (!cena.escondida && cena.sujo) cena.pedir(); centro(); medir(); if (v && !planta.voce && planta.w < 200 && planta.deslocada) planta.enquadrar();
  }
  document.addEventListener('gesturestart', (e) => { if (celular() || TOQUE.matches) e.preventDefault(); }); // no iPhone e no iPad, pinça fora do desenho daria zoom na página inteira, e sem jeito de voltar: o desenho tem a pinça dele
  MQ.addEventListener('change', () => { fecharGaveta(); fecharAndares(); P.classList.remove('entrando', 'saindo'); foco(C.dataset.foco, true); acertar(true); refletir(); }); addEventListener('resize', () => { if (!tec) acertar(); medir(); });
  O.append(icone('cubo'), h('span', {}, '3D')); Z.append(icone('opcoes')); Z.replaceChildren((() => { const s = icone('papel'); s.firstChild.setAttribute('d', 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5M12 9.500v5M9.500 12h5'); return s; })()); vestir(); medir();
  return { refletir, medir, painelMais, abrirGaveta, fecharGaveta, alternarGaveta: () => (tem('gaveta') ? fecharGaveta() : abrirGaveta()), pref, doAparelho };
}
