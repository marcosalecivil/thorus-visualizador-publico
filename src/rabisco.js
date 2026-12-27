// Riscar em cima da foto ou da vista: seta, círculo e recado à mão, com o dedo.
import { h } from './ui.js';
// Abre a foto pelo <img>: respeita a posição em que foi tirada, aguenta as de 50 a 200 megapixels e funciona em aparelho antigo.
export const abrirImagem = async (b) => { const m = new Image(), u = URL.createObjectURL(b); try { await new Promise((ok, nao) => { m.onload = ok; m.onerror = () => nao(new Error('Não consegui ler esta foto.')); m.src = u; }); return m; } finally { URL.revokeObjectURL(u); } };
export const paraJpeg = (c, q) => new Promise((ok, nao) => c.toBlob((b) => (b ? ok(b) : nao(new Error('Faltou memória no aparelho para esta foto.'))), 'image/jpeg', q));
const CORES = [['#E0261F', 'Vermelho'], ['#1D5FD6', 'Azul'], ['#FFC21A', 'Amarelo']];
export async function rabiscar(blob) {
  const b = await abrirImagem(blob), c = h('canvas', { width: b.naturalWidth, height: b.naturalHeight }), g = c.getContext('2d'), riscos = []; let cor = CORES[0][0], atual = null; const L = Math.max(4, Math.max(c.width, c.height) / 190);
  const pintar = () => { g.drawImage(b, 0, 0); g.lineCap = g.lineJoin = 'round'; for (const r of riscos) for (const [w, s] of [[L * 1.9, '#ffffffcc'], [L, r.cor]]) { g.lineWidth = w; g.strokeStyle = s; g.beginPath(); r.p.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); if (r.p.length === 1) g.lineTo(r.p[0][0] + 0.1, r.p[0][1]); g.stroke(); } }; pintar();
  const em = (e) => { const q = c.getBoundingClientRect(); return [((e.clientX - q.left) / q.width) * c.width, ((e.clientY - q.top) / q.height) * c.height]; };
  c.addEventListener('pointerdown', (e) => { if (atual) return; c.setPointerCapture(e.pointerId); atual = { id: e.pointerId, cor, p: [em(e)] }; riscos.push(atual); pintar(); });
  c.addEventListener('pointermove', (e) => { if (atual?.id !== e.pointerId) return; atual.p.push(em(e)); pintar(); }); for (const t of ['pointerup', 'pointercancel']) c.addEventListener(t, (e) => { if (atual?.id === e.pointerId) atual = null; });
  return new Promise((ok) => {
    const sair = (r) => { tela.remove(); removeEventListener('keydown', esc, true); ok(r); }, esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); sair(null); } }, cores = CORES.map(([k, n]) => { const x = h('button', { className: 'cor', 'aria-label': n, 'aria-pressed': k === cor, onclick: () => { cor = k; cores.forEach((y) => y.setAttribute('aria-pressed', y === x)); } }); x.style.background = k; return x; });
    const tela = h('div', { className: 'risco', role: 'dialog', 'aria-label': 'Riscar na imagem' }, h('p', {}, 'Risque com o dedo onde está o ajuste'), h('div', { className: 'tela' }, c), h('div', { className: 'acoes' }, ...cores, h('button', { className: 'bt borda', onclick: () => { riscos.pop(); pintar(); } }, 'Desfazer'), h('button', { className: 'bt borda', 'data-cancelar': '', onclick: () => sair(null) }, 'Cancelar'), h('button', { className: 'bt cheio', onclick: () => (riscos.length ? paraJpeg(c, 0.86).then(sair, () => sair(null)) : sair(null)) }, 'Pronto')));
    document.body.append(tela); addEventListener('keydown', esc, true);
  });
}
// Retrato da vista com o alfinete no ponto tocado.
export const comAlfinete = ({ c, p, q = 1 }) => { if (p) { const g = c.getContext('2d'), r = 15 * q; g.lineWidth = 4 * q; g.beginPath(); g.arc(p[0], p[1], r, 0, 7); g.strokeStyle = '#fff'; g.stroke(); g.lineWidth = 2.4 * q; g.strokeStyle = '#E0261F'; g.stroke(); g.beginPath(); g.arc(p[0], p[1], 3.5 * q, 0, 7); g.fillStyle = '#E0261F'; g.fill(); } return paraJpeg(c, 0.84); };
