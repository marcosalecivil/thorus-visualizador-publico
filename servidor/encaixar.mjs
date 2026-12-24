// Encaixe automático da prancha: acha sozinho em que ponto do prédio fica o desenho de um PDF.
// Compara as linhas da folha com o que já se sabe do prédio (pilares, paredes e furos dos modelos, e pranchas já posicionadas) e procura o deslocamento em que tudo coincide.
// Só aceita quando uma medida se destaca muito ou quando duas independentes concordam em 15 cm; senão deixa para alguém posicionar.
// Uso: node servidor/encaixar.mjs pedido.json, com { modelos: [{ id, nome, disciplina, pasta }], folhas: [{ id, nome, arq, leve, meta }] }. Escreve uma linha de JSON por folha. Coordenadas em metros: x para leste, z para sul.
import { existsSync, readFileSync } from 'node:fs'; import { join, dirname } from 'node:path'; import { createRequire } from 'node:module'; import { carregar } from './alinhar.mjs'; import { lerNome } from './escolha.mjs'; import { cotasDaFolha, quadroDaFolha } from '../src/andar.js'; import { tituloFolha } from '../src/titulo.js';
const PT = 25.4 / 72 / 1000; // um ponto do PDF, em metros de papel

// ---- transformada rápida em duas dimensões, com dois desenhos de uma vez (um na parte real, outro na imaginária) ----
function fft(re, im, n, passo, ini, cos, sen) {
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { const a = ini + i * passo, c = ini + j * passo; let t = re[a]; re[a] = re[c]; re[c] = t; t = im[a]; im[a] = im[c]; im[c] = t; } }
  const N = cos.length * 2; for (let t = 2; t <= n; t <<= 1) { const m = t >> 1, s = N / t; for (let i = 0; i < n; i += t) for (let k = 0; k < m; k++) { const w = k * s, c = cos[w], d = sen[w], a = ini + (i + k) * passo, b = a + m * passo, x = re[b] * c - im[b] * d, y = re[b] * d + im[b] * c; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; } }
}
const tabelas = new Map(), tabela = (n) => tabelas.get(n) ?? tabelas.set(n, [Float32Array.from({ length: n / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / n)), Float32Array.from({ length: n / 2 }, (_, i) => -Math.sin((2 * Math.PI * i) / n))]).get(n);
function fft2(re, im, W, H) {
  const [c, s] = tabela(W), [d, e] = tabela(H); for (let y = 0; y < H; y++) fft(re, im, W, 1, y * W, c, s);
  const a = new Float32Array(H), b = new Float32Array(H); for (let x = 0; x < W; x++) { for (let y = 0, i = x; y < H; y++, i += W) { a[y] = re[i]; b[y] = im[i]; } fft(a, b, H, 1, 0, d, e); for (let y = 0, i = x; y < H; y++, i += W) { re[i] = a[y]; im[i] = b[y]; } }
}
// Correlação de r (referência) com f (folha): em cada ponto, quanto as linhas coincidem se a referência for empurrada até ali.
export function correlacao(r, f, W, H) {
  const re = Float32Array.from(r), im = Float32Array.from(f), n = W * H; fft2(re, im, W, H); const pr = new Float32Array(n), pi = new Float32Array(n);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, j = ((H - y) % H) * W + ((W - x) % W), ar = (re[i] + re[j]) / 2, ai = (im[i] - im[j]) / 2, br = (im[i] + im[j]) / 2, bi = (re[j] - re[i]) / 2; pr[i] = ar * br + ai * bi; pi[i] = -(ar * bi - ai * br); } // conj(R)·F, já conjugado para voltar com a mesma transformada
  fft2(pr, pi, W, H); for (let i = 0; i < n; i++) pr[i] /= n; return pr;
}
function media(a, W, H, r) { // média em quadrado de lado 2r+1
  const t = new Float32Array(W * H), o = new Float32Array(W * H), k = 1 / (2 * r + 1);
  for (let y = 0; y < H; y++) { let s = 0; const l = y * W; for (let x = -r; x <= r; x++) s += a[l + Math.min(W - 1, Math.max(0, x))]; for (let x = 0; x < W; x++) { t[l + x] = s * k; s += a[l + Math.min(W - 1, x + r + 1)] - a[l + Math.max(0, x - r)]; } }
  for (let x = 0; x < W; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[Math.min(H - 1, Math.max(0, y)) * W + x]; for (let y = 0; y < H; y++) { o[y * W + x] = s * k; s += t[Math.min(H - 1, y + r + 1) * W + x] - t[Math.max(0, y - r) * W + x]; } } return o;
}
// Só as linhas: tira o que é mancha larga e as cores das instalações, que mudam de prancha para prancha.
const linhas = (a, W, H, passo) => { const d = media(a, W, H, 1), g = media(d, W, H, Math.max(3, Math.round(0.5 / passo))); for (let i = 0; i < d.length; i++) d[i] -= g[i]; return d; }, soma2 = (a) => { let s = 0; for (const v of a) s += v * v; return s; };

