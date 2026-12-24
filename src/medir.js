// Medições no 3D: dois pontos, laser nos três eixos, menor distância entre duas peças e cota de um ponto.
import * as T from 'three';
import { MeshBVH } from 'three-mesh-bvh';
export const metros = (n, c = 2) => n.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c }) + ' m';
export const TIPOS_MEDIDA = [['pontos', '2 pontos', 'Toque em dois pontos do modelo'], ['laser', 'Laser', 'Toque numa face: mede o vão livre nos três eixos'], ['pecas', 'Peças', 'Toque em duas peças: mede a menor distância entre elas'], ['ponto', 'Ponto', 'Toque num ponto: mostra altura do piso e coordenadas']];
export class Medidor {
  constructor(cena) { this.c = cena; this.tipo = 'pontos'; this.obj = []; this.n = 0; }
  usar(tipo) { this.tipo = tipo; this.limpar(); }
  limpar() { for (const o of this.obj) { this.c.cena.remove(o); o.geometry.dispose(); o.material.dispose(); } for (let i = 0; i < this.n; i++) this.c.desmarcar('med' + i); this.obj = []; this.n = 0; this.p1 = this.peca = null; this.c.pedir(); }
  marca(pos, classe, texto, menor) { const el = this.c.marcar('med' + this.n++, pos, classe); if (texto) el.append(texto); if (menor) { const s = document.createElement('small'); s.textContent = menor; el.append(s); } return el; }
  linha(a, b, cor = 0x7b3fb0) { const l = new T.Line(new T.BufferGeometry().setFromPoints([a, b]), new T.LineBasicMaterial({ color: cor, depthTest: false, transparent: true })); l.renderOrder = 5; this.obj.push(l); this.c.cena.add(l); }
  realce(geo) { const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: 0xa34bff, transparent: true, opacity: 0.45, side: T.DoubleSide, depthWrite: false })); m.renderOrder = 3; this.obj.push(m); this.c.cena.add(m); }
  tocar(r) { const f = this['_' + this.tipo]; this.c.pedir(); return f.call(this, r); }
  _pontos(r) {
    if (!this.p1) { this.limpar(); this.p1 = r.canto; this.marca(r.canto, 'ponto'); return; } const a = this.p1, b = r.canto, d = b.clone().sub(a); this.p1 = null; this.marca(b, 'ponto'); this.linha(a, b);
    this.marca(a.clone().add(b).multiplyScalar(0.5), 'cota', metros(d.length()), `na horizontal ${metros(Math.hypot(d.x, d.z))} · na altura ${metros(Math.abs(d.y))}`);
  }
  // Do ponto tocado até o primeiro obstáculo, nos dois sentidos de cada eixo: é o vão livre que a trena a laser daria.
  _laser(r) {
    this.limpar(); const n = r.face, alto = new T.Vector3(0, 1, 0), p = r.ponto.clone().addScaledVector(n, 0.004), chao = Math.abs(n.y) > 0.7, u = chao ? new T.Vector3(1, 0, 0) : new T.Vector3(n.x, 0, n.z).normalize(), eixos = [[u, 0x2f7fd6, 'vão'], [new T.Vector3().crossVectors(alto, u).normalize(), 0x1fa38a, 'vão'], [alto, 0xd5322d, 'altura livre']]; let achou = 0; this.marca(p, 'ponto');
    for (const [e, cor, nome] of eixos) { const ida = this.c.livre(p, e), volta = this.c.livre(p, e.clone().negate()); if (ida == null && volta == null) continue; achou++; const a = p.clone().addScaledVector(e, ida ?? 0), b = p.clone().addScaledVector(e, -(volta ?? 0)); this.linha(a, b, cor); const L = (ida ?? 0) + (volta ?? 0), q = (ida ?? 0) > (volta ?? 0) ? a : b, el = this.marca(p.clone().lerp(q, 0.55), 'cota', metros(L), nome); el.style.background = '#' + cor.toString(16).padStart(6, '0'); }
    if (!achou) return 'Nada à frente deste ponto em nenhum eixo.';
  }
  _pecas(r) {
    if (!this.peca || this.peca.ref === r.ref) { this.limpar(); const geo = this.c.recortar(r.ref); this.realce(geo); this.peca = { ref: r.ref, geo, nome: r.el.nome }; return 'Agora toque na segunda peça'; }
    const a = this.peca, geo = this.c.recortar(r.ref); this.realce(geo); this.peca = null; for (const g of [a.geo, geo]) { g.setIndex([...Array(g.attributes.position.count).keys()]); g.boundsTree = new MeshBVH(g); }
    const A = {}, B = {}, res = a.geo.boundsTree.closestPointToGeometry(geo, new T.Matrix4(), A, B), d = res ? A.distance : 0; if (!res) return 'Não consegui medir estas peças.';
    this.marca(A.point, 'ponto'); this.marca(B.point, 'ponto'); if (d > 0.0005) this.linha(A.point, B.point); this.marca(A.point.clone().add(B.point).multiplyScalar(0.5), 'cota', d < 0.0005 ? 'Peças encostadas ou cruzadas' : metros(d, 3), d < 0.0005 ? '' : 'menor distância');
  }
  _ponto(r) { this.limpar(); const p = r.canto, z = this.c.pavs[r.el.pav]?.z ?? 0, [x, y, s] = (this.c.abs ?? ((q) => q))(p.toArray()); this.marca(p, 'ponto'); this.marca(p, 'cota alta', `${metros(p.y - z)} do piso`, `cota ${metros(y)} · L ${metros(x)} · N ${metros(-s)}`); }
}
