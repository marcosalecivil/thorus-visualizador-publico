// Duas pessoas mexeram no mesmo registro, uma delas sem internet: fica o que cada uma mudou. No mesmo campo, vale quem mexeu por último, mesmo que o sinal do outro tenha demorado.
export const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b); const objeto = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
// de: como o registro estava quando esta pessoa começou a mexer. meu: como ela deixou. dele: como está no servidor agora. velho: a outra pessoa mexeu depois desta.
export function mesclar(de, meu, dele, velho = false) {
  if (igual(meu, dele) || igual(meu, de)) return dele; if (igual(dele, de)) return meu; const listas = Array.isArray(meu) && Array.isArray(dele), d = Array.isArray(de) ? de : [];
  if (listas && [...meu, ...dele].every((x) => typeof x === 'string')) return [...dele.filter((x) => meu.includes(x) || !d.includes(x)), ...meu.filter((x) => !dele.includes(x) && !d.includes(x))]; // fotos: entram as dos dois, sai o que um deles tirou
  if (listas && meu.length === dele.length && d.length === meu.length) return meu.map((v, i) => mesclar(d[i], v, dele[i], velho)); if (!objeto(meu) || !objeto(dele)) return velho && dele !== undefined ? dele : meu;
  const r = {}; for (const k of new Set([...Object.keys(dele), ...Object.keys(meu)])) { const v = mesclar(objeto(de) ? de[k] : undefined, meu[k], dele[k], velho); if (v !== undefined) r[k] = v; } return r;
}
