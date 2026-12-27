// Roda antes do visualizador e em qualquer navegador: por isso é escrito do jeito antigo. Se o visualizador não conseguir começar, a pessoa vê o motivo e o que fazer, em vez de esperar para sempre.
(function () {
  var d = document, J = window, um = function (id) { return d.getElementById(id); }, disse = 0;
  function diz(peso, texto) { // o motivo mais certo substitui o mais vago
    if (J.partiu || peso <= disse || !um('espera')) return; disse = peso; um('espera').hidden = false; um('espera-txt').textContent = texto; if (peso > 1) um('espera-p').hidden = true;
    var b = d.createElement('button'); b.type = 'button'; b.className = 'bt claro'; b.appendChild(d.createTextNode('Tentar de novo')); b.onclick = function () { location.reload(); }; um('espera-b').innerHTML = ''; um('espera-b').appendChild(b);
  }
  var ANTIGO = 'Este navegador é antigo e não abre o visualizador. Atualize o sistema do aparelho ou use outro navegador, como o Chrome.';
  if (!('noModule' in d.createElement('script')) || !J.ResizeObserver || !J.createImageBitmap || !Array.prototype.at || !d.body.replaceChildren || !(J.CSS && CSS.supports && CSS.supports('selector(:has(a))'))) return diz(4, ANTIGO), void (J.antigo = 1);
  J.addEventListener('error', function (e) {
    var t = e.target && e.target.tagName; if (t === 'SCRIPT' || t === 'LINK') diz(2, 'Não consegui baixar o visualizador. Confira a internet e tente de novo.'); else if (e.message) diz(3, /SyntaxError/.test(e.message) ? ANTIGO : 'O visualizador não conseguiu começar: ' + e.message);
  }, true);
  setTimeout(function () { diz(1, 'A internet está lenta. Continuo baixando o visualizador.'); }, 15000);
})();
