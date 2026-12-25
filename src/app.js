import { CAMADAS, camadaDe, disciplinaDoArquivo, nomePrancha } from './camadas.js';
import { unificarPavimentos } from './ifc-leitor.js';
import { Cena } from './cena.js';
import { Planta } from './planta.js';
import { criarFiltros } from './filtros.js'; import { painelBusca } from './buscar.js'; import { TIPOS_MEDIDA, metros } from './medir.js';
import { grupoDe } from './grupos.js';
import { $, h, avisar, ui, abrirPainel, fechar, campo, acoes, bt, seletor, espera, copiar } from './ui.js';
import { qrSvg } from './qr.js'; import { api, comCache, baixar, baixarParte, baixarFolha, SemRede, LINK } from './api.js';
import { PranchaLeve } from './prancha-leve.js';
import { desmontar, ajustar } from './leve.js';
import { guarda } from './guarda.js';
import { Registros } from './registros.js';
import { entrar, aceitarConvite, escolherProjeto, painelArquivos, sair } from './conta.js'; import { avisarDeslocados } from './fonte.js';
import { criarFederado } from './federado.js'; import { criarReta } from './reta.js'; import { painelLocal } from './local.js'; import { criarAparelho } from './aparelho.js'; import { criarRecorte } from './recorte.js'; import { criarCelular, celular, ladrilho, nomeCurto, vibrar } from './celular.js';
import { LIDERES, codigoDe, disciplinaDaPrancha, modoDe, ordenar, escolher as melhorPrancha, temFolhaPrincipal } from './acompanha.js';
import { novoRegistro, verRegistro, painelLista, painelChecklists, painelDocumentos, ESTADO } from './gestao.js';
const guardar = (k, v) => { try { localStorage.setItem('thorus-visualizador:' + k, JSON.stringify(v)); } catch { avisar('Este navegador não permitiu salvar.'); } };
const ler = (k, p) => { try { return JSON.parse(localStorage.getItem('thorus-visualizador:' + k)) ?? p; } catch { return p; } };

// ---- leitor em segundo plano ----
// Só liga quando há IFC para ler no aparelho: com a versão leve, o celular nem baixa o leitor.
const fila = new Map(); let nPed = 0, w; const leitor = () => { if (w) return w; w = new Worker(new URL('./leitor.worker.js', import.meta.url), { type: 'module' });
w.onmessage = ({ data }) => { const p = fila.get(data.id); if (!p) return; if (data.progresso != null) return p.prog?.(data.progresso); fila.delete(data.id); data.erro ? p.nao(new Error(data.erro)) : p.sim(data.ok); };
w.onerror = (e) => { for (const p of fila.values()) p.nao(new Error(e.message || 'Falha no leitor de IFC')); fila.clear(); }; return w; };
const pedir = (m, prog, transf = []) => new Promise((sim, nao) => { fila.set(++nPed, { sim, nao, prog }); leitor().postMessage({ ...m, id: nPed, wasm: new URL('wasm/', document.baseURI).href }, transf); });

const cena = new Cena($('c-3d'), $('sobre')), planta = new Planta($('c-planta')); let cel = null;
cena.pisoLigado = ler('piso', true); cena.soSozinho = ler('resto', true); const LOCAL = { id: 'local', nome: LINK ? (matchMedia('(pointer:coarse)').matches ? (Math.min(screen.width, screen.height) < 600 ? 'Celular' : 'Tablet') : 'Computador') : 'Este aparelho', papel: 'equipe' };
let proj = { nome: '', arqs: [], pavs: [], arquivos: [], origem: [0, 0, 0] }, eu = LOCAL, regs = null, ferramenta = null; const folhas = new Map();
const abs = (p) => p.map((v, i) => +(v + proj.origem[i]).toFixed(3)), rel = (p) => p.map((v, i) => v - proj.origem[i]);
const zPav = (i) => proj.pavs[i]?.z ?? 0, pavDe = (z) => { let m = 0; proj.pavs.forEach((p, i) => { if (Math.abs(p.z - z) < Math.abs(proj.pavs[m].z - z)) m = i; }); return m; }, nomePav = (z) => proj.pavs[pavDe(z)]?.nome ?? '';
const ctx = { get proj() { return proj; }, get eu() { return eu; }, get regs() { return regs; }, cena, planta, abs, zPav, nomePav, vistaAtual: () => vistaAtual(), irVista: (v) => irVista(v), usar: (f) => { usar(f); fechar(); }, arquivos: () => painelArquivos(ctx), posicionar: (a) => posicionar(a), recarregar: (m) => recarregar(m), etiquetasCorte: () => recorte.etiquetas(), numero: (id) => numeros.get(id) ?? 0, retrato: (r) => (r?.daPlanta ? planta.retrato(r.ponto.x, r.ponto.z) : cena.retrato(r?.ponto)), indice: { pecas: [], sistemas: [], ambientes: [] } };
const F = criarFiltros(ctx, { ler, guardar, lerProps }); cena.abs = abs; planta.modelo = ler('pintar2d', false);
ctx.voltar = null; ctx.guardarResto = (v) => guardar('resto', v); ctx.refletir = () => refletir(); ui.mudou = () => { ctx.provisorio(null); planta.pedir(); }; ctx.provisorio = (a) => { cena.desmarcar('novo'); planta.novo = a ? { x: a.ponto.x, z: a.ponto.z, pav: a.el.pav } : null; if (a) { cena.marcar('novo', a.ponto.clone(), 'pino novo').textContent = '!'; cena.marcas.at(-1).pav = a.el.pav; planta.pedir(); } }; // ponto que está sendo pedido agora, nos dois quadros
const nomeLocal = () => $('et-vista').dataset.nome || '';
const fed = (ctx.fed = criarFederado(ctx, { irPav: (i) => irPav(i), verPonto: (...a) => verPonto(...a), F, foco: (...a) => foco(...a) })), reta = (ctx.reta = criarReta(ctx, { fed, foco: (...a) => foco(...a), refletir: () => refletir(), mostrarElemento: (r) => mostrarElemento(r), linkLocal: () => linkLocal() }));
const aparelho = criarAparelho(cena, { mudou: () => { for (const [f, s] of [['giro', aparelho.ligado], ['camera', aparelho.filmando]]) $('ferramentas').querySelector(`[data-f=${f}]`).setAttribute('aria-pressed', s); } }); cena.aoAlinhar = (dx) => aparelho.alinhar(dx);
const recorte = (ctx.recorte = criarRecorte(ctx, { cortar: (c) => cortar(c), usar: (...a) => usar(...a), irPav: (i) => irPav(i), foco: (f) => foco(f), F, opcoesCorte: () => painelCorte(), pedirSemPonto: () => { usar(null); novoRegistro(ctx, null, 'ajuste'); } }));
ctx.mostrar3d = () => { if (celular() && document.body.dataset.foco === 'planta') foco('vista'); };
Object.assign(window, { __visualizador: ctx });

