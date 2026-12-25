// Confere se todos os modelos de um projeto usam a mesma origem e diz qual está deslocado, quanto e para onde.
// Três medidas: (1) o modelo cai dentro do prédio; (2) os pavimentos têm a mesma cota; (3) as peças pequenas caem nas paredes da arquitetura.
// Coordenadas em metros: x para leste, y para cima, z para sul.
const limpo = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/PAVIMENTO|PAVTO|PAV\b/g, '').replace(/[^A-Z0-9]+/g, ''), mediana = (l) => { const o = [...l].sort((a, b) => a - b); return o.length ? o[o.length >> 1] : 0; }, perc = (l, p) => { const o = Float64Array.from(l).sort(); return o.length ? o[Math.min(o.length - 1, Math.floor(p * o.length))] : 0; };
const num = (v) => (v >= 1000 ? (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' km' : v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' m');
// Sem encaixe nas paredes a medida é aproximada: metros inteiros, e só a direção que pesa.
const porAlto = (dx, dz) => { const m = Math.max(Math.abs(dx), Math.abs(dz)) * 0.15, r = (v) => (Math.abs(v) < m || Math.abs(v) < 1 ? 0 : Math.round(v)); return rumo(r(dx), r(dz)).replaceAll(',00 m', ' m'); };
const rumo = (dx, dz) => [Math.abs(dx) >= 0.05 && `${num(Math.abs(dx))} para ${dx > 0 ? 'leste' : 'oeste'}`, Math.abs(dz) >= 0.05 && `${num(Math.abs(dz))} para ${dz > 0 ? 'sul' : 'norte'}`].filter(Boolean).join(' e ');
export const descreve = ([x, y, z, g = 0]) => { const l = [Math.abs(g) >= 0.005 && `girado ${Math.abs(g).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}° no sentido ${g > 0 ? 'horário' : 'anti-horário'}`, ...[[x, 'leste', 'oeste'], [z, 'sul', 'norte'], [y, 'cima', 'baixo']].filter(([v]) => Math.abs(v) >= 0.005).map(([v, a, b]) => `${num(Math.abs(v))} para ${v > 0 ? a : b}`)].filter(Boolean); return [l.slice(0, -1).join(', '), l.at(-1)].filter(Boolean).join(' e '); };

function medir(m) { // passa tudo para a coordenada verdadeira do arquivo
  const n = m.caixas.length / 6, cx = new Float64Array(n), cy = new Float64Array(n), cz = new Float64Array(n), lx = new Float64Array(n), lz = new Float64Array(n), [ox, oy, oz] = m.origem;
  for (let i = 0; i < n; i++) { const b = i * 6; cx[i] = (m.caixas[b] + m.caixas[b + 3]) / 2 + ox; cy[i] = (m.caixas[b + 1] + m.caixas[b + 4]) / 2 + oy; cz[i] = (m.caixas[b + 2] + m.caixas[b + 5]) / 2 + oz; lx[i] = m.caixas[b + 3] - m.caixas[b]; lz[i] = m.caixas[b + 5] - m.caixas[b + 2]; }
  return { ...m, n, cx, cy, cz, lx, lz, quadro: [perc(cx, 0.02), perc(cz, 0.02), perc(cx, 0.98), perc(cz, 0.98)], cotas: m.pavs.map((p) => ({ nome: limpo(p.nome), curto: limpo(p.nome.replace(/^\s*S?\d+\s*[.\-_)]+\s*/i, '')).replace(/^SUBSOLO1$/, 'SUBSOLO'), z: p.z + oy })) };
}
const dentroDe = (m, q, folga) => { let k = 0; for (let i = 0; i < m.n; i++) if (m.cx[i] > q[0] - folga && m.cx[i] < q[2] + folga && m.cz[i] > q[1] - folga && m.cz[i] < q[3] + folga) k++; return m.n ? k / m.n : 0; };

