// Mouse, trackpad e monitor: o que muda de um computador para outro fica resolvido aqui.
// Roda: o Firefox conta em linhas, os outros em pontos. Pinça no trackpad chega como roda com ctrl, em passos bem menores.
export const roda = (e) => Math.exp(-Math.max(-240, Math.min(240, e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 240 : 1))) * (e.ctrlKey && !e.deltaMode && Math.abs(e.deltaY) < 50 ? 0.01 : 0.0015));
// No Safari do Mac a pinça não vira roda: é um gesto próprio. No iPhone e no iPad os dedos já são tratados um a um.
export function pinca(el, f) { if (navigator.maxTouchPoints) return; let s = 1; el.addEventListener('gesturestart', (e) => { e.preventDefault(); s = 1; }); el.addEventListener('gesturechange', (e) => { e.preventDefault(); f(e.scale / s, e.clientX, e.clientY); s = e.scale; }); }
// Filas que não cabem na largura: com mouse comum, a roda corre de lado; a borda apagada mostra que há mais para aquele lado.
export function rolarDeLado(e) {
  const marcar = () => { const s = e.scrollWidth - e.clientWidth; e.dataset.resto = s < 4 ? '' : [e.scrollLeft > 3 && 'antes', e.scrollLeft < s - 3 && 'depois'].filter(Boolean).join(' '); }; new ResizeObserver(marcar).observe(e); new MutationObserver(marcar).observe(e, { childList: true }); e.addEventListener('scroll', marcar, { passive: true }); marcar();
}
addEventListener('wheel', (e) => { const r = !e.ctrlKey && Math.abs(e.deltaY) > Math.abs(e.deltaX) && e.target.closest?.('.linha,.rolo,.abas,.fila,.estado-vista'); if (!r || r.scrollWidth - r.clientWidth < 4) return; const x = r.scrollLeft; r.scrollLeft += e.deltaY * (e.deltaMode ? 33 : 1); if (r.scrollLeft !== x) e.preventDefault(); /* chegou na ponta: a roda volta a rolar o painel */ }, { passive: false });
// Um toque só vale uma vez: se ele abriu alguma coisa bem embaixo do dedo (a lista de andares, um painel), o clique que o navegador manda em seguida cairia num botão que a pessoa nem viu.
let desceu = null; addEventListener('pointerdown', (e) => (desceu = e.pointerType === 'mouse' ? null : e.target), true);
addEventListener('click', (e) => { const d = desceu; if (!e.detail) return; desceu = null; if (d?.isConnected && !d.contains(e.target) && !e.target.contains(d)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
// Janela arrastada para um monitor com outra nitidez não muda de tamanho: só este aviso existe.
export const aoMudarNitidez = (f) => { const ouvir = () => matchMedia(`(resolution:${devicePixelRatio}dppx)`).addEventListener('change', () => { ouvir(); f(); }, { once: true }); try { ouvir(); } catch { /* navegador antigo: acerta quando a janela mudar de tamanho */ } };
