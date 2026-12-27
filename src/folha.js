// Prancha encaixada no modelo por dois pontos. Coordenadas da folha em pontos (1/72"), y para baixo. Base comum do PDF e da versão leve.
const MM_PT = 25.4 / 72;
const zerar = (c) => { if (c) c.width = c.height = 0; }; // o iPhone tem um limite de memória para desenhos e só devolve depois: o que não serve mais é esvaziado na hora
export class Folha {
  constructor(W, H) { this.W = W; this.H = H; this.m = [1, 0]; this.n = [0, 0]; this.det = null; }
  encaixar(folha, modelo) { this.colocar(...encaixe(folha, modelo)); }
  colocar(m, n) { if (m.join() !== this.m.join() || n.join() !== this.n.join()) this.achado = null; this.m = m; this.n = n; }
  get escala() { return Math.round((Math.hypot(...this.m) * 1000) / MM_PT); }
  paraModelo(x, y) { const [r, i] = this.m; return [r * x - i * y + this.n[0], i * x + r * y + this.n[1]]; }
  paraFolha(x, z) { const [r, i] = this.m, q = r * r + i * i, a = x - this.n[0], b = z - this.n[1]; return [(r * a + i * b) / q, (r * b - i * a) / q]; }
  cantos() { return [[0, 0], [this.W, 0], [this.W, this.H], [0, this.H]].map((c) => this.paraModelo(...c)); }
  // Trecho da folha coberto por um polígono do modelo: [x, y, largura, altura] ou null se cair fora.
  area(pontos) { const f = pontos.map((c) => this.paraFolha(...c)), xs = f.map((c) => c[0]), ys = f.map((c) => c[1]), x = Math.max(0, Math.min(...xs)), y = Math.max(0, Math.min(...ys)), w = Math.min(this.W, Math.max(...xs)) - x, h = Math.min(this.H, Math.max(...ys)) - y; return w > 0 && h > 0 ? [x, y, w, h] : null; }
  // Redesenha em alta só o trecho visível: texto e cotas pequenas ficam nítidos no zoom.
  // "ocupado": o andar ainda está chegando. Se a visão geral já serve para ler, o detalhe espera por ele; quem aproximou de verdade recebe na hora.
  async detalhar(cantosTela, pxPorMetro, ocupado) {
    const a = this.area(cantosTela); if (!a) return; const [x, y, w, h] = a, k = Math.min(pxPorMetro * Math.hypot(...this.m), 2600 / Math.max(w, h), this.kMax ?? 1e9); const nit = k / (this.base.width / this.W); if (nit <= 1.15 || (ocupado && this.longe && nit < 2.2)) return this.porDet(null);
    const c = await this.trecho(x, y, w, h, k, true); if (c) this.porDet({ c, x, y, w, h });
  }
  porDet(d) { zerar(this.det?.c); this.det = d; }
  // Recorta o trecho da folha que cobre a área do modelo, para estender no piso do 3D.
  async recorte([x0, z0, x1, z1], maxPx, maxArea = 11e6) {
    const a = this.area([[x0, z0], [x1, z0], [x1, z1], [x0, z1]]); if (!a) return null; const [x, y, w, h] = a, k = Math.min(maxPx / Math.max(w, h), Math.sqrt(maxArea / (w * h)), 145 * Math.hypot(...this.m), this.kMax ?? 1e9), tela = await this.trecho(x, y, w, h, k, false); if (!tela) return null; // a folha foi fechada no meio
    return { tela, cantos: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map((c) => this.paraModelo(...c)), uv: [[0, 1], [1, 1], [1, 0], [0, 0]] };
  }
  // Acha a planta do prédio dentro da folha: a maior mancha de desenho na área do modelo, sem carimbo, legenda e moldura.
  // Serve para enquadrar grande na tela do celular. Devolve [x0, z0, x1, z1] no modelo.
  // `pecas`: centros das peças do andar. Com elas, vale a mancha que tem mais peças dentro (numa torre, a legenda pode ser maior que a planta).
  foco(area, pecas = []) {
    if (this.achado) return this.achado; const [x0, z0, x1, z1] = area, C = 0.25, nx = Math.ceil((x1 - x0) / C), nz = Math.ceil((z1 - z0) / C), c = document.createElement('canvas'), Q = 4; c.width = nx * Q; c.height = nz * Q; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    const [r, i] = this.m, s = Q / C; g.setTransform(r * s, i * s, -i * s, r * s, (this.n[0] - x0) * s, (this.n[1] - z0) * s); const sm = this.semMoldura(); g.drawImage(sm, 0, 0, this.W, this.H); zerar(sm); const cw = c.width, chh = c.height, d = g.getImageData(0, 0, cw, chh).data; zerar(c); const tinta = new Uint8Array(nx * nz), cheia = new Uint8Array(nx * nz);
    for (let y = 0; y < chh; y++) for (let x = 0; x < cw; x++) { const o = (y * cw + x) * 4; if (Math.min(d[o], d[o + 1], d[o + 2]) < 200) tinta[((y / Q) | 0) * nx + ((x / Q) | 0)]++; }
    for (let y = 0; y < nz; y++) for (let x = 0; x < nx; x++) if (tinta[y * nx + x]) for (let b = Math.max(0, y - 1); b <= Math.min(nz - 1, y + 1); b++) for (let a = Math.max(0, x - 1); a <= Math.min(nx - 1, x + 1); a++) cheia[b * nx + a] = 1;
    const pc = pecas.map(([x, z]) => [(x - x0) / C, (z - z0) / C]); let melhor = null; const visto = new Uint8Array(nx * nz); for (let p = 0; p < cheia.length; p++) { if (!cheia[p] || visto[p]) continue; const pilha = [p]; visto[p] = 1; let n = 0, a = 1e9, b = 1e9, u = -1, v = -1; while (pilha.length) { const q = pilha.pop(), x = q % nx, y = (q / nx) | 0; if (tinta[q]) n++; if (x < a) a = x; if (x > u) u = x; if (y < b) b = y; if (y > v) v = y; for (const [k, ok] of [[q - 1, x > 0], [q + 1, x < nx - 1], [q - nx, y > 0], [q + nx, y < nz - 1]]) if (ok && cheia[k] && !visto[k]) { visto[k] = 1; pilha.push(k); } } let q = 0; if (pc.length && n > 200) for (const [x, y] of pc) if (x >= a - 2 && x <= u + 2 && y >= b - 2 && y <= v + 2) q++; if (!melhor || q > melhor.q || (q === melhor.q && n > melhor.n)) melhor = { q, n, a, b, u, v }; }
    if (!melhor || (melhor.u - melhor.a) * C < 6 || (melhor.v - melhor.b) * C < 6) return (this.achado = area); return (this.achado = [x0 + melhor.a * C, z0 + melhor.b * C, x0 + (melhor.u + 1) * C, z0 + (melhor.v + 1) * C]);
  }
  // A moldura encosta em tudo e juntaria a planta com a legenda numa mancha só: apaga a borda do papel e as linhas quase do tamanho dele.
  semMoldura() {
    const W = Math.min(1600, this.base.width), H = Math.round((W * this.H) / this.W), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, W, H); g.imageSmoothingQuality = 'high'; g.drawImage(this.base, 0, 0, W, H);
    const d = g.getImageData(0, 0, W, H).data, L = new Uint32Array(H), C = new Uint32Array(W), mx = Math.round(W * 0.02), my = Math.round(H * 0.02); for (let y = my; y < H - my; y++) for (let x = mx; x < W - mx; x++) { const o = (y * W + x) * 4; if (d[o] + d[o + 1] + d[o + 2] < 670) { L[y]++; C[x]++; } }
    g.fillRect(0, 0, W, my); g.fillRect(0, H - my, W, my); g.fillRect(0, 0, mx, H); g.fillRect(W - mx, 0, mx, H); L.forEach((n, y) => n > W * 0.7 && g.fillRect(0, y - 2, W, 5)); C.forEach((n, x) => n > H * 0.7 && g.fillRect(x - 2, 0, 5, H)); return c;
  }
  fechar() { this.porDet(null); }
}
export function encaixe([[ax, ay], [bx, by]], [[cx, cz], [dx, dz]]) { const px = bx - ax, py = by - ay, qx = dx - cx, qz = dz - cz, q = px * px + py * py; if (q < 1 || Math.hypot(qx, qz) < 0.2) throw new Error('Os dois pontos estão perto demais.'); const m = [(qx * px + qz * py) / q, (qz * px - qx * py) / q]; return [m, [cx - (m[0] * ax - m[1] * ay), cz - (m[1] * ax + m[0] * ay)]]; }