function alturaFora(m, ref) { if (!ref.length) return 0; const z = ref.map((c) => c.z), a = Math.min(...z) - 8, b = Math.max(...z) + 12, meio = perc(m.cy, 0.5); let k = 0; for (const y of m.cy) if (y >= a && y <= b) k++; return k / m.n > 0.5 ? 0 : meio - (a + b) / 2; }
// Diferença de altura pela sequência inteira de pavimentos, sem olhar os nomes: a que faz mais cotas coincidirem.
function porSequencia(m, ref) {
  const conta = new Map(); for (const c of m.cotas) for (const k of new Set(ref.map((x) => Math.round((c.z - x.z) * 50)))) conta.set(k, (conta.get(k) ?? 0) + 1);
  const l = [...conta.keys()].map((k) => ({ k, n: Math.min(m.cotas.length, (conta.get(k - 1) ?? 0) + conta.get(k) + (conta.get(k + 1) ?? 0)) })), topo = l.reduce((s, x) => Math.max(s, x.n), 0);
  return l.filter((x) => x.n >= topo * 0.9).map(({ k, n }) => ({ n, dy: mediana(m.cotas.flatMap((c) => ref.map((x) => c.z - x.z).filter((d) => Math.abs(d - k / 50) <= 0.03))) }));
}
function desnivel(m, ref) { // só acusa quando a mesma diferença se repete na maioria dos pavimentos
  const unico = (l, k, v) => v && l.filter((x) => x[k] === v).length === 1, l = []; for (const c of m.cotas) for (const k of ['nome', 'curto']) if (unico(m.cotas, k, c[k]) && unico(ref, k, c[k])) { l.push(c.z - ref.find((x) => x[k] === c[k]).z); break; }
  const v = l.length ? mediana(l) : null, certo = l.length > 0 && l.filter((x) => Math.abs(x - v) < 0.03).length / l.length >= 0.6, menor = Math.min(m.cotas.length, ref.length);
  // Poucos nomes em comum, como quando cada projetista numera os andares do seu jeito: vale a sequência inteira. No empate, o que os nomes dizem; sem isso, a menor diferença.
  if (l.length < menor / 2 && menor >= 4) { const s = porSequencia(m, ref).sort((a, b) => (certo ? (Math.abs(b.dy - v) < 0.03) - (Math.abs(a.dy - v) < 0.03) : 0) || Math.abs(a.dy) - Math.abs(b.dy))[0]; if (s && s.n >= 4 && s.n / m.cotas.length >= 0.6 && s.n > l.length) return { dy: s.dy, certo: true, n: s.n }; }
  let r = l; if (l.length < 2 && m.cotas.length >= 4 && ref.length >= 4) r = m.cotas.map((c) => ref.reduce((d, x) => (Math.abs(c.z - x.z) < Math.abs(d) ? c.z - x.z : d), 1e9)); if (!r.length) return null;
  const w = mediana(r); return { dy: w, certo: r.filter((x) => Math.abs(x - w) < 0.03).length / r.length >= 0.6, n: r.length };
}
// Sem arquitetura nem estrutura: compara os modelos dois a dois, e vale a altura em que a maioria concorda.
function alturas(ms) {
  const par = new Map(); for (const a of ms) for (const b of ms) if (a !== b) { const d = desnivel(a, b.cotas); par.set(a.id + '|' + b.id, d?.certo ? d.dy : null); }
  const v = (a, b) => par.get(a.id + '|' + b.id), grupo = ms.map((a) => ms.filter((b) => a === b || (v(a, b) !== null && Math.abs(v(a, b)) <= 0.2))).sort((x, y) => y.length - x.length)[0];
  return new Map(ms.map((m) => { const l = grupo.filter((x) => x !== m).map((x) => v(m, x)).filter((x) => x !== null); return [m.id, l.length ? { dy: mediana(l), certo: grupo.length * 2 > ms.length || l.length >= 2, n: l.length } : null]; }));
}

