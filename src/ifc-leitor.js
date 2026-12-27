// Leitura de um IFC com web-ifc. Roda no worker do navegador e também no teste em Node.
// Saída em metros, eixo Y para cima (x = leste, z = sul).
import * as W from 'web-ifc'; export { unificarPavimentos } from './andar.js';
const PREFIXO = { MILLI: 1e-3, CENTI: 1e-2, DECI: 1e-1, KILO: 1e3 };
const lista = (v) => Array.from({ length: v.size() }, (_, i) => v.get(i));
const val = (x) => (x && typeof x === 'object' && 'value' in x ? x.value : x);

function escala(api, m) {
  for (const id of lista(api.GetLineIDsWithType(m, W.IFCUNITASSIGNMENT))) for (const u of api.GetLine(m, id).Units ?? []) {
    const un = api.GetLine(m, val(u));
    if (val(un.UnitType) !== 'LENGTHUNIT') continue;
    if (un.type === W.IFCSIUNIT) return PREFIXO[val(un.Prefix)] ?? 1;
    if (un.ConversionFactor) { const f = Number(val(api.GetLine(m, val(un.ConversionFactor)).ValueComponent)); if (f > 0) return f > 1 ? f / 1000 : f; }
  }
  return 1;
}
// Soma a altura pela cadeia de apoios. Há modelos em que cada pavimento se apoia no anterior: numa torre são dezenas de elos.
function cota(api, m, ref) {
  let z = 0; for (let i = 0; ref && i < 1000; i++) {
    const pl = api.GetLine(m, val(ref)), ax = pl.RelativePlacement && api.GetLine(m, val(pl.RelativePlacement)), pt = ax?.Location && api.GetLine(m, val(ax.Location));
    z += Number(val(pt?.Coordinates?.[2]) ?? 0); ref = pl.PlacementRelTo;
  }
  return z;
}

// Com aoElemento, cada elemento é entregue e descartado na hora: é o que permite converter arquivos de centenas de MB.
export function lerIfc(api, bytes, origem = null, progresso = () => {}, aoElemento = null) {
  const m = api.OpenModel(bytes, { COORDINATE_TO_ORIGIN: false });
  if (m < 0) throw new Error('Arquivo IFC inválido ou de versão não suportada.');
  const k = escala(api, m);
  const pavs = lista(api.GetLineIDsWithType(m, W.IFCBUILDINGSTOREY)).map((id) => {
    const l = api.GetLine(m, id);
    return { id, nome: String(val(l.LongName) || val(l.Name) || 'Pavimento'), z: (l.ObjectPlacement ? cota(api, m, l.ObjectPlacement) : Number(val(l.Elevation) ?? 0)) * k };
  });
  const pai = new Map();
  for (const id of lista(api.GetLineIDsWithType(m, W.IFCRELAGGREGATES))) { const l = api.GetLine(m, id); for (const f of l.RelatedObjects ?? []) pai.set(val(f), val(l.RelatingObject)); }
  for (const id of lista(api.GetLineIDsWithType(m, W.IFCRELCONTAINEDINSPATIALSTRUCTURE))) { const l = api.GetLine(m, id); for (const f of l.RelatedElements ?? []) pai.set(val(f), val(l.RelatingStructure)); }
  const idxPav = new Map(pavs.map((p, i) => [p.id, i]));
  const pavDe = (id) => { for (let i = 0; i < 12 && id != null; i++) { if (idxPav.has(id)) return idxPav.get(id); id = pai.get(id); } return -1; };

  const coletar = (rodar, espaco) => {
    let blocos = [], nv = 0, ni = 0; const elementos = [];
    const junta = (ch, T, n) => { const s = new T(n); let o = 0; for (const b of blocos) { s.set(b[ch], o); o += b[ch].length; } return s; };
    rodar((malha, i, total) => {
      const el = { id: malha.expressID, v0: nv, i0: ni, min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] };
      for (let g = 0; g < malha.geometries.size(); g++) {
        const pg = malha.geometries.get(g), geo = api.GetGeometry(m, pg.geometryExpressID);
        const v = api.GetVertexArray(geo.GetVertexData(), geo.GetVertexDataSize()), ix = api.GetIndexArray(geo.GetIndexData(), geo.GetIndexDataSize());
        const t = pg.flatTransformation, n = v.length / 6;
        if (!n || !ix.length) { geo.delete(); continue; }
        const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), cor = new Uint8Array(n * 4), idx = new Uint32Array(ix.length);
        const c = [pg.color.x, pg.color.y, pg.color.z, pg.color.w].map((q) => Math.round(q * 255));
        for (let a = 0; a < n; a++) {
          const q = a * 6, x = v[q], y = v[q + 1], z = v[q + 2], nx = v[q + 3], ny = v[q + 4], nz = v[q + 5], d = a * 3;
          const px = t[0] * x + t[4] * y + t[8] * z + t[12], py = t[1] * x + t[5] * y + t[9] * z + t[13], pz = t[2] * x + t[6] * y + t[10] * z + t[14];
          // Projetos georreferenciados têm coordenadas enormes: desloca tudo para perto da origem.
          if (!origem) origem = Math.max(Math.abs(px), Math.abs(pz)) > 2000 ? [Math.round(px), 0, Math.round(pz)] : [0, 0, 0];
          pos[d] = px - origem[0]; pos[d + 1] = py - origem[1]; pos[d + 2] = pz - origem[2];
          for (let e = 0; e < 3; e++) { const w = pos[d + e]; if (w < el.min[e]) el.min[e] = w; if (w > el.max[e]) el.max[e] = w; }
          const Nx = t[0] * nx + t[4] * ny + t[8] * nz, Ny = t[1] * nx + t[5] * ny + t[9] * nz, Nz = t[2] * nx + t[6] * ny + t[10] * nz, L = Math.sqrt(Nx * Nx + Ny * Ny + Nz * Nz) || 1;
          nor[d] = Nx / L; nor[d + 1] = Ny / L; nor[d + 2] = Nz / L; cor[a * 4] = c[0]; cor[a * 4 + 1] = c[1]; cor[a * 4 + 2] = c[2]; cor[a * 4 + 3] = c[3];
        }
        for (let a = 0; a < ix.length; a++) idx[a] = ix[a] + nv;
        blocos.push({ pos, nor, cor, idx }); nv += n; ni += idx.length; geo.delete();
      }
      el.nv = nv - el.v0; el.ni = ni - el.i0;
      if (el.nv) elementos.push(el);
      if (aoElemento && el.nv) { aoElemento(el, { pos: junta('pos', Float32Array, nv * 3), cor: junta('cor', Uint8Array, nv * 4), idx: junta('idx', Uint32Array, ni) }, espaco); blocos = []; nv = ni = 0; }
      if (total && i % 200 === 0) progresso(i / total);
    });
    for (const el of elementos) {
      const l = api.GetLine(m, el.id);
      el.tipo = api.GetNameFromTypeCode(l.type); el.nome = String(val(l.Name) || val(l.LongName) || el.tipo); el.longo = String(val(l.LongName) || ''); el.pav = pavDe(el.id);
    }
    if (aoElemento) return { elementos };
    return { elementos, pos: junta('pos', Float32Array, nv * 3), nor: junta('nor', Float32Array, nv * 3), cor: junta('cor', Uint8Array, nv * 4), idx: junta('idx', Uint32Array, ni) };
  };
  const corpo = coletar((cb) => api.StreamAllMeshes(m, cb), false), sistemas = lerSistemas(api, m); for (const e of corpo.elementos) e.sis = sistemas.get(e.id) ?? '';
  const espacos = coletar((cb) => api.StreamAllMeshesWithTypes(m, [W.IFCSPACE], cb), true);
  // Programas de estrutura guardam o pilar no nível da laje que ele sustenta. Na obra ele está no andar de baixo: vale o piso onde a peça se apoia.
  for (const e of corpo.elementos) if (e.pav >= 0 && /^Ifc(Column|Wall|Pile$|Stair|Member)/i.test(e.tipo)) {
    const y0 = origem?.[1] ?? 0, z = pavs[e.pav].z - y0; if (e.max[1] - e.min[1] < 1.2 || e.max[1] > z + 0.6 || e.min[1] > z - 1.2) continue;
    let melhor = -1; pavs.forEach((p, i) => { if (p.z - y0 <= e.min[1] + 0.6 && (melhor < 0 || p.z > pavs[melhor].z)) melhor = i; }); if (melhor >= 0) e.pav = melhor;
  }
  return { modelo: m, origem: origem ?? [0, 0, 0], pavs: pavs.map(({ nome, z }) => ({ nome, z: z - (origem?.[1] ?? 0) })), corpo, espacos };
}

