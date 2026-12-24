// Prancha já preparada em imagens pelo servidor (servidor/preparar-prancha.mjs): mostra a visão geral na hora e busca só os pedaços do trecho em zoom.
import { Folha } from './folha.js';
const GUARDA = 14; // pedaços abertos na memória (4 MB cada)
export class PranchaLeve extends Folha {
  static async abrir({ cab, geral, resto }) { const p = Object.assign(new PranchaLeve(cab.W, cab.H), { cab, resto, paginas: cab.paginas, pagina: cab.pagina, kMax: cab.k * 1.5, abertos: new Map(), vez: 0 }); p.base = await createImageBitmap(geral); return p; }
  async trecho(x, y, w, h, k, troca) {
    const vez = troca ? ++this.vez : 0, { lad, lado, k: kd } = this.cab, c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.setTransform(k, 0, 0, k, -x * k, -y * k);
    if (k <= (this.base.width / this.W) * 1.15) { g.drawImage(this.base, 0, 0, this.W, this.H); return c; }
    const usa = lad.filter(([a, b, u, v]) => (a * lado) / kd < x + w && (a * lado + u) / kd > x && (b * lado) / kd < y + h && (b * lado + v) / kd > y), pacote = await this.resto;
    for (const l of usa) { if (this.fechada || (troca && vez !== this.vez)) return null; const [a, b, u, v] = l, im = await this.pedaco(l, pacote, troca); if (this.fechada) return null; g.drawImage(im, (a * lado) / kd, (b * lado) / kd, u / kd, v / kd); if (!troca && !this.abertos.has(l)) im.close(); }
    return troca && vez !== this.vez ? null : c;
  }
  async pedaco(l, pacote, guardar) {
    const g = this.abertos.get(l); if (g) { this.abertos.delete(l); this.abertos.set(l, g); return g; } const im = await createImageBitmap(pacote.slice(l[4], l[4] + l[5], 'image/webp')); if (!guardar) return im;
    if (this.abertos.has(l)) { im.close(); return this.abertos.get(l); } this.abertos.set(l, im); while (this.abertos.size > GUARDA) { const [k, v] = this.abertos.entries().next().value; this.abertos.delete(k); v.close(); } return im;
  }
  fechar() { this.fechada = true; for (const v of this.abertos.values()) v.close(); this.abertos.clear(); this.base.close?.(); }
}