// Mapa das paredes, por fatia de altura, e a procura do encaixe em que mais peças pequenas caem dentro delas.
function mapaParedes(ref) {
  const w = []; for (let i = 0; i < ref.n; i++) if (ref.classes[i] === 1 || ref.classes[i] === 2) w.push(i); if (w.length < 40) return null; if (mediana(w.map((i) => Math.min(ref.lx[i], ref.lz[i]))) > 0.6) return { torto: true };
  const q = [perc(w.map((i) => ref.cx[i]), 0.01) - 3, perc(w.map((i) => ref.cz[i]), 0.01) - 3, perc(w.map((i) => ref.cx[i]), 0.99) + 3, perc(w.map((i) => ref.cz[i]), 0.99) + 3], c = Math.max(0.05, Math.sqrt(((q[2] - q[0]) * (q[3] - q[1])) / 1.2e6)), W = Math.ceil((q[2] - q[0]) / c), H = Math.ceil((q[3] - q[1]) / c), fatias = new Map(), F = 3;
  for (const i of w) { const b = i * 6, y0 = ref.caixas[b + 1] + ref.origem[1], y1 = ref.caixas[b + 4] + ref.origem[1], x0 = Math.max(0, Math.round((ref.cx[i] - ref.lx[i] / 2 - q[0]) / c)), x1 = Math.min(W, Math.round((ref.cx[i] + ref.lx[i] / 2 - q[0]) / c)), z0 = Math.max(0, Math.round((ref.cz[i] - ref.lz[i] / 2 - q[1]) / c)), z1 = Math.min(H, Math.round((ref.cz[i] + ref.lz[i] / 2 - q[1]) / c));
    for (let f = Math.floor(y0 / F); f <= Math.floor((y1 - 0.05) / F); f++) { let g = fatias.get(f); if (!g) { if (fatias.size >= 40) continue; fatias.set(f, (g = new Uint8Array(W * H))); } for (let z = z0; z < z1; z++) g.fill(1, z * W + x0, z * W + Math.max(x1, x0 + 1)); } }
  return { q, c, W, H, fatias, F };
}
function pontos(m, dy, mapa) { // um ponto por posição em planta: andares repetidos não contam como prova a mais
  const vistos = new Set(), P = [], poe = (x, z, y) => { const k = Math.round(x * 10) + ',' + Math.round(z * 10); if (vistos.has(k)) return; const g = mapa.fatias.get(Math.floor((y - dy) / mapa.F)); if (!g) return; vistos.add(k); P.push([x - mapa.q[0], z - mapa.q[1], g]); };
  for (let i = 0; i < m.n; i++) { const a = m.lx[i], b = m.lz[i]; if (m.classes[i] === 3 || Math.min(a, b) > 0.8) continue; if (Math.max(a, b) < 1) poe(m.cx[i], m.cz[i], m.cy[i]); else if (m.disciplina === 'estrutura') for (let t = 0.5; t < Math.max(a, b); t += 1) poe(a > b ? m.cx[i] - a / 2 + t : m.cx[i], a > b ? m.cz[i] : m.cz[i] - b / 2 + t, m.cy[i]); }
  if (P.length <= 3000) return P; const passo = P.length / 3000, r = []; for (let k = 0; k < P.length; k += passo) r.push(P[Math.floor(k)]); return r;
}
function encaixe(m, mapa, dy, perto = [0, 0]) {
  const P = pontos(m, dy, mapa); if (P.length < 40) return null;
  // Peças em fila casam com qualquer parede. Cada quadrado de 1,5 m do prédio vale um voto só, e o encaixe precisa ser único.
  const casas = new Map(); for (const p of P) { const k = Math.floor(p[0] / 1.5) + ',' + Math.floor(p[1] / 1.5); (casas.get(k) ?? casas.set(k, []).get(k)).push(p); } const V = [...casas.values()].flatMap((l) => l.map((p) => [...p, 1 / l.length])), N = casas.size; if (N < 25) return null;
  const cai = ([x, z, g], dx, dz) => { const a = Math.floor((x + dx) / mapa.c), b = Math.floor((z + dz) / mapa.c); return a >= 0 && b >= 0 && a < mapa.W && b < mapa.H && g[b * mapa.W + a] === 1; }, nota = (dx, dz, l = V, n = N) => { let k = 0; for (const p of l) if (cai(p, dx, dz)) k += p[3]; return k / n; };
  const R = 8, L = Math.round((2 * R) / 0.1) + 1, mapaN = new Float64Array(L * L); let bi = 0; for (let i = 0; i < L; i++) for (let j = 0; j < L; j++) { const v = nota(perto[0] - R + i * 0.1, perto[1] - R + j * 0.1); mapaN[i * L + j] = v; if (v > mapaN[bi]) bi = i * L + j; }
  let best = [mapaN[bi], perto[0] - R + Math.floor(bi / L) * 0.1, perto[1] - R + (bi % L) * 0.1]; const zero = nota(0, 0); if (zero > best[0]) best = [zero, 0, 0];
  const [, bx, bz] = best; for (let x = -0.1; x <= 0.1; x += 0.025) for (let z = -0.1; z <= 0.1; z += 0.025) { const v = nota(bx + x, bz + z); if (v > best[0]) best = [v, bx + x, bz + z]; }
  let sx = 0, sz = 0, sk = 0; for (let x = -0.3; x <= 0.3; x += 0.025) for (let z = -0.3; z <= 0.3; z += 0.025) if (nota(best[1] + x, best[2] + z) >= best[0] * 0.97) { sx += x; sz += z; sk++; } const X = best[1] + sx / sk, Z = best[2] + sz / sk; // o pico é largo como a parede: vale o meio
  let soma = 0, quad = 0, segundo = 0; for (let i = 0; i < L; i++) for (let j = 0; j < L; j++) { const v = mapaN[i * L + j]; soma += v; quad += v * v; if (Math.hypot(perto[0] - R + i * 0.1 - X, perto[1] - R + j * 0.1 - Z) > 0.6) segundo = Math.max(segundo, v); }
  const n = L * L, acaso = soma / n, dp = Math.sqrt(Math.max(1e-9, quad / n - acaso * acaso)), beira = Math.max(Math.abs(X - perto[0]), Math.abs(Z - perto[1])) > R - 0.3, corte = [mediana(P.map((p) => p[0])), mediana(P.map((p) => p[1]))];
  const metades = [[0, 1], [0, -1], [1, 1], [1, -1]].map(([e, s]) => V.filter((p) => (p[e] - corte[e]) * s > 0)), acordo = metades.every((l) => { const t = l.reduce((k, p) => k + p[3], 0); return t >= 10 && nota(X, Z, l, t) > acaso * 1.5 && nota(X, Z, l, t) > nota(0, 0, l, t); });
  return { dx: -X, dz: -Z, melhor: best[0], forca: (best[0] - acaso) / dp, forcaZero: (zero - acaso) / dp, unico: (best[0] - acaso) / Math.max(1e-6, segundo - acaso), acordo, beira, n: N, acaso };
}

