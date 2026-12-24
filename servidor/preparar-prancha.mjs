// Prancha leve: desenha o PDF uma vez no servidor e guarda em imagens, para abrir rápido no celular.
// Saída: um arquivo por página, "f<página>" = [tamanho do cabeçalho][cabeçalho JSON][visão geral][ladrilhos do detalhe], tudo em WebP.
// Uso: node servidor/preparar-prancha.mjs entrada.pdf pasta-saida
import { readFileSync, writeFileSync, mkdirSync, renameSync, rmSync } from 'node:fs'; import { join, dirname } from 'node:path'; import { createRequire } from 'node:module';
import { tituloFolha } from '../src/titulo.js'; import { createCanvas } from '@napi-rs/canvas'; import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
const [, , entrada, saida] = process.argv, LADO = 1024, GERAL = 2000, DETALHE = +(process.env.DETALHE ?? 2.6), Q = +(process.env.QUALIDADE ?? 62), MAX_PAG = 30;
const base = join(dirname(createRequire(import.meta.url).resolve('pdfjs-dist/package.json')), '/'), t0 = Date.now();
const doc = await getDocument({ data: new Uint8Array(readFileSync(entrada)), verbosity: 0, isEvalSupported: false, standardFontDataUrl: base + 'standard_fonts/', wasmUrl: base + 'wasm/', cMapUrl: base + 'cmaps/', cMapPacked: true }).promise;
const parte = saida + '.parte'; rmSync(parte, { recursive: true, force: true }); mkdirSync(parte, { recursive: true }); let soma = 0, nl = 0, titulo = '';
for (let n = 1; n <= Math.min(doc.numPages, MAX_PAG); n++) {
  const pg = await doc.getPage(n); if (n === 1) titulo = tituloFolha((await pg.getTextContent()).items); const v1 = pg.getViewport({ scale: 1 }), k = Math.min(DETALHE, 12000 / Math.max(v1.width, v1.height)), v = pg.getViewport({ scale: k }), c = createCanvas(Math.ceil(v.width), Math.ceil(v.height)), g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); await pg.render({ canvasContext: g, viewport: v, background: '#fff' }).promise;
  const kg = Math.min(1, GERAL / Math.max(c.width, c.height)), r = createCanvas(Math.round(c.width * kg), Math.round(c.height * kg)), rg = r.getContext('2d'); rg.imageSmoothingQuality = 'high'; rg.drawImage(c, 0, 0, r.width, r.height);
  const pedacos = [await r.encode('webp', 80)], lad = []; let o = pedacos[0].length;
  for (let y = 0; y * LADO < c.height; y++) for (let x = 0; x * LADO < c.width; x++) {
    const w = Math.min(LADO, c.width - x * LADO), h = Math.min(LADO, c.height - y * LADO), d = new Uint32Array(g.getImageData(x * LADO, y * LADO, w, h).data.buffer); if (d.every((p) => p === 0xffffffff)) continue; // trecho em branco não precisa de imagem
    const q = createCanvas(w, h); q.getContext('2d').drawImage(c, x * LADO, y * LADO, w, h, 0, 0, w, h); const b = await q.encode('webp', Q); lad.push([x, y, w, h, o, b.length]); pedacos.push(b); o += b.length;
  }
  const cab = Buffer.from(JSON.stringify({ v: 1, W: v1.width, H: v1.height, paginas: doc.numPages, pagina: n, k, lado: LADO, geral: [r.width, r.height, 0, pedacos[0].length], lad })), t = Buffer.alloc(4); t.writeUInt32LE(cab.length);
  const f = Buffer.concat([t, cab, ...pedacos]); writeFileSync(join(parte, 'f' + n), f); soma += f.length; nl += lad.length; pg.cleanup();
}
writeFileSync(join(parte, 'indice'), JSON.stringify({ versao: 1, paginas: doc.numPages, titulo })); rmSync(saida, { recursive: true, force: true }); renameSync(parte, saida);
console.log(JSON.stringify({ paginas: doc.numPages, MB: +(soma / 1048576).toFixed(2), ladrilhos: nl, segundos: +((Date.now() - t0) / 1000).toFixed(1), memoriaMB: Math.round(process.resourceUsage().maxRSS / 1024) })); process.exit(0);
