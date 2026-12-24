// Título da prancha: vem do próprio desenho ("PLANTA BAIXA PVTO TIPO"), não do código do arquivo.
export function tituloFolha(itens) {
  const l = itens.filter((i) => /^\s*planta (baixa\b|de (?!situa|localiza|implanta|chave))/i.test(i.str) && i.str.trim().length < 90).map((i) => [Math.hypot(i.transform[2], i.transform[3]), i.str]).filter(([t]) => t >= 7).sort((a, b) => /baixa/i.test(b[1]) - /baixa/i.test(a[1]) || b[0] - a[0]); if (!l.length) return '';
  let s = l[0][1].replace(/\s+/g, ' ').trim().replace(/^planta (?:baixa|(?=de\s))\s*(d[oea]s?\s+|[-–:]\s*)?/i, '').replace(/^(pavimento|pvto\.?)\s+(?=[a-zà-ú])/i, '').replace(/\s*[-–]\s*distribui[cç][aã]o.*$|\s*[-–·]\s*escala.*$/i, '').trim(); if (!s) return '';
  s = s.toLocaleLowerCase('pt-BR').replace(/\btipo ([a-z])\b/g, (_, c) => 'tipo ' + c.toUpperCase()).replace(/\bg0?(\d)\b/g, 'G$1').replace(/\bgaragem 0?(\d)/g, 'Garagem $1').replace(/ e (com )/g, ' E $1'); return s[0].toLocaleUpperCase('pt-BR') + s.slice(1);
}
