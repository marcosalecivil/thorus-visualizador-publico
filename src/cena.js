// Motor 3D: agrupa a geometria por camada e pavimento, cuida das câmeras, do toque, do corte e da medição.
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CAMADAS, INSTALACOES, camadaDe } from './camadas.js';
import { grupoDe, nomeLimpo } from './grupos.js'; import { Medidor } from './medir.js';
import { segurou } from './planta.js'; import { roda, pinca, aoMudarNitidez } from './ponteiro.js'; import { quinas, compor, raiar, largarRascunho } from './geometria.js';

const V0 = new T.Vector3(), OLHO = 1.6, LIMITE_ARESTAS = 600000, SEM_CONTORNO = 90000 /* índices: peça tão detalhada viraria uma mancha escura */, PERTO = 12, CONSTRUCAO = ['estrutura', 'alvenaria', 'arquitetura'], CHEIO = 0, VIDRO = 1, TRACO = 2, SOMBRA = 3;
// A cor da peça fica em bytes, como no arquivo, e a conta para a luz é feita na placa de vídeo: um terço da memória.
const CORES = (s) => { s.vertexShader = s.vertexShader.replace('#include <color_vertex>', 'vColor = vec4(mix(pow((color.rgb + 0.055) / 1.055, vec3(2.4)), color.rgb / 12.92, vec3(lessThanEqual(color.rgb, vec3(0.04045)))), 1.0);'); };
// Nome, grupo e disciplina se repetem em milhares de peças: a conta de cada texto é feita uma vez.
const lembrar = (f) => { let m = new Map(); return (...a) => { const k = a.join('\n'); let r = m.get(k); if (r === undefined) { if (m.size > 3e4) m = new Map(); m.set(k, (r = f(...a))); } return r; }; }, limpo = lembrar(nomeLimpo), grupo = lembrar(grupoDe), camadaD = lembrar(camadaDe);
// Concreto em três tons: programas de estrutura exportam cada peça numa cor de tela, que confunde com a cor das tubulações.
const CONCRETO = [[122, 117, 134], [152, 147, 163], [196, 192, 204]];
const COR = Object.fromEntries(CAMADAS.map((c) => [c.id, [1, 3, 5].map((i) => parseInt(c.cor.slice(i, i + 2), 16))]));

