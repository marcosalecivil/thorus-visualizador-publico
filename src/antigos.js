// Aparelho antigo também entra na obra: iPad e iPhone parados no iOS 15 e computador com Windows 7 ou 8. O que falta no navegador deles é completado aqui, antes de tudo.
const C = globalThis.CanvasRenderingContext2D?.prototype; if (C && !C.roundRect) C.roundRect = function (x, y, w, h, r = 0) { const q = Math.min(r, w / 2, h / 2); this.moveTo(x + q, y); this.arcTo(x + w, y, x + w, y + h, q); this.arcTo(x + w, y + h, x, y + h, q); this.arcTo(x, y + h, x, y, q); this.arcTo(x, y, x + w, y, q); this.closePath(); };
Promise.withResolvers ??= function () { let resolve, reject; const promise = new this((s, n) => { resolve = s; reject = n; }); return { promise, resolve, reject }; };
Array.prototype.findLastIndex ??= function (f, t) { for (let i = this.length - 1; i >= 0; i--) if (f.call(t, this[i], i, this)) return i; return -1; };
Array.prototype.findLast ??= function (f, t) { const i = this.findLastIndex(f, t); return i < 0 ? undefined : this[i]; };
globalThis.structuredClone ??= (v) => JSON.parse(JSON.stringify(v));
if (globalThis.crypto && !crypto.randomUUID) crypto.randomUUID = () => '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16)); // também falta em endereço sem https, na rede do escritório