// ---- abrir projeto ----
const origemBase = (l) => { const p = l.find((x) => x.prioridade) ?? l[0]; return p.base ?? p.origem; };
async function abrir(info, arquivos) {
  const { nome } = info; espera('Abrindo o projeto…'); const lidos = []; let origem = [0, 0, 0]; const indices = new Map(arquivos.filter((a) => a.leve).map((a) => [a, baixarParte(a.leve, 'indice')])); for (const p of indices.values()) p.catch(() => {}); // todos ao mesmo tempo: na rede da obra, um de cada vez demora
  try {
    for (const [i, a] of arquivos.entries()) if (a.leve) { $('espera-txt').textContent = `Abrindo ${a.nome}`; const d = JSON.parse(new TextDecoder().decode(await indices.get(a))); lidos.push({ ...a, ...ajustar(d, a.ajuste), prioridade: a.disciplina === 'arq' ? 1 : 0 }); $('espera-p').value = (i + 1) / arquivos.length; }
    if (lidos.length) origem = origemBase(lidos); if (arquivos.some((a) => !a.leve)) await pedir({ acao: 'zerar', origem: lidos.length ? origem : null });
    for (const [i, a] of arquivos.entries()) {
      if (a.leve) continue;
      $('espera-txt').textContent = `Lendo ${a.nome} (${i + 1} de ${arquivos.length})`; const bytes = await a.bytes((p) => ($('espera-p').value = (i + p * 0.5) / arquivos.length));
      const r = await pedir({ acao: 'ler', bytes }, (p) => ($('espera-p').value = (i + 0.5 + p * 0.5) / arquivos.length), [bytes]); origem = r.origem; lidos.push({ ...a, ...r, prioridade: a.disciplina === 'arq' ? 1 : 0 }); $('espera-p').value = (i + 1) / arquivos.length;
    }
  } catch (e) { $('espera').hidden = true; avisar('Não consegui abrir o arquivo: ' + e.message); return false; }
  // Modelo a mais de 1 km da maioria usa outra origem: fora da vista, para não levar a câmera junto.
  if (lidos.length > 2 && lidos.every((l) => l.leve)) { const meio = (l) => [0, 2].map((a) => (l.caixa[a] + l.caixa[a + 3]) / 2 + l.origem[a]), longe = (a, b) => Math.hypot(meio(a)[0] - meio(b)[0], meio(a)[1] - meio(b)[1]) > 1000, cheios = lidos.filter((l) => l.caixa[0] <= l.caixa[3]), fora = cheios.filter((l) => cheios.filter((x) => longe(l, x)).length > cheios.length / 2); if (fora.length) { for (const l of fora) lidos.splice(lidos.indexOf(l), 1); origem = origemBase(lidos); setTimeout(() => avisar(`${fora.map((l) => l.nome).join(', ')}: usa outra origem e ficou fora da vista.`), 1500); } }
  if (cena.reta) reta.sair(); ctx.voltar = null; fed.limpar(); cena.limpar(); planta.limpar(); fechar(); const pavs = unificarPavimentos(lidos); if (!pavs.length) pavs.push({ nome: 'Pavimento único', z: 0 });
  for (const f of folhas.values()) f.fechar(); folhas.clear(); planta.folha = null; proj = { arquivos: [], pessoas: [], ...info, origem, pavs, arqs: lidos.map((l) => ({ nome: l.nome, modelo: l.modelo, leve: l.leve })) }; blocos = []; cena.pavs = planta.pavs = pavs;
  for (const l of lidos) l.fora = new Set((l.soltas ?? []).map((s) => s[0]));
  proj.soltas = lidos.flatMap((l) => (l.soltas ?? []).map(([, nome, pav, p]) => ({ arq: l.nome, nome, pav: l.mapa[pav] ?? 0, p })));
  lidos.forEach((l, i) => { if (!l.leve) return; const d = l.origem.map((v, a) => v - origem[a]), c = l.caixa; if (c[0] <= c[3]) cena.caixa.expandByPoint(new cena.cam.position.constructor(c[0] + d[0], c[1], c[2] + d[2])).expandByPoint(new cena.cam.position.constructor(c[3] + d[0], c[4], c[5] + d[2])); for (const b of l.blocos) blocos.push({ ...b, l, i, d, em: l.mapa[b.pav] ?? 0, chave: i + ':' + b.pav, mb: ((b.c ?? 0) + (b.e ?? 0)) / 1048576, st: 0 }); });
  lidos.forEach((l, i) => { if (l.leve) return; const n = cena.elementos.length; cena.adicionar(i, l, l.disciplina, l.mapa, pavs); planta.adicionar(l, l.mapa, cena.elementos.slice(n)); });
  pronta = false; memoria = {}; semFolha.clear(); planta.todas = false; indexar(lidos); F.zerar(); F.catalogar(lidos); $('projeto').textContent = nomeCurto(nome); $('projeto').setAttribute('aria-label', nome); F.lente(null); cortar({}); cena.tamanho(); regs?.fechar(); regs = new Registros(info.id, eu, !!info.remoto, { mudou, aviso: avisar, entrar: pedirEntrada });
  montarElevador(); F.aplicar(); planta.voce = null; cena.modo = 'pavimento'; const p0 = pavInicial(pavs); if (!lidos.every((l) => l.leve)) { espera('Abrindo ' + pavs[p0].nome); await garantir(p0).catch((e) => avisar(e.message)); } irPav(p0); // a planta aparece logo; o 3D chega em seguida
  cena.enquadrar(0); espera(null); fed.carregar(); await regs.abrir(); avisarDeslocados(ctx); return true;
}
// Índice da busca: vale para o prédio inteiro mesmo com só um pavimento carregado.
function indexar(lidos) {
  const pecas = new Map(), sistemas = new Map(), ambientes = [], por = (m, k, base) => m.get(k) ?? m.set(k, { ...base, pavs: new Map() }).get(k), mais = (o, p, n) => o.pavs.set(p, (o.pavs.get(p) ?? 0) + n), somar = (nome, camada, grupo, p, n) => { mais(por(pecas, camada + '|' + grupo + '|' + nome, { nome, camada, grupo }), p, n); mais(por(sistemas, camada + '|' + grupo, { camada, grupo }), p, n); };
  for (const [i, l] of lidos.entries()) { if (l.catalogo) for (const [t, n, s, m, orig] of l.catalogo) { const c = camadaDe(t, l.disciplina), g = grupoDe(t, orig, s, c); for (const [p, q] of Object.entries(m)) somar(n, c, g, l.mapa[p] ?? 0, q); } else if (!l.leve) for (const e of cena.elementos) if (e.arq === i) somar(e.nome, e.camada, e.grupo, e.pav, 1); for (const [n, p, x, z] of l.ambientes ?? []) ambientes.push({ nome: n, pav: l.mapa[p] ?? 0, x: x + l.origem[0] - proj.origem[0], z: z + l.origem[2] - proj.origem[2] }); }
  if (!ambientes.length) for (const e of planta.espacos) ambientes.push({ nome: e.nome, pav: e.pav, x: e.x, z: e.z }); ctx.indice = { pecas: [...pecas.values()], sistemas: [...sistemas.values()], ambientes: ambientes.sort((a, b) => a.pav - b.pav || a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true })) };
}
const sigla = (n, i) => { const s = n.normalize('NFD').replace(/[\u0300-\u036f]/g, ''), d = s.match(/\d+/)?.[0]; if (/terreo/i.test(s)) return 'T'; if (/roof.*elev/i.test(s)) return 'C+'; if (/cobert|roof/i.test(s)) return 'C'; if (/lazer/i.test(s)) return 'L'; if (/casa de maq/i.test(s)) return 'CM'; const o = s.match(/outrigger(?:\s*0?(\d+))?/i); if (o) return 'O' + (o[1] ?? ''); if (/fundac|bloco/i.test(s) && !/bloco [a-z\d]/i.test(s)) return 'F'; const g = s.match(/\bG(?:aragem)?\s?0?(\d+)/i)?.[1]; if (g) return 'G' + g; if (/platib/i.test(s)) return 'P'; if (/ultima laje/i.test(s)) return 'U'; if (/topo/i.test(s)) return 'M'; if (/subsolo/i.test(s)) return 'S' + (d ?? ''); if (/garag|\bG\d/i.test(s)) return 'G' + (d ?? ''); if (/atico|barrilete/i.test(s)) return 'A'; if (/reservat/i.test(s)) return 'R'; return d ? String(+d) : String(i); };
function montarElevador() { $('elevador').replaceChildren(...proj.pavs.map((p, i) => h('button', { title: p.nome, 'aria-label': p.nome, onclick: () => irPav(i) }, sigla(p.nome, i))).reverse()); }
// Abre no térreo ou no primeiro pavimento acima dele, que é por onde se entra na obra.
const pavInicial = (ps) => { const l = ps.map((p, i) => [i, Math.abs(p.z)]).filter(([i]) => /t[eé]rreo/i.test(ps[i].nome)).sort((a, b) => a[1] - b[1]), t = l[0]?.[0] ?? -1; return Math.min(t < 0 ? 1 : t, ps.length - 1); };
function irPav(i) { if (proj.pavs[cena.pav] && i !== cena.pav && cena.corte.fx) recorte.subir(i); planta.pav = i; planta.folha = planta.folha2 = planta.foco = null; if (planta.med) planta.med.p = []; planta.enquadrar(); pronta = true; cena.mudarPav(i); trocarFonte(); refletir(); const r = blocos.length ? seguir(i) : Promise.resolve(); F.mudouPav(); fed.mudouPav(); if (cena.reta) r.then(() => cena.reta && cena.pav === i && reta.entrar(cena.reta.tipo, cena.reta.giro)); return r; }

// ---- versão leve: baixa só o pavimento em uso e os vizinhos ----
let blocos = [], vez = 0; const LIMITE_TRI = (navigator.deviceMemory ?? 8) <= 4 || matchMedia('(pointer:coarse)').matches ? 5e6 : 14e6;
async function carregarBloco(b) {
  if (b.st) return b.pr; b.st = 1; const dono = proj;
  return (b.pr = (async () => { try {
    const [c, e] = await Promise.all([b.c ? baixarParte(b.l.leve, 'c' + b.pav) : null, b.e ? baixarParte(b.l.leve, 'e' + b.pav) : null]); if (dono !== proj) return; const vazio = { elementos: [], pos: new Float32Array(0), cor: new Uint8Array(0), idx: new Uint32Array(0) }, d = { corpo: c ? desmontar(c, b.d, b.l.giro) : vazio, espacos: e ? desmontar(e, b.d, b.l.giro) : vazio, soltas: b.l.fora };
    const n = cena.elementos.length; cena.adicionar(b.i, d, b.l.disciplina, b.l.mapa, proj.pavs, b.chave); planta.adicionar(d, b.l.mapa, cena.elementos.slice(n), b.chave); b.tri = d.corpo.idx.length / 3; b.st = 2;
  } catch (x) { b.st = 0; throw x; } })());
}
async function garantir(i) { const l = blocos.filter((b) => b.em === i && b.st !== 2); for (let k = 0; k < l.length; k += 3) await Promise.all(l.slice(k, k + 3).map(carregarBloco)); return l.length; }
function aliviar(i) { // passou do limite do aparelho: solta os pavimentos mais distantes
  const l = blocos.filter((b) => b.st === 2 && Math.abs(b.em - i) > 1).sort((a, b) => Math.abs(b.em - i) - Math.abs(a.em - i)); for (const b of l) { if (cena.triangulos < LIMITE_TRI) return; cena.retirar(b.chave); planta.retirar(b.chave); b.st = 0; } }
async function seguir(i) {
  const v = ++vez, aviso = $('carregando'), depois = () => { recorte.ajeitar(); cena.atualizar(); atualizarPinos(); };
  try { aviso.hidden = !blocos.some((b) => b.em === i && b.st !== 2); if (await garantir(i)) { if (v !== vez) return; depois(); planta.folha ? (reenquadrar(i), planta.pedir()) : planta.enquadrar(); if (cena.modo === 'pavimento') cena.enquadrar(); refletir(); } acompanhar(); aviso.hidden = true; for (const j of [i - 1, i + 1]) { if (v !== vez) return; if (await garantir(j)) { depois(); planta.pedir(); } } aliviar(i); } catch (e) { if (v === vez) { aviso.hidden = true; avisar(e instanceof SemRede ? 'Este pavimento ainda não está guardado no aparelho.' : e.message); } }
}
async function predioTodo() { // estrutura e arquitetura primeiro; as instalações entram enquanto couberem no aparelho
  const v = ++vez, ordem = (b) => (b.l.disciplina === 'estrutura' ? 0 : b.l.disciplina === 'arq' ? 1 : 2), l = blocos.filter((b) => b.st !== 2).sort((a, b) => ordem(a) - ordem(b)), aviso = $('carregando'); let cheio = false; aviso.hidden = !l.length;
  try { for (let k = 0; k < l.length; k += 3) { if (v !== vez) return; if (cena.triangulos > LIMITE_TRI) { cheio = true; break; } await Promise.all(l.slice(k, k + 3).map(carregarBloco)); cena.atualizar(); } if (cheio) avisar('O prédio inteiro não cabe na memória deste aparelho. Mostrando o que coube.'); } catch (e) { avisar(e.message); } if (v === vez) aviso.hidden = true;
}

