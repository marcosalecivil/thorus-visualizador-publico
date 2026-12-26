// Motor 3D: agrupa a geometria por camada e pavimento, cuida das câmeras, do toque, do corte e da medição.
import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { computeBoundsTree, acceleratedRaycast } from 'three-mesh-bvh';
import { CAMADAS, INSTALACOES, camadaDe } from './camadas.js';
import { grupoDe, nomeLimpo } from './grupos.js'; import { Medidor } from './medir.js';
import { segurou } from './planta.js';
T.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree; T.Mesh.prototype.raycast = acceleratedRaycast;

const V0 = new T.Vector3(), OLHO = 1.6, LIMITE_ARESTAS = 600000;
const LIN = Float32Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
// Concreto em três tons: programas de estrutura exportam cada peça numa cor de tela, que confunde com a cor das tubulações.
const CONCRETO = [[122, 117, 134], [152, 147, 163], [196, 192, 204]];
const COR = Object.fromEntries(CAMADAS.map((c) => [c.id, [1, 3, 5].map((i) => parseInt(c.cor.slice(i, i + 2), 16))]));

export class Cena {
  constructor(canvas, sobre) {
    this.canvas = canvas; this.sobre = sobre;
    this.r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true }); this.nitidez = Math.min(devicePixelRatio, 2); this.r.setPixelRatio(this.nitidez); this.r.localClippingEnabled = true; this.folga = () => [62, 60]; this.fraca = matchMedia('(pointer:coarse)').matches;
    this.cena = new T.Scene(); this.cam = new T.PerspectiveCamera(45, 1, 0.05, 2000); this.cam.rotation.order = 'YXZ';
    this.orto = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 400); this.reta = null; this.cxs = [];
    this.cena.add(new T.HemisphereLight(0xffffff, 0x9a86ab, 2.1)); const sol = new T.DirectionalLight(0xffffff, 1.5); sol.position.set(-0.5, 1, 0.8); this.cena.add(sol);
    this.orb = new OrbitControls(this.cam, canvas); this.orb.enableDamping = true; this.orb.dampingFactor = 0.2; this.orb.zoomToCursor = true; this.orb.minDistance = 0.6; this.orb.maxPolarAngle = Math.PI * 0.95; this.orb.addEventListener('change', () => this.pedir()); this.rolando = 0; // o giro continua um pouco depois que o dedo solta
    this.orb.addEventListener('start', () => { this.quadroCx = null; this.rolando = 1; this.pedir(); }); this.orb.addEventListener('end', () => { this.rolando = 2; this.pedir(); }); // quem mexeu na câmera fica com ela
    this.raio = new T.Raycaster(); this.planos = []; this.planosPiso = []; // a prancha estendida no piso serve de referência e não some com a faixa
     this.corte = {}; this.modo = 'pavimento'; this.pav = 0; this.pavs = []; this.ativas = new Set(); this.transp = new Set(); this.fora = new Set(); this.ocultos = new Set(); this.so = null; this.soSozinho = false; this.cor = null; this.semCorte = new Set(); this.regra = 1; this.teclas = new Set(); this.marcas = [];
    this.aoTocar = this.aoDuplo = this.aoMover = () => {}; this.med = new Medidor(this);
    this.limpar(); this.gestos(); canvas.addEventListener('webglcontextrestored', () => this.pedir()); // o celular pode soltar a placa de vídeo ao trocar de aplicativo
    new ResizeObserver(() => this.tamanho()).observe(canvas.parentElement);
    // Só há laço enquanto algo se move: parado, o aparelho não gasta bateria com o 3D.
    this.quadro = (t) => { this.passo(t); if (this.voo || this.teclas.size || this.anda || this.embalo || this.rolando || (this.sujo && !this.escondida)) requestAnimationFrame(this.quadro); else { this.vivo = false; this.tAnt = undefined; } }; this.vivo = false; this.pedir();
  }
  limpar() {
    for (const g of this.grupos?.values() ?? []) this.soltar(g); this.ocultos.clear(); this.so = this.cor = null; this.regra++;
    this.grupos = new Map(); this.elementos = []; this.refsDe = new Map(); this.triangulos = 0; this.caixa = new T.Box3(); this.selecionar(null); this.realcar(null); this.contornar(null); this.limparMedida(); this.tirarPiso(); this.porCaixas(null); if (this.reta) this.sairReta();
  }
  get olho() { return this.reta ? this.orto : this.cam; }
  pedir() { this.sujo = true; if (!this.vivo && this.quadro) { this.vivo = true; requestAnimationFrame(this.quadro); } }
  tamanho() { const { clientWidth: w, clientHeight: h } = this.canvas.parentElement; if (!w || !h) return; this.r.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); if (this.reta) this.armarReta(); else if (this.quadroCx && this.modo !== 'ambiente' && this.orb.enabled) this.enquadrarCaixa(this.quadroCx, 0); this.pedir(); this.passo(performance.now()); } // desenha já: mudar o tamanho apaga o quadro

  soltar(g) { for (const o of [g.malha, g.arestas, g.fant]) if (o) { this.cena.remove(o); o.geometry.dispose(); o.material.dispose(); } }
  retirar(chave) { for (const [k, g] of this.grupos) if (g.chave === chave) { this.triangulos -= g.malha.geometry.index.count / 3; this.soltar(g); this.grupos.delete(k); } this.pedir(); }
  // Voltou o que já esteve aqui (ou trocou a versão resumida pela completa): as peças são as mesmas, só muda o desenho.
  adicionar(arq, dados, disciplina, mapa, pavs, chave = arq) {
    const { elementos, pos, nor, cor, idx } = dados.corpo, baldes = new Map(), soltas = dados.soltas ?? new Set(), antes = this.refsDe.get(chave), velhas = antes?.length === elementos.length ? antes : null, refs = velhas ?? []; for (const e of elementos) this.triangulos += e.ni / 3;
    for (const [n, e] of elementos.entries()) {
      const camada = camadaDe(e.tipo, disciplina); let pav = e.pav >= 0 ? mapa[e.pav] : -1;
      if (pav < 0) { pav = 0; pavs.forEach((p, i) => { if (e.min[1] >= p.z - 0.3) pav = i; }); }
      const ref = velhas ? velhas[n] : this.elementos.push({ arq, bl: e.pav, id: e.id, ch: arq + ':' + e.id, tipo: e.tipo, nome: nomeLimpo(e.nome), grupo: grupoDe(e.tipo, e.nome, e.sis, camada), camada, pav, min: e.min, max: e.max }) - 1; if (!velhas) refs.push(ref);
      const novo = new Map();
      for (let t = e.i0; t < e.i0 + e.ni; t += 3) {
        const vidro = cor[idx[t] * 4 + 3] < 250 || camada === 'furos', ch = `${camada}|${pav}|${vidro ? 1 : 0}`;
        let b = baldes.get(ch); if (!b) baldes.set(ch, b = { camada, pav, vidro, p: [], n: [], c: [], i: [], ref: [], caixa: new T.Box3() }); if (!soltas.has(e.id)) { b.caixa.expandByPoint(V0.fromArray(e.min)).expandByPoint(V0.fromArray(e.max)); }
        for (let a = 0; a < 3; a++) {
          const v = idx[t + a], cv = v + (vidro ? 1e9 : 0); let k = novo.get(cv);
          if (k === undefined) {
            k = b.ref.length; novo.set(cv, k); b.ref.push(ref);
            b.p.push(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]); if (nor) b.n.push(nor[v * 3], nor[v * 3 + 1], nor[v * 3 + 2]);
            let q = [cor[v * 4], cor[v * 4 + 1], cor[v * 4 + 2]];
            if (INSTALACOES.includes(camada) && Math.max(...q) - Math.min(...q) < 12 && Math.max(...q) > 180 && /Segment|Fitting|Flow/i.test(e.tipo)) q = COR[camada]; if (camada === 'furos') q = COR.furos; if (camada === 'estrutura') q = CONCRETO[/Column|Wall|Pile|Footing/i.test(e.tipo) ? 0 : /Beam|Member/i.test(e.tipo) ? 1 : 2];
            b.c.push(LIN[q[0]], LIN[q[1]], LIN[q[2]]);
          }
          b.i.push(k);
        }
      }
    }
    for (const [ch, b] of baldes) {
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(b.p, 3)); if (nor) g.setAttribute('normal', new T.Float32BufferAttribute(b.n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(b.c, 3)); g.setIndex(new T.BufferAttribute(new Uint32Array(b.i), 1));
      const arestas = this.triangulos < LIMITE_ARESTAS ? this.criarArestas(b) : null; g.computeBoundsTree(); g.computeBoundingBox(); this.caixa.union(b.caixa);
      const malha = new T.Mesh(g, new T.MeshLambertMaterial({ vertexColors: true, flatShading: !nor, side: T.DoubleSide, clippingPlanes: this.planosDe(b.camada), polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, ...(b.vidro ? { transparent: true, opacity: 0.35, depthWrite: false } : {}) }));
      malha.renderOrder = b.vidro ? 2 : 0; const gr = { ...b, chave, p: 0, n: 0, c: 0, i: 0, ref: Uint32Array.from(b.ref), malha, arestas }; malha.userData.g = gr;
      this.cena.add(malha); if (arestas) this.cena.add(arestas); this.grupos.set(chave + '|' + ch, gr); if (this.reta) this.vestir(gr, true);
    }
    this.refsDe.set(chave, refs); return refs.map((r) => this.elementos[r]);
  }
  // Arestas por elemento: deixam o modelo legível no sol e servem de linha na planta.
  criarArestas(b) {
    const saida = [], donos = []; let i = 0;
    while (i < b.i.length) {
      const ref = b.ref[b.i[i]]; let f = i; while (f < b.i.length && b.ref[b.i[f]] === ref) f += 3;
      const base = Math.min(...b.i.slice(i, i + 3)); let mn = base, mx = base; for (let q = i; q < f; q++) { mn = Math.min(mn, b.i[q]); mx = Math.max(mx, b.i[q]); }
      if (INSTALACOES.includes(b.camada) && /Segment|Fitting/i.test(this.elementos[ref].tipo)) { i = f; continue; } // contorno esconderia a cor de tubo fino
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(b.p.slice(mn * 3, mx * 3 + 3), 3)); g.setIndex(b.i.slice(i, f).map((v) => v - mn));
      const a = new T.EdgesGeometry(g, 32).attributes.position.array; for (const v of a) saida.push(v); for (let q = 0; q < a.length / 3; q++) donos.push(ref); i = f;
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(saida, 3));
    const l = new T.LineSegments(g, new T.LineBasicMaterial({ color: 0x2a1240, transparent: true, opacity: this.traco, clippingPlanes: this.planosDe(b.camada) })); l.userData.donos = Uint32Array.from(donos); l.renderOrder = 1; return l;
  }
  // O que aparece: 1 visível, 2 transparente, 0 fora. Vale por elemento; os grupos inteiros usam o caminho rápido.
  situacao(e) {
    if (this.ocultos.has(e.ch)) return 0; if (this.so) return this.so(e) ? 1 : !this.soSozinho && (this.ativas.has(e.camada) || this.transp.has(e.camada)) ? 2 : 0;
    if (this.fora.has(e.camada + '|' + e.grupo)) return 0; return this.transp.has(e.camada) ? 2 : this.ativas.has(e.camada) ? 1 : 0;
  }
  get traco() { return this.sol ? 0.95 : 0.38; }
  porSol(s) { this.sol = s; for (const g of this.grupos.values()) if (g.arestas && !this.reta) g.arestas.material.opacity = this.traco; this.pedir(); } // contorno forte para ler debaixo do sol
  mudarRegras(r) { Object.assign(this, r); this.regra++; this.atualizar(); }
  aplicarRegra(g) {
    g.regra = this.regra; g.refs ??= [...new Set(g.ref)]; const st = new Map(g.refs.map((r) => [r, this.situacao(this.elementos[r])])), v = new Set(st.values()), at = g.malha.geometry.index, l = g.arestas?.geometry; g.tem1 = v.has(1); const tem2 = v.has(2);
    if (v.size === 1) { if (g.ix0) { at.array.set(g.ix0); at.needsUpdate = true; g.ix0 = null; } l?.setIndex(null); } else {
      g.ix0 ??= at.array.slice(); const o = g.ix0, d = at.array; for (let i = 0; i < o.length; i += 3) { const a = o[i], ok = st.get(g.ref[a]) === 1; d[i] = a; d[i + 1] = ok ? o[i + 1] : a; d[i + 2] = ok ? o[i + 2] : a; } at.needsUpdate = true;
      if (l) { const q = g.arestas.userData.donos, ix = []; for (let i = 0; i < q.length; i++) if (st.get(q[i]) === 1) ix.push(i); l.setIndex(ix.length ? ix : [0, 0]); }
    }
    if (g.fant) { this.cena.remove(g.fant); g.fant.geometry.dispose(); g.fant.material.dispose(); g.fant = null; }
    if (tem2) {
      const o = g.ix0 ?? at.array, ix = g.ix0 ? o.filter((_, i) => st.get(g.ref[o[i - (i % 3)]]) === 2) : o.slice(), geo = new T.BufferGeometry(); for (const k of ['position', 'normal']) if (g.malha.geometry.attributes[k]) geo.setAttribute(k, g.malha.geometry.attributes[k]); geo.setIndex(new T.BufferAttribute(ix, 1)); geo.boundingSphere = g.malha.geometry.boundingSphere ?? (g.malha.geometry.computeBoundingSphere(), g.malha.geometry.boundingSphere);
      g.fant = new T.Mesh(geo, new T.MeshLambertMaterial({ color: 0xa79ab8, transparent: true, opacity: 0.13, depthWrite: false, side: T.DoubleSide, flatShading: !geo.attributes.normal, clippingPlanes: this.planosDe(g.camada) })); g.fant.renderOrder = 1; this.cena.add(g.fant);
    }
    this.pintar(g);
  }
  // "Colorir por": troca a cor de cada elemento sem mexer na original.
  pintar(g) {
    const f = this.cor; if (!f && !g.cor0) return; const at = g.malha.geometry.attributes.color, d = at.array; g.cor0 ??= d.slice(); if (!f) { d.set(g.cor0); g.cor0 = null; at.needsUpdate = true; return; }
    const c = new Map(g.refs.map((r) => { const h = f(this.elementos[r]); return [r, h ? [1, 3, 5].map((i) => LIN[parseInt(h.slice(i, i + 2), 16)]) : [0.62, 0.59, 0.66]]; })); for (let v = 0; v < g.ref.length; v++) { const q = c.get(g.ref[v]); d[v * 3] = q[0]; d[v * 3 + 1] = q[1]; d[v * 3 + 2] = q[2]; } at.needsUpdate = true;
  }
  atualizar() {
    for (const g of this.grupos.values()) { const p = this.modo !== 'pavimento' || g.pav === this.pav || this.naFaixa(g.pav); if (p && g.regra !== this.regra) this.aplicarRegra(g); g.malha.visible = p && g.tem1; if (g.arestas) g.arestas.visible = g.malha.visible; if (g.fant) g.fant.visible = p; }
    if (this.piso) this.piso.visible = this.pisoLigado !== false && this.modo !== 'predio' && !(this.corte.fx?.[1] < (this.pavs[this.pav]?.z ?? 0));
    this.pedir();
  }
  // Com a faixa de vista ligada, entra tudo o que estiver entre as duas alturas, mesmo que o modelo tenha posto no andar vizinho (viga e esgoto do teto, por exemplo).
  naFaixa(i) { const f = this.corte.fx; if (!f || this.reta || !this.pavs[i]) return false; const z = this.pavs[i].z, s = this.pavs[i + 1]?.z ?? z + 4; return z - 0.6 < f[1] && s > f[0] + 0.02; }
  // Face de baixo da laje de cima: até onde dá para ver o andar por dentro sem a laje tapar.
  forro(i) { const s = this.pavs[i + 1]?.z; if (s == null) return Math.max(this.pavs[i].z + 2.8, Math.min(this.caixa.max.y, this.pavs[i].z + 6)); const l = this.elementos.filter((e) => e.pav === i + 1 && /^IfcSlab/i.test(e.tipo) && Math.abs(e.max[1] - s) < 0.25 && e.max[1] - e.min[1] < 0.4 && (e.max[0] - e.min[0]) * (e.max[2] - e.min[2]) > 2).map((e) => e.min[1]); return Math.max(this.pavs[i].z + 0.8, (l.length ? Math.min(...l) : s - 0.2) - 0.01); } // a laje mais grossa manda
  // Tamanho do que está à vista: é por onde a caixa de corte começa.
  extensao() { const b = new T.Box3(); for (const g of this.grupos.values()) if (g.malha.visible && (this.modo === 'predio' || g.pav === this.pav)) b.union(g.caixa); return b.isEmpty() ? this.caixa.clone() : b; }
  // A prancha do pavimento estendida no piso do 3D: mostra onde se está mesmo sem arquitetura e estrutura carregadas.
  tirarPiso() { if (!this.piso) return; this.cena.remove(this.piso); this.piso.material.map.dispose(); this.piso.material.dispose(); this.piso.geometry.dispose(); this.piso = null; this.pedir(); }
  porPiso({ tela, cantos, uv }, y) {
    this.tirarPiso(); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(cantos.flatMap(([x, z]) => [x, y + 0.02, z]), 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv.flat(), 2)); g.setIndex([0, 2, 1, 0, 3, 2]); g.computeBoundingBox();
    const t = new T.CanvasTexture(tela); t.colorSpace = T.SRGBColorSpace; t.anisotropy = this.r.capabilities.getMaxAnisotropy();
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
    const alvo = [...this.grupos.values()].filter((g) => ['estrutura', 'alvenaria', 'arquitetura'].includes(g.camada) && Math.abs(g.pav - this.pav) < 2).map((g) => g.malha), N = 24;
    const livre = (a, max) => { this.raio.firstHitOnly = true; this.raio.set(p, new T.Vector3(Math.sin(a), 0, -Math.cos(a))); const d = this.raio.intersectObjects(alvo, false)[0]?.distance ?? max; this.raio.firstHitOnly = false; return Math.min(d, max); };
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
  estado() { const a = (v) => v.toArray().map((n) => +n.toFixed(3)), q = this.reta; if (q) return { m: 'reta', p: this.pav, pos: [q.x, this.pavs[this.pav].z + OLHO, q.z].map((n) => +n.toFixed(3)), alvo: a(this.orb.target), g: +q.giro.toFixed(3), i: 0, r: { tipo: q.tipo, prof: +q.prof.toFixed(2), alto: +q.alto.toFixed(2), u: +q.u.toFixed(2), v: +q.v.toFixed(2), l: +(this.canvas.clientHeight / q.k).toFixed(2) }, corte: { ...this.corte } }; return { m: this.modo, p: this.pav, pos: a(this.voo?.pos ?? this.cam.position), alvo: a(this.orb.target), g: +(this.giro ?? 0).toFixed(3), i: +(this.inclina ?? 0).toFixed(3), corte: { ...this.corte } }; }
  aplicarEstado(s) {
    this.quadroCx = null;    if (this.reta) this.sairReta(); this.modo = s.m; this.pav = Math.min(s.p, this.pavs.length - 1); this.definirCorte(s.corte ?? {}); this.atualizar(); const p = new T.Vector3(...s.pos);
    if (s.m === 'reta') { const { l, ...r } = s.r; this.giro = s.g; this.inclina = 0; this.cam.position.copy(p); this.cam.quaternion.copy(this.quat()); return this.entrarReta({ ...r, x: p.x, z: p.z, giro: s.g, k: this.canvas.clientHeight / l }); }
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
    if (this.rolando && this.orb.enabled && !this.voo && !this.orb.update() && this.rolando === 2) this.rolando = 0;
    if (this.sujo && !this.escondida) { this.medirRitmo(t); if (this.reta) this.armarReta(); this.sujo = false; this.r.render(this.cena, this.olho); // câmera e cotas saem do mesmo estado
      this.posicionarMarcas(); this.aoDesenhar?.(); this.aoQuadro?.(); }
  }
  // Aparelho lento: baixa a resolução só durante o movimento e volta à nitidez total quando para.
  medirRitmo(t) {
    const d = t - (this.tRit ?? -1e9); this.tRit = t; if (!this.fraca) return; if (d < 90) { this.ritmo = (this.ritmo ?? 16) * 0.85 + d * 0.15; if (!this.baixa && this.ritmo > 30) { this.baixa = true; this.r.setPixelRatio(this.nitidez * 0.6); } } else this.ritmo = this.ritmo > 30 ? 31 : 16;
    clearTimeout(this.tNit); if (this.baixa) this.tNit = setTimeout(() => { this.baixa = false; this.r.setPixelRatio(this.nitidez); this.pedir(); }, 200);
  }
  olhar(dx, dy) { if (this.aoAlinhar?.(dx)) return; const k = (this.cam.fov / 70) * 0.0045; this.giro -= dx * k; this.inclina = Math.max(-1.45, Math.min(1.45, this.inclina + dy * k)); this.cam.quaternion.copy(this.quat()); this.pedir(); this.aoMover(); }

  gestos() {
    const c = this.canvas, dedos = new Map(); let ini, ult = 0, pinca, tSeg, rastro = []; c.parentElement.addEventListener('pointerdown', (e) => { if (e.target === c) this.interromper(); }, true); c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerdown', (e) => { dedos.set(e.pointerId, [e.clientX, e.clientY]); if (dedos.size === 1) ini = { x: e.clientX, y: e.clientY, t: performance.now(), ok: true, folga: e.pointerType === 'mouse' ? 8 : 13 }; else ini.ok = false; pinca = null; this.embalo = null; rastro = []; clearTimeout(tSeg); if (ini.ok && !this.reta && e.pointerType !== 'mouse') { const { clientX: x, clientY: y } = e; tSeg = segurou(() => { if (!ini?.ok || dedos.size !== 1 || !this.aoSegurar) return; ini.ok = false; this.aoSegurar(this.pegarPerto(x, y), x, y); }, (id) => (tSeg = id)); } if (this.modo === 'ambiente' || this.reta) c.setPointerCapture(e.pointerId); });
    c.addEventListener('pointermove', (e) => {
      const d = dedos.get(e.pointerId); if (!d) return; const dx = e.clientX - d[0], dy = e.clientY - d[1]; dedos.set(e.pointerId, [e.clientX, e.clientY]);
      if (ini && Math.hypot(e.clientX - ini.x, e.clientY - ini.y) > ini.folga) { if (ini.ok) this.aoMexer?.(); ini.ok = false; clearTimeout(tSeg); }
      if (this.reta) { if (ini?.ok) return; const b = c.getBoundingClientRect(); if (dedos.size === 1) { this.reta.u -= dx / this.reta.k; this.reta.v += dy / this.reta.k; this.armarReta(); } else { const [p, q] = [...dedos.values()], L = Math.hypot(p[0] - q[0], p[1] - q[1]); if (pinca) this.zoomReta(L / pinca, (p[0] + q[0]) / 2 - b.left, (p[1] + q[1]) / 2 - b.top); pinca = L; } return; }
      if (this.modo !== 'ambiente' || this.voo) return;
      if (dedos.size === 1) { if (ini?.ok) return; this.olhar(dx, dy); const t = performance.now(); rastro.push([t, dx, dy]); while (rastro.length && t - rastro[0][0] > 90) rastro.shift(); } else { const [a, b] = [...dedos.values()], L = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinca) this.zoomFov(pinca / L); pinca = L; }
    });
    const fim = (e) => { clearTimeout(tSeg); if (!dedos.delete(e.pointerId)) return; if (!dedos.size) this.aoParar?.(); if (this.modo === 'ambiente' && !this.voo && !dedos.size && ini && !ini.ok && rastro.length > 1 && performance.now() - rastro.at(-1)[0] < 40) { const q = Math.max(16, performance.now() - rastro[0][0]); this.embalo = [1, 2].map((i) => rastro.reduce((s, r) => s + r[i], 0) / q); this.pedir(); } if (e.type === 'pointercancel' || !ini?.ok || performance.now() - ini.t > 500) return; const t = performance.now(), h = e.pointerType === 'mouse' || this.exato ? this.pegar(e.clientX, e.clientY) : this.pegarPerto(e.clientX, e.clientY); if (t - ult < 340) { ult = 0; clearTimeout(this.tTq); this.aoDuplo(h, e.clientX, e.clientY); } else if (this.toqueUnico || this.reta) { ult = 0; this.aoTocar(h, e.clientX, e.clientY); } else { ult = t; clearTimeout(this.tTq); this.tTq = setTimeout(() => this.aoTocar(h, e.clientX, e.clientY), 280); } };
    c.addEventListener('pointerup', fim); c.addEventListener('pointercancel', fim);
    c.addEventListener('wheel', (e) => { if (this.reta) { e.preventDefault(); const b = c.getBoundingClientRect(); return this.zoomReta(Math.exp(-e.deltaY * 0.0015), e.clientX - b.left, e.clientY - b.top); } if (this.modo === 'ambiente') { e.preventDefault(); this.zoomFov(1 + e.deltaY * 0.001); } }, { passive: false });
  }
  zoomFov(k) { this.cam.fov = Math.max(25, Math.min(95, this.cam.fov * k)); this.cam.updateProjectionMatrix(); this.pedir(); this.aoMover(); }

  visiveis() { return [...this.grupos.values()].filter((g) => g.malha.visible).map((g) => g.malha); }
  naoCortado(h) { return this.planosDe(h.object.userData.g.camada).every((p) => p.distanceToPoint(h.point) >= -1e-4); }
  pegar(px, py) {
    const b = this.canvas.getBoundingClientRect(); this.raio.setFromCamera(new T.Vector2(((px - b.left) / b.width) * 2 - 1, 1 - ((py - b.top) / b.height) * 2), this.olho);
    const hit = this.raio.intersectObjects(this.visiveis(), false).find((h) => h.distance > 0.05 && this.naoCortado(h)); if (!hit) return null;
    const g = hit.object.userData.g, ix = hit.object.geometry.index, pa = hit.object.geometry.attributes.position, ref = g.ref[ix.getX(hit.faceIndex * 3)]; let ponto = hit.point.clone(), perto = 14;
    for (let a = 0; a < 3; a++) { const v = new T.Vector3().fromBufferAttribute(pa, ix.getX(hit.faceIndex * 3 + a)), [sx, sy] = this.tela(v); const d = Math.hypot(sx - (px - b.left), sy - (py - b.top)); if (d < perto) { perto = d; ponto = v; } }
    const face = hit.face.normal.clone(); if (face.dot(this.raio.ray.direction) > 0) face.negate(); return { ref, el: this.elementos[ref], ponto: hit.point.clone(), canto: ponto, face };
  }
  // Dedo e luva são largos, tubo é fino: se o toque caiu na parede, na laje ou no vazio, procura uma instalação encostada nele.
  pegarPerto(px, py) {
    const h = this.pegar(px, py); if (h && (INSTALACOES.includes(h.el.camada) || h.el.camada === 'furos')) return h; const o = this.olho.position, d = h ? h.ponto.distanceTo(o) + 0.35 : 1e9;
    for (const r of [8, 17]) { let m = null; for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, q = this.pegar(px + Math.cos(a) * r, py + Math.sin(a) * r); if (!q || !INSTALACOES.includes(q.el.camada)) continue; const s = q.ponto.distanceTo(o); if (s < d && (!m || s < m.s)) m = { s, q }; } if (m) return m.q; } return h;
  }
  tela(v) { const p = v.clone().project(this.olho); return [((p.x + 1) / 2) * this.canvas.clientWidth, ((1 - p.y) / 2) * this.canvas.clientHeight, p.z < 1 && p.z > -1]; }

  // ---- seleção, ocultar, corte, medição ----
  // Os triângulos de um elemento, tirados dos grupos em que ele foi parar.
  recortar(ref) {
    const el = this.elementos[ref], p = []; for (const g of this.grupos.values()) { if (g.camada !== el.camada || g.pav !== el.pav) continue; const ix = g.ix0 ?? g.malha.geometry.index.array, pa = g.malha.geometry.attributes.position.array; for (let i = 0; i < ix.length; i += 3) if (g.ref[ix[i]] === ref) for (let a = 0; a < 3; a++) p.push(pa[ix[i + a] * 3], pa[ix[i + a] * 3 + 1], pa[ix[i + a] * 3 + 2]); }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(p, 3)); return geo;
  }
  // Andar de onde se vê a laje de baixo: o mais próximo com altura para uma pessoa ficar em pé.
  andarAbaixo(n) { for (let i = n - 1; i >= 0; i--) if (this.pavs[n].z - this.pavs[i].z >= 2) return i; return -1; }
  realcar(refs) {
    if (this.varias) { this.cena.remove(this.varias); this.varias.geometry.dispose(); this.varias.material.dispose(); this.varias = null; } this.pedir(); if (!refs?.length) return; const p = []; for (const r of refs) { const g = this.recortar(r); for (const v of g.attributes.position.array) p.push(v); g.dispose(); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); this.varias = new T.Mesh(g, new T.MeshBasicMaterial({ color: 0xa34bff, transparent: true, opacity: 0.6, side: T.DoubleSide, depthWrite: false, clippingPlanes: this.planos })); this.varias.renderOrder = 3; this.cena.add(this.varias);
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
    this.planosPiso.length = 0; this.planosPiso.push(...this.planos.filter((q) => q.faixa !== true)); if (antes !== (this.chCorte = chave())) for (const g of this.grupos.values()) for (const o of [g.malha, g.arestas, g.fant]) if (o) { o.material.clippingPlanes = this.planosDe(g.camada); o.material.needsUpdate = true; } this.pedir(); // arrastar só muda a posição dos planos: não recompila nada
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
  entrarReta(r) { const novo = !this.reta; this.voo = null; this.reta = r; this.modo = 'reta'; this.orb.enabled = false; this.definirCorte(this.corte); if (novo) for (const g of this.grupos.values()) this.vestir(g, true); this.armarReta(); this.atualizar(); this.aoMover(); }
  sairReta() { this.reta = null; this.modo = 'ambiente'; for (const g of this.grupos.values()) this.vestir(g, false); this.definirCorte(this.corte); this.aoDesenhar?.(); }
  // Raio-x: parede e concreto viram contorno, e o que passa dentro deles aparece.
  vestir(g, sim) { if (!['estrutura', 'alvenaria', 'arquitetura'].includes(g.camada)) return; const m = g.malha.material; m.transparent = sim || g.vidro; m.opacity = sim ? 0.24 : g.vidro ? 0.35 : 1; m.depthWrite = !sim && !g.vidro; m.needsUpdate = true; g.malha.renderOrder = sim || g.vidro ? 2 : 0; if (g.arestas) g.arestas.material.opacity = sim ? 0.85 : this.traco; }
  armarReta(w = this.canvas.clientWidth, h = this.canvas.clientHeight, k = this.reta.k) { const r = this.reta, { o, dir, u, v } = this.eixosReta(), c = this.orto; c.position.copy(o).addScaledVector(u, r.u).addScaledVector(v, r.v).addScaledVector(dir, -150); c.up.copy(v); c.lookAt(c.position.clone().add(dir)); c.left = -w / 2 / k; c.right = w / 2 / k; c.top = h / 2 / k; c.bottom = -h / 2 / k; c.updateProjectionMatrix(); c.updateMatrixWorld(); this.pedir(); }
  zoomReta(f, px, py) { const r = this.reta, w = this.canvas.clientWidth, h = this.canvas.clientHeight, u = r.u + (px - w / 2) / r.k, v = r.v - (py - h / 2) / r.k; r.k = Math.max(12, Math.min(900, r.k * f)); r.u = u - (px - w / 2) / r.k; r.v = v + (py - h / 2) / r.k; this.armarReta(); }
  // Peças retiradas do projeto: caixas tracejadas no lugar em que estavam.
  porCaixas(l, cor = '#D5322D') {
    for (const o of this.cxs ?? []) { this.cena.remove(o); o.geometry.dispose(); o.material.dispose(); } this.cxs = []; this.pedir(); if (!l?.length) return; const p = [], a = []; const V = [[0, 1, 2], [3, 1, 2], [3, 4, 2], [0, 4, 2], [0, 1, 5], [3, 1, 5], [3, 4, 5], [0, 4, 5]], F = [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1, 3, 2, 6, 3, 6, 7, 0, 3, 7, 0, 7, 4, 1, 5, 6, 1, 6, 2], E = [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7];
    for (const c of l) { const q = V.map((v) => v.map((i) => c[i])); for (const i of F) p.push(...q[i]); for (const i of E) a.push(...q[i]); } const g = new T.BufferGeometry(), e = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); e.setAttribute('position', new T.Float32BufferAttribute(a, 3)); const m = new T.Mesh(g, new T.MeshBasicMaterial({ color: cor, transparent: true, opacity: 0.22, depthWrite: false, side: T.DoubleSide, clippingPlanes: this.planos })), n = new T.LineSegments(e, new T.LineBasicMaterial({ color: cor, clippingPlanes: this.planos })); m.renderOrder = 3; n.renderOrder = 4; this.cxs = [m, n]; this.cena.add(m, n);
  }
  // Primeira coisa que uma reta encontra entre o que está à vista (e não foi cortado).
  bate(p, dir, max = 60, so = null) { this.raio.set(p, dir); const l = this.visiveis().filter((m) => !so || so.includes(m.userData.g.camada)), h = this.raio.intersectObjects(l, false).find((q) => q.distance > 0.02 && q.distance < max && this.naoCortado(q)); if (!h) return null; const g = h.object.userData.g, n = h.face.normal.clone(); if (n.dot(dir) > 0) n.negate(); return { d: h.distance, ponto: h.point, face: n, el: this.elementos[g.ref[h.object.geometry.index.getX(h.faceIndex * 3)]] }; }
  // Arrastar a pessoa pela planta: a câmera anda junto, sem voo.
  mover(x, z) { this.voo = null; const p = this.cam.position; p.set(x, this.pavs[this.pav].z + OLHO, z); this.cam.quaternion.copy(this.quat()); this.cam.fov = this.angulo(); this.cam.updateProjectionMatrix(); this.pedir(); this.aoMover(); }
  girar(a) { this.giro = a; this.cam.quaternion.copy(this.quat()); this.pedir(); this.aoMover(); }
  // Olha para um ponto certo, parado a uma distância dele (furo na viga, passagem a conferir).
  olharPara(c, pav, eixo) {
    this.pav = pav; this.modo = 'ambiente'; const y = this.pavs[pav].z + OLHO, m = this.caixa.getCenter(new T.Vector3()), lado = eixo === 1 ? Math.atan2(m.x - c[0], c[2] - m.z) : eixo === 0 ? (m.x > c[0] ? Math.PI / 2 : -Math.PI / 2) : m.z > c[2] ? Math.PI : 0, d = eixo === 1 ? 1.3 : 1.9, p = new T.Vector3(c[0] + Math.sin(lado) * d, y, c[2] - Math.cos(lado) * d); this.giro = Math.atan2(c[0] - p.x, p.z - c[2]); this.inclina = Math.max(-1.4, Math.min(1.4, Math.atan2(c[1] - y, d))); this.voar(p, this.quat(), this.angulo(), null); this.atualizar(); this.aoMover();
  }
  limparMedida() { this.med.limpar(); }
  // Distância livre a partir de um ponto, só contra o que está visível e não foi cortado.
  livre(p, dir, max = 200) { this.raio.set(p, dir); const h = this.raio.intersectObjects(this.visiveis(), false).find((q) => q.distance > 0.002 && q.distance < max && this.naoCortado(q)); return h ? h.distance : null; }
  marcar(chave, pos, classe, tag = 'div') { this.desmarcar(chave); const el = document.createElement(tag); el.className = classe; this.sobre.append(el); this.marcas.push({ chave, pos, el }); this.pedir(); return el; }
  desmarcar(ch) { this.marcas = this.marcas.filter((m) => m.chave !== ch || (m.el.remove(), false)); }
  posicionarMarcas() { for (const m of this.marcas) { let [x, y, ok] = this.tela(m.pos); if (m.el.classList.contains('cota')) { const b = m.el.offsetWidth / 2 + 6; x = Math.max(b, Math.min(this.canvas.clientWidth - b, x)); } if (m.preso && ok) { x = Math.max(26, Math.min(this.canvas.clientWidth - 26, x)); const [a, b] = this.folga(); y = Math.max(a + 16, Math.min(this.canvas.clientHeight - b - 30, y)); } m.el.style.visibility = ok && (m.pav == null || this.modo === 'predio' || m.pav === this.pav) ? '' : 'hidden'; m.el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`; } }
}