// Computador sem placa de vídeo liberada (máquina virtual, acesso remoto, navegador com a aceleração desligada): a planta continua funcionando e o lugar do 3D explica o porquê.
const semVideo = () => ({ setPixelRatio() {}, setSize() {}, render() {}, capabilities: { getMaxAnisotropy: () => 1 } });
export class Cena {
  constructor(canvas, sobre) {
    this.canvas = canvas; this.sobre = sobre;
    try { this.r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: matchMedia('(pointer:coarse)').matches ? 'default' : 'high-performance' }); } catch { this.r = semVideo(); this.sem3d = true; } // notebook com duas placas de vídeo usa a melhor
    const nitidez = () => { this.nitidez = Math.min(devicePixelRatio, 2); this.r.setPixelRatio(this.nitidez); }; nitidez(); aoMudarNitidez(() => { this.baixa = false; nitidez(); this.tamanho(); }); this.r.localClippingEnabled = true; this.folga = () => [62, 60];
    this.cena = new T.Scene(); this.cam = new T.PerspectiveCamera(45, 1, 0.05, 2000); this.cam.rotation.order = 'YXZ';
    this.orto = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 400); this.reta = null; this.cxs = [];
    this.cena.add(new T.HemisphereLight(0xffffff, 0x9a86ab, 2.1)); const sol = new T.DirectionalLight(0xffffff, 1.5); sol.position.set(-0.5, 1, 0.8); this.cena.add(sol);
    this.orb = new OrbitControls(this.cam, canvas); this.orb.enableDamping = true; this.orb.dampingFactor = 0.2; this.orb.zoomToCursor = true; this.orb.minDistance = 0.6; this.orb.maxPolarAngle = Math.PI * 0.95; this.orb.addEventListener('change', () => this.pedir()); this.rolando = 0; // o giro continua um pouco depois que o dedo solta
    this.orb.addEventListener('start', () => { this.quadroCx = null; this.rolando = 1; this.pedir(); }); this.orb.addEventListener('end', () => { this.rolando = this.orb.enabled ? 2 : 0; this.pedir(); }); // quem mexeu na câmera fica com ela
    this.raio = new T.Raycaster(); this.planos = []; this.planosPiso = []; // a prancha estendida no piso serve de referência e não some com a faixa
     this.corte = {}; this.modo = 'pavimento'; this.pav = 0; this.pavs = []; this.ativas = new Set(); this.transp = new Set(); this.fora = new Set(); this.ocultos = new Set(); this.so = null; this.soSozinho = false; this.cor = null; this.semCorte = new Set(); this.regra = 1; this.teclas = new Set(); this.marcas = [];
    this.aoTocar = this.aoDuplo = this.aoMover = () => {}; this.med = new Medidor(this);
    this.limpar(); this.gestos(); let tCai; canvas.addEventListener('webglcontextlost', () => { clearTimeout(tCai); const ver = () => (document.hidden ? (tCai = setTimeout(ver, 1000)) : this.aoPerder?.(true)); tCai = setTimeout(ver, 2500); }); canvas.addEventListener('webglcontextrestored', () => { clearTimeout(tCai); this.tirarPiso(); this.aoPerder?.(false); this.pedir(); }); // o celular pode soltar a placa de vídeo ao trocar de aplicativo; quase sempre devolve
    new ResizeObserver(() => this.tamanho()).observe(canvas.parentElement);
    // Só há laço enquanto algo se move: parado, o aparelho não gasta bateria com o 3D.
    this.quadro = (t) => { this.passo(t); if (this.voo || this.teclas.size || this.anda || this.embalo || this.rolando || (this.sujo && !this.escondida && !this.semArea)) requestAnimationFrame(this.quadro); else { this.vivo = false; this.tAnt = undefined; this.tRit = null; } }; this.vivo = false; this.pedir();
  }
  limpar() {
    for (const g of this.grupos?.values() ?? []) this.soltar(g); for (const m of this.mats?.values() ?? []) m.dispose(); this.mats = new Map(); this.fila = []; this.detalhe = null; this.ocultos.clear(); this.so = this.cor = null; this.regra++;
    this.grupos = new Map(); this.elementos = []; this.refsDe = new Map(); this.triangulos = 0; this.caixa = new T.Box3(); this.selecionar(null); this.realcar(null); this.contornar(null); this.limparMedida(); this.tirarPiso(); this.porCaixas(null); if (this.reta) this.sairReta();
  }
  get olho() { return this.reta ? this.orto : this.cam; }
  pedir() { this.sujo = true; if (!this.vivo && this.quadro) { this.vivo = true; requestAnimationFrame(this.quadro); } }
  tamanho() { const { clientWidth: w, clientHeight: h } = this.canvas.parentElement, voltou = this.semArea; this.semArea = !w || !h; if (this.semArea) return; this.altura = h; if (voltou) this.aoAparecer?.(); this.r.setSize(w, h, false); const em = this.angulo(); this.cam.aspect = w / h; if (this.modo === 'ambiente' && !this.voo && this.cam.fov === em) this.cam.fov = this.angulo(); /* virou o aparelho dentro do ambiente: acerta o ângulo, menos se a pessoa aproximou */ this.cam.updateProjectionMatrix(); if (this.reta) this.armarReta(); else if (this.quadroCx && this.modo !== 'ambiente' && this.orb.enabled) this.enquadrarCaixa(this.quadroCx, 0); this.pedir(); this.passo(performance.now()); } // desenha já: mudar o tamanho apaga o quadro

  soltar(g) { for (const o of [g.malha, g.arestas, g.fant]) if (o) { this.cena.remove(o); o.geometry.dispose(); } g.solto = true; }
  // Contorno e transparência usam os mesmos vértices da peça: sai só o que é deles.
  tirar(g, qual) { const o = g[qual]; if (!o) return; this.cena.remove(o); for (const k of Object.keys(o.geometry.attributes)) o.geometry.deleteAttribute(k); o.geometry.dispose(); g[qual] = null; }
  retirar(chave) { for (const [k, g] of this.grupos) if (g.chave === chave) { this.triangulos -= g.ix.length / 3; this.soltar(g); this.grupos.delete(k); } this.pedir(); }
  // Um material por disciplina e jeito, usado por todos os andares: com mil grupos na tela, a placa quase não troca de material.
  material(camada, jeito, liso = false) {
    const ch = [camada, jeito, liso].join('|'); let m = this.mats.get(ch); if (m) return m; const base = { clippingPlanes: this.planosDe(camada) };
    if (jeito === TRACO) m = new T.LineBasicMaterial({ ...base, color: 0x2a1240, transparent: true }); else if (jeito === SOMBRA) m = new T.MeshLambertMaterial({ ...base, color: 0xa79ab8, transparent: true, opacity: 0.13, depthWrite: false, side: T.DoubleSide, forceSinglePass: true, flatShading: liso }); else { m = new T.MeshLambertMaterial({ ...base, vertexColors: true, flatShading: liso, side: T.DoubleSide, forceSinglePass: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }); m.onBeforeCompile = CORES; }
    m.userData = { camada, jeito }; this.mats.set(ch, m); this.vestir(m); return m;
  }
  // Voltou o que já esteve aqui (ou trocou a versão resumida pela completa): as peças são as mesmas, só muda o desenho.
  // Os vértices e as cores são os do próprio modelo, sem cópia: cada grupo tem só a sua lista de triângulos.
  adicionar(arq, dados, disciplina, mapa, pavs, chave = arq) {
    const { elementos, pos, nor, cor, idx } = dados.corpo, baldes = new Map(), soltas = dados.soltas ?? new Set(), antes = this.refsDe.get(chave), velhas = antes?.length === elementos.length ? antes : null, refs = velhas ?? [], por = (camada, pav, vidro) => { const ch = `${camada}|${pav}|${vidro ? 1 : 0}`; let b = baldes.get(ch); if (!b) baldes.set(ch, (b = { ch, camada, pav, vidro, n: 0, l: [] })); return b; }, poe = (b, e, ref, i0, ni, ix = null) => { b.l.push([e, ref, i0, ni, ix]); b.n += ni; };
    for (const [n, e] of elementos.entries()) {
      const camada = camadaD(e.tipo, disciplina); let pav = e.pav >= 0 ? mapa[e.pav] : -1; if (pav < 0) { pav = 0; pavs.forEach((p, i) => { if (e.min[1] >= p.z - 0.3) pav = i; }); } this.triangulos += e.ni / 3;
      const ref = velhas ? velhas[n] : this.elementos.push({ arq, bl: e.pav, id: e.id, ch: arq + ':' + e.id, tipo: e.tipo, nome: limpo(e.nome), grupo: grupo(e.tipo, e.nome, e.sis, camada), camada, pav, min: e.min, max: e.max }) - 1; if (!velhas) refs.push(ref); if (!e.ni) continue;
      const q = camada === 'furos' ? COR.furos : camada === 'estrutura' ? CONCRETO[/Column|Wall|Pile|Footing/i.test(e.tipo) ? 0 : /Beam|Member/i.test(e.tipo) ? 1 : 2] : null, cinza = INSTALACOES.includes(camada) && /Segment|Fitting|Flow/i.test(e.tipo) ? COR[camada] : null; let vidros = 0;
      for (let v = e.v0 * 4, f = v + e.nv * 4; v < f; v += 4) { if (cor[v + 3] < 250) vidros++; let c = q; if (cinza) { const r = cor[v], g = cor[v + 1], b = cor[v + 2], m = Math.max(r, g, b); if (m > 180 && m - Math.min(r, g, b) < 12) c = cinza; } if (c) { cor[v] = c[0]; cor[v + 1] = c[1]; cor[v + 2] = c[2]; } }
      if (camada === 'furos' || vidros === e.nv) poe(por(camada, pav, true), e, ref, e.i0, e.ni); else if (!vidros) poe(por(camada, pav, false), e, ref, e.i0, e.ni);
      else { const a = [], b = []; for (let t = e.i0; t < e.i0 + e.ni; t += 3) (cor[idx[t] * 4 + 3] < 250 ? b : a).push(idx[t], idx[t + 1], idx[t + 2]); if (a.length) poe(por(camada, pav, false), e, ref, 0, a.length, a); if (b.length) poe(por(camada, pav, true), e, ref, 0, b.length, b); } // janela: caixilho de um lado, vidro do outro
    }
    const bl = { cor, cor0: null, atP: new T.BufferAttribute(pos, 3), atN: nor ? new T.BufferAttribute(nor, 3) : null, atC: new T.BufferAttribute(cor, 4, true) };
    for (const b of baldes.values()) {
      const n = b.l.length, inteiro = baldes.size === 1 && b.n === idx.length && b.l.every((x) => !x[4]), ix = inteiro ? idx : new idx.constructor(b.n), g = { chave, camada: b.camada, pav: b.pav, vidro: b.vidro, bl, pos, ix, refs: new Uint32Array(n), ini: new Uint32Array(n + 1), vs: new Uint32Array(n * 2), cx: new Float32Array(n * 6), st: new Uint8Array(n).fill(1), tudo: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], caixa: new T.Box3(), regra: 0, tem1: true, tem2: false, malha: null, arestas: null, fant: null }; let o = 0;
      b.l.forEach(([e, ref, i0, ni, l], i) => { g.refs[i] = ref; g.ini[i] = o; if (!inteiro) ix.set(l ?? idx.subarray(i0, i0 + ni), o); o += ni; g.vs[i * 2] = e.v0; g.vs[i * 2 + 1] = e.nv; for (let a = 0; a < 3; a++) { const x = (g.cx[i * 6 + a] = e.min[a] - 0.002), y = (g.cx[i * 6 + 3 + a] = e.max[a] + 0.002); if (x < g.tudo[a]) g.tudo[a] = x; if (y > g.tudo[a + 3]) g.tudo[a + 3] = y; } if (!soltas.has(e.id)) g.caixa.expandByPoint(V0.fromArray(e.min)).expandByPoint(V0.fromArray(e.max)); }); g.ini[n] = o;
      g.esfera = new T.Box3(new T.Vector3(...g.tudo.slice(0, 3)), new T.Vector3(...g.tudo.slice(3))).getBoundingSphere(new T.Sphere()); this.caixa.union(g.caixa); g.malha = this.objeto(g, T.Mesh, ix, this.material(b.camada, b.vidro ? VIDRO : CHEIO, !nor)); g.malha.geometry.setAttribute('color', bl.atC); g.malha.renderOrder = this.ordem(g); this.grupos.set(chave + '|' + b.ch, g); if (this.aVista(g.pav)) this.aplicarRegra(g); this.mostrar(g); // já entra com os filtros em uso: o que está desligado não pisca
    }
    this.refsDe.set(chave, refs); return refs.map((r) => this.elementos[r]);
  }
  objeto(g, Tipo, ix, mat) { const geo = new T.BufferGeometry(); geo.setAttribute('position', g.bl.atP); if (g.bl.atN && Tipo === T.Mesh) geo.setAttribute('normal', g.bl.atN); geo.setIndex(new T.BufferAttribute(ix, 1)); geo.boundingSphere = g.esfera; const o = new Tipo(geo, mat); o.matrixAutoUpdate = false; this.cena.add(o); return o; }
  ordem(g) { return g.vidro || (this.reta && CONSTRUCAO.includes(g.camada)) ? 2 : 0; }
  // Contornos: deixam o modelo legível no sol. São calculados depois que as peças já estão na tela, um pouco por vez, do andar em uso para os vizinhos e da construção para as instalações.
  // De longe, num prédio grande, só o andar em detalhe tem contorno: calcular o de todos pesaria e não se veria.
  arestar() {
    const tudo = this.triangulos < LIMITE_ARESTAS, meu = this.modo === 'predio' ? this.detalhe ?? -9 : this.pav, dist = (g) => Math.abs(g.pav - meu), l = [...this.grupos.values()].filter((g) => tudo || dist(g) < (this.modo === 'predio' ? 1 : 2)).sort((a, b) => dist(a) - dist(b) || CONSTRUCAO.includes(b.camada) - CONSTRUCAO.includes(a.camada)); let soma = 0; const ficam = new Set();
    for (const g of l) { soma += g.ix.length / 3; if (soma < LIMITE_ARESTAS || !ficam.size) ficam.add(g); } for (const g of this.grupos.values()) if (g.arestas && !ficam.has(g) && dist(g) > 1) this.tirar(g, 'arestas');
    this.fila = [...ficam].filter((g) => !g.arestas && !g.liso); if (this.fila.length) this.tAr ??= setTimeout(() => this.tracar(), 30);
  }
  tracar() {
    this.tAr = null; const fim = performance.now() + 8; let fez = false; if (this.mexe || this.rolando) return void (this.tAr = setTimeout(() => this.tracar(), 150)); // com a mão no modelo, o giro vem primeiro
    while (this.fila.length && performance.now() < fim) {
      const g = this.fila[0], a = (g.fazendo ??= { i: 0, n: 0, l: new g.ix.constructor(4096), ini: new Uint32Array(g.refs.length + 1) }); if (g.solto) { this.fila.shift(); continue; }
      const poe = (p, q) => { if (a.n + 2 > a.l.length) { const m = new g.ix.constructor(a.l.length * 2); m.set(a.l); a.l = m; } a.l[a.n++] = p; a.l[a.n++] = q; };
      for (; a.i < g.refs.length && performance.now() < fim; a.i++) { const { i } = a, ni = g.ini[i + 1] - g.ini[i]; a.ini[i] = a.n; if (ni > SEM_CONTORNO || (INSTALACOES.includes(g.camada) && /Segment|Fitting/i.test(this.elementos[g.refs[i]].tipo))) continue; /* contorno esconderia a cor de tubo fino */ quinas(g.pos, g.ix, g.vs[i * 2], g.vs[i * 2 + 1], g.ini[i], ni, poe); }
      if (a.i < g.refs.length) break; a.ini[g.refs.length] = a.n; this.fila.shift(); g.fazendo = null; if (!a.n) { g.liso = true; continue; } g.ax = a.l.slice(0, a.n); g.aini = a.ini; g.arestas = this.objeto(g, T.LineSegments, g.ax, this.material(g.camada, TRACO)); g.arestas.renderOrder = 1; if (g.tem1) this.porIndice(g.arestas.geometry, g.ax, g.aini, g.st); this.mostrar(g); fez = true;
    }
    if (fez) this.pedir(); if (this.fila.length) this.tAr = setTimeout(() => this.tracar(), 4); else largarRascunho();
  }
  // O que aparece: 1 visível, 2 transparente, 0 fora. Vale por elemento; os grupos inteiros usam o caminho rápido.
  situacao(e) {
    if (this.ocultos.has(e.ch)) return 0; if (this.so) return this.so(e) ? 1 : !this.soSozinho && (this.ativas.has(e.camada) || this.transp.has(e.camada)) ? 2 : 0;
    if (this.fora.has(e.camada + '|' + e.grupo)) return 0; return this.transp.has(e.camada) ? 2 : this.ativas.has(e.camada) ? 1 : 0;
  }
  get traco() { return this.sol ? 0.95 : 0.38; }
  porSol(s) { this.sol = s; for (const m of this.mats.values()) this.vestir(m); this.pedir(); } // contorno forte para ler debaixo do sol
  mudarRegras(r) { Object.assign(this, r); this.regra++; this.atualizar(); }
  aplicarRegra(g) {
    g.regra = this.regra; const { refs, st } = g; let n1 = 0, n2 = 0; for (let i = 0; i < refs.length; i++) { const s = (st[i] = this.situacao(this.elementos[refs[i]])); if (s === 1) n1++; else if (s === 2) n2 += g.ini[i + 1] - g.ini[i]; } g.tem1 = n1 > 0; g.tem2 = n2 > 0;
    if (g.tem1) { this.porIndice(g.malha.geometry, g.ix, g.ini, st, n1 === refs.length); if (g.arestas) this.porIndice(g.arestas.geometry, g.ax, g.aini, st, n1 === refs.length); }
    this.tirar(g, 'fant'); if (n2) { const ix = n2 === g.ix.length ? g.ix : new g.ix.constructor(n2); if (ix !== g.ix) compor(g.ix, g.ini, st, 2, ix); g.fant = this.objeto(g, T.Mesh, ix, this.material(g.camada, SOMBRA, !g.bl.atN)); g.fant.renderOrder = 1; }
    this.pintar(g);
  }
  // A placa de vídeo recebe só os triângulos do que está ligado. O índice completo fica guardado para quando voltar.
  porIndice(geo, ix, ini, st, todos = st.every((s) => s === 1)) {
    const a = geo.index; if (todos) { if (a.array === ix) return; a.array = ix; a.clearUpdateRanges(); a.needsUpdate = true; return geo.setDrawRange(0, Infinity); }
    if (a.array === ix) a.array = new ix.constructor(ix.length); const n = compor(ix, ini, st, 1, a.array); a.clearUpdateRanges(); if (n) { a.addUpdateRange(0, n); a.needsUpdate = true; } geo.setDrawRange(0, n);
  }
  // "Colorir por": troca a cor de cada elemento sem perder a original.
  pintar(g) {
    const f = this.cor, b = g.bl; if (!f) { if (b.cor0) { b.cor.set(b.cor0); b.cor0 = null; b.atC.needsUpdate = true; } return; } b.cor0 ??= b.cor.slice(); const tons = new Map();
    for (let i = 0; i < g.refs.length; i++) { const h = f(this.elementos[g.refs[i]]) || ''; let q = tons.get(h); if (!q) tons.set(h, (q = h ? [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16)) : [206, 202, 212])); for (let v = g.vs[i * 2] * 4, e = v + g.vs[i * 2 + 1] * 4; v < e; v += 4) { b.cor[v] = q[0]; b.cor[v + 1] = q[1]; b.cor[v + 2] = q[2]; } } b.atC.needsUpdate = true;
  }
  // Dentro do prédio só entram os andares próximos: os outros ficam atrás das lajes e só pesariam. Prédio leve mostra tudo.
  aVista(i) { return this.modo === 'predio' || i === this.pav || (this.modo === 'pavimento' ? this.naFaixa(i) : this.triangulos < 1.5e6 || !this.pavs[i] || !this.pavs[this.pav] || Math.abs(this.pavs[i].z - this.pavs[this.pav].z) < PERTO); }
  mostrar(g) { const p = this.aVista(g.pav); g.malha.visible = p && g.tem1; if (g.arestas) g.arestas.visible = g.malha.visible && (this.modo !== 'predio' || g.pav === this.detalhe || this.triangulos < LIMITE_ARESTAS); if (g.fant) g.fant.visible = p; }
  atualizar() {
    for (const g of this.grupos.values()) { if (g.regra !== this.regra && this.aVista(g.pav)) this.aplicarRegra(g); this.mostrar(g); } this.arestar();
    if (this.piso) this.piso.visible = this.pisoLigado !== false && this.modo !== 'predio' && !(this.corte.fx?.[1] < (this.pavs[this.pav]?.z ?? 0));
    this.cxVis = null; this.pedir();
  }
  // Com a faixa de vista ligada, entra tudo o que estiver entre as duas alturas, mesmo que o modelo tenha posto no andar vizinho (viga e esgoto do teto, por exemplo).
  naFaixa(i) { const f = this.corte.fx; if (!f || this.reta || !this.pavs[i]) return false; const z = this.pavs[i].z, s = this.pavs[i + 1]?.z ?? z + 4; return z - 0.6 < f[1] && s > f[0] + 0.02; }
  // Face de baixo da laje de cima: até onde dá para ver o andar por dentro sem a laje tapar.
  forro(i) { const s = this.pavs[i + 1]?.z; if (s == null) return Math.max(this.pavs[i].z + 2.8, Math.min(this.caixa.max.y, this.pavs[i].z + 6)); const l = this.elementos.filter((e) => e.pav === i + 1 && /^IfcSlab/i.test(e.tipo) && Math.abs(e.max[1] - s) < 0.25 && e.max[1] - e.min[1] < 0.4 && (e.max[0] - e.min[0]) * (e.max[2] - e.min[2]) > 2).map((e) => e.min[1]); return Math.max(this.pavs[i].z + 0.8, (l.length ? Math.min(...l) : s - 0.2) - 0.01); } // a laje mais grossa manda
  // Tamanho do que está à vista: é por onde a caixa de corte começa.
  extensao() { const b = new T.Box3(); for (const g of this.grupos.values()) if (g.malha.visible && (this.modo === 'predio' || g.pav === this.pav)) b.union(g.caixa); return b.isEmpty() ? this.caixa.clone() : b; }
  // A prancha do pavimento estendida no piso do 3D: mostra onde se está mesmo sem arquitetura e estrutura carregadas.
  tirarPiso() { if (!this.piso) return; const t = this.piso.material.map.image; this.cena.remove(this.piso); this.piso.material.map.dispose(); if (t?.getContext) t.width = t.height = 0; /* o iPhone demora a devolver a memória de desenho */ this.piso.material.dispose(); this.piso.geometry.dispose(); this.piso = this.cxVis = null; this.pedir(); }
  porPiso({ tela, cantos, uv }, y) {
    this.tirarPiso(); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(cantos.flatMap(([x, z]) => [x, y + 0.02, z]), 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv.flat(), 2)); g.setIndex([0, 2, 1, 0, 3, 2]); g.computeBoundingBox();
    const t = new T.CanvasTexture(tela); t.onUpdate = () => { t.onUpdate = null; tela.width = tela.height = 0; }; /* já está na placa de vídeo: devolve a cópia */ t.colorSpace = T.SRGBColorSpace; t.anisotropy = this.r.capabilities.getMaxAnisotropy();
    this.piso = new T.Mesh(g, new T.MeshBasicMaterial({ map: t, side: T.FrontSide, clippingPlanes: this.planosPiso, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 2 })); this.piso.renderOrder = -1; this.cena.add(this.piso); this.atualizar();
  }

  // ---- câmeras ----
  voar(pos, quat, fov, fim, dur = 550) {
    if (matchMedia('(prefers-reduced-motion:reduce)').matches) dur = 0;
    this.orb.enabled = false; this.embalo = null; this.rolando = 0; this.orb._sphericalDelta.set(0, 0, 0); this.orb._panOffset.set(0, 0, 0); this.voo = { p0: this.cam.position.clone(), q0: this.cam.quaternion.clone(), f0: this.cam.fov, pos, quat, fov, fim, t0: performance.now(), dur };
    this.pedir();
  }
  orbitar(pos, alvo, dur) { const o = new T.Object3D(); const m = new T.Matrix4().lookAt(pos, alvo, new T.Vector3(0, 1, 0)); o.quaternion.setFromRotationMatrix(m); this.voar(pos, o.quaternion, 45, () => { this.orb.target.copy(alvo); this.orb.enabled = true; this.orb.update(); }, dur); this.voo.alvo = alvo; }
  // O dedo manda: encostar no meio de uma aproximação para ali mesmo e já começa a girar.
  interromper() { const v = this.voo; if (!v?.alvo) return; this.voo = null; this.quadroCx = null; this.cam.fov = 45; this.cam.updateProjectionMatrix(); this.orb.target.copy(this.cam.position).addScaledVector(this.cam.getWorldDirection(new T.Vector3()), Math.max(1, this.cam.position.distanceTo(v.alvo))); this.orb.enabled = true; this.orb.update(); this.pedir(); }
  enquadrar(dur) {
    let cx = this.caixa.clone(); if (cx.isEmpty()) return;
    if (this.modo === 'pavimento') { const s = new T.Box3(); for (const g of this.grupos.values()) if (g.pav === this.pav) s.union(g.caixa); if (this.piso?.visible && ![...this.grupos.values()].some((g) => g.pav === this.pav && ['estrutura', 'alvenaria'].includes(g.camada) && g.malha.visible)) s.union(this.piso.geometry.boundingBox); if (!s.isEmpty()) { cx = s; const z = this.pavs[this.pav]?.z ?? 0, c = this.pavs[this.pav + 1]?.z ?? z + 3; cx.min.y = Math.min(Math.max(cx.min.y, z - 0.6), z); cx.max.y = Math.max(Math.min(cx.max.y, c), z + 0.1); } } // prumada que atravessa o prédio não afasta a vista do pavimento
    if (this.corte.caixa) cx = new T.Box3(new T.Vector3(...this.corte.caixa[0]), new T.Vector3(...this.corte.caixa[1]));
    this.enquadrarCaixa(cx, dur);
  }
  enquadrarCaixa(cx, dur) {
    this.quadroCx = cx.clone();
    // A distância sai dos oito cantos da caixa, não de uma esfera: torre alta e pavimento comprido enchem a tela.
    const dir = (this.modo === 'pavimento' ? new T.Vector3(-0.35, 1.05, 0.75) : new T.Vector3(-0.75, 0.42, 0.9)).normalize(), c = cx.getCenter(new T.Vector3()), dx = new T.Vector3(0, 1, 0).cross(dir).normalize(), dy = dir.clone().cross(dx), tg = Math.tan((45 * Math.PI) / 360), H = this.canvas.clientHeight || 600, [sobra, chao] = this.folga(), topo = Math.min(0.26, sobra / H), pe = Math.min(0.24, chao / H), fy = tg * (1 - topo - pe) * 0.95, fx = tg * 0.9 * this.cam.aspect; let d = 1;
    for (let i = 0; i < 8; i++) { const q = new T.Vector3(i & 1 ? cx.max.x : cx.min.x, i & 2 ? cx.max.y : cx.min.y, i & 4 ? cx.max.z : cx.min.z).sub(c), z = q.dot(dir); d = Math.max(d, z + Math.abs(q.dot(dx)) / fx, z + Math.abs(q.dot(dy)) / fy); }
    c.addScaledVector(dy, (topo - pe) * d * tg); this.orbitar(c.clone().addScaledVector(dir, d), c, dur); // os botões do alto não cobrem o modelo
  }
  entrar(x, z, pav = this.pav, giro = null, inclina = -0.08) {
    if (this.reta) this.sairReta(); this.pav = pav; this.modo = 'ambiente'; const p = new T.Vector3(x, this.pavs[pav].z + OLHO, z); if (giro == null) this.acomodar(p); else this.giro = giro; this.inclina = inclina;
    this.voar(p, this.quat(), this.angulo(), null); this.atualizar(); this.aoMover();
  }
  angulo() { return this.cam.aspect < 1 ? 90 : 70; } // tela em pé precisa de um ângulo maior
  quat() { return new T.Quaternion().setFromEuler(new T.Euler(this.inclina, -this.giro, 0, 'YXZ')); }
  // Vira para o lado mais aberto e recua até perto da parede de trás: em banheiro pequeno, sem isso só se vê parede.
  acomodar(p) {
    const alvo = [...this.grupos.values()].filter((g) => CONSTRUCAO.includes(g.camada) && Math.abs(g.pav - this.pav) < 2), N = 24, livre = (a, max) => raiar(alvo, p.toArray(), [Math.sin(a), 0, -Math.cos(a)], { max, apagadas: true })?.d ?? max;
    const d = Array.from({ length: N }, (_, i) => livre((i / N) * Math.PI * 2, 6)); let m = 0, melhor = -1e9, cx = 0, cz = 0, n = 0;
    // Sem parede, "mais aberto" seria olhar para fora do prédio: pesa também o lado onde estão as peças em volta.
    for (const e of this.elementos) { if (e.pav !== this.pav) continue; const x = (e.min[0] + e.max[0]) / 2 - p.x, z = (e.min[2] + e.max[2]) / 2 - p.z; if (Math.hypot(x, z) < 15) { cx += x; cz += z; n++; } } const rumo = Math.atan2(cx, -cz), puxa = n ? Math.min(1, Math.hypot(cx, cz) / n / 3) * 9 : 0;
    d.forEach((_, i) => { let s = puxa * Math.cos((i / N) * Math.PI * 2 - rumo); for (let q = -2; q <= 2; q++) s += d[(i + q + N) % N]; if (s > melhor) { melhor = s; m = i; } });
    this.giro = (m / N) * Math.PI * 2; const tras = livre(this.giro + Math.PI, 2), r = tras >= 2 ? 0.5 : Math.max(0, tras - 0.3); // sem parede atrás, recuar muito tiraria a pessoa da laje
    p.x -= Math.sin(this.giro) * r; p.z += Math.cos(this.giro) * r;
  }
  mudarModo(modo) { if (this.reta) this.sairReta(); this.modo = modo; this.atualizar(); if (modo !== 'ambiente') this.enquadrar(); }
  mudarPav(i) {
    this.pav = i; this.atualizar(); if (this.reta) { this.definirCorte(this.corte); this.armarReta(); this.cam.position.y = this.pavs[i].z + OLHO; return; }
    if (this.modo === 'ambiente') { const p = (this.voo?.pos ?? this.cam.position).clone(); p.y = this.pavs[i].z + OLHO; this.voar(p, this.quat(), this.cam.fov, null, 420); } else if (this.modo === 'pavimento') this.enquadrar();
  }
  estado() { const a = (v) => v.toArray().map((n) => +n.toFixed(3)), q = this.reta; if (q) return { m: 'reta', p: this.pav, pos: [q.x, this.pavs[this.pav].z + OLHO, q.z].map((n) => +n.toFixed(3)), alvo: a(this.orb.target), g: +q.giro.toFixed(3), i: 0, r: { tipo: q.tipo, prof: +q.prof.toFixed(2), alto: +q.alto.toFixed(2), u: +q.u.toFixed(2), v: +q.v.toFixed(2), l: +((this.canvas.clientHeight || this.altura || 600) / q.k).toFixed(2) }, corte: { ...this.corte } }; return { m: this.modo, p: this.pav, pos: a(this.voo?.pos ?? this.cam.position), alvo: a(this.orb.target), g: +(this.giro ?? 0).toFixed(3), i: +(this.inclina ?? 0).toFixed(3), corte: { ...this.corte } }; }
  aplicarEstado(s) {
    this.quadroCx = null;    if (this.reta) this.sairReta(); this.modo = s.m; this.pav = Math.min(s.p, this.pavs.length - 1); this.definirCorte(s.corte ?? {}); this.atualizar(); const p = new T.Vector3(...s.pos);
    if (s.m === 'reta') { const { l, ...r } = s.r; this.giro = s.g; this.inclina = 0; this.cam.position.copy(p); this.cam.quaternion.copy(this.quat()); return this.entrarReta({ ...r, x: p.x, z: p.z, giro: s.g, k: (this.canvas.clientHeight || this.altura || 600) / (l > 0 ? l : r.alto + 0.6) }); /* com só a planta na tela, o 3D não tem altura */ }
    if (s.m === 'ambiente') { this.giro = s.g; this.inclina = s.i; this.voar(p, this.quat(), this.angulo(), null); } else this.orbitar(p, new T.Vector3(...s.alvo)); this.aoMover();
  }

  // ---- laço de desenho (só desenha quando algo muda, para poupar bateria) ----
  passo(t) {
    const dt = Math.min((t - (this.tAnt ?? t)) / 1000, 0.1); this.tAnt = t;
    if (this.voo) {
      const v = this.voo, k = v.dur ? Math.min((performance.now() - v.t0) / v.dur, 1) : 1, s = k * k * (3 - 2 * k);
      this.cam.position.lerpVectors(v.p0, v.pos, s); this.cam.quaternion.slerpQuaternions(v.q0, v.quat, s); this.cam.fov = v.f0 + (v.fov - v.f0) * s; this.cam.updateProjectionMatrix(); this.pedir();
      if (k === 1) { this.voo = null; v.fim?.(); this.aoMover(); }
    } else if (this.modo === 'ambiente' && (this.teclas.size || this.anda)) {
      const a = this.anda ?? [0, 0], f = (this.teclas.has('frente') ? 1 : 0) - (this.teclas.has('tras') ? 1 : 0) + a[1], l = (this.teclas.has('dir') ? 1 : 0) - (this.teclas.has('esq') ? 1 : 0) + a[0], v = 1.9 * dt;
      this.cam.position.x += (Math.sin(this.giro) * f + Math.cos(this.giro) * l) * v; this.cam.position.z += (-Math.cos(this.giro) * f + Math.sin(this.giro) * l) * v; this.pedir(); this.aoMover();
    }
    if (this.embalo) { const q = this.embalo, k = Math.exp(-dt / 0.13); this.olhar(q[0] * dt * 1000, q[1] * dt * 1000); q[0] *= k; q[1] *= k; if (Math.hypot(...q) < 0.03) this.embalo = null; }
    if (this.rolando && !this.orb.enabled) this.rolando = 0; if (this.rolando && !this.voo && !this.orb.update() && this.rolando === 2) this.rolando = 0;
    if (this.sujo && !this.escondida && !this.semArea) { this.medirRitmo(t); if (this.reta) this.armarReta(); else this.acertarFundo(); this.sujo = false; this.r.render(this.cena, this.olho); // câmera e cotas saem do mesmo estado
      this.posicionarMarcas(); this.aoDesenhar?.(); this.aoQuadro?.(); }
  }
  // De longe, duas faces quase coladas piscam por falta de precisão na profundidade. A câmera começa a enxergar logo antes do que está à vista, e a precisão vai toda para lá.
  acertarFundo() {
    if (!this.cxVis) { this.cxVis = [...this.grupos.values()].reduce((b, g) => (g.malha.visible ? b.union(g.caixa) : b), new T.Box3()); if (this.piso?.visible) this.cxVis.union(this.piso.geometry.boundingBox); } const d = this.cxVis.isEmpty() ? 0 : this.cxVis.distanceToPoint(this.cam.position), n = Math.max(0.05, Math.min(60, d * 0.7)), a = this.cam.near;
    if (n < a || n > a * 1.4) { this.cam.near = n; this.cam.far = Math.max(2000, d + this.cxVis.getSize(V0).length() * 1.5); this.cam.updateProjectionMatrix(); }
  }
  // Aparelho lento: baixa a resolução só durante o movimento e volta à nitidez total quando para. Se baixar não adiantar (o peso está na quantidade de peças), deixa nítido.
  medirRitmo(t) {
    const d = this.tRit == null ? 1e9 : t - this.tRit; this.tRit = t; if (!this.mexe && !this.rolando && !this.anda && !this.embalo && !this.teclas.size) return; if (d < 900) { /* quadro de 200 ms também conta: é justo o aparelho que mais precisa de ajuda */ this.ritmo = (this.ritmo ?? 16) * 0.85 + Math.min(d, 200) * 0.15; if (this.baixa) { if (++this.baixa.n === 14 && this.ritmo > this.baixa.antes * 0.85) { this.inutil = this.triangulos; this.nitido(); } } else if (this.ritmo > 30 && this.nitidez > 0.8 && !(this.inutil && Math.abs(this.triangulos / this.inutil - 1) < 0.25)) { this.baixa = { antes: this.ritmo, n: 0 }; this.r.setPixelRatio(this.nitidez * 0.6); } } else this.ritmo = this.ritmo > 30 ? 31 : 16;
    clearTimeout(this.tNit); if (this.baixa) this.tNit = setTimeout(() => { this.nitido(); this.pedir(); }, 200);
  }
  nitido() { this.baixa = null; this.r.setPixelRatio(this.nitidez); }
  olhar(dx, dy) { if (this.aoAlinhar?.(dx)) return; const k = (this.cam.fov / 70) * 0.0045; this.giro -= dx * k; this.inclina = Math.max(-1.45, Math.min(1.45, this.inclina + dy * k)); this.cam.quaternion.copy(this.quat()); this.pedir(); this.aoMover(); }

  gestos() {
    const c = this.canvas, dedos = new Map(); let ini, ult = 0, vao, tSeg, rastro = []; c.parentElement.addEventListener('pointerdown', (e) => { if (e.target === c) this.interromper(); }, true); c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerdown', (e) => { if (e.isPrimary) dedos.clear(); /* dedo que saiu sem avisar não conta como segundo dedo */ dedos.set(e.pointerId, [e.clientX, e.clientY]); if (dedos.size === 1) ini = { x: e.clientX, y: e.clientY, t: performance.now(), ok: true, folga: e.pointerType === 'mouse' ? 8 : 13 }; else ini.ok = false; vao = null; this.embalo = null; rastro = []; clearTimeout(tSeg); if (ini.ok && !this.reta && e.pointerType !== 'mouse') { const { clientX: x, clientY: y } = e; tSeg = segurou(() => { if (!ini?.ok || dedos.size !== 1 || !this.aoSegurar) return; ini.ok = false; this.aoSegurar(this.pegarPerto(x, y), x, y); }, (id) => (tSeg = id)); } if (this.modo === 'ambiente' || this.reta) c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', (e) => {
      const d = dedos.get(e.pointerId); if (!d) return; const dx = e.clientX - d[0], dy = e.clientY - d[1]; dedos.set(e.pointerId, [e.clientX, e.clientY]);
      if (ini && Math.hypot(e.clientX - ini.x, e.clientY - ini.y) > ini.folga) { if (ini.ok) this.aoMexer?.(); this.mexe = true; ini.ok = false; clearTimeout(tSeg); }
      if (this.reta) { if (ini?.ok) return; const b = c.getBoundingClientRect(); if (dedos.size === 1) { this.reta.u -= dx / this.reta.k; this.reta.v += dy / this.reta.k; this.armarReta(); } else { const [p, q] = [...dedos.values()], L = Math.hypot(p[0] - q[0], p[1] - q[1]); if (vao) this.zoomReta(L / vao, (p[0] + q[0]) / 2 - b.left, (p[1] + q[1]) / 2 - b.top); vao = L; } return; }
      if (this.modo !== 'ambiente' || this.voo) return;
      if (dedos.size === 1) { if (ini?.ok) return; this.olhar(dx, dy); const t = performance.now(); rastro.push([t, dx, dy]); while (rastro.length && t - rastro[0][0] > 90) rastro.shift(); } else { const [a, b] = [...dedos.values()], L = Math.hypot(a[0] - b[0], a[1] - b[1]); if (vao) this.zoomFov(vao / L); vao = L; }
    });
    const fim = (e) => { clearTimeout(tSeg); if (!dedos.delete(e.pointerId)) return; if (!dedos.size) { this.mexe = false; this.aoParar?.(); } if (this.modo === 'ambiente' && !this.voo && !dedos.size && ini && !ini.ok && rastro.length > 1 && performance.now() - rastro.at(-1)[0] < 40) { const q = Math.max(16, performance.now() - rastro[0][0]); this.embalo = [1, 2].map((i) => rastro.reduce((s, r) => s + r[i], 0) / q); this.pedir(); } if (e.type === 'pointercancel' || !ini?.ok || e.button === 1) return; if (e.button === 2 || (e.ctrlKey && e.pointerType === 'mouse')) return this.reta ? null : this.aoSegurar?.(this.pegar(e.clientX, e.clientY), e.clientX, e.clientY); /* botão direito faz o que o dedo parado faz */ if (performance.now() - ini.t > 500) return; const t = performance.now(), h = e.pointerType === 'mouse' || this.exato ? this.pegar(e.clientX, e.clientY) : this.pegarPerto(e.clientX, e.clientY); if (t - ult < 340) { ult = 0; clearTimeout(this.tTq); this.aoDuplo(h, e.clientX, e.clientY); } else if (this.toqueUnico || this.reta) { ult = 0; this.aoTocar(h, e.clientX, e.clientY); } else { ult = t; clearTimeout(this.tTq); this.tTq = setTimeout(() => this.aoTocar(h, e.clientX, e.clientY), 280); } };
    c.addEventListener('pointerup', fim); c.addEventListener('pointercancel', fim);
    c.addEventListener('wheel', (e) => { if (this.reta) { e.preventDefault(); const b = c.getBoundingClientRect(); return this.zoomReta(roda(e), e.clientX - b.left, e.clientY - b.top); } if (this.modo === 'ambiente') { e.preventDefault(); this.zoomFov(1 / roda(e)); } }, { passive: false });
    pinca(c, (f, x, y) => { if (!(f > 0)) return; const b = c.getBoundingClientRect(); if (this.reta) this.zoomReta(f, x - b.left, y - b.top); else if (this.modo === 'ambiente') this.zoomFov(1 / f); else c.dispatchEvent(new WheelEvent('wheel', { deltaY: -195 * Math.log(f), ctrlKey: true, clientX: x, clientY: y, cancelable: true })); }); // Safari do Mac: a pinça vira roda para o giro da câmera
  }
  zoomFov(k) { this.cam.fov = Math.max(25, Math.min(95, this.cam.fov * k)); this.cam.updateProjectionMatrix(); this.pedir(); this.aoMover(); }

  visiveis() { return [...this.grupos.values()].filter((g) => g.malha.visible); }
  // Primeira peça ligada que a reta encontra, sem contar o que o corte tirou.
  encontrar(p, dir, op, l = this.visiveis()) {
    const cortes = new Map(), V = new T.Vector3(), passa = (x, y, z, g) => { let q = cortes.get(g.camada); if (!q) cortes.set(g.camada, (q = this.planosDe(g.camada))); if (!q.length) return true; V.set(x, y, z); return q.every((c) => c.distanceToPoint(V) >= -1e-4); }, r = raiar(l, p.toArray(), dir.toArray(), { ...op, passa }); if (!r) return null;
    const ref = r.g.refs[r.i], face = new T.Vector3(...r.n); if (face.dot(dir) > 0) face.negate(); return { ref, el: this.elementos[ref], g: r.g, t: r.t, d: r.d, ponto: new T.Vector3(...r.p), face };
  }
  pegar(px, py) {
    const b = this.canvas.getBoundingClientRect(); this.raio.setFromCamera(new T.Vector2(((px - b.left) / b.width) * 2 - 1, 1 - ((py - b.top) / b.height) * 2), this.olho);
    const h = this.encontrar(this.raio.ray.origin, this.raio.ray.direction, { min: 0.05 }); if (!h) return null; let canto = h.ponto.clone(), perto = 14;
    for (let a = 0; a < 3; a++) { const v = new T.Vector3().fromArray(h.g.pos, h.g.ix[h.t + a] * 3), [sx, sy] = this.tela(v), d = Math.hypot(sx - (px - b.left), sy - (py - b.top)); if (d < perto) { perto = d; canto = v; } } return { ref: h.ref, el: h.el, ponto: h.ponto, canto, face: h.face };
  }
  // Dedo e luva são largos, tubo é fino: se o toque caiu na parede, na laje ou no vazio, procura uma instalação encostada nele.
  pegarPerto(px, py) {
    const h = this.pegar(px, py); if (h && (INSTALACOES.includes(h.el.camada) || h.el.camada === 'furos')) return h; const o = this.olho.position, d = h ? h.ponto.distanceTo(o) + 0.35 : 1e9;
    for (const r of [8, 17]) { let m = null; for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, q = this.pegar(px + Math.cos(a) * r, py + Math.sin(a) * r); if (!q || !INSTALACOES.includes(q.el.camada)) continue; const s = q.ponto.distanceTo(o); if (s < d && (!m || s < m.s)) m = { s, q }; } if (m) return m.q; } return h;
  }
  tela(v) { const p = v.clone().project(this.olho); return [((p.x + 1) / 2) * this.canvas.clientWidth, ((1 - p.y) / 2) * this.canvas.clientHeight, p.z < 1 && p.z > -1]; }

  // ---- seleção, ocultar, corte, medição ----
  // Os triângulos de uma ou mais peças, tirados dos grupos em que elas foram parar.
  triangulosDe(refs) {
    const l = []; let n = 0, o = 0; for (const ref of refs) { const el = this.elementos[ref]; for (const g of this.grupos.values()) { if (g.camada !== el.camada || g.pav !== el.pav) continue; let a = 0, b = g.refs.length - 1; while (a <= b) { const m = (a + b) >> 1, r = g.refs[m]; if (r === ref) { l.push([g, g.ini[m], g.ini[m + 1]]); n += g.ini[m + 1] - g.ini[m]; break; } if (r < ref) a = m + 1; else b = m - 1; } } }
    const p = new Float32Array(n * 3); for (const [{ ix, pos }, a, b] of l) for (let t = a; t < b; t++) { const v = ix[t] * 3; p[o++] = pos[v]; p[o++] = pos[v + 1]; p[o++] = pos[v + 2]; } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); return g;
  }
  recortar(ref) { return this.triangulosDe([ref]); }
  // Andar de onde se vê a laje de baixo: o mais próximo com altura para uma pessoa ficar em pé.
  andarAbaixo(n) { for (let i = n - 1; i >= 0; i--) if (this.pavs[n].z - this.pavs[i].z >= 2) return i; return -1; }
  realcar(refs) {
    if (this.varias) { this.cena.remove(this.varias); this.varias.geometry.dispose(); this.varias.material.dispose(); this.varias = null; } this.pedir(); if (!refs?.length) return;
    this.varias = new T.Mesh(this.triangulosDe(refs), new T.MeshBasicMaterial({ color: 0xa34bff, transparent: true, opacity: 0.6, side: T.DoubleSide, depthWrite: false, clippingPlanes: this.planos })); this.varias.renderOrder = 3; this.cena.add(this.varias);
  }
  selecionar(ref, atraves = false) {
    if (this.realce) { this.cena.remove(this.realce); this.realce.geometry.dispose(); this.realce.material.dispose(); this.realce = null; } this.sel = ref ?? null; this.aoSelecionar?.(ref ?? null); this.pedir(); if (ref == null) return;
    this.realce = new T.Mesh(this.recortar(ref), new T.MeshBasicMaterial({ color: 0xa34bff, transparent: true, opacity: 0.6, side: T.DoubleSide, clippingPlanes: this.planosDe(this.elementos[ref].camada), depthWrite: false, depthTest: !atraves })); this.realce.renderOrder = 3; this.cena.add(this.realce);
  }
  ocultar(ref) { this.ocultos.add(this.elementos[ref].ch); this.regra++; this.selecionar(null); this.atualizar(); }
  mostrarOcultos() { this.ocultos.clear(); this.so = null; this.regra++; this.atualizar(); }
  planosDe(camada) { return this.semCorte.has(camada) && !this.reta ? [] : this.planos; }
  // c: fx: [de, até] faixa de altura · pl: [x0, z0, x1, z1] recorte em planta · face: { n, p, d } plano encostado numa face · sem: disciplinas que o corte não atinge
  // Vistas salvas antes da faixa: x, y, z de 0 a 1 (ix, iy, iz invertem) e cx: { c, r, h } caixa em volta de um lugar.
  definirCorte(c) {
    if (c.cx) { const { c: [x, y, z], r, h } = c.cx; c.pl = [x - r, z - r, x + r, z + r]; c.fx = [y - 0.25, y - 0.25 + h]; delete c.cx; }
    const b = this.caixa, eixo = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }, chave = () => [this.planos.length, !!this.reta, ...this.semCorte].join('|'), antes = this.chCorte; if (c.pl) c.caixa = [[c.pl[0], c.fx?.[0] ?? b.min.y, c.pl[1]], [c.pl[2], c.fx?.[1] ?? b.max.y, c.pl[3]]]; else delete c.caixa;
    this.corte = c; this.planos.length = 0; this.semCorte = new Set(c.sem ?? []); const de = (e, v, s) => this.planos.push(new T.Plane(new T.Vector3(...eixo[e]).multiplyScalar(s), -s * v));
    for (const e of ['x', 'y', 'z']) if (c[e] != null) de(e, b.min[e] + (b.max[e] - b.min[e]) * c[e], c['i' + e] ? 1 : -1);
    if (c.face) { const n = new T.Vector3(...c.face.n), q = n.dot(new T.Vector3(...c.face.p)) - (c.face.d ?? 0), s = c.face.inv ? 1 : -1; this.planos.push(new T.Plane(n.multiplyScalar(s), -s * q)); }
    if (!this.reta && c.fx) { de('y', c.fx[0], 1); de('y', c.fx[1], -1); for (const q of this.planos.slice(-2)) q.faixa = true; } if (!this.reta && c.pl) { de('x', c.pl[0], 1); de('x', c.pl[2], -1); de('z', c.pl[1], 1); de('z', c.pl[3], -1); } // a vista reta tem fundo e altura próprios
    if (this.reta) this.planos.push(...this.planosReta());
    this.planosPiso.length = 0; this.planosPiso.push(...this.planos.filter((q) => q.faixa !== true)); if (antes !== (this.chCorte = chave())) for (const m of this.mats.values()) { m.clippingPlanes = this.planosDe(m.userData.camada); m.needsUpdate = true; } this.pedir(); // arrastar só muda a posição dos planos: não recompila nada
  }
  // Contorno da caixa de corte, visível enquanto a ferramenta está em uso.
  contornar(cx) {
    if (this.contorno) { this.cena.remove(this.contorno); this.contorno.geometry.dispose(); this.contorno.material.dispose(); this.contorno = null; } this.pedir(); if (!cx) return; const [a, b] = cx, V = (i) => [i & 1 ? b[0] : a[0], i & 2 ? b[1] : a[1], i & 4 ? b[2] : a[2]], g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7].flatMap(V), 3)); this.contorno = new T.LineSegments(g, new T.LineBasicMaterial({ color: 0xd5322d, depthTest: false, transparent: true, opacity: 0.85 })); this.contorno.renderOrder = 6; this.cena.add(this.contorno);
  }
  // Ponto do piso sob o dedo, quando não há peça ali.
  chao(px, py, y = this.pavs[this.pav].z) { const b = this.canvas.getBoundingClientRect(); this.raio.setFromCamera(new T.Vector2(((px - b.left) / b.width) * 2 - 1, 1 - ((py - b.top) / b.height) * 2), this.olho); return this.raio.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), -y), new T.Vector3()); }
  // Retrato da vista, com o ponto marcado.
  retrato(ponto) { const c = document.createElement('canvas'), o = this.canvas, k = Math.min(1, 1500 / Math.max(o.width, o.height)), g = c.getContext('2d'); if (this.reta) this.armarReta(); this.r.render(this.cena, this.olho); c.width = Math.round(o.width * k); c.height = Math.round(o.height * k); g.fillStyle = '#EDE7F2'; g.fillRect(0, 0, c.width, c.height); g.drawImage(o, 0, 0, c.width, c.height); this.pedir(); if (!ponto) return { c }; const [x, y, ok] = this.tela(ponto), q = c.width / this.canvas.clientWidth; return { c, p: ok ? [x * q, y * q] : null, q }; }

  // ---- vista reta: sem perspectiva, em escala, de uma fatia em volta da pessoa ----
  // reta = { tipo: parede | teto | piso, x, z, giro, prof (fundo da fatia), alto (pé-direito), u, v (centro da tela), k (pixels por metro) }
  eixosReta() { const r = this.reta, z0 = this.pavs[this.pav].z, o = new T.Vector3(r.x, z0, r.z); return r.tipo === 'parede' ? { o, dir: new T.Vector3(Math.sin(r.giro), 0, -Math.cos(r.giro)), u: new T.Vector3(Math.cos(r.giro), 0, Math.sin(r.giro)), v: new T.Vector3(0, 1, 0) } : { o, dir: new T.Vector3(0, -1, 0), u: new T.Vector3(1, 0, 0), v: new T.Vector3(0, 0, -1) }; }
  fatiaReta() { const r = this.reta, z0 = this.pavs[this.pav].z; return r.tipo === 'parede' ? [z0 - 0.25, z0 + r.alto + 0.12] : r.tipo === 'teto' ? [z0 + r.alto - r.prof, z0 + r.alto + 0.05] : [z0 - 0.45, z0 + r.prof]; }
  planosReta() { const r = this.reta, { o, dir } = this.eixosReta(), [a, b] = this.fatiaReta(), y = new T.Vector3(0, 1, 0), l = [new T.Plane(y.clone(), -a), new T.Plane(y.clone().negate(), b)]; if (r.tipo === 'parede') l.push(new T.Plane(dir.clone(), -dir.dot(o) + 0.05), new T.Plane(dir.clone().negate(), dir.dot(o) + r.prof)); return l; }
  entrarReta(r) { const novo = !this.reta; this.voo = null; this.reta = r; this.modo = 'reta'; this.orb.enabled = false; this.definirCorte(this.corte); if (novo) this.vestirTudo(); this.armarReta(); this.atualizar(); this.aoMover(); }
  sairReta() { this.reta = null; this.modo = 'ambiente'; this.vestirTudo(); this.definirCorte(this.corte); this.aoDesenhar?.(); }
  // Raio-x: parede e concreto viram contorno, e o que passa dentro deles aparece.
  vestir(m) { const { camada, jeito } = m.userData, r = !!this.reta && CONSTRUCAO.includes(camada), v = r || jeito === VIDRO; if (jeito === SOMBRA) return; if (jeito === TRACO) return void (m.opacity = r ? 0.85 : this.traco); if (m.transparent !== v) m.needsUpdate = true; m.transparent = v; m.depthWrite = !v; m.opacity = r ? 0.24 : v ? 0.35 : 1; }
  vestirTudo() { for (const m of this.mats.values()) this.vestir(m); for (const g of this.grupos.values()) g.malha.renderOrder = this.ordem(g); }
  armarReta(w = this.canvas.clientWidth, h = this.canvas.clientHeight, k = this.reta.k) { const r = this.reta, { o, dir, u, v } = this.eixosReta(), c = this.orto; c.position.copy(o).addScaledVector(u, r.u).addScaledVector(v, r.v).addScaledVector(dir, -150); c.up.copy(v); c.lookAt(c.position.clone().add(dir)); c.left = -w / 2 / k; c.right = w / 2 / k; c.top = h / 2 / k; c.bottom = -h / 2 / k; c.updateProjectionMatrix(); c.updateMatrixWorld(); this.pedir(); }
  zoomReta(f, px, py) { const r = this.reta, w = this.canvas.clientWidth, h = this.canvas.clientHeight, u = r.u + (px - w / 2) / r.k, v = r.v - (py - h / 2) / r.k; r.k = Math.max(12, Math.min(900, r.k * f)); r.u = u - (px - w / 2) / r.k; r.v = v + (py - h / 2) / r.k; this.armarReta(); }
  // Peças retiradas do projeto: caixas tracejadas no lugar em que estavam.
  porCaixas(l, cor = '#D5322D') {
    for (const o of this.cxs ?? []) { this.cena.remove(o); o.geometry.dispose(); o.material.dispose(); } this.cxs = []; this.pedir(); if (!l?.length) return; const p = [], a = []; const V = [[0, 1, 2], [3, 1, 2], [3, 4, 2], [0, 4, 2], [0, 1, 5], [3, 1, 5], [3, 4, 5], [0, 4, 5]], F = [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1, 3, 2, 6, 3, 6, 7, 0, 3, 7, 0, 7, 4, 1, 5, 6, 1, 6, 2], E = [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7];
    for (const c of l) { const q = V.map((v) => v.map((i) => c[i])); for (const i of F) p.push(...q[i]); for (const i of E) a.push(...q[i]); } const g = new T.BufferGeometry(), e = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); e.setAttribute('position', new T.Float32BufferAttribute(a, 3)); const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: cor, transparent: true, opacity: 0.22, depthWrite: false, side: T.DoubleSide, clippingPlanes: this.planos })), n = new T.LineSegments(e, new T.LineBasicMaterial({ color: cor, clippingPlanes: this.planos })); m.renderOrder = 3; n.renderOrder = 4; this.cxs = [m, n]; this.cena.add(m, n);
  }
  // Primeira coisa que uma reta encontra entre o que está à vista (e não foi cortado).
  bate(p, dir, max = 60, so = null) { return this.encontrar(p, dir, { min: 0.02, max }, so ? this.visiveis().filter((g) => so.includes(g.camada)) : undefined); }
  // Arrastar a pessoa pela planta: a câmera anda junto, sem voo.
  mover(x, z) { this.voo = null; const p = this.cam.position; p.set(x, this.pavs[this.pav].z + OLHO, z); this.cam.quaternion.copy(this.quat()); this.cam.fov = this.angulo(); this.cam.updateProjectionMatrix(); this.pedir(); this.aoMover(); }
  girar(a) { this.giro = a; this.cam.quaternion.copy(this.quat()); this.pedir(); this.aoMover(); }
  // Olha para um ponto certo, parado a uma distância dele (furo na viga, passagem a conferir).
  olharPara(c, pav, eixo) {
    this.pav = pav; this.modo = 'ambiente'; const y = this.pavs[pav].z + OLHO, m = this.caixa.getCenter(new T.Vector3()), lado = eixo === 1 ? Math.atan2(m.x - c[0], c[2] - m.z) : eixo === 0 ? (m.x > c[0] ? Math.PI / 2 : -Math.PI / 2) : m.z > c[2] ? Math.PI : 0, d = eixo === 1 ? 1.3 : 1.9, p = new T.Vector3(c[0] + Math.sin(lado) * d, y, c[2] - Math.cos(lado) * d); this.giro = Math.atan2(c[0] - p.x, p.z - c[2]); this.inclina = Math.max(-1.4, Math.min(1.4, Math.atan2(c[1] - y, d))); this.voar(p, this.quat(), this.angulo(), null); this.atualizar(); this.aoMover();
  }
  limparMedida() { this.med.limpar(); }
  // Distância livre a partir de um ponto, só contra o que está visível e não foi cortado.
  livre(p, dir, max = 200) { return this.encontrar(p, dir, { min: 0.002, max })?.d ?? null; }
  marcar(chave, pos, classe, tag = 'div') { this.desmarcar(chave); const el = document.createElement(tag); el.className = classe; this.sobre.append(el); this.marcas.push({ chave, pos, el }); this.pedir(); return el; }
  desmarcar(ch) { this.marcas = this.marcas.filter((m) => m.chave !== ch || (m.el.remove(), false)); }
  posicionarMarcas() { for (const m of this.marcas) { let [x, y, ok] = this.tela(m.pos); if (m.el.classList.contains('cota')) { const b = m.el.offsetWidth / 2 + 6; x = Math.max(b, Math.min(this.canvas.clientWidth - b, x)); } if (m.preso && ok) { x = Math.max(26, Math.min(this.canvas.clientWidth - 26, x)); const [a, b] = this.folga(); y = Math.max(a + 16, Math.min(this.canvas.clientHeight - b - 30, y)); } m.el.style.visibility = ok && (m.pav == null || this.modo === 'predio' || m.pav === this.pav) ? '' : 'hidden'; m.el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`; } }
}