function refletir() { // mantém botões, títulos e planta de acordo com a cena
  const { pav, modo } = cena, n = proj.pavs.length; document.body.dataset.modo = modo; [...$('elevador').children].forEach((b, k) => { const s = n - 1 - k === pav; b.setAttribute('aria-current', s); if (s) b.scrollIntoView({ block: 'nearest' }); });
  $('modos').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.modo === modo)); $('et-planta').textContent = proj.pavs[pav]?.nome ?? ''; $('dica').hidden = !comDica(); $('ferramentas').querySelector('[data-f=reta]').setAttribute('aria-pressed', modo === 'reta'); if (cena.reta && ferramenta) usar(null); recorte.desenhar(); F.faixa(); aoMover(); cel?.refletir();
}
function aoMover() {
  const E = $('et-vista'); if (cena.modo === 'ambiente' || cena.modo === 'reta') { const p = cena.voo?.pos ?? cena.cam.position, e = fed.endereco(p.x, p.z), n = planta.espacoEm(p.x, p.z)?.nome ?? proj.pavs[cena.pav]?.nome ?? ''; planta.voce = { x: p.x, z: p.z, giro: cena.giro, abre: (Math.min(cena.cam.fov, 80) * Math.PI) / 180 }; if (E.dataset.nome !== n || E.dataset.e !== (e?.texto ?? '')) { E.dataset.nome = n; E.dataset.e = e?.texto ?? ''; E.dataset.ficha = ''; E.replaceChildren(n, e ? h('small', {}, e.texto) : ''); } mirar(); } else { planta.voce = planta.mira = null; delete E.dataset.ficha; E.dataset.e = ''; E.dataset.nome = E.textContent = cena.modo === 'predio' ? 'Prédio inteiro' : ''; } planta.pedir();
}
// Ponto da planta para onde a pessoa está olhando no 3D: no máximo dez vezes por segundo, para poupar o aparelho.
let tMira = 0, mirando = null; function mirar() { if (cena.modo !== 'ambiente') { planta.mira = null; return; } if (mirando) return; mirando = setTimeout(() => { mirando = null; tMira = performance.now(); if (cena.modo !== 'ambiente' || cena.voo) return; const d = cena.cam.getWorldDirection(cena.cam.position.clone()), b = cena.bate(cena.cam.position, d, 40); planta.mira = b && Math.hypot(b.ponto.x - cena.cam.position.x, b.ponto.z - cena.cam.position.z) > 0.4 ? { x: b.ponto.x, z: b.ponto.z, d: b.d } : null; planta.pedir(); }, Math.max(16, 100 - (performance.now() - tMira))); }
planta.aoArrastar = (x, z) => { if (cena.reta) { Object.assign(cena.reta, { x, z }); cena.cam.position.set(x, cena.cam.position.y, z); cena.definirCorte(cena.corte); cena.armarReta(); reta.barra(); aoMover(); } else cena.mover(x, z); }; planta.aoGirar = (a) => { if (!cena.reta) cena.girar(a); };
$('et-vista').onclick = () => { if ($('et-vista').dataset.ficha == null) return; usar(null); painelLocal(ctx, { fed, reta, etiqueta: !LINK && proj.remoto ? painelEtiqueta : null, comentar: () => { const p = cena.cam.position; novoRegistro(ctx, { el: { nome: nomeLocal(), pav: cena.pav }, ponto: p.clone().setY(zPav(cena.pav) + 1) }); }, mostrarElemento, F }); };
// Leva o 3D até um furo ou passagem: laje se vê de cima, viga se vê de baixo, a um passo dela.
async function verPonto(c, n, { eixo = 1, baixo = false, mostrar = [], ref = null, volta = null } = {}) {
  if (cena.reta) reta.sair(); fechar(); if (cena.corte.fx || cena.corte.pl) cortar({}); F.acender(mostrar); ctx.voltar = volta && { nome: volta[0], f: volta[1] }; if (document.body.dataset.foco === 'planta') foco('dividida'); const P = (x, y, z) => cena.cam.position.clone().set(x, y, z);
  const sob = cena.andarAbaixo(n); if ((eixo !== 1 || baixo) && sob >= 0) { cena.modo = 'ambiente'; await irPav(sob); await garantir(n).catch(() => {}); cena.atualizar(); cena.olharPara(c, sob, eixo); } else { cena.modo = 'pavimento'; await irPav(n); cena.enquadrarCaixa(cena.caixa.clone().makeEmpty().expandByPoint(P(c[0] - 1.5, c[1] - 0.4, c[2] - 1.5)).expandByPoint(P(c[0] + 1.5, c[1] + 0.4, c[2] + 1.5))); planta.focar(c[0], c[2], 3); }
  refletir(); const i = ref ? cena.elementos.findLastIndex((e) => e.ch === ref[0] + ':' + ref[1]) : -1; if (i >= 0) cena.selecionar(i, true); F.faixa();
}
cena.aoMover = aoMover; const foco = (f, direto) => { const D = document.body.dataset; if (celular() && f === 'dividida' && !direto) f = D.foco === 'planta' ? 'vista' : 'planta'; if (celular() && direto) guardar('focoCel', f); D.foco = f; cel?.refletir(); // no celular, "mostrar os dois" vira trocar de tela: cada um usa a tela inteira
  $('divisor').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.foco === f)); };
// Fora do prédio não há o que ver: 3 m de folga além da última peça do pavimento.
const dentro = (x, z, pav) => { const [a, b, c, d] = planta.dados(pav).cx; if (c < a || (x > a - 3 && x < c + 3 && z > b - 3 && z < d + 3)) return true; avisar('Aí não há projeto. Toque dentro do pavimento.'); return false; };
planta.aoTocar = (x, z) => { if (planta.med) return planta.pontoMedida(x, z); if (cena.reta) { Object.assign(cena.reta, { x, z }); return reta.entrar(cena.reta.tipo, cena.reta.giro); } if (!dentro(x, z, planta.pav)) return; cena.entrar(x, z, planta.pav); if (!entrou) guardar('entrou', (entrou = true)); if (document.body.dataset.foco === 'planta') foco('dividida'); refletir(); if (etiquetando) { etiquetando = false; setTimeout(painelEtiqueta, 350); } };
cena.aoSelecionar = (ref) => planta.escolher(ref == null ? null : cena.elementos[ref]);
cena.aoDuplo = (r, px, py) => { if (!r) { const p = cena.modo !== 'predio' && px != null && cena.chao(px, py); if (!p || !dentro(p.x, p.z, cena.pav)) return; r = { ponto: p, el: { pav: cena.pav } }; } fechar(); if (cena.modo === 'ambiente') { const p = r.ponto, a = cena.cam.position, d = Math.hypot(p.x - a.x, p.z - a.z), k = Math.max(0, d - (r.ponto.y > cena.pavs[cena.pav].z + 0.2 ? 0.8 : 0)) / (d || 1); cena.entrar(a.x + (p.x - a.x) * k, a.z + (p.z - a.z) * k, cena.pav, cena.giro, cena.inclina); } else { let pv = r.el.pav; if (cena.modo === 'predio') planta.pav = pv; cena.entrar(r.ponto.x, r.ponto.z, pv); planta.enquadrar(); } refletir(); };
cena.aoTocar = (r, px, py) => {
  if (ferramenta === 'medir') { if (r) { const m = cena.med.tocar(r); if (m) avisar(m); } return; }
  if (ferramenta === 'isolar') return r ? recorte.escolher(r.ref) : undefined;
  if (ferramenta === 'comentar') { const p = !r && cena.chao(px, py); if (!r && !p) return avisar('Toque em cima do modelo'); usar(null); return novoRegistro(ctx, r ?? { el: { nome: proj.pavs[cena.pav].nome, pav: cena.pav }, ponto: p }, 'ajuste'); }
  if (ferramenta === 'face') { if (r) cortarFace(r); return; }
  if (cena.reta) return reta.tocar(r); if (!r) { cena.selecionar(null); return ferramenta ? undefined : fechar(); } if (ferramenta === 'corte') return; mostrarElemento(r);
};
// Segurar o dedo num ponto, na planta ou no 3D: tudo o que se pode fazer ali.
const alvoDaPlanta = (x, z) => { const l = planta.pecasEm(x, z), e = l[0]; return { el: e ?? { nome: planta.espacoEm(x, z)?.nome ?? proj.pavs[planta.pav].nome, pav: planta.pav }, ponto: cena.cam.position.clone().set(x, e ? Math.max(e.min[1], Math.min(e.max[1], (e.min[1] + e.max[1]) / 2)) : zPav(planta.pav) + 1, z), daPlanta: true, pecas: l.filter((p, i) => l.findIndex((q) => q.nome === p.nome) === i).slice(0, 6) }; };
function painelPonto(a) {
  vibrar(14); cel.fecharGaveta(); cena.selecionar(null); const { x, z } = a.ponto, pv = a.el.pav ?? cena.pav, e = fed.endereco(x, z, pv), sala = planta.espacoEm(x, z, pv)?.nome, peca = a.ref != null ? a.el : a.pecas?.[0], piso = zPav(pv);
  abrirPainel(sala ?? e?.texto ?? proj.pavs[pv].nome, h('p', { className: 'nota' }, [proj.pavs[pv].nome, sala && e?.texto, peca?.nome].filter(Boolean).join(' · ')), h('div', { className: 'ladrilhos' }, ladrilho('Pedir ajuste', 'ajuste', () => novoRegistro(ctx, a, 'ajuste'), { cor: 'vermelho' }), ladrilho('Entrar aqui', 'entrar', () => ir.ambiente({ pav: pv, x, z })), peca && ladrilho('Ver a peça', 'cubo', () => mostrarElemento({ ref: a.ref ?? cena.elementos.indexOf(peca), el: peca, ponto: a.ponto })), ladrilho('Cortar em volta', 'corte', () => { fechar(); if (cena.modo !== 'pavimento') cena.mudarModo('pavimento'); recorte.porCaixa([x - 3, z - 3, x + 3, z + 3], [piso - 0.3, cena.forro(pv)]); cena.enquadrar(); usar('corte'); ctx.mostrar3d(); refletir(); })));
  $('painel').dataset.qual = 'ponto'; if (a.daPlanta) $('painel').dataset.lado = 'planta'; ctx.provisorio(a);
}
planta.aoSegurar = (x, z) => { if (!ferramenta && !cena.reta) painelPonto(alvoDaPlanta(x, z)); }; planta.direto = () => !!ferramenta;
cena.aoSegurar = (r, px, py) => { if (ferramenta || cena.reta) return; const p = !r && cena.chao(px, py); if (r || p) painelPonto(r ?? { el: { nome: proj.pavs[cena.pav].nome, pav: cena.pav }, ponto: p }); };
// Na planta, o toque serve à ferramenta em uso; sem ferramenta, abre o ajuste marcado ali ou entra no lugar em 3D.
{ const antes = planta.antesDeTocar; planta.antesDeTocar = (x, z, px, py) => {
  if (planta.med) return false; if (ferramenta === 'comentar') { const a = alvoDaPlanta(x, z); usar(null); novoRegistro(ctx, a, 'ajuste'); return true; }
  if (ferramenta === 'isolar') { const e = planta.pecasEm(x, z)[0]; if (e) recorte.escolher(cena.elementos.indexOf(e)); else avisar('Não há peça neste ponto da planta'); return true; } if (ferramenta === 'corte') return true;
  const p = planta.pinoEm(px, py); if (p?.id) { verRegistro(ctx, p.id); return true; } return antes(x, z);
}; }
// Propriedades de um pavimento inteiro: nome da propriedade → peça → valor.
async function lerProps(pav) {
  const v = new Map(), l = blocos.filter((b) => b.em === pav && b.p && cena.elementos.some((e) => e.arq === b.i && e.pav === pav));
  for (const b of l) { const d = JSON.parse(new TextDecoder().decode(await baixarParte(b.l.leve, 'p' + b.pav))); for (const [id, cs] of Object.entries(d.por)) for (const c of cs) for (const [k, x] of d.conj[c].itens) { const m = v.get(k) ?? v.set(k, new Map()).get(k), ch = b.i + ':' + id; if (!m.has(ch)) m.set(ch, x); } } return v;
}

