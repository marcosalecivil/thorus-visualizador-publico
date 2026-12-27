// Reconhece o andar pelo nome: "PLANTA BAIXA FORRO - GARAGEM 02", "SAN-003-G02", "03.Garagem 02", "8º, 15º e 22º pavimentos tipo", "MASTER 02 AO 05".
const limpo = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[_./\\-]+/g, ' ').replace(/[º°ª]/g, 'º ').replace(/\s+/g, ' ').trim();
const N = '\\s*0?(\\d{1,2})?\\b', TIPOS = [ // a ordem resolve nomes compostos: "Cobertura Master" é cobertura
  ['subsolo', `SUBSOLO${N}|\\bSS${N}|\\bSUB${N}`], ['garagem', `GARAGEM${N}|\\bG0?(\\d)\\b`], ['terraco', 'TERRACO TECNICO|^(?:PLANTA BAIXA )?TERRACO\\b|\\bTRT\\b'], ['maquinas', 'CASA DE MAQUINAS|\\bCMQ\\b'], ['barrilete', 'BARRILETE|\\bBAR\\b'], ['reservatorio', 'RESERVATORIO|\\bRES\\b'], ['rooftop', 'ROOFTOP'], ['cobertura', 'COBERTURA|\\bCOB\\b'],
  ['terreo', 'TERREO|\\bTER\\b'], ['lazer', 'LAZER|\\bLAZ\\b|\\bLZR\\b'], ['outrigger', `OUTRIGGER${N}|\\bOUT\\b`], ['diferenciado', `DIFERENCIADO${N}|\\bDIF${N}|\\bDF(\\d)\\b`], ['master', `MASTER${N}|\\bMAS\\b|\\bMS(\\d)\\b`], ['tipo', 'TIPO\\b|\\bTIP\\b|\\bTP\\d\\b'], ['pinaculo', 'PINACULO|\\bPIN\\b']];
