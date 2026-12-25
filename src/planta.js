// Planta do pavimento, desenhada a partir do próprio modelo: corte horizontal a 1,31 m do piso.
import { INSTALACOES, CAMADAS } from './camadas.js';
import { metros } from './medir.js';
const ALT = 1.3107, COR = Object.fromEntries(CAMADAS.map((c) => [c.id, c.cor])), CORTADO = { estrutura: '#2A1240', alvenaria: '#A9603C', arquitetura: '#8E6BB0' }, ORDEM = ['arquitetura', 'alvenaria', 'estrutura', 'furos', ...INSTALACOES];

// Liga os segmentos do corte em contornos fechados.
function contornos(seg) {
  const ch = (x, z) => Math.round(x * 500) + ',' + Math.round(z * 500), viz = new Map(), usados = new Set(), r = [];
  seg.forEach((s, i) => { for (const k of [ch(s[0], s[1]), ch(s[2], s[3])]) (viz.get(k) ?? viz.set(k, []).get(k)).push(i); });
  for (let i = 0; i < seg.length; i++) { if (usados.has(i)) continue; usados.add(i); const c = [[seg[i][0], seg[i][1]], [seg[i][2], seg[i][3]]];
    for (;;) { const f = c.at(-1), k = ch(...f), j = viz.get(k)?.find((q) => !usados.has(q)); if (j === undefined) break; usados.add(j); const s = seg[j]; c.push(ch(s[0], s[1]) === k ? [s[2], s[3]] : [s[0], s[1]]); } r.push(c); }
  return r;
}
function cortar(pos, idx, i0, ni, h) {
  const seg = []; for (let t = i0; t < i0 + ni; t += 3) { const p = []; for (let a = 0; a < 3; a++) { const A = idx[t + a] * 3, B = idx[t + ((a + 1) % 3)] * 3, ya = pos[A + 1] - h, yb = pos[B + 1] - h; if (ya > 0 !== yb > 0) { const k = ya / (ya - yb); p.push(pos[A] + (pos[B] - pos[A]) * k, pos[A + 2] + (pos[B + 2] - pos[A + 2]) * k); } } if (p.length === 4 && Math.hypot(p[0] - p[2], p[1] - p[3]) > 1e-5) seg.push(p); } return seg;
}
const caminho = (cs) => { const p = new Path2D(); for (const c of cs) { c.forEach(([x, z], i) => (i ? p.lineTo(x, z) : p.moveTo(x, z))); p.closePath(); } return p; };