// ---- elemento ----
ui.aoFechar = () => { if ($('painel').dataset.qual !== 'corte') usar(null); cena.selecionar(null); fed.aoFechar(); };
async function mostrarElemento({ ref, el, ponto, face }) {
  cena.selecionar(ref); const onde = fed.endereco(ponto?.x ?? (el.min[0] + el.max[0]) / 2, ponto?.z ?? (el.min[2] + el.max[2]) / 2, el.pav), z = zPav(el.pav), t = [0, 1, 2].map((a) => el.max[a] - el.min[a]), so = (nome, f) => () => { F.isolar(nome, f); fechar(); }, par = (a, b) => [h('dt', {}, a), h('dd', {}, b)];
  const linhas = h('dl', {}, ...par('Disciplina', F.NOME[el.camada]), ...par('Sistema', el.grupo), ...par('Pavimento', proj.pavs[el.pav].nome), ...(onde ? par('Endereço', onde.texto) : []), ...par('Altura do piso', `${metros(el.min[1] - z)} até ${metros(el.max[1] - z)}`), ...par('Medidas', [Math.max(t[0], t[2]), Math.min(t[0], t[2]), t[1]].map((v) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })).join(' × ') + ' m'), ...par('Arquivo', proj.arqs[el.arq].nome)), props = h('div');
  const fila = acoes(bt('Isolar', so(el.nome, (e) => e.ch === el.ch)), bt('Só este sistema', so(el.grupo, (e) => e.camada === el.camada && e.grupo === el.grupo)), bt('Ocultar', () => { cena.ocultar(ref); planta.pedir(); F.faixa(); fechar(); }), bt('Pedir ajuste', () => novoRegistro(ctx, { ref, el, ponto: ponto ?? cena.cam.position.clone().set(...[0, 1, 2].map((a) => (el.min[a] + el.max[a]) / 2)) }, 'ajuste'), 'cheio'), face && bt('Cortar nesta face', () => { fechar(); cortarFace({ ponto, face }); }), bt('Caixa em volta', () => { fechar(); cortarEmVolta(el); })); fila.classList.add('fila'); abrirPainel(el.nome, fila, linhas, props); $('painel').dataset.qual = 'peca';
  try { const lv = proj.arqs[el.arq].leve, g = lv ? await propsLeves(lv, el) : await pedir({ acao: 'props', modelo: proj.arqs[el.arq].modelo, el: el.id }); props.append(...g.flatMap((q) => [h('h3', {}, q.nome), h('dl', {}, ...q.itens.flatMap(([k, v]) => par(k, v)))])); } catch { props.append(h('p', {}, 'Não consegui ler as propriedades deste elemento.')); }
}
// ---- ferramentas ----
const abrirFerr = (s) => { $('ferramentas').hidden = !s; $('doca').querySelector('[data-f=mais]').setAttribute('aria-expanded', s); };
function usar(f, op) {
  if (!f) $('aviso').hidden = true; if (ferramenta === 'medir' && f !== 'medir') cena.limparMedida(); if (f && cena.reta) reta.sair(); ferramenta = f; cena.toqueUnico = ['medir', 'comentar', 'face', 'isolar'].includes(f); cena.exato = f === 'medir' || f === 'face'; abrirFerr(false); document.body.dataset.ferr = f ?? ''; recorte.entrar(f, op); $('dica').hidden = !!f || !comDica();
  for (const b of document.querySelectorAll('.doca [data-f]')) b.setAttribute('aria-pressed', b.dataset.f === f || (b.dataset.f === 'faixa' && !!cena.corte.fx && !cena.corte.pl) || (b.dataset.f === 'corte' && !!(cena.corte.pl || cena.corte.face)) || (b.dataset.f === 'isolar' && !!F.isolado));
}
const MAIS = { reta: () => { usar(null); cena.reta ? reta.sair() : reta.entrar('parede'); }, favoritos: () => painelFavoritos(), giro: () => (aparelho.ligado ? aparelho.desligar() : aparelho.ligar()), camera: () => aparelho.camera(), piso: () => { cena.pisoLigado = cena.pisoLigado === false; guardar('piso', cena.pisoLigado); cena.atualizar(); trocarPiso(); } };
$('ferramentas').addEventListener('click', (e) => { const f = e.target.closest('[data-f]')?.dataset.f; if (!f) return; abrirFerr(false); if (f !== 'piso') fechar(); return MAIS[f](); });
$('doca').addEventListener('click', (e) => { const f = e.target.closest('[data-f]')?.dataset.f; if (!f) return; if (f === 'camadas') return cel.alternarGaveta(); if (f === 'mais') return celular() ? (usar(null), cel.painelMais()) : abrirFerr($('ferramentas').hidden); const naPlanta = celular() && document.body.dataset.foco === 'planta'; fechar(); cel.fecharGaveta(); cena.selecionar(null); if (naPlanta && f === 'medir') { usar(null); return medirPlanta('linha'); } if (naPlanta && f === 'corte' && !cena.corte.pl) return recorte.riscar(); usar(f); if (f === 'medir' && !celular()) avisar(TIPOS_MEDIDA.find((t) => t[0] === cena.med.tipo)[2]); if (document.body.dataset.foco === 'planta' && !(naPlanta && f === 'isolar')) foco('dividida'); });
$('doca-planta').addEventListener('click', (e) => { const f = e.target.closest('[data-g]')?.dataset.g; if (!f) return; fechar(); cena.selecionar(null); if (f === 'medir') { usar(null); return medirPlanta('linha'); } if (f === 'recortar') return recorte.riscar(); usar('comentar'); avisar('Toque no ponto do ajuste, na planta ou no 3D'); });

// ---- corte ----
function cortar(c) { cena.definirCorte(c); cena.atualizar(); planta.caixaCorte = cena.corte.caixa ?? null; recorte.pedirPlanta(); F.faixa(); }
function cortarFace({ ponto, face }) { cortar({ ...cena.corte, face: { n: face.toArray().map((v) => +v.toFixed(4)), p: ponto.toArray(), d: 0.02 } }); usar('corte', { semCaixa: true }); painelCorte(); }
function cortarEmVolta(el) { const m = 1, z = zPav(el.pav); recorte.porCaixa([el.min[0] - m, el.min[2] - m, el.max[0] + m, el.max[2] + m], [Math.min(z - 0.3, el.min[1] - 0.3), Math.max(cena.forro(el.pav), el.max[1] + 0.2)]); if (cena.modo !== 'ambiente') cena.enquadrar(); usar('corte'); }
function painelCorte() {
  const c = { ...cena.corte }, manter = $('painel').dataset.qual === 'corte' ? $('painel').scrollTop : 0, aplicar = () => cortar({ ...c }), faixa = (r, v, min, max, passo, f, txt) => { const e = h('input', { type: 'range', min, max, step: passo, value: v }), s = h('output', {}, txt(v)); e.oninput = () => { s.textContent = txt(+e.value); f(+e.value); aplicar(); }; return h('label', {}, h('span', { className: 'medida' }, r, s), e); };
  const marcar = (r, v, f) => { const k = h('input', { type: 'checkbox', checked: v, onchange: () => { f(k.checked); aplicar(); } }); return h('label', { className: 'check' }, k, r); };
  abrirPainel('Opções do corte',
    h('section', { className: 'bloco' }, h('h3', {}, 'Corte numa face'), c.face ? [faixa('Avançar', c.face.d, -3, 8, 0.02, (v) => (c.face = { ...c.face, d: v }), (v) => metros(v)), marcar('Mostrar o outro lado', !!c.face.inv, (k) => (c.face = { ...c.face, inv: k })), acoes(bt('Outra face', escolherFace), bt('Tirar', () => { delete c.face; aplicar(); painelCorte(); }))] : acoes(bt('Tocar numa face', escolherFace))),
    h('section', { className: 'bloco' }, h('h3', {}, 'O corte não atinge'), h('div', { className: 'duas' }, ...CAMADAS.filter((x) => F.tem(x.id)).map((x) => marcar(x.nome, (c.sem ?? []).includes(x.id), (k) => { c.sem = (c.sem ?? []).filter((y) => y !== x.id); if (k) c.sem.push(x.id); })))),
    acoes(bt('Tirar todo o corte', () => { cortar({}); usar(null); fechar(); }))); $('painel').dataset.qual = 'corte'; $('painel').scrollTop = manter;
}
function escolherFace() { fechar(); usar('face'); }
const corteAbs = (c, f) => { const { caixa, ...r } = c ?? {}; return { ...r, ...(r.face ? { face: { ...r.face, p: f(r.face.p) } } : {}), ...(r.cx ? { cx: { ...r.cx, c: f(r.cx.c) } } : {}), ...(r.fx ? { fx: r.fx.map((y) => f([0, y, 0])[1]) } : {}), ...(r.pl ? { pl: [0, 2].flatMap((i) => { const q = f([r.pl[i], 0, r.pl[i + 1]]); return [q[0], q[2]]; }) } : {}) }; };
const vistaAtual = () => { const e = cena.estado(), f = F.atual(); const d = F.lider(); return { ...e, pos: abs(e.pos), alvo: abs(e.alvo), z: zPav(e.p), corte: corteAbs(e.corte, abs), c: f.camadas, ...(d ? { d } : {}), ...(f.transp.length ? { t: f.transp } : {}), ...(f.fora.length ? { x: f.fora } : {}), ...(f.cor ? { q: f.cor } : {}) }; };
let segura = 0; // a prancha que chega depois não pode tirar a câmera da vista salva
function irVista(v) { segura = performance.now() + 5000; F.usar({ camadas: v.c, transp: v.t, fora: v.x, cor: v.q, lider: v.d }); const p = pavDe(v.z), outro = p !== planta.pav, corte = corteAbs(v.corte, rel); cena.aplicarEstado({ ...v, p, pos: rel(v.pos), alvo: rel(v.alvo), corte }); cortar(corte); reta.barra(); planta.pav = cena.pav; if (outro || !planta.folha) { planta.folha = planta.folha2 = planta.foco = null; planta.enquadrar(); trocarFonte(); } if (document.body.dataset.foco === 'planta') foco('dividida'); refletir(); usar(null); if (blocos.length) cena.modo === 'predio' ? predioTodo() : manterVista(cena.pav); }
// Carrega o pavimento da vista sem mexer na câmera.
async function manterVista(p) { await garantir(p).catch((e) => avisar(e.message)); cena.atualizar(); planta.pedir(); F.faixa(); }
function painelFavoritos() {
  const nome = h('input', { type: 'text', maxLength: 50, placeholder: 'Ex.: Banho do 302, ramais' }), l = regs.lista('favorito');
  abrirPainel('Favoritos', campo('Nome da vista atual', nome), acoes(bt('Salvar vista', async () => { await regs.salvar('favorito', { nome: nome.value.trim() || nomeLocal() || proj.pavs[cena.pav].nome, v: vistaAtual() }); painelFavoritos(); avisar('Vista salva nos favoritos'); }, 'cheio')), !l.length && h('p', {}, 'Nenhuma vista salva neste projeto.'), ...l.map((f) => h('div', { className: 'item' }, h('button', { onclick: () => irVista(f.dados.v) }, f.dados.nome, h('small', {}, `${nomePav(f.dados.v.z)} · ${f.nomeAutor}`)), regs.podeAlterar(f) && h('button', { className: 'x', onclick: async () => { await regs.excluir(f.id); painelFavoritos(); } }, 'Excluir')))); ui.refazer = painelFavoritos;
}

