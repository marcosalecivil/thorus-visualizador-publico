// Prancha lida direto do PDF, no próprio aparelho. Usada enquanto o servidor ainda não preparou a versão leve.
import * as pdfjs from 'pdfjs-dist';
import trabalhador from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { Folha } from './folha.js';
export { encaixe } from './folha.js';
pdfjs.GlobalWorkerOptions.workerSrc = trabalhador;
export class Prancha extends Folha {
  static async abrir(bytes, pagina = 1) {
    const b = new URL('pdfjs/', document.baseURI).href, doc = await pdfjs.getDocument({ data: new Uint8Array(bytes.slice(0)), isEvalSupported: false, standardFontDataUrl: b + 'standard_fonts/', wasmUrl: b + 'wasm/', cMapUrl: b + 'cmaps/', cMapPacked: true }).promise;
    const n = Math.min(pagina, doc.numPages), pg = await doc.getPage(n), v = pg.getViewport({ scale: 1 }), p = Object.assign(new Prancha(v.width, v.height), { doc, pg, paginas: doc.numPages, pagina: n });
    p.base = await p.trecho(0, 0, p.W, p.H, Math.min((matchMedia('(max-width:820px)').matches ? 2000 : 3000) / Math.max(p.W, p.H), 4)); return p;
  }
  // Com "troca", um pedido novo cancela o anterior (zoom da planta); sem, desenha em separado (piso do 3D).
  async trecho(x, y, w, h, k, troca) {
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); if (troca) this.tarefa?.cancel();
    const t = this.pg.render({ canvas: c, viewport: this.pg.getViewport({ scale: k }), transform: [1, 0, 0, 1, -x * k, -y * k], background: '#fff' }); if (troca) this.tarefa = t; await t.promise; if (this.tarefa === t) this.tarefa = null; return c;
  }
  fechar() { this.tarefa?.cancel(); this.doc.loadingTask?.destroy(); }
}
