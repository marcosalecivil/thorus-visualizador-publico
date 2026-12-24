// Olhar girando o próprio aparelho e, se a pessoa quiser, com a câmera atrás do modelo.
import * as T from 'three'; import { avisar } from './ui.js';
export function criarAparelho(cena, { mudou }) {
  let ligado = false, desvio = null, video = null, veio = 0; const Z = new T.Vector3(0, 0, 1), Q90 = new T.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), eu = new T.Euler(), q = new T.Quaternion(), qt = new T.Quaternion(), rad = Math.PI / 180;
  function gira(e) {
    if (e.alpha == null || cena.modo !== 'ambiente' || cena.voo) return; veio = performance.now(); const tela = (screen.orientation?.angle ?? window.orientation ?? 0) * rad; eu.set(e.beta * rad, e.alpha * rad, -e.gamma * rad, 'YXZ'); q.setFromEuler(eu).multiply(Q90).multiply(qt.setFromAxisAngle(Z, -tela)); eu.setFromQuaternion(q, 'YXZ');
    const giro = -eu.y; desvio ??= (cena.giro ?? 0) - giro; cena.giro = giro + desvio; cena.inclina = Math.max(-1.5, Math.min(1.5, eu.x)); eu.set(eu.x, -cena.giro, eu.z, 'YXZ'); cena.cam.quaternion.setFromEuler(eu); cena.pedir(); cena.aoMover();
  }
  async function ligar() {
    if (typeof DeviceOrientationEvent === 'undefined') return avisar('Este aparelho não informa o movimento.'); try { if (DeviceOrientationEvent.requestPermission && (await DeviceOrientationEvent.requestPermission()) !== 'granted') return avisar('Sem permissão para usar o movimento do aparelho.'); } catch { return avisar('O navegador não liberou o movimento do aparelho nesta página.'); }
    if (cena.modo !== 'ambiente') return avisar('Entre primeiro no local: toque nele na planta.'); ligado = true; desvio = null; veio = 0; addEventListener('deviceorientation', gira); mudou(); setTimeout(() => { if (ligado && !veio) { desligar(); avisar('O aparelho não enviou o movimento. Arraste com o dedo para olhar.'); } }, 1800);
  }
  function desligar() { ligado = false; removeEventListener('deviceorientation', gira); fecharCamera(); mudou(); }
  // Arrastar com o dedo continua valendo: serve para alinhar o modelo com o que se vê.
  const alinhar = (dx) => { if (!ligado || desvio == null) return false; desvio -= dx * 0.004; return true; };
  async function camera() {
    if (video) return fecharCamera(), mudou(); if (!navigator.mediaDevices?.getUserMedia) return avisar('A câmera só abre em endereço seguro (https).'); let s; try { s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }); } catch { return avisar('O navegador não liberou a câmera nesta página.'); }
    video = document.createElement('video'); video.playsInline = video.muted = true; video.srcObject = s; video.className = 'camera'; cena.canvas.before(video); await video.play().catch(() => {}); document.body.dataset.camera = ''; if (!ligado) await ligar(); avisar('Arraste para alinhar. Afaste ou aproxime os dedos para acertar o tamanho.'); mudou();
  }
  function fecharCamera() { if (!video) return; for (const t of video.srcObject?.getTracks() ?? []) t.stop(); video.remove(); video = null; delete document.body.dataset.camera; }
  return { ligar, desligar, camera, alinhar, get ligado() { return ligado; }, get filmando() { return !!video; } };
}