// ---- busca ----
async function mostrarPecas(nome, f, pav) {
  if (cena.corte.fx || cena.corte.pl) cortar({}); F.isolar(nome, f); fechar(); if (cena.modo === 'ambiente') cena.modo = 'pavimento'; if (pav !== cena.pav || cena.modo !== 'pavimento') { cena.modo = 'pavimento'; await irPav(pav); } else refletir(); if (document.body.dataset.foco === 'planta') foco('dividida');
  const l = cena.elementos.filter((e) => e.pav === pav && f(e)); if (!l.length) return; const cx = cena.caixa.clone().makeEmpty(), v = cena.cam.position.clone(); for (const e of l) { cx.expandByPoint(v.fromArray(e.min)); cx.expandByPoint(v.fromArray(e.max)); } cena.enquadrarCaixa(cx.expandByScalar(0.8));
}
const ir = {
  ambiente: async (a) => { fechar(); await irPav(a.pav); cena.entrar(a.x, a.z, a.pav, a.giro ?? null); if (document.body.dataset.foco === 'planta') foco('dividida'); refletir(); },
  prancha: async (a) => { fechar(); const z = niveis(a); if (!z.some((q) => Math.abs(q - zPav(planta.pav)) <= 0.6)) await irPav(pavDe(z[0])); $('fonte').value = a.id; $('fonte').onchange(); if (document.body.dataset.foco === 'vista') foco('dividida'); },
  sistema: (s, p) => mostrarPecas(s.grupo, (e) => e.camada === s.camada && e.grupo === s.grupo, p), peca: (s, p) => mostrarPecas(s.nome, (e) => e.nome === s.nome && e.camada === s.camada && e.grupo === s.grupo, p),
  registro: (r) => (r.tipo === 'favorito' ? irVista(r.dados.v) : verRegistro(ctx, r.id)), propriedades: () => (proj.arqs.every((a) => a.leve) ? F.valoresDe() : Promise.resolve(null)),
  propriedade: async (o) => { const m = (await F.valoresDe()).get(o.k); mostrarPecas(`${o.k}: ${o.x}`, (e) => m.get(e.ch) === o.x, cena.pav); },
};

// ---- opções da planta ----
const folha2 = { id: '', cores: true };
async function painelPlanta() {
  const a = proj.arquivos.find((x) => x.id === $('fonte').value), l = pranchas().filter((x) => x !== a), med = planta.med?.tipo ?? '', piso = h('input', { type: 'checkbox', checked: planta.modelo, onchange: () => { planta.modelo = piso.checked; guardar('pintar2d', planta.modelo); planta.pedir(); } });
  const sel = seletor([['', 'Nenhuma'], ...l.map((x) => [x.id, nomePrancha(x)])], planta.folha2 ? folha2.id : ''), modo = h('input', { type: 'checkbox', checked: folha2.cores, onchange: () => { folha2.cores = modo.checked; if (planta.folha2) planta.sobrepor(planta.folha2, folha2.cores); } }), outras = new Map(l.map((x) => [x.id, x]));
  sel.onchange = async () => { folha2.id = sel.value; const x = outras.get(sel.value); if (!x) return planta.sobrepor(null); try { planta.sobrepor(await folhaNoLugar(x.meta.m ? x : { ...x, meta: a.meta }), folha2.cores); } catch (e) { avisar('Não consegui abrir: ' + e.message); } };
  abrirPainel('Opções da planta', a && h('label', { className: 'check' }, piso, 'Pintar o modelo 3D sobre a prancha'), h('section', { className: 'bloco' }, h('h3', {}, 'Medir no desenho'), h('div', { className: 'modos fixo', role: 'group' }, ...[['', 'Não medir'], ['linha', 'Comprimento'], ['area', 'Área']].map(([k, n]) => h('button', { 'aria-pressed': med === k, onclick: () => medirPlanta(k) }, n)))),
    a && h('section', { className: 'bloco' }, campo('Comparar com outra prancha ou revisão', sel), h('label', { className: 'check' }, modo, 'Destacar diferenças por cor'), h('p', { className: 'nota' }, 'Azul só existe na prancha aberta. Vermelho só existe na outra. Escuro existe nas duas.')), acoes(bt('Enquadrar', () => planta.enquadrar()))); $('painel').dataset.lado = 'planta';
  if (a && proj.remoto && a.revisao > 1) for (const q of await api('GET', `/projetos/${proj.id}/revisoes?${new URLSearchParams({ nome: a.nome })}`).catch(() => [])) if (q.id !== a.id) { outras.set(q.id, q); sel.append(h('option', { value: q.id }, `Revisão anterior ${q.revisao} desta prancha`)); }
}
function medirPlanta(k) { planta.medir(k); fechar(); $('sub-planta').hidden = !k; if (!k) return; if (document.body.dataset.foco === 'vista') foco('dividida'); avisar(k === 'area' ? 'Toque nos cantos da área' : 'Toque nos pontos do trecho'); $('sub-planta').replaceChildren(...[['linha', 'Comprimento'], ['area', 'Área']].map(([t, n]) => h('button', { 'aria-pressed': t === k, onclick: () => medirPlanta(t) }, n)), h('button', { onclick: () => { planta.med.p = []; planta.pedir(); } }, 'Limpar'), h('button', { 'aria-label': 'Parar de medir', onclick: () => medirPlanta('') }, '×')); }
const numeros = new Map(); // o número do registro segue a ordem em que foi criado e é o mesmo na planta, no 3D e na lista
function atualizarPinos() {
  cena.marcas.filter((m) => m.chave.startsWith('pino')).forEach((m) => cena.desmarcar(m.chave)); planta.pinos = []; if (!regs) return; numeros.clear(); const l = regs.numeraveis().filter((r, i) => { numeros.set(r.id, i + 1); return !r.excluido; });
  for (const r of l) { if (!r.dados.pos || r.dados.estado === 'concluida') continue; const n = numeros.get(r.id), p = rel(r.dados.pos), cor = r.tipo === 'tarefa' ? ESTADO[r.dados.estado][1] : '#7B3FB0', b = cena.marcar('pino' + n, cena.cam.position.clone().fromArray(p), 'pino', 'button'), pav = pavDe(r.dados.z); b.textContent = n; b.style.background = cor; b.setAttribute('aria-label', (r.dados.pedido ? 'Pedido de ajuste: ' : r.tipo === 'tarefa' ? 'Tarefa: ' : 'Comentário: ') + r.dados.texto.slice(0, 60)); b.onclick = () => verRegistro(ctx, r.id); cena.marcas.at(-1).pav = pav; planta.pinos.push({ n, id: r.id, x: p[0], z: p[2], pav, cor }); } planta.pedir();
}
const propsLeves = async (lv, el) => { const d = JSON.parse(new TextDecoder().decode(await baixarParte(lv, 'p' + el.bl))); return (d.por[el.id] ?? []).map((i) => d.conj[i]); };
const trocarPiso = () => { $('bt-piso').setAttribute('aria-pressed', cena.pisoLigado); const a = pranchas().find((x) => x.id === $('fonte').value); if (a) estender(a); };
function mudou() { // chegou ou saiu alguma coisa: atualiza pinos, filtros, situação da rede e o painel aberto
  atualizarPinos(); F.desenhar(); const n = regs.pendentes, off = proj.remoto && (!regs.online || !navigator.onLine); $('rede').hidden = !proj.remoto || (!off && !n); $('rede').textContent = off ? (n ? `Sem internet · ${n} por enviar` : 'Sem internet') : `Enviando ${n}…`; const ed = $('painel').contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName), texto = [...$('painel').querySelectorAll('textarea,input[type=text]')].some((x) => x.value); if (!$('painel').hidden && ui.refazer && !ed && !texto) ui.refazer();
}
let tGiro; addEventListener('resize', () => { clearTimeout(tGiro); tGiro = setTimeout(() => proj.pavs.length && refletir(), 200); }); // girou o aparelho: mantém o andar atual à vista
addEventListener('offline', () => regs && mudou()); addEventListener('online', () => regs && mudou());

