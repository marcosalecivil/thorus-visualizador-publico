// Gera o "Edifício Modelo Thórus": um IFC4 por disciplina. Projeto fictício, criado para demonstração.
import { writeFileSync, mkdirSync } from 'node:fs';
const SAIDA = new URL('../public/modelos/', import.meta.url);
mkdirSync(SAIDA, { recursive: true });

let semente = 7;
const rnd = () => ((semente = (semente * 48271) % 2147483647) / 2147483647);
const B64 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$';
const guid = () => '0123'[Math.floor(rnd() * 4)] + Array.from({ length: 21 }, () => B64[Math.floor(rnd() * 64)]).join('');
const txt = (s) => "'" + String(s).replace(/'/g, "''").replace(/[^\x20-\x7e]+/g, (m) =>
  '\\X2\\' + [...m].map((c) => c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')).join('') + '\\X0\\') + "'";
const r = (n) => { const s = (Math.round(n * 1e6) / 1e6).toString(); return s.includes('.') ? s : s + '.'; };

class Ifc {
  constructor(titulo, { mm = false, nomes, desnivel = 0 }) {
    this.k = mm ? 1000 : 1; this.linhas = []; this.n = 0; this.titulo = titulo; this.cores = new Map(); this.porPav = new Map(); this.psets = [];
    const a = (s) => this.add(s);
    this.o = a('IFCCARTESIANPOINT((0.,0.,0.))');
    this.dz = a('IFCDIRECTION((0.,0.,1.))'); this.dx = a('IFCDIRECTION((1.,0.,0.))');
    this.eixo0 = a(`IFCAXIS2PLACEMENT3D(${this.o},${this.dz},${this.dx})`);
    this.eixo2d = a(`IFCAXIS2PLACEMENT2D(${a('IFCCARTESIANPOINT((0.,0.))')},$)`);
    const ctx = a(`IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,${this.eixo0},$)`);
    this.ctx = a(`IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Body','Model',*,*,*,*,${ctx},$,.MODEL_VIEW.,$)`);
    const un = [a(`IFCSIUNIT(*,.LENGTHUNIT.,${mm ? '.MILLI.' : '$'},.METRE.)`), a('IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)'), a('IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.)'), a('IFCSIUNIT(*,.PLANEANGLEUNIT.,$,.RADIAN.)')];
    const ua = a(`IFCUNITASSIGNMENT((${un.join()}))`);
    const proj = a(`IFCPROJECT('${guid()}',$,${txt('Edifício Modelo Thórus')},$,$,$,$,(${ctx}),${ua})`);
    const p0 = a(`IFCLOCALPLACEMENT($,${this.eixo0})`);
    const sit = a(`IFCSITE('${guid()}',$,'Terreno',$,$,${p0},$,$,.ELEMENT.,$,$,$,$,$)`);
    const p1 = a(`IFCLOCALPLACEMENT(${p0},${this.eixo0})`);
    const edi = a(`IFCBUILDING('${guid()}',$,${txt('Edifício Modelo')},$,$,${p1},$,$,.ELEMENT.,$,$,$)`);
    this.pavs = nomes.map((nome, i) => {
      const z = i * 3 + (i ? desnivel : 0);
      const pl = a(`IFCLOCALPLACEMENT(${p1},${this.eixo(0, 0, z)})`);
      return { id: a(`IFCBUILDINGSTOREY('${guid()}',$,${txt(nome)},$,$,${pl},$,$,.ELEMENT.,${r(z * this.k)})`), pl, z, base: i * 3, espacos: [] };
    });
    a(`IFCRELAGGREGATES('${guid()}',$,$,$,${proj},(${sit}))`); a(`IFCRELAGGREGATES('${guid()}',$,$,$,${sit},(${edi}))`);
    a(`IFCRELAGGREGATES('${guid()}',$,$,$,${edi},(${this.pavs.map((p) => p.id).join()}))`);
  }
  add(s) { this.linhas.push(`#${++this.n}=${s};`); return '#' + this.n; }
  pt(x, y, z) { return this.add(`IFCCARTESIANPOINT((${[x, y, z].map((v) => r(v * this.k)).join()}))`); }
  eixo(x, y, z, dir) {
    if (!dir) return this.add(`IFCAXIS2PLACEMENT3D(${this.pt(x, y, z)},${this.dz},${this.dx})`);
    const ref = Math.abs(dir[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
    const D = (d) => this.add(`IFCDIRECTION((${d.map(r).join()}))`);
    return this.add(`IFCAXIS2PLACEMENT3D(${this.pt(x, y, z)},${D(dir)},${D(ref)})`);
  }
  estilo(solido, cor, transp = 0) {
    const ch = cor + transp;
    if (!this.cores.has(ch)) {
      const [R, G, B] = [1, 3, 5].map((i) => r(parseInt(cor.slice(i, i + 2), 16) / 255));
      const c = this.add(`IFCCOLOURRGB($,${R},${G},${B})`);
      const s = this.add(`IFCSURFACESTYLERENDERING(${c},${r(transp)},$,$,$,$,$,$,.NOTDEFINED.)`);
      this.cores.set(ch, this.add(`IFCSURFACESTYLE($,.BOTH.,(${s}))`));
    }
    this.add(`IFCSTYLEDITEM(${solido},(${this.cores.get(ch)}),$)`);
  }
  // pecas: {t:'c', x,y,z,dx,dy,dz} caixa pelo canto | {t:'t', a:[x,y,z], b:[x,y,z], r} tubo
  elemento(pav, classe, nome, pecas, cor, { transp = 0, extra = ',$', props } = {}) {
    const P = this.pavs[pav], dzPav = P.base - P.z;
    const sol = pecas.map((p) => {
      let s;
      if (p.t === 't') {
        const d = p.b.map((v, i) => v - p.a[i]), L = Math.hypot(...d);
        const perf = this.add(`IFCCIRCLEPROFILEDEF(.AREA.,$,${this.eixo2d},${r(p.r * this.k)})`);
        s = this.add(`IFCEXTRUDEDAREASOLID(${perf},${this.eixo(p.a[0], p.a[1], p.a[2] + dzPav, d.map((v) => v / L))},${this.dz},${r(L * this.k)})`);
      } else {
        const perf = this.add(`IFCRECTANGLEPROFILEDEF(.AREA.,$,${this.eixo2d},${r(p.dx * this.k)},${r(p.dy * this.k)})`);
        s = this.add(`IFCEXTRUDEDAREASOLID(${perf},${this.eixo(p.x + p.dx / 2, p.y + p.dy / 2, p.z + dzPav)},${this.dz},${r(p.dz * this.k)})`);
      }
      if (cor) this.estilo(s, p.cor || cor, p.transp ?? transp);
      return s;
    });
    const rep = this.add(`IFCSHAPEREPRESENTATION(${this.ctx},'Body','SweptSolid',(${sol.join()}))`);
    const forma = this.add(`IFCPRODUCTDEFINITIONSHAPE($,$,(${rep}))`);
    const pl = this.add(`IFCLOCALPLACEMENT(${P.pl},${this.eixo0})`);
    const id = this.add(`${classe}('${guid()}',$,${txt(nome)},$,$,${pl},${forma},$${extra})`);
    if (classe === 'IFCSPACE') P.espacos.push(id);
    else (this.porPav.get(pav) ?? this.porPav.set(pav, []).get(pav)).push(id);
    if (props) {
      const ps = Object.entries(props).map(([k, v]) => this.add(`IFCPROPERTYSINGLEVALUE(${txt(k)},$,IFCLABEL(${txt(v)}),$)`));
      const set = this.add(`IFCPROPERTYSET('${guid()}',$,${txt('Dados para a obra')},$,(${ps.join()}))`);
      this.add(`IFCRELDEFINESBYPROPERTIES('${guid()}',$,$,$,(${id}),${set})`);
    }
    return id;
  }
  salvar(arq) {
    for (const [p, ids] of this.porPav) this.add(`IFCRELCONTAINEDINSPATIALSTRUCTURE('${guid()}',$,$,$,(${ids.join()}),${this.pavs[p].id})`);
    for (const p of this.pavs) if (p.espacos.length) this.add(`IFCRELAGGREGATES('${guid()}',$,$,$,${p.id},(${p.espacos.join()}))`);
    const s = `ISO-10303-21;\nHEADER;\nFILE_DESCRIPTION(('ViewDefinition [ReferenceView]'),'2;1');\nFILE_NAME('${arq}','2026-12-23T12:00:00',(''),(''),'','Gerador de modelo Thorus','');\nFILE_SCHEMA(('IFC4'));\nENDSEC;\nDATA;\n${this.linhas.join('\n')}\nENDSEC;\nEND-ISO-10303-21;\n`;
    writeFileSync(new URL(arq, SAIDA), s); console.log(arq.padEnd(16), (s.length / 1024).toFixed(0) + ' KB', this.n + ' entidades');
  }
}
const cx = (x, y, z, dx, dy, dz, o = {}) => ({ t: 'c', x, y, z, dx, dy, dz, ...o });
const tb = (a, b, rr) => ({ t: 't', a, b, r: rr });

const TIPOS = [1, 2, 3, 4, 5], COB = 6, LX = 16, LY = 10;
const NOMES = ['Térreo', '1º Pavimento', '2º Pavimento', '3º Pavimento', '4º Pavimento', '5º Pavimento', 'Cobertura'];
const esp = (lado, x) => (lado === 'A' ? x : LX - x);          // espelha o apartamento B
const faixa = (lado, x1, x2) => (lado === 'A' ? [x1, x2] : [LX - x2, LX - x1]);

// ---------- ARQUITETURA (metros) ----------
const arq = new Ifc('ARQ', { nomes: NOMES });
const COR = { alv: '#D9A07E', ext: '#E6D9CC', porta: '#8A5A3C', vidro: '#9CC9DC', louca: '#F4F4F2', pedra: '#6B6670' };
// parede ao longo de x ou y, com vãos {i,f,p(eitoril),v(erga),tipo}
function parede(pav, eixo, fixo, ini, fim, esp_, alt, vaos = [], nome = 'Alvenaria') {
  const pecas = [], h = esp_ / 2;
  const cxE = (a, b, z, dz, e = esp_, o = {}) => (eixo === 'x' ? cx(a, fixo - e / 2, z, b - a, e, dz, o) : cx(fixo - e / 2, a, z, e, b - a, dz, o));
  let c = ini;
  for (const v of [...vaos].sort((a, b) => a.i - b.i)) {
    if (v.i > c) pecas.push(cxE(c, v.i, 0, alt));
    if (v.p > 0) pecas.push(cxE(v.i, v.f, 0, v.p));
    if (v.v < alt) pecas.push(cxE(v.i, v.f, v.v, alt - v.v));
    c = v.f;
    const larg = Math.round((v.f - v.i) * 100), at = Math.round((v.v - v.p) * 100);
    if (v.tipo === 'porta') arq.elemento(pav, 'IFCDOOR', `Porta ${larg}x${at}`, [cxE(v.i + 0.03, v.f - 0.03, 0.01, v.v - 0.03, 0.04)], COR.porta,
      { extra: `,$,${r(v.v)},${r(v.f - v.i)},.DOOR.,.SINGLE_SWING_LEFT.,$`, props: { Vão: `${larg} x ${at} cm`, Material: 'Madeira' } });
    if (v.tipo === 'janela') arq.elemento(pav, 'IFCWINDOW', `Janela ${larg}x${at}`, [
      cxE(v.i, v.f, v.p, 0.05, 0.07, { cor: '#3A3640', transp: 0 }), cxE(v.i, v.f, v.v - 0.05, 0.05, 0.07, { cor: '#3A3640', transp: 0 }),
      cxE((v.i + v.f) / 2 - 0.025, (v.i + v.f) / 2 + 0.025, v.p, v.v - v.p, 0.07, { cor: '#3A3640', transp: 0 }), cxE(v.i, v.f, v.p + 0.05, v.v - v.p - 0.1, 0.012)], COR.vidro,
      { transp: 0.65, extra: `,$,${r(v.v - v.p)},${r(v.f - v.i)},.WINDOW.,.DOUBLE_PANEL_VERTICAL.,$`, props: { Vão: `${larg} x ${at} cm`, Peitoril: `${Math.round(v.p * 100)} cm` } });
  }
  if (c < fim) pecas.push(cxE(c, fim, 0, alt));
  arq.elemento(pav, 'IFCWALL', nome, pecas, esp_ > 0.16 ? COR.ext : COR.alv, { extra: ',$,.STANDARD.', props: { Espessura: `${Math.round(esp_ * 100)} cm`, Altura: `${Math.round(alt * 100)} cm`, Bloco: 'Cerâmico de vedação' } });
}
const V = (i, f, p, v, tipo) => ({ i, f, p, v, tipo });
const esp2 = (l, v) => { const [i, f] = faixa(l, v.i, v.f); return { ...v, i, f }; };
const sala = (pav, nome, x1, x2, y1, y2, l = 'A') => { const [a, b] = faixa(l, x1, x2);
  arq.elemento(pav, 'IFCSPACE', nome, [cx(a + 0.07, y1 + 0.07, 0, b - a - 0.14, y2 - y1 - 0.14, 2.5)], null, { extra: `,${txt(nome)},.ELEMENT.,.INTERNAL.,$` }); };
function nucleo(p, portas) {
  parede(p, 'x', 2.2, 6.57, 9.43, 0.14, 2.85, [V(7.6, 8.4, 0, 2.1, 'porta')], 'Alvenaria shaft');
  parede(p, 'x', 5, 6.57, 8.17, 0.14, 2.85, [V(6.9, 7.8, 0, 2.1, 'porta')], 'Alvenaria elevador');
  parede(p, 'y', 8.1, 5.07, 6.93, 0.14, 2.85, [], 'Alvenaria elevador');
  parede(p, 'x', 7, 6.57, 9.43, 0.14, 2.85, [V(8.4, 9.2, 0, 2.1, 'porta')], 'Alvenaria escada');
  for (const l of ['A', 'B']) parede(p, 'y', esp(l, 6.5), 0.1, 9.9, 0.14, 2.5, portas ? [V(2.6, 3.5, 0, 2.1, 'porta')] : [], 'Alvenaria núcleo');
  sala(p, 'Shaft técnico', 6.5, 9.5, 0, 2.2); sala(p, 'Hall', 6.5, 9.5, 2.2, 5); sala(p, 'Elevador', 6.5, 8.1, 5, 7); sala(p, 'Escada', 6.5, 9.5, 7, 10);
}
for (const p of TIPOS) {
  const jan = ['A', 'B'].flatMap((l) => [esp2(l, V(1.2, 4.8, 0, 2.2, 'janela'))]);
  parede(p, 'x', 0, 0.1, LX - 0.1, 0.19, 2.5, [...jan, V(7.4, 8.6, 1.1, 2.2, 'janela')], 'Fachada frontal');
  parede(p, 'x', LY, 0.1, LX - 0.1, 0.19, 2.5, [...['A', 'B'].flatMap((l) => [esp2(l, V(0.9, 2.4, 1.1, 2.2, 'janela')), esp2(l, V(4.1, 5.6, 1.1, 2.2, 'janela'))]), V(7.6, 8.4, 1.1, 2.2, 'janela')], 'Fachada de fundos');
  for (const l of ['A', 'B']) {
    parede(p, 'y', esp(l, 0), -0.095, LY + 0.095, 0.19, 2.5, [V(5.0, 5.6, 1.5, 2.2, 'janela')], 'Fachada lateral');
    const PX = (y, a, b, vs, alt = 2.85) => { const [i, f] = faixa(l, a, b); parede(p, 'x', y, i, f, 0.14, alt, vs.map((v) => esp2(l, v))); };
    PX(4.2, 0.1, 2.0, [], 2.5); PX(4.2, 4.2, 6.43, [V(4.6, 5.6, 0, 2.2, 'vao')], 2.5);
    PX(6.4, 0.1, 6.43, [V(2.25, 3.05, 0, 2.1, 'porta'), V(3.3, 4.1, 0, 2.1, 'porta')], 2.5);
    parede(p, 'y', esp(l, 2.0), 4.13, 6.33, 0.14, 2.85, [V(5.45, 6.15, 0, 2.1, 'porta')]);
    parede(p, 'y', esp(l, 4.2), 4.13, 6.33, 0.14, 2.85); parede(p, 'y', esp(l, 3.18), 6.47, 9.9, 0.14, 2.85);
    const n = l === 'A' ? 1 : 2, ap = `Apto ${p}0${n}`;
    sala(p, `Sala · ${ap}`, 0, 6.5, 0, 4.2, l); sala(p, `Cozinha · ${ap}`, 4.2, 6.5, 4.2, 6.4, l); sala(p, `Banho · ${ap}`, 0, 2, 4.2, 6.4, l);
    sala(p, `Circulação · ${ap}`, 2, 4.2, 4.2, 6.4, l); sala(p, `Dormitório 1 · ${ap}`, 0, 3.18, 6.4, 10, l); sala(p, `Dormitório 2 · ${ap}`, 3.18, 6.5, 6.4, 10, l);
    const B = (a, b, y1, y2, z, h, o) => { const [i, f] = faixa(l, a, b); return cx(i, y1, z, f - i, y2 - y1, h, o); };
    arq.elemento(p, 'IFCSANITARYTERMINAL', 'Bacia sanitária', [B(0.1, 0.3, 5.0, 5.4, 0, 0.8), B(0.3, 0.75, 5.02, 5.38, 0, 0.42)], COR.louca, { extra: ',$,.TOILETPAN.' });
    arq.elemento(p, 'IFCSANITARYTERMINAL', 'Lavatório', [B(0.1, 0.55, 5.65, 6.25, 0.78, 0.12), B(0.2, 0.35, 5.88, 6.02, 0, 0.78)], COR.louca, { extra: ',$,.WASHHANDBASIN.' });
    arq.elemento(p, 'IFCFURNITURE', 'Bancada da cozinha', [B(5.83, 6.42, 4.35, 6.25, 0.86, 0.04), B(5.88, 6.42, 4.4, 6.2, 0.1, 0.76, { cor: '#D8CFE0' })], COR.pedra, { extra: ',$,$' });
  }
  nucleo(p, true);
}
nucleo(0, false);
parede(0, 'x', 0, 6.6, 9.4, 0.14, 2.5, [V(7.3, 8.7, 0, 2.2, 'janela')], 'Fachada do térreo'); parede(0, 'x', LY, 6.6, 9.4, 0.14, 2.5, [], 'Fachada do térreo');
sala(0, 'Garagem 1', 0, 6.5, 0, 10); sala(0, 'Garagem 2', 0, 6.5, 0, 10, 'B');
for (const [e, f, a, b] of [['x', 0, -0.075, LX + 0.075], ['x', LY, -0.075, LX + 0.075], ['y', 0, 0.075, LY - 0.075], ['y', LX, 0.075, LY - 0.075]]) parede(COB, e, f, a, b, 0.15, 1.2, [], 'Platibanda');
sala(COB, 'Cobertura', 0, LX, 0, LY);
arq.salvar('ARQ.ifc');

// ---------- ESTRUTURA (milímetros, nomes e níveis próprios) ----------
const est = new Ifc('EST', { mm: true, desnivel: -0.05, nomes: ['N0 - TERREO', 'N1 - TIPO', 'N2 - TIPO', 'N3 - TIPO', 'N4 - TIPO', 'N5 - TIPO', 'N6 - COBERTURA'] });
const CONC = '#A9A6AD', XP = [0, 3.18, 6.5, 9.5, 12.82, 16], YP = [0, 4.2, 6.4, 10];
let np = 0; const pil = [];
for (const y of YP) for (const x of XP) if (!((y === 4.2) && (x === 3.18 || x === 12.82))) pil.push([`P${++np}`, x, y]);
for (let p = 0; p <= COB; p++) {
  if (p < COB) for (const [n, x, y] of pil) { const emY = x === 0 || x === LX || x === 6.5 || x === 9.5; const [a, b] = emY ? [0.22, 0.5] : [0.5, 0.22];
    const cxP = Math.min(Math.max(x - a / 2, -0.11), LX + 0.11 - a), cy = Math.min(Math.max(y - b / 2, -0.11), LY + 0.11 - b);
    est.elemento(p, 'IFCCOLUMN', n, [cx(cxP, cy, 0, a, b, 2.5)], CONC, { extra: ',$,.COLUMN.', props: { Seção: `${a * 100} x ${b * 100} cm`, Concreto: 'C35', Cobrimento: '3 cm' } }); }
  const vao = p > 0 && p < COB; // furo da escada e do elevador
  const laje = !vao ? [cx(-0.095, -0.095, -0.15, LX + 0.19, LY + 0.19, 0.15)] : [cx(-0.095, -0.095, -0.15, 6.595, LY + 0.19, 0.15), cx(9.5, -0.095, -0.15, 6.595, LY + 0.19, 0.15), cx(6.5, -0.095, -0.15, 3, 5.095, 0.15), cx(8.1, 5, -0.15, 1.4, 3.1, 0.15), cx(6.5, 7, -0.15, 1.6, 0.2, 0.15)];
  est.elemento(p, 'IFCSLAB', `L${p + 1}`, laje, '#BDBAC2', { extra: ',$,.FLOOR.', props: { Espessura: '15 cm', Concreto: 'C35' } });
  if (p > 0) { let v = 0; const viga = (pec, s) => est.elemento(p, 'IFCBEAM', `V${p}${String(++v).padStart(2, '0')}`, [pec], CONC, { extra: ',$,.BEAM.', props: { Seção: s, Concreto: 'C35' } });
    for (const y of YP) { if (y === 0 || y === LY) viga(cx(-0.095, y - 0.095, -0.5, LX + 0.19, 0.19, 0.35), '19 x 50 cm'); else for (const l of ['A', 'B']) { const [a, b] = faixa(l, 0.095, 6.43); viga(cx(a, y - 0.07, -0.5, b - a, 0.14, 0.35), '14 x 50 cm'); } }
    for (const x of [0, 6.5, 9.5, LX]) viga(cx(x - (x % LX ? 0.07 : 0.095), 0.095, -0.5, x % LX ? 0.14 : 0.19, LY - 0.19, 0.35), `${x % LX ? 14 : 19} x 50 cm`); }
  if (p < COB) { const deg = []; const e = 3 / 16;
    for (let i = 0; i < 8; i++) deg.push(cx(8.15, 8.05 + i * 0.2 - 0.0, i * e, 1.2, 0.22, e)); deg.push(cx(6.65, 9.65 - 0.0, 8 * e - 0.12, 2.7, 0.25, 0.12));
    for (let i = 0; i < 8; i++) deg.push(cx(6.65, 9.43 - i * 0.28, (8 + i) * e, 1.2, 0.3, e));
    est.elemento(p, 'IFCSTAIR', `Escada E${p + 1}`, deg, '#B5B1BA', { extra: ',$,.HALF_TURN_STAIR.', props: { Degraus: '16', Espelho: '18,75 cm' } }); }
}
est.salvar('EST.ifc');

// ---------- INSTALAÇÕES ----------
const hid = new Ifc('HID', { nomes: NOMES }), ele = new Ifc('ELE', { nomes: NOMES }), inc = new Ifc('INC', { nomes: NOMES }), cli = new Ifc('CLI', { nomes: NOMES });
const tubo = (m, p, nome, pts, rr, cor, props, classe = 'IFCPIPESEGMENT', extra = ',$,.RIGIDSEGMENT.') => m.elemento(p, classe, nome, pts.slice(1).map((b, i) => tb(pts[i], b, rr)), cor, { extra, props });
const AF = '#2F7FD6', ESG = '#7A5C3E';
for (let p = 0; p < COB; p++) for (const l of ['A', 'B']) {
  const X = (x) => esp(l, x);
  tubo(hid, p, 'Prumada água fria AF-1', [[X(1.8), 4.4, 0], [X(1.8), 4.4, 3]], 0.03, AF, { Diâmetro: 'DN 50', Material: 'PVC soldável' });
  tubo(hid, p, 'Prumada esgoto TQ-1', [[X(0.22), 4.42, 0], [X(0.22), 4.42, 3]], 0.05, ESG, { Diâmetro: 'DN 100', Material: 'PVC série R' });
  if (!p) continue;
  tubo(hid, p, 'Ramal água fria · banho', [[X(1.8), 4.4, 2.4], [X(0.2), 4.4, 2.4], [X(0.2), 5.95, 2.4], [X(0.2), 5.95, 0.6]], 0.0125, AF, { Diâmetro: 'DN 25', Material: 'PVC soldável' });
  tubo(hid, p, 'Ramal água fria · cozinha', [[X(1.8), 4.4, 2.4], [X(6.36), 4.4, 2.4], [X(6.36), 5.3, 2.4], [X(6.36), 5.3, 0.6]], 0.0125, AF, { Diâmetro: 'DN 25', Material: 'PVC soldável' });
  tubo(hid, p, 'Ramal de esgoto · banho', [[X(0.55), 5.95, -0.24], [X(0.55), 5.2, -0.27], [X(0.22), 4.42, -0.3]], 0.05, ESG, { Diâmetro: 'DN 100', Caimento: '1%' });
  hid.elemento(p, 'IFCVALVE', 'Registro de gaveta', [cx(X(1.4) - 0.05, 4.33, 2.34, 0.1, 0.14, 0.12)], '#1C5DA8', { extra: ',$,.ISOLATING.', props: { Diâmetro: 'DN 25', Altura: '240 cm' } });
}
const AM = '#E9A21B';
for (const p of [0, ...TIPOS]) {
  ele.elemento(p, 'IFCCABLECARRIERSEGMENT', 'Eletrocalha vertical 200x100', [cx(6.8, 0.3, 0, 0.2, 0.1, 3)], AM, { extra: ',$,.CABLETRAYSEGMENT.', props: { Dimensão: '200 x 100 mm' } });
  ele.elemento(p, 'IFCLIGHTFIXTURE', 'Luminária do hall', [cx(7.7, 3.4, 2.8, 0.6, 0.3, 0.05)], '#FFF1C2', { extra: ',$,.DIRECTIONSOURCE.', props: { Potência: '18 W' } });
  if (!p) continue;
  for (const l of ['A', 'B']) { const X = (x) => esp(l, x), Z = 2.8, D = 0.0125, q = X(6.38), pr = { Diâmetro: 'DN 25', Material: 'Eletroduto corrugado' };
    ele.elemento(p, 'IFCELECTRICDISTRIBUTIONBOARD', 'Quadro QD-1', [cx(Math.min(q, X(6.43)), 1.3, 1.3, 0.05, 0.4, 0.5)], '#8C8794', { extra: ',$,.DISTRIBUTIONBOARD.', props: { Circuitos: '12', Altura: '150 cm ao eixo' } });
    const E = (n, pts) => tubo(ele, p, n, pts, D, AM, pr, 'IFCCABLECARRIERSEGMENT', ',$,.CONDUITSEGMENT.');
    E('Alimentador do QD-1', [[X(6.3), 1.5, 1.8], [X(6.3), 1.5, Z], [8, 1.5, Z], [6.9, 0.35, Z]]);
    E('Circuito 1 · iluminação', [[X(6.3), 1.5, Z], [X(3.25), 2.1, Z], [X(3.1), 5.3, Z], [X(1.6), 8.2, Z]]); E('Circuito 1 · iluminação', [[X(3.1), 5.3, Z], [X(4.85), 8.2, Z]]);
    E('Circuito 2 · cozinha', [[X(6.3), 1.5, Z], [X(5.3), 5.3, Z]]); E('Circuito 3 · banho', [[X(3.1), 5.3, Z], [X(1), 5.3, Z]]);
    for (const [x, y] of [[3.25, 2.1], [3.1, 5.3], [1.6, 8.2], [4.85, 8.2], [5.3, 5.3], [1, 5.3]]) ele.elemento(p, 'IFCLIGHTFIXTURE', 'Ponto de luz', [tb([X(x), y, 2.74], [X(x), y, 2.83], 0.1)], '#FFF1C2', { extra: ',$,.POINTSOURCE.', props: { Potência: '12 W' } });
    for (const [x, y, z] of [[0.12, 1.2, 0.3], [0.12, 3.2, 0.3], [6.38, 5.9, 1.1], [0.12, 8.2, 0.3], [6.38, 8.2, 0.3]]) { E(`Descida de tomada`, [[X(x), y, 2.8], [X(x), y, z]]); ele.elemento(p, 'IFCOUTLET', `Tomada 2P+T h=${z * 100} cm`, [cx(X(x) - 0.03, y - 0.06, z - 0.04, 0.06, 0.12, 0.08)], '#F3C04E', { extra: ',$,.POWEROUTLET.', props: { Altura: `${z * 100} cm`, Corrente: z > 1 ? '20 A' : '10 A' } }); }
  }
}
const VM = '#D5322D', CB = '#1FA38A';
for (const p of [0, ...TIPOS]) {
  tubo(inc, p, 'Prumada de incêndio', [[9.2, 0.35, 0], [9.2, 0.35, 3]], 0.0375, VM, { Diâmetro: 'DN 65', Material: 'Aço galvanizado' });
  tubo(inc, p, 'Ramal do hidrante', [[9.2, 0.35, 2.65], [9.2, 2.9, 2.65], [9.2, 2.9, 1.5]], 0.0315, VM, { Diâmetro: 'DN 65' });
  inc.elemento(p, 'IFCFIRESUPPRESSIONTERMINAL', 'Abrigo de hidrante', [cx(8.75, 2.29, 0.9, 0.6, 0.18, 0.9)], VM, { extra: ',$,.FIREHYDRANT.', props: { Altura: '90 cm do piso', Mangueira: '30 m' } });
  inc.elemento(p, 'IFCALARM', 'Acionador manual', [cx(8.05, 4.88, 1.2, 0.1, 0.05, 0.1)], VM, { extra: ',$,.MANUALPULLBOX.', props: { Altura: '120 cm' } });
  if (p) for (const l of ['A', 'B']) for (const [n, x, y, dir] of [['Sala', 6.2, 0.9, 1], ['Dormitório 1', 0.12, 7.4, -1], ['Dormitório 2', 6.2, 7.4, 1]]) {
    const [a, b] = faixa(l, x, x + 0.22);
    cli.elemento(p, 'IFCUNITARYEQUIPMENT', `Evaporadora · ${n}`, [cx(a, y - 0.42, 2.1, b - a, 0.84, 0.28)], '#EDF6F4', { extra: ',$,.SPLITSYSTEM.', props: { Capacidade: n === 'Sala' ? '18.000 BTU/h' : '9.000 BTU/h', Altura: '210 cm' } });
    const X = (v) => esp(l, v), xi = x + 0.11, fim = dir > 0 ? (n === 'Sala' ? [xi, 0.25] : [xi, 9.75]) : [xi, 9.75];
    tubo(cli, p, `Linha frigorígena · ${n}`, [[X(xi), y, 2.3], [X(xi), y, 2.45], [X(fim[0]), fim[1], 2.45]], 0.02, CB, { Diâmetro: '1/4" e 1/2"', Isolamento: 'Elastomérico' });
  }
}
hid.salvar('HID.ifc'); ele.salvar('ELE.ifc'); inc.salvar('INC.ifc'); cli.salvar('CLI.ifc');
writeFileSync(new URL('projeto.json', SAIDA), JSON.stringify({ nome: 'Edifício Modelo', arquivos: ['ARQ.ifc', 'EST.ifc', 'HID.ifc', 'ELE.ifc', 'INC.ifc', 'CLI.ifc'] }, null, 2));
