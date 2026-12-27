// Prancha lida direto do PDF, no próprio aparelho. Usada enquanto o servidor ainda não preparou a versão leve.
// A edição "legacy" traz o que falta em navegador de alguns anos atrás. O leitor entra como "worker" do projeto para ser convertido junto com o resto: do jeito que vem, um iPad com iPadOS 15 não o abre.
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.min.mjs';
import Leitor from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker';
import { Folha } from './folha.js';
export { encaixe } from './folha.js';
// Um leitor só para todas as pranchas abertas, e nosso: entregue à biblioteca como "workerPort", fechar uma prancha desligava o leitor das outras.
const motor = new Leitor(), leitor = pdfjs.PDFWorker.create({ port: motor }), quebrou = new Promise((_, nao) => motor.addEventListener('error', () => nao(new Error('o leitor de PDF não abriu neste navegador.')))); quebrou.catch(() => {});
const PORQUE = { PasswordException: 'o PDF está protegido por senha.', InvalidPDFException: 'o arquivo PDF está com defeito.' };
export class Prancha extends Folha {
  static async abrir(bytes, pagina = 1) {
    const b = new URL('pdfjs/', document.baseURI).href, doc = await Promise.race([quebrou, pdfjs.getDocument({ worker: leitor, data: new Uint8Array(bytes.slice(0)), isEvalSupported: false, standardFontDataUrl: b + 'standard_fonts/', wasmUrl: b + 'wasm/', cMapUrl: b + 'cmaps/', cMapPacked: true }).promise.catch((e) => { throw new Error(PORQUE[e.name] ?? e.message, { cause: e }); })]);
    const n = Math.min(pagina, doc.numPages), pg = await doc.getPage(n), v = pg.getViewport({ scale: 1 }), p = Object.assign(new Prancha(v.width, v.height), { doc, pg, paginas: doc.numPages, pagina: n });
    p.base = await p.trecho(0, 0, p.W, p.H, Math.min((matchMedia('(max-width:820px)').matches ? 2000 : 3000) / Math.max(p.W, p.H), 4)); return p;
  }
  // Com "troca", um pedido novo cancela o anterior (zoom da planta); sem, desenha em separado (piso do 3D).
  async trecho(x, y, w, h, k, troca) {
    const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); if (troca) this.tarefa?.cancel();
    const t = this.pg.render({ canvas: c, viewport: this.pg.getViewport({ scale: k }), transform: [1, 0, 0, 1, -x * k, -y * k], background: '#fff' }); if (troca) this.tarefa = t; await t.promise.catch((e) => { c.width = c.height = 0; throw e; }); if (this.tarefa === t) this.tarefa = null; return c;
  }
  fechar() { super.fechar(); this.base.width = this.base.height = 0; this.tarefa?.cancel(); this.doc.loadingTask?.destroy().catch(() => {}); }
}