// ---- pranchas ----
// Uma prancha pode valer para vários pavimentos (o tipo, por exemplo): meta.zs guarda os níveis.
const niveis = (a) => a.meta.zs ?? (a.meta.z != null ? [a.meta.z] : []);
const pranchas = () => proj.arquivos.filter((a) => a.tipo === 'prancha' && a.meta.m && niveis(a).some((z) => Math.abs(z - zPav(planta.pav)) <= 0.6));
// ---- a prancha acompanha o 3D: a disciplina ligada por último manda na planta, no mesmo pavimento ----
const GRUPO_PR = { arq: 'Arquitetura', estrutura: 'Estrutura', ...Object.fromEntries(LIDERES.map((c) => [c, F.NOME[c]])), auto: 'Outras pranchas' }, daBase = (a) => ['arq', 'auto'].includes(disciplinaDaPrancha(a.nome)), nivelAtual = () => zPav(planta.pav).toFixed(1);
let pronta = false, memoria = {}, tAc = 0, manda = null; const semFolha = new Set(); // memoria: o que a pessoa escolheu em cada disciplina enquanto o projeto está aberto
function folhaDe(d, l) { // a prancha desta disciplina neste pavimento, ou null quando não há
  const m = memoria[d], q = m?.por[nivelAtual()] && l.find((a) => a.id === m.por[nivelAtual()]); if (m?.modelo) return null; if (q) return q; const doTipo = l.filter((a) => disciplinaDaPrancha(a.nome) === d); if (!LIDERES.includes(d)) return melhorPrancha(doTipo, { antes: m?.antes });
  const v = F.codigos(d); return melhorPrancha(doTipo, { antes: m?.antes, visiveis: v, filtrados: F.filtrou() ? v : null, temPrincipal: temFolhaPrincipal(proj.arquivos.filter((a) => a.tipo === 'prancha'), d) });
}
const folhaBase = (l) => folhaDe('arq', l) ?? folhaDe('auto', l);
function decidir(l) { // [disciplina que manda, prancha, disciplina pintada por cima da prancha de base]
  let d = F.lider(); if (d === '') { if (l.some(daBase)) d = 'arq'; else { const at = F.ligadas(); d = at.find((c) => { const q = folhaDe(c, l); return q && modoDe(q) < 2; }) ?? at.find((c) => folhaDe(c, l)) ?? at[0]; if (!proj.arquivos.some((a) => a.tipo === 'prancha' && a.meta.m && daBase(a))) F.fixar(d); } }
  if (planta.todas) return [d, null, null]; if (!d) { const c = F.atual().camadas, soEst = c.includes('estrutura') && !c.includes('alvenaria') && !c.includes('arquitetura'); return [null, soEst ? folhaDe('estrutura', l) : folhaBase(l) ?? folhaDe('estrutura', l), null]; }
  if (d === 'arq') return [d, folhaBase(l), null]; const q = folhaDe(d, l); if (q || memoria[d]?.modelo) return [d, q, null]; const b = folhaBase(l); return [d, b, b ? d : null]; // sem prancha da disciplina aqui: usa a de arquitetura com o modelo dela por cima
}
function montarLista(l, d, q) {
  const g = new Map(), por = [d, 'arq', 'estrutura', ...LIDERES, 'auto'].filter((x, i, v) => x && v.indexOf(x) === i), at = F.ligadas(), op = (v, t, dica) => h('option', { value: v, title: dica ?? t }, t); for (const a of l) { const k = disciplinaDaPrancha(a.nome); (g.get(k) ?? g.set(k, []).get(k)).push(a); }
  const mod = [...new Set([LIDERES.includes(d) ? d : '', ...at.filter((c) => !g.has(c))])], ops = [...mod.map((c) => op('m:' + c, c ? `${F.NOME[c]} · desenho do modelo` : 'Desenho do modelo')), ...(at.length > 1 ? [op('m:*', 'Todas as disciplinas juntas')] : [])];
  $('fonte').replaceChildren(...por.filter((k) => g.has(k)).map((k) => h('optgroup', { label: GRUPO_PR[k] ?? 'Outras pranchas' }, ...ordenar(g.get(k)).map((a) => op(a.id, nomePrancha(a), a.nome)))), h('optgroup', { label: 'Direto do modelo 3D' }, ...ops)); $('fonte').hidden = !l.length && ops.length < 2; $('fonte').value = q?.id ?? (planta.todas ? 'm:*' : 'm:' + (LIDERES.includes(d) ? d : ''));
  const abas = [...(l.some(daBase) ? ['arq'] : []), ...at]; $('abas').hidden = abas.length < 2; $('abas').replaceChildren(...abas.map((c) => { const k = CAMADAS.find((x) => x.id === c), b = h('button', { type: 'button', 'aria-pressed': !planta.todas && c === d, title: `Ver ${(k?.nome ?? 'Arquitetura').toLowerCase()} na planta`, onclick: () => { esquecerModelo(); F.focar(c); trocarFonte(true); } }, h('i', {}), k?.curto ?? 'Arquitetura'); b.style.setProperty('--c', k?.cor ?? '#8E6BB0'); return b; }));
}
const esquecerModelo = () => { planta.todas = false; for (const m of Object.values(memoria)) m.modelo = false; };
function trocarFonte(manter = false) {
  clearTimeout(tAc); const l = pranchas(), [d, q, sobre] = decidir(l), c = cena.caixa, era = $('fonte').value; planta.area = c.isEmpty() ? null : [c.min.x - 2, c.min.z - 2, c.max.x + 2, c.max.z + 2]; manda = d; planta.destaque = d; planta.sobre = sobre; montarLista(l, d, q);
  if (manter && era !== $('fonte').value) { $('fonte').classList.remove('mudou'); $('fonte').offsetWidth; $('fonte').classList.add('mudou'); }
  if (LIDERES.includes(d) && !planta.todas && !memoria[d]?.modelo && (!q || sobre) && l.length && !semFolha.has(d)) { semFolha.add(d); avisar(`Sem prancha de ${F.NOME[d].toLowerCase()} neste pavimento. A planta mostra o desenho do modelo.`); }
  if (q) return mostrarFolha(q, manter); cena.tirarPiso(); noPiso = ''; $('bt-piso').hidden = true; planta.usarFolha(null, manter && planta.deslocada); $('dica').textContent = DICA; refletir();
}
// Mudou o filtro no 3D: a planta vai para a disciplina certa, no mesmo lugar em que a pessoa estava olhando.
function acompanhar(novo) {
  if (!pronta || planta.capturar || !proj.pavs.length) return; if (novo) { memoria = {}; planta.todas = false; } else if ((F.lider() || manda) !== manda) esquecerModelo(); const l = pranchas(), [d, q, sobre] = decidir(l); if (d === manda && sobre === planta.sobre && (q?.id ?? '') === (/^m:/.test($('fonte').value) ? '' : $('fonte').value)) { montarLista(l, d, q); return planta.pedir(); } trocarFonte(true);
}
ctx.mudouFiltro = (novo) => { clearTimeout(tAc); acompanhar.novo ||= novo; tAc = setTimeout(() => { const n = acompanhar.novo; acompanhar.novo = false; acompanhar(n); }, 160); };
// Estende a prancha no piso do 3D (só uma por vez, a que está aberta na planta).
let noPiso = ''; async function estender(a) {
  const pv = planta.pav, ch = a.id + '|' + pv; $('bt-piso').hidden = false; $('bt-piso').setAttribute('aria-pressed', cena.pisoLigado !== false); if (noPiso === ch && cena.piso) return; if (cena.pisoLigado === false) { cena.tirarPiso(); noPiso = ''; return; }
  if (noPiso.split('|')[1] !== String(pv)) cena.tirarPiso(); noPiso = ch; const f = await folhaNoLugar(a), q = (await focoDoPav(f)) ?? planta.area ?? planta.limites(), r = await f.recorte([q[0] - 1, q[1] - 1, q[2] + 1, q[3] + 1], 4096).catch(() => null);
  if (r && noPiso === ch && planta.pav === pv) { const novo = !cena.piso; cena.porPiso(r, zPav(pv)); if (novo && cena.modo === 'pavimento' && performance.now() > segura) cena.enquadrar(); }
}
// Onde fica o prédio nas pranchas deste pavimento, medido na de arquitetura (todas estão nas mesmas coordenadas).
// Numa torre, o tipo é bem menor que o embasamento: sem prancha de arquitetura, valem as peças que o andar tem nos modelos ou, com poucas peças, o desenho da própria folha.
function areaDasPecas(i) {
  const l = cena.elementos.filter((e) => e.pav === i), ar = planta.area; if (l.length < 15 || !ar) return null; const p = (f, q) => { const o = Float64Array.from(l, f).sort(); return o[Math.min(o.length - 1, Math.floor(q * o.length))]; }, r = [Math.max(ar[0], p((e) => e.min[0], 0.02) - 3), Math.max(ar[1], p((e) => e.min[2], 0.02) - 3), Math.min(ar[2], p((e) => e.max[0], 0.98) + 3), Math.min(ar[3], p((e) => e.max[2], 0.98) + 3)];
  return r[2] - r[0] > 6 && r[3] - r[1] > 6 && (r[2] - r[0]) * (r[3] - r[1]) < 0.75 * (ar[2] - ar[0]) * (ar[3] - ar[1]) ? r : null;
}
// Centros das peças do andar, para achar a planta dentro da folha. Enquanto o andar carrega, não arrisca: mostra a área toda.
function centrosDoPav(i) { if (blocos.some((b) => b.em === i && b.st !== 2)) return null; const l = cena.elementos.filter((e) => e.pav === i), t = l.length ? l : cena.elementos; return t.length ? t.map((e) => [(e.min[0] + e.max[0]) / 2, (e.min[2] + e.max[2]) / 2]) : null; }
function focoDaFolha(f) { const ar = planta.area, r = areaDasPecas(planta.pav), c = !r && ar && f && centrosDoPav(planta.pav); return r ?? (c ? f.foco(ar, c) : null); }
function reenquadrar(i) { const v = planta.v, q = planta.quadro0; if (planta.pav !== i || !planta.folha || planta.foco || !q || v.k !== q.k || v.x !== q.x || v.z !== q.z) return; const r = focoDaFolha(planta.folha); if (!r) return; planta.foco = r; planta.enquadrar(); noPiso = '|' + i; const a = proj.arquivos.find((x) => x.id === $('fonte').value); if (a) estender(a); } // só se a pessoa ainda não mexeu na planta
const focos = new Map(); async function focoDoPav(f) { const a = pranchas().find((x) => disciplinaDoArquivo(x.nome) === 'arq'), ar = planta.area; if (!a || !ar || (a.leve !== 'pronto' && !folhas.has(a.id + ':' + (a.meta.pagina ?? 1)))) return focoDaFolha(f); const ch = a.id + a.meta.n + ar; if (!focos.has(ch)) try { focos.set(ch, (await folhaNoLugar(a)).foco(ar)); } catch { return null; } return focos.get(ch); }
const folhaNoLugar = async (a) => { const f = await abrirFolha(a, a.meta.pagina ?? 1); f.colocar(a.meta.m, [a.meta.n[0] - proj.origem[0], a.meta.n[1] - proj.origem[2]]); return f; };
async function abrirFolha(a, pagina) { const ch = a.id + ':' + pagina; if (!folhas.has(ch)) { const f = a.leve === 'pronto' ? await PranchaLeve.abrir(await baixarFolha(a, pagina)) : await (await import('./prancha.js')).Prancha.abrir(await baixar(a), pagina); for (const [k, v] of [...folhas]) if (folhas.size >= 3 && v !== planta.folha && v !== planta.folha2) { folhas.delete(k); v.fechar(); } folhas.set(ch, f); } return folhas.get(ch); }
const DICA = 'Toque onde você está'; let entrou = ler('entrou', false); const comDica = () => cena.modo !== 'ambiente' && cena.modo !== 'reta' && !ferramenta && !planta.med && (!entrou || $('dica').textContent !== DICA); // quem já entrou num lugar uma vez não precisa mais do lembrete
async function mostrarFolha(a, manter) { const pv = planta.pav, fica = !!manter && planta.deslocada; try {
  // Nunca deixa o desenho antigo na tela com o nome do novo: limpa e avisa enquanto carrega.
  if (!folhas.has(a.id + ':' + (a.meta.pagina ?? 1))) { planta.usarFolha(null, true); $('dica').textContent = 'Carregando a prancha…'; $('dica').hidden = false; }
  const f = await folhaNoLugar(a); if (planta.pav === pv && $('fonte').value === a.id && !planta.capturar) { $('dica').textContent = DICA; refletir(); } const foco = await focoDoPav(f); if (planta.pav === pv && $('fonte').value === a.id) { planta.foco = foco; planta.usarFolha(f, fica); estender(a); } } catch (e) { avisar('Não consegui abrir a prancha: ' + e.message); $('fonte').value = 'm:' + (LIDERES.includes(manda) ? manda : ''); $('dica').textContent = DICA; refletir(); } }