// ---- desenhos ----
const { createCanvas, loadImage } = createRequire(import.meta.url)('@napi-rs/canvas'); let pdfjs;
export async function abrirPdf(arq, pagina = 1) {
  pdfjs ??= await import('pdfjs-dist/legacy/build/pdf.mjs'); const base = join(dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json')), '/'), tarefa = pdfjs.getDocument({ data: new Uint8Array(readFileSync(arq)), verbosity: 0, isEvalSupported: false, standardFontDataUrl: base + 'standard_fonts/', wasmUrl: base + 'wasm/', cMapUrl: base + 'cmaps/', cMapPacked: true }), doc = await tarefa.promise, pg = await doc.getPage(pagina), v = pg.getViewport({ scale: 1 });
  const itens = (await pg.getTextContent()).items, textos = itens.filter((i) => i.str.trim()).map((i) => i.str.trim()), cont = new Map(); for (const t of textos) { const m = /\b1\s*[:/]\s*(\d{2,3})\b/.exec(t); if (m && /ESC/i.test(t)) cont.set(+m[1], (cont.get(+m[1]) ?? 0) + 1); }
  return { fechar: () => tarefa.destroy(), arq, pagina, pg, W: v.width, H: v.height, titulo: tituloFolha(itens), quadro: quadroDaFolha(itens), textos, escalas: [...cont.keys()].filter((e) => e >= 40 && e <= 250).sort((a, b) => b - a) };
}
// Folha no tamanho real, em que cada ponto vale `passo` metros do prédio: o que é cinza (paredes, pilares, cotas) separado do que é colorido (as instalações).
// Usa a imagem que o preparo da prancha já deixou pronta; só desenha o PDF de novo se ela não existir.
export async function rasterFolha(f, escala, passo) {
  const k = (escala * PT) / passo, c = createCanvas(Math.ceil(f.W * k), Math.ceil(f.H * k)), g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  if (f.leve && existsSync(f.leve)) { f.imagem ??= await (async () => { const b = readFileSync(f.leve), n = b.readUInt32LE(0), [, , o, t] = JSON.parse(b.toString('utf8', 4, 4 + n)).geral; return loadImage(b.subarray(4 + n + o, 4 + n + o + t)); })(); g.imageSmoothingQuality = 'high'; g.drawImage(f.imagem, 0, 0, f.W * k, f.H * k); }
  else { const p = await abrirPdf(f.arq, f.pagina ?? 1); await p.pg.render({ canvasContext: g, viewport: p.pg.getViewport({ scale: k }), background: '#fff' }).promise; await p.fechar(); }
  const q = g.getImageData(0, 0, c.width, c.height).data, a = new Float32Array(c.width * c.height), cor = new Float32Array(a.length); for (let i = 0, j = 0; i < a.length; i++, j += 4) { const r = q[j], s = q[j + 1], t = q[j + 2]; if (Math.max(r, s, t) - Math.min(r, s, t) < 40) a[i] = 1 - (r + s + t) / 765; else cor[i] = 1; } semMoldura(a, c.width, c.height); return { a, cor, W: c.width, H: c.height };
}
// Moldura e margens são iguais em todas as folhas e enganam a comparação: apaga a borda e as linhas quase do tamanho do papel.
function semMoldura(a, W, H) {
  const mx = Math.round(W * 0.02), my = Math.round(H * 0.02), somaL = new Uint32Array(H), somaC = new Uint32Array(W); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (x < mx || y < my || x >= W - mx || y >= H - my) a[i] = 0; else if (a[i] > 0.12) { somaL[y]++; somaC[x]++; } }
  for (let y = 0; y < H; y++) if (somaL[y] > W * 0.7) for (let d = -2; d <= 2; d++) if (y + d >= 0 && y + d < H) a.fill(0, (y + d) * W, (y + d + 1) * W); for (let x = 0; x < W; x++) if (somaC[x] > H * 0.7) for (let y = 0; y < H; y++) for (let d = -2; d <= 2; d++) if (x + d >= 0 && x + d < W) a[y * W + x + d] = 0;
}
// As peças da própria disciplina naquele andar, vistas em planta e cheias, para comparar com o que está colorido na folha.
export function rasterPecas(ms, zs, quadro, passo) {
  const W = Math.ceil((quadro[2] - quadro[0]) / passo), H = Math.ceil((quadro[3] - quadro[1]) / passo), a = new Float32Array(W * H); let n = 0;
  for (const m of ms) { const [ox, oy, oz] = m.origem, c = m.caixas, furos = m.disciplina === 'furos', de = furos ? -1 : -0.3, ate = furos ? 0.9 : 3; for (let i = 0; i < m.classes.length; i++) { const b = i * 6, y0 = c[b + 1] + oy, y1 = c[b + 4] + oy; if (!zs.some((z) => y0 <= z + ate && y1 >= z + de) || (!furos && y1 - y0 > 6)) continue; const x0 = Math.round((c[b] + ox - quadro[0]) / passo), x1 = Math.round((c[b + 3] + ox - quadro[0]) / passo), z0 = Math.round((c[b + 2] + oz - quadro[1]) / passo), z1 = Math.round((c[b + 5] + oz - quadro[1]) / passo); if (x0 < 0 || z0 < 0 || x1 >= W || z1 >= H || (Math.min(x1 - x0, z1 - z0) + 1) * passo > 3) continue; n++; for (let y = z0; y <= z1; y++) a.fill(1, y * W + x0, y * W + x1 + 1); } } return { a, W, H, n };
}
// Contorno, em planta, do que os modelos têm naquele andar.
export function rasterModelos(ms, z, quadro, passo) {
  const W = Math.ceil((quadro[2] - quadro[0]) / passo), H = Math.ceil((quadro[3] - quadro[1]) / passo), a = new Float32Array(W * H); let n = 0;
  for (const m of ms) { const [ox, oy, oz] = m.origem, furos = m.disciplina === 'furos'; for (let i = 0; i < m.classes.length; i++) { const c = m.classes[i]; if (!furos && c !== 1 && c !== 2) continue; const b = i * 6, y0 = m.caixas[b + 1] + oy, y1 = m.caixas[b + 4] + oy; if (furos ? y0 > z + 0.8 || y1 < z - 0.9 : y0 > z + 1.2 || y1 < z + 1.2) continue;
    const X = (v) => Math.round((v + ox - quadro[0]) / passo), Z = (v) => Math.round((v + oz - quadro[1]) / passo), x0 = Math.max(0, X(m.caixas[b])), x1 = Math.min(W - 1, X(m.caixas[b + 3])), z0 = Math.max(0, Z(m.caixas[b + 2])), z1 = Math.min(H - 1, Z(m.caixas[b + 5])); if (x1 < x0 || z1 < z0 || (x1 - x0) * passo > 40 || (z1 - z0) * passo > 40) continue; n++;
    for (let x = x0; x <= x1; x++) a[z0 * W + x] = a[z1 * W + x] = 1; for (let y = z0; y <= z1; y++) a[y * W + x0] = a[y * W + x1] = 1; } } return { a, W, H, n };
}
const potencia = (n) => 2 ** Math.ceil(Math.log2(n));
// Procura o encaixe de uma referência (que começa em `canto`, no mundo) dentro da folha. Devolve o deslocamento e o quanto ele se destaca do segundo melhor.
export function procurar(ref, folha, passo) {
  const W = potencia(Math.max(ref.W, folha.W)), H = potencia(Math.max(ref.H, folha.H)), por = (o) => { const l = linhas(o.a, o.W, o.H, passo), g = new Float32Array(W * H); for (let y = 0; y < o.H; y++) g.set(l.subarray(y * o.W, (y + 1) * o.W), y * W); return g; }, r = por(ref), f = por(folha), c = correlacao(r, f, W, H);
  let p = 0; for (let i = 1; i < c.length; i++) if (c[i] > c[p]) p = i; const px = p % W, py = (p / W) | 0, R = Math.round(1 / passo); let seg = 0; for (let y = 0; y < H; y++) { const dy = Math.min(Math.abs(y - py), H - Math.abs(y - py)); for (let x = 0; x < W; x++) { if (dy <= R && Math.min(Math.abs(x - px), W - Math.abs(x - px)) <= R) continue; const v = c[y * W + x]; if (v > seg) seg = v; } }
  const em = (x, y) => c[((y + H) % H) * W + ((x + W) % W)], sub = (a, b, d) => { const q = a - 2 * b + d; return q < 0 ? Math.max(-0.5, Math.min(0.5, (a - d) / (2 * q))) : 0; }, volta = (v, N, a, b) => (v + Math.min(a, b) / 2 > N ? v - N : v + a <= b || v <= b - a / 2 ? v : v - N);
  const dx = volta(px, W, ref.W, folha.W) + sub(em(px - 1, py), c[p], em(px + 1, py)), dy = volta(py, H, ref.H, folha.H) + sub(em(px, py - 1), c[p], em(px, py + 1)); return { dx, dy, forca: c[p] / Math.sqrt(soma2(r) * soma2(f) || 1), destaque: seg > 0 ? c[p] / seg : 9 };
}