// Dedo parado por meio segundo. Se o aparelho engasgou nesse tempo, os movimentos ainda estão na fila: espera mais um pouco antes de decidir.
export function segurou(f, rearmar) { const t = performance.now(); return setTimeout(() => (performance.now() - t > 560 ? rearmar(setTimeout(f, 160)) : f()), 480); }
export class Planta {
  constructor(canvas) {
    this.c = canvas; this.g = canvas.getContext('2d'); this.v = { x: 0, z: 0, k: 20 }; this.cache = new Map(); this.espacos = []; this.arquivos = []; this.ativas = new Set(); this.pinos = []; this.pav = 0; this.aoTocar = () => {}; this.folha = null; this.folha2 = null; this.capturar = null; this.k0 = 20; this.modelo = false; this.destaque = this.sobre = null; this.todas = this.lente = false; this.regra = () => 1; this.versao = () => 0; this.cor = null; this.med = null; this.sel = null; this.marcadas = null; this.extras = null; this.antesDeTocar = null; this.mira = null; this.aoArrastar = this.aoGirar = null; this.linhaReta = null; this.vizinhos = () => []; this.quadro = null; this.riscar = null; this.aoQuadro = null;
    this.gestos(); new ResizeObserver(() => { const w = canvas.parentElement.clientWidth, h = canvas.parentElement.clientHeight; if (!w || !h) return; const muda = !this.w || Math.abs(w / this.w - 1) > 0.15 || Math.abs(h / this.h - 1) > 0.15, mini = w < 200, era = this.w < 200; if (this.w && mini && !era) this.grande = { v: { ...this.v }, pav: this.pav, presa: this.presa, q0: this.quadro0, k0: this.k0, mexida: this.deslocada }; const mexida = !mini && !era && this.w && this.deslocada; this.w = w; this.h = h; const d = Math.min(devicePixelRatio, w < 700 ? 3 : 2); canvas.width = w * d; canvas.height = h * d; const g = !mini && era ? this.grande : null; if (g) this.grande = null; // voltou do quadrinho: a planta reaparece com o mesmo zoom de antes
      if (g?.mexida && g.pav === this.pav) { this.v = g.v; this.presa = g.presa; this.quadro0 = g.q0; this.k0 = g.k0; this.detalhar(); } else if (this.presa) this.focar(...this.presa); else if (muda) { const v = { ...this.v }; this.enquadrar(); if (mexida) this.v = this.novo?.pav === this.pav ? { k: v.k, x: this.novo.x, z: this.novo.z } : v; } this.desenhar(); }).observe(canvas.parentElement);
  }
  limpar() { this.cache.clear(); this.junto = this.sel = this.med = this.folha2 = null; this.espacos = []; this.arquivos = []; }
  retirar(chave) { this.arquivos = this.arquivos.filter((a) => a.chave !== chave); this.espacos = this.espacos.filter((e) => e.chave !== chave); this.cache.clear(); this.junto = null; }
  adicionar(dados, mapa, elementosCena, chave) {
    this.arquivos.push({ ...dados.corpo, chave, els: dados.corpo.elementos.map((e, i) => ({ ...e, camada: elementosCena[i].camada, pav: elementosCena[i].pav, el: elementosCena[i] })) }); this.cache.clear(); this.junto = null;
    const { elementos, pos, idx } = dados.espacos;
    for (const e of elementos) { const cs = contornos(cortar(pos, idx, e.i0, e.ni, (e.min[1] + e.max[1]) / 2 + 0.0007)); if (!cs.length) continue; let a2 = 0; const c = cs.sort((a, b) => b.length - a.length)[0]; c.forEach(([x, z], i) => { const [u, w] = c[(i + 1) % c.length]; a2 += x * w - u * z; });
      this.espacos.push({ chave, nome: e.longo || e.nome, pav: mapa[e.pav] ?? 0, area: Math.abs(a2) / 2, c, path: caminho(cs), min: e.min, max: e.max, x: (e.min[0] + e.max[0]) / 2, z: (e.min[2] + e.max[2]) / 2 }); }
  }
  // Desenho de cada peça do pavimento, feito uma vez. Ligar e desligar disciplinas só junta os traços de novo.
  dados(pav = this.pav) {
    if (this.cache.has(pav)) return this.cache.get(pav); const base = this.pavs[pav].z, h = base + ALT, r = { l: [], piso: new Path2D(), cantos: [], cx: [1e9, 1e9, -1e9, -1e9] };
    const ad = (e, tipo, p) => r.l.push({ el: e.el, camada: e.camada, tipo, p }), lim = (e) => { r.cx = [Math.min(r.cx[0], e.min[0]), Math.min(r.cx[1], e.min[2]), Math.max(r.cx[2], e.max[0]), Math.max(r.cx[3], e.max[2])]; };
    const semBase = !this.arquivos.some((a) => a.els.some((e) => e.pav === pav && !INSTALACOES.includes(e.camada) && e.camada !== 'furos'));
    for (const a of this.arquivos) for (const e of a.els) {
      if (INSTALACOES.includes(e.camada) || e.camada === 'furos') { if (e.pav === pav) { ad(e, 'proj', this.projetar(a, e)); if (semBase) lim(e); } continue; }
      if (/^Ifc(Slab|Covering|Roof)/i.test(e.tipo)) { if (e.pav === pav) { r.piso.addPath(this.projetar(a, e, true)); lim(e); } continue; }
      if (e.min[1] < h && e.max[1] > h && !/^IfcStair/i.test(e.tipo)) { const cs = contornos(cortar(a.pos, a.idx, e.i0, e.ni, h)); if (cs.length) { ad(e, 'corte', caminho(cs)); for (const c of cs) r.cantos.push(...c); lim(e); } }
      else if (e.pav === pav && e.min[1] < h && e.min[1] > base - 0.6) { const p = new Path2D(); this.pecas(a, e).forEach((b) => p.rect(b[0], b[1], b[2] - b[0], b[3] - b[1])); ad(e, 'baixo', p); }
      else if (e.pav === pav && /^IfcBeam/i.test(e.tipo)) ad(e, 'acima', this.projetar(a, e));
    }
    this.cache.set(pav, r); return r;
  }
  projetar(a, e, soCima) { const p = new Path2D(), { pos, idx } = a; for (let t = e.i0; t < e.i0 + e.ni; t += 3) { const [A, B, C] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3], n = (pos[B + 2] - pos[A + 2]) * (pos[C] - pos[A]) - (pos[B] - pos[A]) * (pos[C + 2] - pos[A + 2]); if (Math.abs(n) < 1e-7 || (soCima && n < 0)) continue; p.moveTo(pos[A], pos[A + 2]); if (n > 0) { p.lineTo(pos[B], pos[B + 2]); p.lineTo(pos[C], pos[C + 2]); } else { p.lineTo(pos[C], pos[C + 2]); p.lineTo(pos[B], pos[B + 2]); } p.closePath(); } return p; }
  // Junta por disciplina, tipo de traço e cor o que as regras de visualização deixam passar.
  juntar() {
    const v = this.pav + '|' + this.versao(), D = this.dados(); if (this.junto?.v === v && this.junto.D === D) return this.junto; const m = new Map();
    for (const q of [D.l, ...this.vizinhos().map((p) => this.dados(p).l.filter((x) => x.tipo === 'proj'))].flat()) { const st = this.regra(q.el); if (!st) continue; const cor = this.cor?.(q.el) ?? '', k = [q.camada, q.tipo, st, cor].join('|'); let g = m.get(k); if (!g) m.set(k, g = { camada: q.camada, tipo: q.tipo, st, cor, p: new Path2D() }); g.p.addPath(q.p); }
    return (this.junto = { v, D, l: [...m.values()].sort((a, b) => (b.tipo === 'acima') - (a.tipo === 'acima') || ORDEM.indexOf(a.camada) - ORDEM.indexOf(b.camada)) });
  }
  escolher(el) { this.sel = null; if (el) for (const a of this.arquivos) { const e = a.els.find((x) => x.el === el); if (e) { this.sel = { pav: e.pav, p: this.projetar(a, e), x: (e.min[0] + e.max[0]) / 2, z: (e.min[2] + e.max[2]) / 2 }; break; } } this.pedir(); }
  marcar(els) { this.marcadas = els?.length ? els.flatMap((el) => { for (const a of this.arquivos) { const e = a.els.find((x) => x.el === el); if (e) return [this.projetar(a, e)]; } return []; }) : null; this.pedir(); }
  pecas(a, e) { // contorno em planta das peças abaixo do corte (louças, bancadas, degraus): uma caixa por sólido
    const g = new Map(), dono = new Map(), acha = (v) => { while (dono.get(v) !== v) v = dono.get(v); return v; }, chave = (v) => [0, 1, 2].map((q) => Math.round(a.pos[v * 3 + q] * 1000)).join();
    for (let t = e.i0; t < e.i0 + e.ni; t += 3) { const k = [0, 1, 2].map((q) => chave(a.idx[t + q])); k.forEach((v) => dono.has(v) || dono.set(v, v)); dono.set(acha(k[1]), acha(k[0])); dono.set(acha(k[2]), acha(k[0])); }
    for (const v of dono.keys()) { const [x, , z] = v.split(',').map((n) => n / 1000), r = acha(v), b = g.get(r) ?? g.set(r, [1e9, 1e9, -1e9, -1e9]).get(r); b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], z); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], z); } return [...g.values()];
  }
  cantoPerto(x, z) { let m = 16 / this.v.k, r = [x, z]; for (const c of this.dados().cantos) { const d = Math.hypot(c[0] - x, c[1] - z); if (d < m) { m = d; r = c; } } return r; }
  usarFolha(f, manter) { this.folha = f; if (f) f.det = null; else this.folha2 = null; if (!manter) return this.enquadrar(); this.detalhar(); this.pedir(); } // manter: troca o desenho sem tirar a pessoa de onde ela está olhando
  // A planta mostra uma disciplina por vez. Todas juntas só quando a pessoa pede ou quando está comparando revisões.
  aparece(c) { return this.todas || this.lente || !this.destaque || c === this.destaque || !(INSTALACOES.includes(c) || c === 'furos'); }
  sobrepor(f, cores = true) { this.folha2 = f; this.cores = cores; if (f) f.det = null; this.detalhar(); this.pedir(); }
  limites() { if (!this.folha) return this.dados().cx; if (this.area && !this.capturar && !this.conferir) return this.foco ?? this.area; const c = this.folha.cantos(), xs = c.map((p) => p[0]), zs = c.map((p) => p[1]); return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]; }
  detalhar() { clearTimeout(this.tDet); if (this.folha && this.w > 200) this.tDet = setTimeout(async () => { for (const f of [this.folha, this.folha2]) if (f) try { await f.detalhar([[0, 0], [this.w, 0], [this.w, this.h], [0, this.h]].map((p) => this.mundo(...p)), this.v.k * Math.min(devicePixelRatio, this.w < 700 ? 3 : 2)); if (f === this.folha || f === this.folha2) this.pedir(); } catch { /* o usuário mexeu de novo antes de terminar */ } }, 260); }
  // Aproxima de um ponto e continua nele quando o quadro muda de tamanho (painel que abre, aparelho que gira).
  focar(x, z, r = 2.2) { this.presa = [x, z, r]; if (!this.w || this.w < 200) return; this.v = { k: Math.min(this.w, this.h) / (2 * r), x, z }; this.detalhar(); this.pedir(); }
  enquadrar(suave) { this.presa = this.embalo = null; if (!this.pavs?.length || !this.w) return; const [a, b, c, d] = this.limites(); if (c < a) return; const mini = this.w < 200, m = mini ? 8 : Math.min(34, this.w * 0.06), dobra = mini ? null : this.folga?.(), topo = mini ? 8 : dobra ? dobra[0] : parseFloat(getComputedStyle(this.c.parentElement).getPropertyValue(this.folha ? '--topo-folha' : '--topo')) || 64, pe = mini ? 8 : dobra ? dobra[1] : 64, v = { k: Math.min((this.w - 2 * m) / (c - a), (this.h - topo - pe) / (d - b)), x: (a + c) / 2, z: (b + d) / 2 }; v.z -= (topo - pe) / 2 / v.k; this.k0 = v.k; this.quadro0 = { ...v }; if (suave && !mini) return this.irPara(v); this.voo = null; this.v = v; this.detalhar(); this.pedir(); }
  mundo(px, py) { return [(px - this.w / 2) / this.v.k + this.v.x, (py - this.h / 2) / this.v.k + this.v.z]; }
  espacoEm(x, z, pav = this.pav) { return this.espacos.find((e) => { if (e.pav !== pav || x < e.min[0] || x > e.max[0] || z < e.min[2] || z > e.max[2]) return false; let d = false; for (let i = 0, j = e.c.length - 1; i < e.c.length; j = i++) { const [a, b] = e.c[i], [u, w] = e.c[j]; if (b > z !== w > z && x < ((u - a) * (z - b)) / (w - b) + a) d = !d; } return d; }); }
  pedir() { if (this.ped) return; this.ped = true; requestAnimationFrame(() => { this.ped = false; this.desenhar(); }); }
  folhaEm(g, f) { const [r, i] = f.m; g.save(); g.transform(r, i, -i, r, f.n[0], f.n[1]); g.imageSmoothingQuality = 'high'; for (let n = this.sol ? 3 : this.w < 520 ? 2 : 1; n--; g.globalCompositeOperation = 'multiply') { g.drawImage(f.base, 0, 0, f.W, f.H); if (f.det) g.drawImage(f.det.c, f.det.x, f.det.y, f.det.w, f.det.h); } g.restore(); } // no sol (e um pouco em toda tela pequena) a prancha é passada de novo sobre ela mesma: a linha cinza escurece e o papel continua branco
  // Prancha tingida: o preto vira a cor e o branco continua branco. Multiplicando duas, o que coincide fica escuro.
  tingida(f, cor, n) { const c = ((this.telas ??= [])[n] ??= document.createElement('canvas')), g = c.getContext('2d'); if (c.width !== this.c.width || c.height !== this.c.height) { c.width = this.c.width; c.height = this.c.height; } g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.setTransform(this.g.getTransform()); this.folhaEm(g, f); if (cor) { g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'screen'; g.fillStyle = cor; g.fillRect(0, 0, c.width, c.height); } return c; }
  // Arrastar tem de acompanhar o dedo mesmo em celular simples: se o desenho completo é pesado, move a última imagem pronta e refaz o traço a cada instante e ao parar.
  deslocar(agora) {
    const f = this.foto, { x, z, k } = this.v, W = this.c.width, H = this.c.height; if (!f || !(this.custo > 7) || agora - (this.tMov ?? 0) > 90 || agora - this.tCheio > 170 || f.pav !== this.pav || f.width !== W || f.height !== H) return false;
    const g = this.g, d = W / this.w, s = k / f.v.k; g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.fillStyle = '#FAF7FB'; g.fillRect(0, 0, W, H); g.drawImage(f, (f.v.x - x) * k * d + (W - s * W) / 2, (f.v.z - z) * k * d + (H - s * H) / 2, W * s, H * s);
    this.aoDesenhar?.(); clearTimeout(this.tFim); this.tFim = setTimeout(() => { this.tMov = 0; this.desenhar(); }, 110); return true;
  }
  desenhar() {
    const t0 = performance.now(); if (this.deslocar(t0)) return; this.pintar(); if (this.w < 200) return; const t1 = performance.now(); this.custo = this.custo == null ? t1 - t0 : this.custo * 0.7 + (t1 - t0) * 0.3; this.tCheio = t1;
    if (this.custo > 7) { const f = (this.foto ??= document.createElement('canvas')); if (f.width !== this.c.width || f.height !== this.c.height) { f.width = this.c.width; f.height = this.c.height; } f.getContext('2d').drawImage(this.c, 0, 0); f.v = { ...this.v }; f.pav = this.pav; }
  }
  pintar() {
    if (!this.pavs?.length || !this.w) return; if (this.w < 200 && this.voce) { const r = Math.min(this.w, this.h) / 15; this.v = { k: r, x: this.voce.x, z: this.voce.z }; } this.aoDesenhar?.(); const g = this.g, d = this.c.width / this.w, { x, z, k } = this.v, // no quadrinho, o mapa acompanha a pessoa
      D = this.dados(), F = this.folha, F2 = F && !this.conferir ? this.folha2 : null; g.setTransform(d, 0, 0, d, 0, 0); g.fillStyle = '#FAF7FB'; g.fillRect(0, 0, this.w, this.h);
    g.setTransform(d * k, 0, 0, d * k, d * (this.w / 2 - x * k), d * (this.h / 2 - z * k)); g.lineJoin = 'round';
    if (F2) { const a = this.tingida(F, this.cores ? '#1D5FD6' : '', 0), b = this.tingida(F2, this.cores ? '#E0261F' : '', 1), t = g.getTransform(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(a, 0, 0); g.globalCompositeOperation = 'multiply'; g.drawImage(b, 0, 0); g.globalCompositeOperation = 'source-over'; g.setTransform(t); } else if (F) this.folhaEm(g, F); else { g.fillStyle = '#EFE8F4'; g.fill(D.piso); }
    const aqui = this.voce && this.espacoEm(this.voce.x, this.voce.z); if (aqui) { g.fillStyle = F ? '#7B3FB033' : '#D9C2EE'; g.fill(aqui.path); }
    if (!this.capturar && !F2 && !this.conferir) this.pintarModelo(g, k, !!F);
    for (const p of this.marcadas ?? []) { g.fillStyle = '#A34BFFcc'; g.strokeStyle = '#7B3FB0'; g.lineWidth = 3 / k; g.fill(p); g.stroke(p); }
    if (this.sel?.pav === this.pav) { g.fillStyle = '#A34BFFcc'; g.strokeStyle = '#7B3FB0'; g.lineWidth = 3 / k; g.fill(this.sel.p); g.stroke(this.sel.p); }
    if (this.caixaCorte) { const [a, b] = this.caixaCorte, q = this.quadro; if (q) { const [e, t] = this.mundo(0, 0), [u, v] = this.mundo(this.w, this.h); g.fillStyle = '#1D053326'; g.beginPath(); g.rect(e, t, u - e, v - t); g.rect(q[0], q[1], q[2] - q[0], q[3] - q[1]); g.fill('evenodd'); } g.setLineDash(q ? [] : [6 / k, 5 / k]); g.lineWidth = (q ? 2.5 : 2) / k; g.strokeStyle = '#D5322D'; g.strokeRect(a[0], a[2], b[0] - a[0], b[2] - a[2]); g.setLineDash([]); if (q) { const xs = [q[0], (q[0] + q[2]) / 2, q[2]], zs = [q[1], (q[1] + q[3]) / 2, q[3]]; g.fillStyle = '#fff'; for (const i of [0, 1, 2]) for (const j of [0, 1, 2]) if (i !== 1 || j !== 1) { g.beginPath(); g.arc(xs[i], zs[j], (i === 1 || j === 1 ? 6 : 9) / k, 0, 7); g.fill(); g.stroke(); } } }
    if ((F && this.conferir) || (this.capturar && !F)) { g.strokeStyle = '#7B3FB0'; g.lineWidth = 2 / k; for (const q of D.l) if (q.tipo === 'corte' && (q.camada === 'alvenaria' || q.camada === 'estrutura')) { if (!F) { g.fillStyle = CORTADO[q.camada]; g.fill(q.p, 'evenodd'); } g.stroke(q.p); } }
    g.setTransform(d, 0, 0, d, 0, 0); const T = (px, pz) => [(px - x) * k + this.w / 2, (pz - z) * k + this.h / 2]; g.textAlign = 'center'; g.lineJoin = 'round';
    if (this.w > 200 && !this.folha) for (const e of this.espacos) { if (e.pav !== this.pav) continue; const larg = (e.max[0] - e.min[0]) * k - 8, alt = (e.max[2] - e.min[2]) * k, nome = e.nome.split(' · ')[0]; g.font = '500 13px Klarheit,sans-serif'; if (g.measureText(nome).width > larg || alt < 20) { g.font = '500 11px Klarheit,sans-serif'; if (g.measureText(nome).width > larg || alt < 16) continue; } const [a, b] = T(e.x, e.z); g.lineWidth = 4; g.strokeStyle = '#ffffffd9'; g.fillStyle = '#261335'; g.strokeText(nome, a, b); g.fillText(nome, a, b); if (alt > 48) { const s = e.area.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' m²'; g.font = '400 11px Klarheit,sans-serif'; g.fillStyle = '#6C5A7B'; g.strokeText(s, a, b + 15); g.fillText(s, a, b + 15); } }
    for (const [n, p] of (this.alvos ?? []).entries()) { const [a, b] = T(...p); g.strokeStyle = '#D5322D'; g.lineWidth = 2; g.beginPath(); g.moveTo(a - 14, b); g.lineTo(a + 14, b); g.moveTo(a, b - 14); g.lineTo(a, b + 14); g.arc(a, b, 8, 0, 7); g.stroke(); g.font = '700 13px Klarheit,sans-serif'; g.fillStyle = '#D5322D'; g.fillText(n + 1, a + 17, b - 9); }
    for (const p of this.pinos) { if (p.pav !== this.pav) continue; const [a, b] = T(p.x, p.z); g.beginPath(); g.arc(a, b, 14, 0, 7); g.fillStyle = p.cor ?? '#7B3FB0'; g.fill(); g.lineWidth = 2; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = '#fff'; g.font = '700 14px Klarheit,sans-serif'; g.fillText(p.n, a, b + 5); }
    if (this.novo?.pav === this.pav) { const [a, b] = T(this.novo.x, this.novo.z); g.beginPath(); g.arc(a, b, 24, 0, 7); g.fillStyle = '#C02A2533'; g.fill(); g.beginPath(); g.arc(a, b, 14, 0, 7); g.fillStyle = '#C02A25'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = '#fff'; g.font = '700 16px Klarheit,sans-serif'; g.fillText('!', a, b + 6); }
    if (this.onda) { const q = (performance.now() - this.onda.t) / 420, [a, b] = T(...this.onda.p); if (q < 1) { g.beginPath(); g.arc(a, b, 8 + 26 * q, 0, 7); g.lineWidth = 3; g.strokeStyle = `rgba(123,63,176,${1 - q})`; g.stroke(); this.pedir(); } else this.onda = null; }
    this.extras?.(g, T, k, this.pav); this.pintarMedida(g, T);
    if (this.voce && this.mira && this.w > 200) { const [a, b] = T(this.voce.x, this.voce.z), [u, v] = T(this.mira.x, this.mira.z); g.setLineDash([5, 5]); g.lineWidth = 1.5; g.strokeStyle = '#7B3FB0aa'; g.beginPath(); g.moveTo(a, b); g.lineTo(u, v); g.stroke(); g.setLineDash([]); g.beginPath(); g.arc(u, v, 5, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#7B3FB0'; g.stroke(); if (Math.hypot(u - a, v - b) > 74) { g.font = '700 12px Klarheit,sans-serif'; g.lineWidth = 4; g.strokeStyle = '#ffffffe6'; g.fillStyle = '#3C1B56'; const t = metros(this.mira.d); g.strokeText(t, u, v - 11); g.fillText(t, u, v - 11); } }
    if (this.linhaReta) { const { a, b, c, d: e } = this.linhaReta, q = [a, b, c, e].map((p) => T(...p)); g.fillStyle = '#7B3FB022'; g.strokeStyle = '#7B3FB0'; g.lineWidth = 1.5; g.beginPath(); q.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.closePath(); g.fill(); g.stroke(); g.lineWidth = 4; g.beginPath(); g.moveTo(...q[2]); g.lineTo(...q[3]); g.stroke(); }
    if (this.voce) { const [a, b] = T(this.voce.x, this.voce.z), R = this.w < 200 ? 26 : 54, m = this.voce.abre / 2, q = this.voce.giro - Math.PI / 2; const gr = g.createRadialGradient(a, b, 4, a, b, R); gr.addColorStop(0, '#7B3FB0cc'); gr.addColorStop(1, '#7B3FB000'); g.fillStyle = gr; g.beginPath(); g.moveTo(a, b); g.arc(a, b, R, q - m, q + m); g.closePath(); g.fill(); g.beginPath(); g.arc(a, b, this.w < 200 ? 8 : 11, 0, 7); g.fillStyle = '#7B3FB0'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke();
      if (this.w > 200) { const [u, v] = [a + Math.cos(q) * R, b + Math.sin(q) * R]; g.beginPath(); g.arc(u, v, 9, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 2.5; g.strokeStyle = '#7B3FB0'; g.stroke(); g.beginPath(); g.arc(u, v, 4, q + 0.6, q + 5.2); g.lineWidth = 1.8; g.stroke(); } }
  }
  pintarModelo(g, k, sobre) {
    const tudo = !sobre || this.modelo || this.lente || !!this.cor; if (!tudo && !this.sobre) return; // com a prancha aberta, o modelo só entra por cima se ela for a base de outra disciplina ou se a pessoa pedir
    for (const q of this.juntar().l) {
      if (!this.aparece(q.camada) || (!tudo && q.camada !== this.sobre)) continue; const inst = q.tipo === 'proj', leve = q.st === 2 ? 0.3 : 1; g.lineWidth = 1 / k;
      if (q.tipo === 'baixo') { if (sobre) continue; g.globalAlpha = leve; g.fillStyle = q.cor || '#ffffff'; g.fill(q.p); g.strokeStyle = '#A596B3'; g.stroke(q.p); }
      else if (q.tipo === 'acima') { g.globalAlpha = leve; if (sobre) { g.strokeStyle = q.cor || '#7B3FB0'; g.setLineDash([5 / k, 4 / k]); g.stroke(q.p); g.setLineDash([]); } else { g.strokeStyle = '#C3B4D1'; g.lineWidth = 2 / k; g.stroke(q.p); g.fillStyle = q.cor || '#E4DAEE'; g.fill(q.p); } } // viga: contorno fino e miolo claro, sem as linhas internas da malha
      else if (inst) { g.globalAlpha = leve * (sobre ? 0.8 : 1); g.fillStyle = g.strokeStyle = q.cor || COR[q.camada]; g.lineWidth = 1.4 / k; g.fill(q.p); g.stroke(q.p); }
      else { g.globalAlpha = leve * (sobre ? 0.5 : 1); g.fillStyle = q.cor || (sobre && q.camada === 'estrutura' ? '#5B2A8C' : CORTADO[q.camada]); g.fill(q.p, 'evenodd'); }
      g.globalAlpha = 1;
    }
  }
  // Retrato da planta como está na tela, com o ponto marcado.
  retrato(x, z) { // a foto do pedido chega perto do ponto, mesmo com a prancha inteira na tela
    const v0 = { ...this.v }, novo = this.novo, k0 = Math.min(this.w, this.h) / 14; this.novo = null; this.tMov = 0; if (this.v.k < k0) Object.assign(this.v, { x, z, k: k0 }); try { this.desenhar(); const c = document.createElement('canvas'), k = Math.min(1, 1500 / Math.max(this.c.width, this.c.height)), q = (this.c.width / this.w) * k; c.width = Math.round(this.c.width * k); c.height = Math.round(this.c.height * k); c.getContext('2d').drawImage(this.c, 0, 0, c.width, c.height); return { c, p: [((x - this.v.x) * this.v.k + this.w / 2) * q, ((z - this.v.z) * this.v.k + this.h / 2) * q], q }; } finally { Object.assign(this.v, v0); this.novo = novo; this.pedir(); } }
  // Medição no desenho: comprimento em trechos ou área fechada.
  medir(tipo) { this.med = tipo ? { tipo, p: [] } : null; this.pedir(); }
  pontoMedida(x, z) { this.med.p.push(this.cantoPerto(x, z)); this.pedir(); }
  pintarMedida(g, T) {
    const m = this.med; if (!m?.p.length) return; const q = m.p.map((p) => T(...p)), area = m.tipo === 'area' && q.length > 2; g.beginPath(); q.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); if (area) { g.closePath(); g.fillStyle = '#7B3FB033'; g.fill(); } g.lineWidth = 2.5; g.strokeStyle = '#7B3FB0'; g.stroke();
    for (const p of q) { g.beginPath(); g.arc(...p, 5, 0, 7); g.fillStyle = '#fff'; g.fill(); g.stroke(); }
    const et = (t, x, y, forte) => { g.font = `${forte ? 700 : 500} ${forte ? 15 : 12}px Klarheit,sans-serif`; const w = g.measureText(t).width + 14, h = forte ? 26 : 20; g.fillStyle = forte ? '#1D0533' : '#ffffffee'; g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, 6); g.fill(); g.fillStyle = forte ? '#fff' : '#3C1B56'; g.fillText(t, x, y + (forte ? 5 : 4)); };
    const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), n = m.p.length; let soma = 0; for (let i = 1; i < n + (area ? 1 : 0); i++) { const L = d(m.p[i - 1], m.p[i % n]); soma += L; if (n > 2) et(metros(L), (q[i - 1][0] + q[i % n][0]) / 2, (q[i - 1][1] + q[i % n][1]) / 2); }
    if (area) { let a = 0; m.p.forEach((p, i) => { const r = m.p[(i + 1) % n]; a += p[0] * r[1] - r[0] * p[1]; }); et((Math.abs(a) / 2).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' m²', q.reduce((s, p) => s + p[0], 0) / n, q.reduce((s, p) => s + p[1], 0) / n, true); } else if (n > 1) et((n > 2 ? 'Total ' : '') + metros(soma), n > 2 ? q.at(-1)[0] : (q[0][0] + q[1][0]) / 2, (n > 2 ? q.at(-1)[1] : (q[0][1] + q[1][1]) / 2) - (n > 2 ? 24 : 0), true);
  }
  // Peças sob o dedo na planta, da mais específica (tubo) para a mais ampla (laje).
  pecasEm(x, z) {
    const g = this.g, m = 10 / this.v.k, r = []; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.lineWidth = m * 2;
    for (const q of this.dados().l) { const e = q.el; if (x < e.min[0] - m || x > e.max[0] + m || z < e.min[2] - m || z > e.max[2] + m || !this.regra(e) || !this.aparece(e.camada)) continue; if (g.isPointInPath(q.p, x, z) || g.isPointInStroke(q.p, x, z)) r.push([(INSTALACOES.includes(e.camada) || e.camada === 'furos' ? 0 : 100) + (e.max[0] - e.min[0]) * (e.max[2] - e.min[2]), e]); }
    g.restore(); return r.sort((a, b) => a[0] - b[0]).map(([, e]) => e).filter((e, i, l) => l.indexOf(e) === i);
  }
  pinoEm(px, py) { return this.pinos.filter((p) => p.pav === this.pav).map((p) => [Math.hypot((p.x - this.v.x) * this.v.k + this.w / 2 - px, (p.z - this.v.z) * this.v.k + this.h / 2 - py), p]).sort((a, b) => a[0] - b[0]).find(([d]) => d < 26)?.[1]; }
  // Recorte aberto: qual borda ou canto está sob o dedo.
  bordaEm(px, py) { const q = this.quadro; if (!q) return null; const X = (v) => (v - this.v.x) * this.v.k + this.w / 2, Z = (v) => (v - this.v.z) * this.v.k + this.h / 2, [a, b, c, d] = [X(q[0]), Z(q[1]), X(q[2]), Z(q[3])], L = 20, perto = (p, u, v) => (Math.abs(p - u) < L && Math.abs(p - u) <= Math.abs(p - v) ? 0 : Math.abs(p - v) < L ? 1 : null); if (px < a - L || px > c + L || py < b - L || py > d + L) return null; const h = perto(px, a, c), v = perto(py, b, d); return h == null && v == null ? null : { h, v }; }
  // A pessoa na planta se arrasta; a bolinha na ponta do cone vira o olhar.
  pegaEm(px, py) { if (!this.voce || !this.aoArrastar || this.w < 200 || this.capturar || this.med) return null; const a = (this.voce.x - this.v.x) * this.v.k + this.w / 2, b = (this.voce.z - this.v.z) * this.v.k + this.h / 2, q = this.voce.giro - Math.PI / 2; return Math.hypot(px - a, py - b) < 26 ? 'pessoa' : Math.hypot(px - a - Math.cos(q) * 54, py - b - Math.sin(q) * 54) < 24 ? 'giro' : null; }
  // Um dedo arrasta (e desliza um pouco ao soltar), dois aproximam, dois toques aproximam ou enquadram, dois toques segurando o segundo dão zoom com um dedo só, segurar marca o ponto.
  gestos() {
    const c = this.c, dedos = new Map(); let ini, L, ult = null, tToque, tSeg, rastro = []; const rel = (e) => { const b = c.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
    const zoom = (px, py, f) => { this.tMov = performance.now(); const [mx, mz] = this.mundo(px, py); this.v.k = Math.max(this.k0 * 0.5, Math.min(this.k0 * 60, this.v.k * f)); this.v.x = mx - (px - this.w / 2) / this.v.k; this.v.z = mz - (py - this.h / 2) / this.v.k; this.prender(); this.detalhar(); this.pedir(); };
    c.addEventListener('contextmenu', (e) => e.preventDefault());
    c.addEventListener('pointerdown', (e) => {
      c.setPointerCapture(e.pointerId); const p = rel(e), t = performance.now(), mouse = e.pointerType === 'mouse'; dedos.set(e.pointerId, p); this.embalo = this.voo = null; rastro = []; L = null; clearTimeout(tSeg);
      if (dedos.size > 1) { ini = { ...ini, ok: false, pega: null, duplo: false }; return; } const pega = this.riscar ? 'risco' : this.bordaEm(...p) ?? this.pegaEm(...p);
      const duplo = !mouse && !pega && ult && t - ult.t < 320 && Math.hypot(p[0] - ult.p[0], p[1] - ult.p[1]) < 44; if (duplo) clearTimeout(tToque); ini = { p, ok: true, m: this.mundo(...p), pega, duplo, folga: mouse ? 8 : 13 };
      if (!mouse && !pega && !duplo && !this.capturar && !this.med && this.aoSegurar) tSeg = segurou(() => { if (!ini?.ok || dedos.size !== 1) return; ini.ok = false; ini.mudo = true; this.aoSegurar(...this.mundo(...ini.p), ...ini.p); }, (id) => (tSeg = id));
    });
    c.addEventListener('pointermove', (e) => {
      const a = dedos.get(e.pointerId); if (!a) return; const b = rel(e); dedos.set(e.pointerId, b); if (ini.mudo) return; if (ini.ok && Math.hypot(b[0] - ini.p[0], b[1] - ini.p[1]) > ini.folga) { ini.ok = false; clearTimeout(tSeg); if (!ini.pega) this.aoMexer?.(); } if (ini.ok) return; this.presa = null;
      if (ini.duplo) return zoom(...ini.p, Math.exp((b[1] - a[1]) * 0.009));
      if (ini.pega) { const [x, z] = this.mundo(...b); if (ini.pega === 'risco') return this.riscar([Math.min(x, ini.m[0]), Math.min(z, ini.m[1]), Math.max(x, ini.m[0]), Math.max(z, ini.m[1])], false); if (ini.pega.h !== undefined) { const { h, v } = ini.pega, q = [...this.quadro]; if (h != null) q[h * 2] = h ? Math.max(x, q[0] + 0.4) : Math.min(x, q[2] - 0.4); if (v != null) q[v * 2 + 1] = v ? Math.max(z, q[1] + 0.4) : Math.min(z, q[3] - 0.4); return this.aoQuadro(q); } return ini.pega === 'pessoa' ? this.aoArrastar(x, z) : this.aoGirar(Math.atan2(x - this.voce.x, this.voce.z - z)); }
      if (dedos.size === 1) { const t = performance.now(); rastro.push([t, b[0] - a[0], b[1] - a[1]]); while (rastro.length && t - rastro[0][0] > 90) rastro.shift(); this.tMov = t; this.v.x -= (b[0] - a[0]) / this.v.k; this.v.z -= (b[1] - a[1]) / this.v.k; this.prender(); this.detalhar(); this.pedir(); } else { const [p, q] = [...dedos.values()], n = Math.hypot(p[0] - q[0], p[1] - q[1]), m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; if (L) { this.v.x -= (m[0] - L.m[0]) / this.v.k; this.v.z -= (m[1] - L.m[1]) / this.v.k; zoom(...m, n / L.n); } else this.aoMexer?.(); L = { n, m }; }
    });
    const tocar = (p) => { const [x, z] = this.mundo(...p); if (this.capturar) this.capturar(x, z, this.espacoEm(x, z)); else if (!this.antesDeTocar?.(x, z, ...p)) this.aoTocar(x, z, this.espacoEm(x, z)); };
    const fim = (e) => {
      clearTimeout(tSeg); if (ini?.pega?.h !== undefined && !ini.ok && dedos.size === 1) this.aoQuadroFim?.(); if (dedos.size === 1 && ini?.pega === 'risco' && !ini.ok && this.riscar) { dedos.clear(); const [x, z] = this.mundo(...rel(e)); return this.riscar([Math.min(x, ini.m[0]), Math.min(z, ini.m[1]), Math.max(x, ini.m[0]), Math.max(z, ini.m[1])], true); }
      if (!dedos.delete(e.pointerId)) return; L = null; if (dedos.size) { rastro = []; return; } this.aoParar?.(); const t = performance.now(), p = rel(e);
      if (!ini.ok && !ini.pega && !ini.duplo && !ini.mudo && rastro.length > 1 && t - rastro.at(-1)[0] < 40) { const q = Math.max(16, t - rastro[0][0]), v = [1, 2].map((i) => rastro.reduce((s, r) => s + r[i], 0) / q); if (Math.hypot(...v) > 0.12) this.deslizar(v); }
      if (!ini.ok || e.type !== 'pointerup') return; if (ini.duplo) { ult = null; return this.v.k > this.k0 * 3.4 ? this.enquadrar(true) : this.aproximar(...p, 2.6); }
      if (e.pointerType === 'mouse' || this.direto?.() || this.capturar || this.med) return tocar(p); ult = { t, p }; this.onda = { p: this.mundo(...p), t }; this.pedir(); clearTimeout(tToque); tToque = setTimeout(() => tocar(p), 230);
    }; c.addEventListener('pointerup', fim); c.addEventListener('pointercancel', fim);
    c.addEventListener('wheel', (e) => { e.preventDefault(); this.presa = null; zoom(...rel(e), Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
  }
  // A planta nunca some da tela: o centro da vista fica sempre dentro do desenho.
  prender() { const l = this.limites(); if (l[2] < l[0]) return; this.v.x = Math.max(l[0], Math.min(l[2], this.v.x)); this.v.z = Math.max(l[1], Math.min(l[3], this.v.z)); }
  deslizar(v) { this.embalo = v; let t0 = performance.now(); const q = (t) => { if (this.embalo !== v) return; const dt = Math.min(50, Math.max(1, t - t0)), k = Math.exp(-dt / 300); t0 = t; this.v.x -= (v[0] * dt) / this.v.k; this.v.z -= (v[1] * dt) / this.v.k; v[0] *= k; v[1] *= k; this.prender(); this.tMov = performance.now(); this.desenhar(); if (Math.hypot(...v) < 0.03) { this.embalo = null; this.detalhar(); } else requestAnimationFrame(q); }; requestAnimationFrame(q); }
  irPara(alvo, dur = 260) { if (matchMedia('(prefers-reduced-motion:reduce)').matches) dur = 0; const de = { ...this.v }, t0 = performance.now(), m = (this.voo = {}); const q = () => { if (this.voo !== m) return; const k = dur ? Math.min(1, (performance.now() - t0) / dur) : 1, s = 1 - (1 - k) ** 3; this.v.k = de.k * (alvo.k / de.k) ** s; this.v.x = de.x + (alvo.x - de.x) * s; this.v.z = de.z + (alvo.z - de.z) * s; this.tMov = k < 1 ? performance.now() : 0; this.desenhar(); if (k < 1) requestAnimationFrame(q); else { this.voo = null; this.detalhar(); } }; q(); }
  aproximar(px, py, f) { const k = Math.min(this.k0 * 60, this.v.k * f), [mx, mz] = this.mundo(px, py); this.presa = null; this.irPara({ k, x: mx - (px - this.w / 2) / k, z: mz - (py - this.h / 2) / k }); }
  get deslocada() { return !!this.quadro0 && (Math.abs(this.v.k / this.quadro0.k - 1) > 0.12 || Math.hypot(this.v.x - this.quadro0.x, this.v.z - this.quadro0.z) * this.v.k > 40); }
}