$('fonte').onchange = () => { // escolha à mão: vale para este pavimento, e o 3D acende a disciplina da prancha
  const v = $('fonte').value, a = proj.arquivos.find((x) => x.id === v), D = (d) => (memoria[d] ??= { por: {}, antes: null, modelo: false }); esquecerModelo();
  if (a) { const k = disciplinaDaPrancha(a.nome), d = LIDERES.includes(k) ? k : 'arq'; Object.assign(D(d), { antes: { cod: codigoDe(a.nome), modo: modoDe(a) } }).por[nivelAtual()] = a.id; F.focar(d); } else if (v === 'm:*') planta.todas = true; else { const d = v.slice(2) || 'arq'; F.focar(d); D(d).modelo = true; if (d === 'arq') D('auto').modelo = true; }
  trocarFonte(true);
};
async function posicionar(a) {
  const f0 = await abrirFolha(a, a.meta.pagina ?? 1), pg = h('input', { type: 'number', min: 1, max: f0.paginas, value: f0.pagina }), pv = seletor(proj.pavs.map((p, i) => [String(i), p.nome]), String(a.meta.z != null ? pavDe(a.meta.z) : planta.pav));
  abrirPainel('Posicionar prancha', h('p', {}, a.nome), campo('Pavimento', pv), f0.paginas > 1 && campo(`Página (1 a ${f0.paginas})`, pg), h('p', {}, 'Escolha dois cantos fáceis de achar na prancha e no modelo, como quinas de pilares, bem distantes um do outro.'), acoes(bt('Começar', async () => {
    const f = await abrirFolha(a, Math.min(Math.max(1, +pg.value || 1), f0.paginas)), i = +pv.value, pf = [], pm = []; irPav(i); f.colocar([1, 0], [0, 0]); fechar(); foco('planta'); const dizer = (t) => { $('dica').hidden = false; $('dica').textContent = t; }, fim = () => { planta.capturar = null; planta.alvos = null; planta.conferir = false; $('dica').textContent = DICA; refletir(); };
    planta.alvos = pf; planta.usarFolha(f); dizer('Prancha: toque no 1º canto');
    planta.capturar = (x, z) => { if (pf.length < 2) { pf.push([x, z]); if (pf.length === 2) { planta.alvos = pm; planta.usarFolha(null); dizer('Modelo: toque no mesmo 1º canto'); } else dizer('Prancha: toque no 2º canto'); return planta.pedir(); } pm.push(planta.cantoPerto(x, z)); if (pm.length === 1) { dizer('Modelo: toque no mesmo 2º canto'); return planta.pedir(); }
      planta.capturar = () => {}; try { f.encaixar(pf, pm); } catch (e) { avisar(e.message); fim(); return posicionar(a); } planta.alvos = pm; planta.conferir = true; planta.usarFolha(f); $('dica').hidden = true;
      const marcas = proj.pavs.map((p, k) => [p, h('input', { type: 'checkbox', checked: k === i || (a.meta.zs ?? []).some((z) => Math.abs(z - p.z) <= 0.6) })]);
      abrirPainel('Conferir posição', h('p', {}, h('strong', {}, `Escala calculada: 1:${f.escala}`)), h('p', {}, 'Confira se a escala bate com o carimbo e se o contorno roxo do modelo cai sobre as paredes da prancha.'), h('fieldset', { className: 'andares' }, h('legend', {}, 'Vale para os pavimentos'), ...marcas.map(([p, c]) => h('label', { className: 'check' }, c, p.nome))), acoes(bt('Salvar posição', async () => { const zs = marcas.filter(([, c]) => c.checked).map(([p]) => p.z); if (!zs.length) return avisar('Marque ao menos um pavimento.'); const r = await api('PATCH', '/arquivos/' + a.id, { meta: { z: zPav(i), zs, pagina: f.pagina, m: f.m, n: [f.n[0] + proj.origem[0], f.n[1] + proj.origem[2]] } }); Object.assign(a, r); fim(); fechar(); await recarregar(false).catch(() => trocarFonte()); avisar('Prancha posicionada'); }, 'cheio'), bt('Refazer', () => { fim(); planta.usarFolha(null); return posicionar(a); }))); };
  }, 'cheio')));
}

// ---- controles gerais ----
$('modos').addEventListener('click', (e) => { const m = e.target.dataset.modo; if (!m) return; if (cena.reta) { reta.sair(); if (m === 'ambiente') return; } if (aparelho.ligado && m !== 'ambiente') aparelho.desligar(); if (m === 'ambiente' && cena.modo !== 'ambiente') { const s = planta.espacos.filter((q) => q.pav === cena.pav).sort((a, b) => b.area - a.area)[0], c = cena.caixa, x = s?.x ?? (c.min.x + c.max.x) / 2, z = s?.z ?? (c.min.z + c.max.z) / 2; cena.entrar(x, z, cena.pav); } else if (m !== 'ambiente') cena.mudarModo(m); refletir(); if (blocos.length) m === 'predio' ? predioTodo() : seguir(cena.pav); });
$('bt-enquadrar').onclick = () => planta.enquadrar(); $('bt-planta').onclick = () => painelPlanta(); $('bt-buscar').onclick = () => { usar(null); painelBusca(ctx, ir); };
// Divisão da tela: botões e arrasto. Em pé, a barra fica entre a planta e o 3D; deitado, no pé do elevador.
{ const D = $('divisor'), raiz = document.documentElement; let y0 = null; D.querySelectorAll('button').forEach((b) => (b.onclick = () => { if (!D.arrastou) foco(b.dataset.foco); })); const v = ler('divisao', 0); if (v) raiz.style.setProperty('--divide', v + '%'); foco(celular() ? ler('focoCel', 'planta') : document.body.dataset.foco, celular());
  D.addEventListener('pointerdown', (e) => { y0 = e.clientY; D.arrastou = false; }); addEventListener('pointermove', (e) => { if (y0 == null || matchMedia('(orientation:landscape)').matches || (!D.arrastou && Math.abs(e.clientY - y0) < 7)) return; D.arrastou = true; const p = D.parentElement.getBoundingClientRect(), [mn, mx] = celular() ? [6, 94] : [22, 74], k = Math.max(mn, Math.min(mx, ((e.clientY - 23 - p.top) / p.height) * 100)); if (document.body.dataset.foco !== 'dividida') foco('dividida'); raiz.style.setProperty('--divide', k.toFixed(1) + '%'); });
  for (const ev of ['pointerup', 'pointercancel']) addEventListener(ev, () => { if (y0 != null && D.arrastou) { const k = parseFloat(raiz.style.getPropertyValue('--divide')); if (celular() && (k < 20 || k > 80)) { foco(k < 20 ? 'vista' : 'planta', true); raiz.style.setProperty('--divide', '50%'); } else guardar('divisao', k); setTimeout(() => (D.arrastou = false), 50); } y0 = null; }); }