// ---- decisão ----
export function decidir(medidas) { // medidas: [{ d: destaque, n: [x, z], de }]
  const l = [...medidas].sort((a, b) => b.d - a.d), m = l[0]; if (!m) return null; const perto = l.filter((x) => Math.hypot(x.n[0] - m.n[0], x.n[1] - m.n[1]) <= 0.15), longe = l.filter((x) => !perto.includes(x))[0]?.d ?? 0;
  if (m.d >= 1.8 && longe < 1.5) return m; if (perto.length > 1 && m.d >= 1.45 && perto[1].d >= 1.2 && longe < m.d * 0.95) return m; return null;
}
const perc = (l, p) => { const o = Float64Array.from(l).sort(); return o[Math.min(o.length - 1, Math.floor(p * o.length))]; };
// Encaixa todas as folhas sem posição. A cada folha encaixada, ela passa a servir de referência para as próximas.
export async function encaixarTodas({ modelos, folhas }, aviso = () => {}, passo = 0.06) {
  const ms = modelos.map((m) => ({ ...carregar(m), codigo: lerNome(m.nome).codigo ?? (m.disciplina === 'furos' ? 'FUR' : null) })), pavs = ms.flatMap((m) => m.pavs.map((p) => ({ nome: p.nome, z: p.z + m.origem[1] }))).filter((p) => !/GEOREF|TOPOG|ORIGEM/i.test(p.nome)); if (!ms.length || !pavs.length) return;
  const X = [], Z = []; for (const m of ms) for (let i = 0; i < m.classes.length; i++) { X.push((m.caixas[i * 6] + m.caixas[i * 6 + 3]) / 2 + m.origem[0]); Z.push((m.caixas[i * 6 + 2] + m.caixas[i * 6 + 5]) / 2 + m.origem[2]); } const q = [perc(X, 0.003) - 4, perc(Z, 0.003) - 4, perc(X, 0.997) + 4, perc(Z, 0.997) + 4]; if (q[2] - q[0] > 240 || q[3] - q[1] > 240) return;
  const cortes = new Map(), postas = folhas.filter((f) => f.meta?.m && Math.abs(f.meta.m[1]) < 1e-6 && f.meta.m[0] > 0).map((f) => ({ ...f, zs: f.meta.zs ?? [f.meta.z] })), pend = folhas.filter((f) => !f.meta?.m).map((f) => ({ ...f, feitas: new Map() }));
  // Onde há prédio naquele andar: células de 1 m a até 4 m de alguma peça. Deixa de fora o carimbo e os detalhes, que se parecem de folha para folha.
  const mascaras = new Map(), mascara = (zs) => { const k = zs[0].toFixed(1); if (mascaras.has(k)) return mascaras.get(k); const W = Math.ceil(q[2] - q[0]), H = Math.ceil(q[3] - q[1]), a = new Uint8Array(W * H); for (const m of ms) for (let i = 0; i < m.classes.length; i++) { const b = i * 6, c = m.caixas; if (c[b + 1] + m.origem[1] > zs[0] + 3 || c[b + 4] + m.origem[1] < zs[0] - 1) continue; const x0 = c[b] + m.origem[0] - q[0], x1 = c[b + 3] + m.origem[0] - q[0], z0 = c[b + 2] + m.origem[2] - q[1], z1 = c[b + 5] + m.origem[2] - q[1]; for (let z = Math.max(0, Math.floor(z0 - 4)); z <= Math.min(H - 1, z1 + 4); z++) for (let x = Math.max(0, Math.floor(x0 - 4)); x <= Math.min(W - 1, x1 + 4); x++) a[z * W + x] = 1; } const r = { a, W, H }; mascaras.set(k, r); return r; };
  const recortar = (r, n, zs) => { const M = mascara(zs); const x0 = Math.round((q[0] - n[0]) / passo), y0 = Math.round((q[1] - n[1]) / passo), W = Math.ceil((q[2] - q[0]) / passo), H = Math.ceil((q[3] - q[1]) / passo), a = new Float32Array(W * H); for (let y = Math.max(0, -y0); y < H && y + y0 < r.H; y++) for (let x = Math.max(0, -x0); x < W && x + x0 < r.W; x++) if (M.a[Math.min(M.H - 1, (y * passo) | 0) * M.W + Math.min(M.W - 1, (x * passo) | 0)]) a[y * W + x] = r.a[(y + y0) * r.W + x + x0]; return { a, W, H, canto: [n[0] + x0 * passo, n[1] + y0 * passo] }; };
  const corte = async (f) => { if (!cortes.has(f.id)) { if (cortes.size >= 60) cortes.delete(cortes.keys().next().value); const pagina = f.meta.pagina ?? 1, r = await rasterFolha({ ...(await folhaDe(f, pagina)), imagem: null }, f.meta.m[0] / PT, passo); cortes.set(f.id, recortar(r, f.meta.n, f.zs)); } return cortes.get(f.id); };
  // Medidas e textos da folha, lidos do PDF uma vez só.
  const folhaDe = async (f, pagina = 1) => { if (f.lida) return f.lida; const p = await abrirPdf(f.arq, pagina); f.lida = { arq: f.arq, pagina, leve: f.leve ? join(f.leve, 'f' + pagina) : null, W: p.W, H: p.H, titulo: p.titulo, quadro: p.quadro, escalas: p.escalas, plantas: p.textos.filter((t) => /PLANTA/i.test(t) && !/CHAVE|SITUA|LOCALIZ|IMPLANTA/i.test(t) && t.length < 110) }; await p.fechar(); return f.lida; };
  const comum = pend.length ? [...new Set(postas.map((f) => Math.round(f.meta.m[0] / PT)))] : []; let falta = pend;
  for (let volta = 0; volta < 3 && falta.length; volta++) {
    const antes = postas.length, sobra = []; for (const f of falta) { let feito = null, motivo = '', posta = null; try {
      const p = { ...(await folhaDe(f)), imagem: null }; f.zs ??= cotasDaFolha([p.titulo, ...p.plantas, f.nome], pavs, p.quadro); if (!f.zs.length) motivo = 'andar';
      else for (const e of (p.escalas.length ? p.escalas : comum.length ? comum : [50, 75, 100]).slice(0, 3)) {
        const r = await rasterFolha(p, e, passo), med = f.feitas.get(e) ?? f.feitas.set(e, []).get(e), mede = (ref, alvo, de) => { const x = procurar(ref, { a: alvo, W: r.W, H: r.H }, passo), c = ref.canto ?? q; med.push({ d: x.destaque, n: [c[0] - x.dx * passo, c[1] - x.dy * passo], de }); return decidir(med); }, zs = f.zs.filter((z) => z - f.zs[0] < 1.3); let v = null, n0 = null; const nitida = async () => (n0 ??= p.leve ? await rasterFolha({ ...p, leve: null }, e, passo) : r); // contra o modelo vale o PDF: a imagem pronta desbota as linhas finas
       
        const cod = lerNome(f.nome).codigo, meus = ms.filter((m) => m.codigo === cod); if (!volta && meus.length) { const pc = rasterPecas(meus, zs, q, passo); if (pc.n > 1) v = mede(pc, (await nitida()).cor, 'modelo'); }
        const dist = (g) => Math.min(...g.zs.flatMap((a) => zs.map((b) => Math.abs(a - b)))), viz = postas.filter((g) => !med.some((m) => m.de === g.id)).map((g) => [dist(g), g]).sort((a, b) => a[0] - b[0]), mesmo = viz.filter(([d]) => d < 0.7).slice(0, 3), outro = viz.filter(([d]) => d >= 0.7).slice(0, 2); for (const [, g] of [...mesmo, ...outro]) { if (v) break; v = mede(await corte(g), r.a, g.id); }
        if (!v && !volta) { const est = ms.filter((m) => ['estrutura', 'arq', 'arquitetura', 'alvenaria'].includes(m.disciplina)); for (const z of est.length ? zs.slice(0, 1) : []) { const c = rasterModelos(est, z, q, passo); if (c.n > 8 && !v) v = mede(c, (await nitida()).a, 'contorno'); } }
        if (v) { feito = { z: f.zs[0], zs: f.zs, pagina: 1, m: [e * PT, 0], n: v.n.map((x) => +x.toFixed(4)), ...(p.titulo ? { titulo: p.titulo } : {}), auto: +v.d.toFixed(2) }; posta = recortar(r, feito.n, f.zs); break; } } } catch (x) { motivo = 'erro: ' + String(x.message).slice(0, 120); }
      if (feito) { const g = { ...f, meta: { ...f.meta, ...feito } }; postas.push(g); cortes.set(f.id, posta); aviso({ id: f.id, nome: f.nome, meta: feito }); } else if (motivo) aviso({ id: f.id, nome: f.nome, motivo }); else sobra.push(f); }
    falta = sobra; if (postas.length === antes) break; }
  for (const f of falta) aviso({ id: f.id, nome: f.nome, motivo: 'encaixe', melhor: +Math.max(0, ...[...f.feitas.values()].flat().map((m) => m.d)).toFixed(2), ...(process.env.MEDIDAS ? { medidas: [...f.feitas.values()].flat().map((m) => [m.de, +m.d.toFixed(2), ...m.n.map((v) => +v.toFixed(2))]) } : {}) });
}
if (process.argv[1]?.endsWith('encaixar.mjs') && process.argv[2]) { await encaixarTodas(JSON.parse(readFileSync(process.argv[2], 'utf8')), (x) => process.stdout.write(JSON.stringify(x) + '\n')); process.exit(0); }