const ESPECIAL = /DIFEREN|VARANDA|TERRACO|^\s+[A-Z]\s*T\b/; // o andar diferente dentro da família de tipos
const faixa = (a, b) => (b > a && b - a < 80 ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : [a, b]);
// Todos os andares citados no texto: [{ tipo, n: [números] }]. Número vazio quer dizer "todos desse tipo".
export function andaresDe(texto) {
  const t = limpo(texto), r = []; let resto = t;
  for (const [tipo, re] of TIPOS) for (const m of [...resto.matchAll(new RegExp(re, 'g'))]) {
    if (tipo === 'tipo' && (/^\s*(?:DIF|MASTER|COBERTURA)/.test(resto.slice(m.index + m[0].length)) || (m[0] !== 'TIPO' && r.some((x) => x.tipo === 'diferenciado')))) continue; /* "Tipo diferenciado 03" não é tipo; "Tipo (dif. 03 - teto)" vale para os dois */ if (['master'].includes(tipo) && r.some((x) => x.tipo === 'cobertura')) continue;
    let n = m.slice(1).filter(Boolean).map(Number); const fim = resto.slice(m.index + m[0].length), ini = resto.slice(0, m.index), ate = /^\s*(?:AO?|ATE)\s*0?(\d{1,2})\b/.exec(fim); if (n.length && ate) n = faixa(n[0], +ate[1]);
    const mais = n.length === 1 && tipo !== 'tipo' && /^(?:\s*(?:,|E\b)\s*0?\d{1,2}\b(?!\s*[:X]))+/.exec(fim); if (mais) n = [n[0], ...[...mais[0].matchAll(/\d{1,2}/g)].map(Number)]; // "Master 56, 58 e 59"
    if (!n.length && tipo === 'master') { const o = /\b(\d{1,2})\s*º\s*(?:PAV\w*\s*)?$/.exec(ini); if (o) n = [+o[1]]; } // "1º pavto master"
    if (tipo === 'tipo') { const f = /^\s*0?(\d{1,2})\s*º?\s*(?:AO?|ATE)\s*0?(\d{1,2})\b/.exec(fim), um = /^\s*(\d{1,2}\b(?:\s*º?\s*(?:,|\bE\b)\s*\d{1,2}\b)*)(?!\s*X)/.exec(fim), antes = /((?:\d{1,2}\s*º?\s*(?:,|E|AO?|ATE)?\s*)+)(?:PAV\w*\s*)?$/.exec(ini.replace(/,/g, ' , ')); if (f) n = faixa(+f[1], +f[2]); else if (antes && /º|PAV|^\s*\d{1,2}(\s+\d)?\s*$/.test(ini)) { const q = [...antes[1].matchAll(/\d{1,2}/g)].map(Number); n = /\d\s*º?\s*(AO?|ATE)\s*\d/.test(antes[1]) && q.length === 2 ? faixa(...q) : q; } else if (um) n = [...um[1].matchAll(/\d{1,2}/g)].map(Number); }
    const letra = tipo === 'tipo' && !n.length && /^\s+([A-Z])(?=\s*\(|\s*$|\s+(?:\d|COM\b|DIF|TERRACO|VOF|T\b|PDF|R\d))/.exec(fim)?.[1]; r.push(letra ? { tipo, n, letra, esp: ESPECIAL.test(fim) } : { tipo, n }); // "Tipo B (8x)", "Tipo C com varanda"
  }
  if (!r.length) { const n = [...t.matchAll(/\b0?(\d{1,2})\s*º?\s*PAV/g)].map((m) => +m[1]); if (n.length) r.push({ tipo: 'numero', n }); }
  const juntos = new Map(); for (const x of r) { const k = juntos.get(x.tipo); if (k) k.n = [...new Set([...k.n, ...x.n])]; else juntos.set(x.tipo, { ...x }); } return [...juntos.values()];
}
const ordem = (nome) => { const m = /^\s*(\d{1,2})(?:\.(\d))?\s*[.\-º° ]/.exec(String(nome)); return m && !m[2] ? +m[1] : null; };
// Cotas em que a folha vale, a partir dos pavimentos dos modelos [{ nome, z }]. Vazio quando não dá para ter certeza.
// `quadro` é o esquema de pavimentos desenhado na folha, em ordem: desempata quando um modelo dá o mesmo nome a outra altura.
export function cotasDaFolha(textos, pavs, quadro = []) {
  const p = pavs.map((x) => { const a = andaresDe(x.nome.replace(/^\s*\d{1,2}(\.\d)?\s*[.\-]?\s*/, '')); return { z: x.z, ord: ordem(x.nome), a: a.filter((y) => y.tipo !== 'numero') }; }), soNumero = p.filter((x) => x.ord !== null && !p.some((y) => y.a.length && Math.abs(y.z - x.z) < 0.6)); // "3º Pavimento", sem outro nome, é andar tipo
  const doNome = andaresDe(textos.at(-1) ?? ''); // título "Garagem EPP" num arquivo "…-G01-…": o número vem do nome do arquivo
  for (const t of textos.filter(Boolean)) {
    // "Lazer (G4 - teto)" desenha o teto do G4, que é a laje do Lazer: vale para o andar de baixo e só para o primeiro acima dele.
    const teto = /^(.*?)\(\s*(.+?)\s+TETO\s*\)/.exec(limpo(t)), sob = teto && andaresDe(teto[2]).length ? cotasDaFolha([teto[2]], pavs) : [];
    if (sob.length) { const cima = cotasDaFolha([teto[1]], pavs).find((z) => z > sob.at(-1) + 1.5); return cima === undefined || p.some((x) => x.z > sob.at(-1) + 1.5 && x.z < cima - 1.5) ? sob : [...sob, ...new Set(p.map((x) => +x.z.toFixed(2)).filter((z) => Math.abs(z - cima) < 0.6))].sort((a, b) => a - b); }
    const pedido = andaresDe(t).map((x) => (x.n.length || x.letra ? x : { tipo: x.tipo, n: doNome.find((y) => y.tipo === x.tipo)?.n ?? [] })); if (!pedido.length) continue; const l = [];
    for (const { tipo, n, letra, esp } of pedido) {
      if (letra) { const vale = (x) => { const v = p.filter((q) => Math.abs(q.z - x.z) < 0.6).flatMap((q) => q.a.filter((y) => y.letra).map((y) => y.letra)); return v.filter((y) => y === letra).length * 2 >= v.length; }, da = p.filter((x) => x.a.some((y) => y.letra === letra) && vale(x)), dif = da.filter((x) => da.some((q) => Math.abs(q.z - x.z) < 0.6 && q.a.some((y) => y.esp))), q = esp ? dif : da.filter((x) => !dif.includes(x)); if (!q.length) return []; l.push(...q); continue; } // sem a letra nos modelos não dá para saber quais; se um modelo discorda, vale a maioria
      let c = p.filter((x) => x.a.some((y) => y.tipo === tipo)); if (tipo === 'numero') { l.push(...p.filter((x) => n.includes(x.ord))); continue; } if (!c.length && tipo === 'tipo') c = soNumero; if (!c.length) continue; if (!n.length) { const semN = c.filter((x) => x.a.some((y) => y.tipo === tipo && !y.n.length)); l.push(...(semN.length ? semN : c)); continue; } const doN = (x, k) => x.a.some((y) => y.tipo === tipo && y.n.includes(k)); let q = c.filter((x) => n.some((k) => doN(x, k))); if (!q.length && (tipo === 'tipo' || (tipo === 'master' && n.every((k) => k > 9)))) q = c.filter((x) => n.includes(x.ord)); if (!q.length && c.length === 1) q = c; if (!q.length && n.length === 1 && n[0] === 1 && c.every((x) => x.a.every((y) => !y.n.length))) q = c; l.push(...q); }
    if (!l.length) continue; const zs = (q) => [...new Set(q.map((x) => +x.z.toFixed(2)))].sort((a, b) => a - b), r = zs(l), um = pedido.length === 1 && pedido[0]; if (!um || um.tipo === 'numero' || r.at(-1) - r[0] > 1.3) return r;
    const k = quadro.findIndex((s) => { const a = andaresDe(s); return a.length === 1 && a[0].tipo === um.tipo && (!um.n.length || a[0].n.join() === um.n.join()); }), v = k < 0 ? [] : [quadro[k - 1], quadro[k + 1]].map((s) => (s ? cotasDaFolha([s], pavs) : [])); if (v.length < 2 || !v[0].length || !v[1].length) return r;
    const [a, b] = v[0][0] < v[1][0] ? v : [v[1], v[0]], dentro = (z) => z >= a[0] - 0.6 && z <= b.at(-1) + 0.6; return r.some(dentro) || b.at(-1) - a[0] > 12 ? r : zs(p.filter((x) => dentro(x.z) && x.a.some((y) => y.tipo === um.tipo)));
  } return [];
}
// Esquema de pavimentos da folha: nomes de andar alinhados e empilhados (em pé ou deitados), do primeiro ao último.
export function quadroDaFolha(itens) {
  const l = itens.filter((i) => i.str.trim().length > 4 && i.str.trim().length < 40 && andaresDe(i.str).length).map((i) => ({ s: i.str.trim(), x: i.transform[4], y: i.transform[5] })); let melhor = [];
  for (const [eixo, outro] of [['x', 'y'], ['y', 'x']]) { const g = new Map(); for (const i of l) { const k = Math.round(i[eixo] / 4); g.set(k, [...(g.get(k) ?? []), i]); } for (const q of g.values()) if (q.length > melhor.length) melhor = q.sort((a, b) => a[outro] - b[outro]); }
  return melhor.length < 8 ? [] : melhor.map((i) => i.s);
}

// Junta os pavimentos de vários arquivos pela cota: "N1 - TIPO" a 2,95 m e "1º Pavimento" a 3,00 m viram o mesmo.
// Nível de referência (cota da rua, ponto georreferenciado) não é andar: o que estiver nele vai para o pavimento de baixo, ou para o primeiro.
const AUXILIAR = /geo\s*-?\s*r+ef|n[ií]vel da rua|n[ií]vel de refer|^\W*origem\b/i;
export function unificarPavimentos(porArquivo, tol = 0.6) {
  // Arquitetura manda nos nomes; sem ela, o arquivo com mais pavimentos. Modelo de furos não cria pavimento: seus níveis auxiliares vão para o andar de baixo.
  const peso = (a) => (a.disciplina === 'furos' ? -1 : (a.prioridade ?? 0)), ordem = [...porArquivo].sort((a, b) => peso(b) - peso(a) || b.pavs.length - a.pavs.length);
  const res = [];
  // Modelo inteiro mais alto ou mais baixo que os outros: os pavimentos de mesmo nome dizem quanto, e ele não cria andares repetidos.
  const nome = (p) => p.nome.trim().toLowerCase(), so = (l, n) => { const r = l.filter((p) => nome(p) === n); return r.length === 1 ? r[0] : null; };
  const desvio = (arq) => { const d = arq.pavs.flatMap((p) => { const a = so(arq.pavs, nome(p)) && so(res, nome(p)); return a ? [p.z - a.z] : []; }).sort((a, b) => a - b), v = d[d.length >> 1]; return d.length >= 2 && Math.abs(v) > tol && d.filter((x) => Math.abs(x - v) < 0.03).length >= d.length * 0.6 ? v : 0; };
  for (const arq of ordem) { const dy = desvio(arq); arq.mapa = arq.pavs.map((o) => {
    const p = { nome: o.nome, z: o.z - dy }; if (AUXILIAR.test(o.nome) && porArquivo.some((a) => a.pavs.some((q) => !AUXILIAR.test(q.nome)))) return { aux: p.z }; let i = res.findIndex((q) => Math.abs(q.z - p.z) <= tol);
    if (i < 0 && arq.disciplina === 'furos' && res.length) { let z = -Infinity; i = 0; res.forEach((q, k) => { if (q.z <= p.z + tol && q.z > z) { z = q.z; i = k; } }); }
    if (i < 0) i = res.push({ nome: p.nome, z: p.z }) - 1;
    return res[i];
  }); }
  res.sort((a, b) => a.z - b.z);
  for (const arq of porArquivo) arq.mapa = arq.mapa.map((p) => (p.aux == null ? res.indexOf(p) : Math.max(0, res.findLastIndex((q) => q.z <= p.aux + tol))));
  return renomear(res);
}
// O Revit batiza pavimentos copiados como "TIPO 796942". Na obra vale a ordem: Tipo 1, Tipo 2, Tipo 3…
function renomear(pavs) {
  const base = (n) => n.replace(/\s*[-_]?\s*\d+\s*$/, '').trim(), grupos = new Map(); for (const p of pavs) { const b = base(p.nome).toUpperCase(); if (b) (grupos.get(b) ?? grupos.set(b, []).get(b)).push(p); }
  for (const [b, l] of grupos) if (l.some((p) => /\d{4,}\s*$/.test(p.nome))) l.forEach((p, i) => { p.nome = b[0] + b.slice(1).toLowerCase() + (l.length > 1 ? ' ' + (i + 1) : ''); });
  return pavs;
}