$('passos').querySelectorAll('button').forEach((b) => { const p = b.dataset.p; b.addEventListener('pointerdown', (e) => { b.setPointerCapture(e.pointerId); cena.teclas.add(p); cena.pedir(); }); for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => cena.teclas.delete(p)); });
const TEC = { w: 'frente', ArrowUp: 'frente', s: 'tras', ArrowDown: 'tras', a: 'esq', ArrowLeft: 'esq', d: 'dir', ArrowRight: 'dir' };
addEventListener('keydown', (e) => { if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return; if (e.key === 'Escape') { usar(null); cena.selecionar(null); fechar(); } if (TEC[e.key]) { cena.teclas.add(TEC[e.key]); cena.pedir(); } }); addEventListener('keyup', (e) => cena.teclas.delete(TEC[e.key])); addEventListener('blur', () => cena.teclas.clear());
const linkVista = () => { const s = btoa(JSON.stringify(vistaAtual())).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); return `${location.origin}${location.pathname}${location.search}#${proj.remoto ? 'p=' + proj.id + '&' : ''}v=${s}`; };
$('arquivo').onchange = (e) => { escolher([...e.target.files]); e.target.value = ''; };
async function guardarTudo() { await recarregar(false); const l = proj.arquivos.filter((a) => a.tipo !== 'foto' && a.leve !== 'pronto'); for (const a of proj.arquivos) if (a.leve === 'pronto' && a.tipo === 'prancha') l.push({ ...a, parte: 'folha' }); else if (a.leve === 'pronto') { l.push({ ...a, parte: 'indice', tamanho: 1000 }); for (const b of JSON.parse(new TextDecoder().decode(await baixarParte(a, 'indice'))).blocos) for (const t of ['c', 'e', 'p']) if (b[t]) l.push({ ...a, parte: t + b.pav, tamanho: b[t] }); } const total = l.reduce((s, a) => s + a.tamanho, 0) || 1; let n = 0; await navigator.storage?.persist?.(); try { for (const a of l) { espera('Guardando ' + a.nome, n / total); a.parte === 'folha' ? await (await baixarFolha(a, a.meta.pagina ?? 1)).resto : a.parte ? await baixarParte(a, a.parte) : await baixar(a, (p) => ($('espera-p').value = (n + p * a.tamanho) / total)); n += a.tamanho; } avisar('Projeto guardado para usar sem internet'); } finally { espera(null); } }
const AREAS = { tarefas: () => painelLista(ctx, 'tarefa'), checklists: () => painelChecklists(ctx), documentos: () => painelDocumentos(ctx), menu: () => abrirPainel('Menu', h('nav', { className: 'menu' }, ...[['Pedidos de ajuste', AREAS.tarefas], ['Modelos do projeto', () => fed.painelRepositorio(trocarProjeto())], fed.dados && ['Furos e passagens', () => fed.painelFuros()], fed.dados && ['O que mudou nas revisões', () => fed.painelMudancas()], ['Checklists', AREAS.checklists], ['Favoritos', painelFavoritos], !LINK && proj.remoto && ['QR code para a parede da obra', painelEtiqueta], ['Comentários', () => painelLista(ctx, 'comentario')], ['Documentos', AREAS.documentos], proj.remoto && ['Arquivos do projeto', () => painelArquivos(ctx)], proj.remoto && ['Guardar para usar sem internet', guardarTudo], !LINK && ['Copiar link desta vista', () => copiar(linkVista(), proj.local ? 'Link copiado. Ele só abre onde este projeto estiver publicado.' : 'Link desta vista copiado')], !LINK && ['Abrir IFC deste aparelho', () => $('arquivo').click()], proj.remoto && ['Trocar de projeto', () => { location.href = location.pathname; }], eu !== LOCAL && ['Sair', sair]].filter(Boolean).map(([t, f]) => bt(t, f))), eu !== LOCAL && h('p', { className: 'nota' }, `${eu.nome} · ${eu.email}`), LINK && h('p', { className: 'nota' }, proj.nota), LINK && h('claude-share')) };
document.querySelectorAll('[data-area]').forEach((b) => b.addEventListener('click', () => { usar(null); cena.selecionar(null); AREAS[b.dataset.area](); })); $('projeto').onclick = () => { if (!proj.arqs.length) return; usar(null); fed.painelRepositorio(trocarProjeto()); };
const trocarProjeto = () => (doLink.length > 1 ? () => abrirPainel('Projetos', ...doLink.map((d) => h('div', { className: 'item' }, h('button', { onclick: () => { fechar(); abrirDoLink(d); } }, d.nome, h('small', {}, d.id === proj.id ? 'Aberto agora' : d.cliente))))) : proj.remoto ? () => { location.href = location.pathname; } : null);
addEventListener('dragover', (e) => e.preventDefault()); addEventListener('drop', (e) => { e.preventDefault(); escolher([...e.dataTransfer.files].filter((f) => /\.ifc$/i.test(f.name))); });
function escolher(fs) {
  if (!fs.length) return; const nome = h('input', { type: 'text', value: fs[0].name.replace(/\.ifc$/i, ''), maxLength: 60 }), OP = [['auto', 'Detectar pelo tipo do elemento'], ['arq', 'Arquitetura e alvenaria'], ...CAMADAS.filter((c) => c.id !== 'arquitetura').map((c) => [c.id, c.nome])];
  const sel = fs.map((f) => h('select', {}, ...OP.map(([v, t]) => h('option', { value: v, selected: v === disciplinaDoArquivo(f.name) }, t))));
  abrirPainel('Abrir projeto', h('label', {}, 'Nome do projeto', nome), ...fs.map((f, i) => h('label', {}, f.name, sel[i])), h('div', { className: 'acoes' }, h('button', { className: 'bt cheio', onclick: async () => { if (await abrir({ id: 'local:' + (nome.value.trim() || 'Projeto'), nome: nome.value.trim() || 'Projeto', local: true }, fs.map((f, i) => ({ nome: f.name, disciplina: sel[i].value, bytes: () => f.arrayBuffer() })))) avisar('Projeto aberto neste aparelho'); } }, 'Abrir projeto')), h('p', {}, 'Os arquivos são lidos neste aparelho e não são enviados a nenhum servidor.'));
}
// ---- celular ----
const comFoco = (f, x) => () => { fechar(); if (document.body.dataset.foco !== f && document.body.dataset.foco !== 'dividida') foco(f, true); x(); }, abertos = () => regs?.lista('tarefa').filter((r) => r.dados.estado !== 'concluida').length || 0;
const maisDoCelular = () => ({
  ver: [ladrilho('Vista reta', 'reta', comFoco('vista', MAIS.reta)), pranchas().length > 0 && ladrilho('Opções da planta', 'opcoes', comFoco('planta', painelPlanta)), !$('bt-piso').hidden && ladrilho('Prancha no piso', 'piso', () => { MAIS.piso(); cel.painelMais($('painel').scrollTop); }, { ligado: cena.pisoLigado !== false }), ladrilho('Girar com o aparelho', 'giro', comFoco('vista', MAIS.giro), { ligado: aparelho.ligado }), ladrilho('Ver pela câmera', 'camera', comFoco('vista', MAIS.camera), { ligado: aparelho.filmando })],
  projeto: [ladrilho('Pedidos de ajuste', 'ajuste', AREAS.tarefas, { conta: abertos() }), ladrilho('Favoritos', 'favorito', painelFavoritos), ladrilho('Checklists', 'lista', AREAS.checklists), fed.dados && ladrilho('Furos e passagens', 'furo', () => fed.painelFuros()), fed.dados && ladrilho('O que mudou', 'mudou', () => fed.painelMudancas()), ladrilho('Documentos', 'papel', AREAS.documentos), ladrilho('Modelos do projeto', 'cubo', () => fed.painelRepositorio(trocarProjeto())), ladrilho('Comentários', 'fala', () => painelLista(ctx, 'comentario')), !LINK && proj.remoto && ladrilho('QR code para a parede', 'qr', painelEtiqueta), proj.remoto && ladrilho('Arquivos', 'papel', () => painelArquivos(ctx)), trocarProjeto() && ladrilho('Trocar de projeto', 'casa', trocarProjeto())],
  aparelho: [proj.remoto && ladrilho('Usar sem internet', 'baixar', guardarTudo), !LINK && ladrilho('Copiar link da vista', 'elo', () => copiar(linkVista(), 'Link desta vista copiado')), !LINK && ladrilho('Abrir IFC daqui', 'cubo', () => $('arquivo').click()), eu !== LOCAL && ladrilho('Sair', 'sair', sair)], nota: LINK ? proj.nota : eu !== LOCAL ? `${eu.nome} · ${eu.email}` : '', fim: LINK ? h('claude-share') : null,
});
cel = criarCelular(ctx, { foco, irPav, usar, sigla, ler, guardar, medirPlanta, mais: maisDoCelular, sairReta: () => reta.sair(), buscar: () => { usar(null); painelBusca(ctx, ir); } }); ctx.medirTela = () => cel.medir(); cel.refletir();
// ---- início ----
// Etiqueta do local: um QR para colar na parede. Quem aponta a câmera cai neste mesmo ponto, em 3D.
const linkLocal = () => { const p = abs(cena.estado().pos), n = (v) => +v.toFixed(2); return `${location.origin}${location.pathname}#p=${proj.id}&l=${n(p[0])},${n(p[2])},${n(zPav(cena.pav))},${Math.round((cena.giro * 180) / Math.PI)}`; };
let etiquetando = false; function painelEtiqueta() {
  if (cena.modo !== 'ambiente') return abrirPainel('QR code para a parede da obra', h('p', {}, 'É uma folha com um QR code para imprimir e colar em um ambiente da obra.'), h('p', {}, 'Quem está ali aponta a câmera do celular e o projeto abre já naquele ambiente, em 3D, sem procurar pavimento nem prancha.'), h('ol', { className: 'passo' }, h('li', {}, 'Escolha o ambiente na planta.'), h('li', {}, 'Confira o nome e imprima.'), h('li', {}, 'Cole na parede daquele ambiente.')), acoes(bt('Escolher o ambiente', () => { fechar(); usar(null); etiquetando = true; if (document.body.dataset.foco === 'vista') foco(celular() ? 'planta' : 'dividida', celular()); avisar('Toque na planta, no ambiente onde a folha vai ficar'); }, 'cheio')), h('p', { className: 'nota' }, 'Só abre para quem tem acesso a este projeto.'));
  const link = linkLocal(), svg = qrSvg(link), nome = h('input', { type: 'text', maxLength: 60, value: nomeLocal() || proj.pavs[cena.pav].nome }), folha = h('div', { className: 'etiqueta-qr' }), img = h('div', { className: 'qr' }), t = h('strong', {}), andar = proj.pavs[cena.pav].nome; img.innerHTML = svg;
  const p = () => { t.textContent = nome.value; andarEl.hidden = nome.value.trim() === andar; }, andarEl = h('span', {}, andar); nome.oninput = p; folha.append(img, h('div', {}, t, andarEl, h('span', {}, proj.nome), h('small', {}, 'Aponte a câmera do celular para ver o projeto deste ambiente em 3D.'))); p();
  abrirPainel('QR code deste ambiente', h('p', {}, 'Imprima e cole na parede daqui. Quem apontar a câmera do celular abre o projeto neste ponto, em 3D.'), campo('Nome na folha', nome), folha, acoes(bt('Imprimir', () => { document.getElementById('imprimir')?.remove(); const i = h('div', { id: 'imprimir' }); i.append(folha.cloneNode(true)); document.body.append(i); print(); }, 'cheio'), bt('Copiar link', () => copiar(link, 'Link do local copiado'))), h('p', { className: 'nota' }, 'Só abre para quem tem acesso a este projeto.'));
}
async function verLocal(l) { const [x, z, nivel, giro = 0] = l.split(',').map(Number); if (![x, z, nivel, giro].every(Number.isFinite)) return avisar('O código do local está incompleto.'); await ir.ambiente({ pav: pavDe(nivel), x: x - proj.origem[0], z: z - proj.origem[2], giro: (giro * Math.PI) / 180 }); }
const lerHash = () => Object.fromEntries(new URLSearchParams(location.hash.slice(1))), verVista = (v) => { if (v) try { irVista(JSON.parse(atob(v.replace(/-/g, '+').replace(/_/g, '/')))); } catch { avisar('O link da vista está incompleto.'); } };
let pedindo = false; async function pedirEntrada() { if (pedindo) return; pedindo = true; avisar('Sua sessão terminou. Entre de novo.'); const id = eu.id; eu = await entrar(); if (eu.id !== id) return location.reload(); $('inicio').hidden = true; pedindo = false; regs?.sincronizar(); }
const doServidor = async (id) => { const d = await comCache('/projetos/' + id), ifcs = d.arquivos.filter((a) => a.tipo === 'ifc' && (a.leve === 'pronto' || a.tamanho < 60e6)), falta = d.arquivos.filter((a) => a.tipo === 'ifc').length - ifcs.length; if (falta) setTimeout(() => avisar(falta > 1 ? `${falta} modelos ainda estão sendo preparados.` : '1 modelo ainda está sendo preparado.'), 1500); return [{ ...d, remoto: true }, ifcs.map((a) => ({ nome: a.nome, leve: a.leve === 'pronto' ? a : null, disciplina: a.meta.disciplina ?? disciplinaDoArquivo(a.nome), ajuste: a.meta.ajuste, bytes: (p) => baixar(a, p) }))]; };
async function recarregar(modelo) { const [d, l] = await doServidor(proj.id); if (modelo) await abrir(d, l); else { proj.arquivos = d.arquivos; proj.pessoas = d.pessoas; trocarFonte(); } }
async function demonstracao() { const base = new URL('modelos/', document.baseURI), p = await (await fetch(new URL('projeto.json', base))).json(); await abrir({ id: 'demo', nome: p.nome }, p.arquivos.map((n) => ({ nome: n, disciplina: disciplinaDoArquivo(n), bytes: async () => (await fetch(new URL(n, base))).arrayBuffer() }))); verVista(lerHash().v); }
let doLink = []; const abrirDoLink = (d) => abrir({ ...d, local: true }, d.arquivos.filter((a) => a.tipo === 'ifc').map((a) => ({ nome: a.nome, leve: a, ajuste: a.meta.ajuste, disciplina: a.meta.disciplina ?? disciplinaDoArquivo(a.nome) })));
async function iniciar() {
  if (LINK) { doLink = await (await fetch('./dados/projetos.json')).json(); return abrirDoLink(doLink[0]); }
  if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {}); if (new URLSearchParams(location.search).has('demo')) return demonstracao();
  const g = lerHash(); if (g.convite) { history.replaceState(null, '', location.pathname); const u = await aceitarConvite(g.convite); if (u) eu = u; }
  if (eu === LOCAL) try { eu = await comCache('/eu'); } catch (e) { if (e.st === 401) eu = await entrar(); else if (e.semServidor) return demonstracao(); else throw e instanceof SemRede ? new Error('sem internet, e este aparelho ainda não tem projetos guardados.') : e; }
  const id = g.p ?? (await escolherProjeto(eu)); $('inicio').hidden = true; espera('Abrindo o projeto…'); history.replaceState(null, '', `#p=${id}`); const [d, l] = await doServidor(id); if (await abrir(d, l)) { if (g.l) await verLocal(g.l); else verVista(g.v); if (!l.length) { avisar('Este projeto ainda não tem modelos.'); painelArquivos(ctx); } }
}
iniciar().catch((e) => { espera('Não consegui abrir: ' + e.message); });