// Cortes medidos com modelos reais e fictícios: encaixe verdadeiro passa de 15 e de 1,9; o maior falso ficou em 10,8 e 1,58.
const prova = (e) => e.forca > 12 && e.unico > 1.75 && !e.beira;

export function conferir(lista) {
  const ms = lista.filter((m) => m.caixas.length).map(medir), grande = (d) => ms.filter((m) => m.disciplina === d).sort((a, b) => b.n - a.n)[0], ref = grande('arq') ?? grande('estrutura') ?? null, saida = []; if (ms.length < 2) return { referencia: null, modelos: [] };
  const junta = (a, b) => dentroDe(a, b.quadro, 15) >= 0.5 || dentroDe(b, a.quadro, 15) >= 0.5, uniao = (l) => [0, 1, 2, 3].map((i) => Math[i < 2 ? 'min' : 'max'](...l.map((m) => m.quadro[i])));
  const maioria = (l) => l.map((m) => l.filter((x) => x === m || junta(x, m))).sort((a, b) => b.length - a.length)[0], turma = maioria(ms), alt2 = ref ? null : alturas(ms), mapa = ref?.disciplina === 'arq' ? mapaParedes(ref) : null;
  // Sem arquitetura nem estrutura, cada modelo é comparado com a maioria.
  for (const m of ms) {
    if (m === ref) { const o = ms.filter((x) => x !== ref), fora = o.filter((x) => dentroDe(x, ref.quadro, 15) < 0.5); // se quase todos fogem da arquitetura, quem está fora é ela
      saida.push({ id: m.id, nome: m.nome, estado: o.length >= 3 && fora.length > o.length * 0.6 && maioria(o).length > o.length * 0.6 ? 'deslocado' : 'referencia', texto: 'Referência da conferência.', d: [0, 0, 0] }); continue; }
    if (!ref && turma.length < 2) { saida.push({ id: m.id, nome: m.nome, estado: 'conferir', texto: 'Os modelos não se sobrepõem, e sem arquitetura não dá para dizer qual está certo.', d: [0, 0, 0] }); continue; }
    const outros = turma.filter((x) => x !== m), q = ref ? ref.quadro : uniao(outros), dentro = dentroDe(m, q, 15), dn = ref ? desnivel(m, ref.cotas) : alt2.get(m.id), tol = 0.2, alt = alturaFora(m, ref ? ref.cotas : outros.flatMap((x) => x.cotas)), sobe = dn?.certo && Math.abs(dn.dy) > tol ? dn.dy : !dn?.certo && alt ? alt : 0, meio = [(m.quadro[0] + m.quadro[2] - q[0] - q[2]) / 2, (m.quadro[1] + m.quadro[3] - q[1] - q[3]) / 2]; let d = [0, sobe, 0], estado = 'ok', quanto = '', certeza = false;
    const enc = mapa && !mapa.torto ? encaixe(m, mapa, sobe, dentro < 0.5 ? [-meio[0], -meio[1]] : [0, 0]) : null;
    if (dentro < 0.5) { estado = 'deslocado'; const bom = enc && prova(enc) && Math.hypot(...meio) < 5000; d = bom ? [enc.dx, sobe, enc.dz] : [meio[0], sobe, meio[1]]; quanto = bom ? rumo(d[0], d[2]) : 'cerca de ' + porAlto(d[0], d[2]); }
    else if (enc && prova(enc) && enc.acordo && enc.forcaZero < enc.forca * 0.7 && Math.hypot(enc.dx, enc.dz) >= 0.1) { estado = 'deslocado'; d = [enc.dx, sobe, enc.dz]; quanto = rumo(enc.dx, enc.dz); }
    else if (dentroDe(m, q, 6) < 0.8 && !(enc && prova(enc)) && (ref || outros.some((x) => dentroDe(x, m.quadro, 6) < 0.8))) /* sem arquitetura, ser maior que os outros não é estar fora */ { estado = 'conferir'; quanto = Math.round((1 - dentroDe(m, q, 6)) * 100); }
    else certeza = !!enc && prova(enc) && enc.forcaZero >= enc.forca * 0.7;
    if (sobe) { if (estado === 'conferir') quanto = ''; estado = 'deslocado'; quanto = [quanto, `${num(Math.abs(sobe))} ${sobe > 0 ? 'acima' : 'abaixo'}`].filter(Boolean).join(' e '); }
    const longe = Math.hypot(d[0], d[2]) >= 1000, texto = estado === 'conferir' ? `${quanto}% do modelo fica fora do prédio. Confira a posição.` : estado === 'ok' ? (certeza ? 'Posição conferida com as paredes da arquitetura.' : (dn?.certo ? 'Dentro do prédio e com as cotas dos pavimentos iguais.' : 'Dentro do prédio. Não achei pavimentos de mesmo nome para comparar as cotas.') + ' Deslocamento pequeno em planta não pôde ser medido.') : `${longe ? 'Usa outra origem: está ' : 'Está '}${quanto} ${ref ? (ref.disciplina === 'arq' ? 'da arquitetura' : 'da estrutura') : 'dos demais modelos'}.`.replace(/(acima|abaixo|leste|oeste|norte|sul) da (arq|est)/, '$1 em relação à $2').replace(/(acima|abaixo|leste|oeste|norte|sul) dos demais/, '$1 em relação aos demais');
    saida.push({ id: m.id, nome: m.nome, estado, texto, d: d.map((v) => +v.toFixed(3)), nivel: dn ? +dn.dy.toFixed(3) : null, dentro: +dentro.toFixed(2), ...(enc ? { forca: +enc.forca.toFixed(1), zero: +enc.forcaZero.toFixed(1), unico: +enc.unico.toFixed(2), melhor: +enc.melhor.toFixed(2), acaso: +enc.acaso.toFixed(2), acordo: enc.acordo, beira: enc.beira, n: enc.n } : {}) });
  }
  // Quase todos com a mesma diferença de altura para a referência: quem está fora é ela, e basta um aviso em vez de um por modelo.
  if (ref) {
    const o = saida.filter((s) => s.id !== ref.id), v = mediana(o.filter((s) => s.nivel !== null).map((s) => s.nivel)), iguais = o.filter((s) => s.nivel !== null && Math.abs(s.nivel - v) <= 0.05), nome = ref.disciplina === 'arq' ? 'A arquitetura' : 'A estrutura', s0 = saida.find((s) => s.id === ref.id);
    if (Math.abs(v) > 0.2 && iguais.length >= 3 && iguais.length >= o.length * 0.75) {
      if (s0.estado === 'referencia') Object.assign(s0, { estado: 'deslocado', texto: `Está ${num(Math.abs(v))} ${v > 0 ? 'abaixo' : 'acima'} dos outros modelos: ${iguais.length} de ${o.length} concordam entre si.`, d: [0, +(-v).toFixed(3), 0] });
      for (const s of iguais) if (s.estado === 'deslocado' && !s.d[0] && !s.d[2]) Object.assign(s, { estado: 'ok', texto: `Na mesma altura dos demais modelos. ${nome} é que está ${num(Math.abs(v))} ${v > 0 ? 'abaixo' : 'acima'}.`, d: [0, 0, 0] });
    }
  }
  for (const s of saida) if (s.estado === 'deslocado' && s.texto.startsWith('Referência')) s.texto = 'A arquitetura não está na mesma origem dos outros modelos.';
  return { referencia: ref ? { id: ref.id, nome: ref.nome } : null, modelos: saida };
}