// Sistema de cada elemento (rede de esgoto, água fria, exaustão…): vem dos grupos do IFC.
export function lerSistemas(api, m) {
  const de = new Map(), nomes = new Map(); let rels = []; try { rels = lista(api.GetLineIDsWithType(m, W.IFCRELASSIGNSTOGROUP)); } catch { return de; }
  for (const id of rels) try {
    const l = api.GetLine(m, id), g = val(l.RelatingGroup); if (!nomes.has(g)) { const s = api.GetLine(m, g), t = api.GetNameFromTypeCode(s.type); nomes.set(g, /^Ifc(Distribution|Building)?System$|^IfcDistributionCircuit$/i.test(t) ? String(val(s.ObjectType) || String(val(s.LongName) || val(s.Name) || '').replace(/\s+\d+(\s*\(\d+\))?$/, '')) : '') ; }
    const n = nomes.get(g); if (n) for (const o of l.RelatedObjects ?? []) if (!de.has(val(o))) de.set(val(o), n);
  } catch { /* grupo ilegível: o elemento fica sem sistema */ }
  return de;
}
export async function lerPropriedades(api, m, id) {
  const grupos = [];
  const conjuntos = [...await api.properties.getPropertySets(m, id, true), ...await api.properties.getPropertySets(m, id, true, true).catch(() => [])];
  for (const ps of conjuntos) {
    const itens = (ps.HasProperties ?? ps.Quantities ?? []).map((p) => {
      const ch = Object.keys(p).find((q) => /Value$/.test(q) && p[q] != null), v = ch && val(p[ch]);
      return v == null || typeof v === 'object' ? null : [String(val(p.Name)), typeof v === 'number' ? v.toLocaleString('pt-BR', { maximumFractionDigits: 3 }) : String(v)];
    }).filter(Boolean);
    if (itens.length) grupos.push({ nome: String(val(ps.Name) ?? 'Propriedades'), itens });
  }
  return grupos;
}
