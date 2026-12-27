// Prancha já preparada em imagens pelo servidor (servidor/preparar-prancha.mjs): mostra a visão geral na hora e busca só os pedaços do trecho em zoom.
import { Folha } from './folha.js'; const largar = (c) => { c.width = c.height = 0; return null; }; // desenho abandonado não fica ocupando memória
const GUARDA = 14; // pedaços abertos na memória (4 MB cada)
export class PranchaLeve extends Folha {
  static async abrir({ cab, geral, resto, fatia }) { const p = Object.assign(new PranchaLeve(cab.W, cab.H), { cab, resto, fatia, paginas: cab.paginas, pagina: cab.pagina, kMax: cab.k * 1.5, abertos: new Map(), vez: 0 }); p.base = await createImageBitmap(geral); return p; }
  async trecho(x, y, w, h, k, troca) {
    const vez = troca ? ++this.vez : 0, { lad, lado, k: kd } = this.cab, c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.setTransform(k, 0, 0, k, -x * k, -y * k);
    if (k <= (this.base.width / this.W) * 1.15) { g.drawImage(this.base, 0, 0, this.W, this.H); return c; }
    const usa = lad.filter(([a, b, u, v]) => (a * lado) / kd < x + w && (a * lado + u) / kd > x && (b * lado) / kd < y + h && (b * lado + v) / kd > y), ler = await this.fonte(usa, troca).catch((e) => { largar(c); throw e; });
    for (const l of usa) { if (this.fechada || (troca && vez !== this.vez)) return largar(c); const [a, b, u, v] = l, im = await this.pedaco(l, ler, troca); if (this.fechada) return largar(c); g.drawImage(im, (a * lado) / kd, (b * lado) / kd, u / kd, v / kd); if (!troca && !this.abertos.has(l)) im.close(); }
    return troca && vez !== this.vez ? largar(c) : c;
  }
  get longe() { return !!this.fatia && !this.veio; } // o detalhe ainda não está no aparelho
  // Quem aproxima a folha recebe só os pedaços à vista: os que são vizinhos no arquivo vêm num pedido só. O piso do 3D, ou uma vista que já pega quase tudo, usa a folha inteira.
  async fonte(usa, perto) {
    const l = usa.filter((x) => !this.abertos.has(x)).sort((a, b) => a[4] - b[4]), soma = (q) => q.reduce((s, x) => s + x[5], 0); if (!perto || !this.fatia || soma(l) > soma(this.cab.lad) * 0.6) { const p = await this.resto(); this.veio = true; return (x) => p.slice(x[4], x[4] + x[5], 'image/webp'); }
    const g = [], m = new Map(); for (const x of l) { const u = g.at(-1); if (u && x[4] - u.fim < 30000) { u.fim = x[4] + x[5]; u.l.push(x); } else g.push({ ini: x[4], fim: x[4] + x[5], l: [x] }); }
    await Promise.all(g.map(async ({ ini, fim, l: q }) => { const b = await this.fatia(ini, fim - ini); for (const x of q) m.set(x, b.slice(x[4] - ini, x[4] - ini + x[5], 'image/webp')); })); return (x) => m.get(x);
  }
  async pedaco(l, ler, guardar) {
    const g = this.abertos.get(l); if (g) { this.abertos.delete(l); this.abertos.set(l, g); return g; } const im = await createImageBitmap(ler(l)); if (!guardar) return im;
    if (this.abertos.has(l)) { im.close(); return this.abertos.get(l); } this.abertos.set(l, im); while (this.abertos.size > GUARDA) { const [k, v] = this.abertos.entries().next().value; this.abertos.delete(k); v.close(); } return im;
  }
  fechar() { super.fechar(); this.fechada = true; for (const v of this.abertos.values()) v.close(); this.abertos.clear(); this.base.close?.(); }
}
