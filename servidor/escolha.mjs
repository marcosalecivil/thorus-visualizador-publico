// Decide, a partir da lista de arquivos da pasta do projeto no Drive, quais modelos e pranchas valem hoje.
// Regra da Thórus: arquitetura e estrutura vêm de "04 ARQUIVOS EXTERNOS"; os modelos da Thórus vêm de "05 MODELOS". De cada um vale sempre o mais novo.
// Obsoletos, estudos, testes e cópias de compatibilização nunca entram sozinhos. Num projeto já entregue, a equipe pode trocar a 05 pela pasta de entregas.
import { disciplinaDoArquivo } from '../src/camadas.js';
const limpo = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
export const OBSOLETO = /OBSOLET|SUPERAD|ANTIG[OA]|BACKUP|LIXEIRA|^_?OLD$/;
const ZONAS = [['externo', /ARQUIVOS EXTERNOS|^[\d\s._-]*(EXTERNOS|AUXILIAR(ES)?)$/], ['modelos', /^[\d\s._-]*MODELOS$/], ['entrega', /ENTREGA|^[\d\s._-]*ATUA(L|IS)$/], ['trabalho', /TRABALHO/]];
const COPIA = { modelos: /COMPATIBILIZ|PERSONALIZAD|PLUGIN|TESTE|ESTUDO|^[\s_]*PED$/, externo: /PERSONALIZAD/ }; // subpastas que guardam cópias, ensaios ou apartamentos sob medida, e não o modelo do prédio
const DE_FORA = ['ARQ', 'EST'], INSTALACAO = ['HID', 'SAN', 'SDR', 'DRE', 'ESG', 'PLU', 'HDS', 'HIS', 'GAS', 'GLP', 'PIS', 'IRR', 'ELE', 'ELT', 'COM', 'TEL', 'AUT', 'SPD', 'PCI', 'PPCI', 'INC', 'SPK', 'EPR', 'PSC', 'CLI', 'AVAC', 'VEN', 'EXA', 'FUR'];
const OUTROS = ['INT', 'DES', 'IMP', 'LUM', 'PAI', 'PSG', 'FUN', 'ACU', 'COZ']; // interiores, paisagismo e afins: aparecem na lista, mas só entram se alguém pedir
const IGUAL = { ARC: 'ARQ', ARQUITETURA: 'ARQ', ARQUITETONICO: 'ARQ', STR: 'EST', ESTRUTURA: 'EST', ESTRUTURAL: 'EST', SPDA: 'SPD', PDA: 'SPD', PAS: 'FUR', FUND: 'FUN' };
// Quando o nome do arquivo não diz a disciplina, vale a pasta em que ele chegou ("Estrutural/Baixado 15-09-2026/MODELO 3D - R27.ifc"). Nome no padrão com um código desconhecido não entra por aqui.
const PELA_PASTA = [[/ARQUITET/, 'ARQ'], [/ESTRUTUR/, 'EST'], [/CLIMATIZ|AR[\s_-]?CONDIC/, 'CLI'], [/EXAUST/, 'EXA'], [/SPDA|DESCARGAS/, 'SPD'], [/FURAC|PASSAGE/, 'FUR'], [/PRESSURIZ/, 'EPR'], [/SPRINK/, 'SPK'], [/PREVENTIV|INCENDIO/, 'PCI'], [/SANITAR|ESGOTO/, 'SAN'], [/HIDRAUL/, 'HID'], [/ELETRIC/, 'ELE'], [/COMUNICAC|TELECOM/, 'TEL'], [/^[\d\s._-]*GAS$/, 'GAS'], [/PISCINA/, 'PIS']], NO_PADRAO = /(^|[\s_-])(EXE?|AP|EP|PE|PL|LEG)\d?[\s_-]+[A-Z]{2,4}[\s_-]+\d{3}/;
export const codigoDaPasta = (caminho) => { for (const p of [...caminho].reverse()) { const x = limpo(p); for (const [re, c] of PELA_PASTA) if (re.test(x)) return c; } return null; };
const RUIDO = /^(MOD|IFC|PSET|PBA|MODELO|REVISAO|FINAL|\d{5,}|\d{2}[A-Z]{2,6})$/, ESTUDO = /ESTUDO|TESTE|COPIA|RASCUNHO|\bSEM\b|PARCIAL/;

export function lerNome(nome) {
  const t = limpo(nome).replace(/\.(IFC|PDF|RVT)$/, '').split(/[\s_\-().]+/).filter(Boolean), r = { codigo: null, etapa: null, passo: 0, numero: '', revisao: null, antes: [], resto: [], estudo: ESTUDO.test(limpo(nome).replace(/[_-]/g, ' ')) };
  const conhecido = (x) => [...DE_FORA, ...INSTALACAO, ...OUTROS].includes(IGUAL[x] ?? x);
  for (const [i, x] of t.entries()) {
    const cod = IGUAL[x] ?? x, ou = r.codigo || (!conhecido(x) && conhecido(t[i + 1])); let m; // a etapa vem depois da disciplina (HID-EXE) ou logo antes dela (EX-HID)
    if (!r.codigo && conhecido(x)) r.codigo = cod;
    else if ((m = /^(?:RV?|REV)(\d{1,3})$/.exec(x))) r.revisao = +m[1];
    else if (ou && r.etapa === null && (m = /^(EXE|EXEC|EX|PE)(\d?)$/.exec(x))) { r.etapa = 4; r.passo = +m[2] || 0; }
    else if (ou && r.etapa === null && (m = /^(LEG|PL|PB)(\d?)$/.exec(x))) { r.etapa = 3; r.passo = +m[2] || 0; }
    else if (ou && r.etapa === null && (m = /^(AP|EP)(\d?)$/.exec(x))) { r.etapa = 2; r.passo = +m[2] || 0; }
    else if (ou && r.etapa === null && (m = /^(PAR|EV|ES)(\d?)$/.exec(x))) { r.etapa = 1; r.passo = +m[2] || 0; }
    else if (r.codigo && !r.numero && /^\d{3,4}$/.test(x)) r.numero = x;
    else if (!RUIDO.test(x)) (r.codigo ? r.resto : r.antes).push(x);
  }
  r.chave = [r.codigo ?? 'OUTRO', r.numero, ...r.resto].filter(Boolean).join('-'); return r;
}
// Vale a pasta mais alta do caminho: "Modelos" dentro de uma entrega continua sendo entrega.
export function zonaDe(caminho) { const p = caminho.map(limpo); if (p.some((x) => OBSOLETO.test(x))) return 'obsoleto'; for (const x of p) for (const [z, re] of ZONAS) if (re.test(x)) return z; return 'solto'; }

// Etapa mais avançada, depois revisão, depois data. Sem revisão no nome dos dois, decide a data.
const melhor = (a, b) => (b.n.etapa ?? 0) - (a.n.etapa ?? 0) || b.n.passo - a.n.passo || (a.n.revisao !== null && b.n.revisao !== null ? b.n.revisao - a.n.revisao : 0) || b.quando - a.quando;
const agrupar = (l, f) => { const m = new Map(); for (const x of l) { const k = f(x); (m.get(k) ?? m.set(k, []).get(k)).push(x); } return m; };
const dia = (t) => new Date(t).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }), maisNovo = (l) => Math.max(...l.map((x) => x.quando));

// Siglas que são a mesma disciplina, para comparar o que existe em pastas diferentes.
const FAMILIA = { SDR: 'SAN', DRE: 'SAN', ESG: 'SAN', COM: 'TEL', PPCI: 'PCI', INC: 'PCI', PSC: 'EPR', ELT: 'ELE', AVAC: 'CLI', HDS: 'HID', PLU: 'HID', GLP: 'GAS' }, NOME = { ARQ: 'arquitetura', EST: 'estrutura' };
export const fam = (c) => FAMILIA[c] ?? c;
const ONDE = { entrega: 'está em entregas', trabalho: 'está em trabalho', solto: 'está fora das pastas 04 e 05', externo: 'está em arquivos externos', modelos: 'está em 05 MODELOS' }, novo = (l) => [...l].sort((a, b) => b.quando - a.quando)[0];

// O arquivo incluído à mão é lembrado pelo nome, sem a revisão, e pela pasta: a próxima revisão dele entra sozinha. Os parecidos que já existiam naquele dia ficam de fora, porque quem incluiu viu e não escolheu.
const marca = (nome) => { const n = lerNome(nome); return n.codigo ? [...n.antes.filter((x) => !/^\d+$/.test(x)), n.chave].join('-') : chavePrancha(nome.replace(/\.\w{3}$/, '')); };
// "salvo" é o que já está no projeto por esse pedido: { nome, zona, desde }. O que chegou à pasta depois de "desde" é revisão nova, e não opção recusada.
export function lembrarIncluido(id, arquivos, salvo = null) { const x = arquivos.find((a) => a.id === id), de = x ? { nome: x.nome, zona: zonaDe(x.caminho) } : salvo; if (!de) return null; const chave = marca(de.nome), chegouDepois = (a) => !!salvo?.desde && Date.parse(a.modificado) > Date.parse(salvo.desde); return { chave, zona: de.zona, vistos: x ? arquivos.filter((a) => a.id !== id && /\.ifc$/i.test(a.nome) && zonaDe(a.caminho) === de.zona && marca(a.nome) === chave && !chegouDepois(a)).map((a) => a.id) : [] }; }

export function escolher(arquivos, { incluir = [], excluir = [], fase, mao = {} } = {}) {
  const casa = fase === 'entrega' ? 'entrega' : 'modelos', ler = (re) => arquivos.filter((a) => re.test(a.nome)).map((a) => ({ ...a, zona: zonaDe(a.caminho), n: lerNome(a.nome), quando: Date.parse(a.modificado) || 0, avisos: [] }));
  const itens = ler(/\.ifc$/i), revit = ler(/(?<!\.\d{4})\.rvt$/i).filter((x) => x.zona === 'modelos' && !x.n.estudo && !x.caminho.some((c) => COPIA.modelos.test(limpo(c)))), fora = [], dentro = [], avisos = [];
  for (const x of itens) if (!x.n.codigo && x.zona !== 'solto' && !NO_PADRAO.test(limpo(x.nome))) { const c = codigoDaPasta(x.caminho); if (c) { x.n.codigo = c; x.n.chave = x.n.chave.replace(/^OUTRO/, c); x.pelaPasta = true; x.avisos.push('O nome não diz a disciplina; usei a da pasta.'); } }
  const tira = (l, motivo) => { for (const x of l) fora.push({ ...x, motivo: typeof motivo === 'string' ? motivo : motivo(x) }); }, uteis = itens.filter((x) => { const m = x.zona === 'obsoleto' ? 'pasta de obsoletos' : x.n.estudo ? 'estudo ou teste' : x.caminho.some((c) => COPIA[x.zona]?.test(limpo(c))) ? 'pasta de cópias, testes ou unidades personalizadas' : ''; if (m) tira([x], m); return !m; });

  const daChave = (l) => { const o = [...l].sort(melhor), v = o[0], n = o.slice(1).find((x) => x.quando > v.quando + 864e5); if (n) v.avisos.push(`${n.nome} tem data mais nova (${dia(n.quando)}), mas revisão menor.`); tira(o.slice(1), `superado por ${v.nome}`); return v; };
  const daDisciplina = (l) => { // uma etapa só por disciplina; nome fora do padrão disputa por data com os numerados
    const topo = Math.max(...l.map((x) => x.n.etapa ?? 0)), velhos = l.filter((x) => x.n.etapa !== null && x.n.etapa < topo); tira(velhos, 'etapa anterior do projeto'); let r = l.filter((x) => !velhos.includes(x));
    const num = r.filter((x) => x.n.numero), sem = r.filter((x) => !x.n.numero); if (num.length && sem.length) { const fica = maisNovo(sem) > maisNovo(num) ? sem : num, sai = fica === sem ? num : sem; tira(sai, `há versão mais nova: ${fica[0].nome}`); r = fica; if (fica === sem && casa === 'entrega') for (const x of fica) x.avisos.push('Nome fora do padrão, sem número nem revisão. Escolhido por ser o mais novo.'); }
    return [...agrupar(r, (x) => x.n.chave).values()].map(daChave);
  };
  const ultimoPacote = (v) => { const p = novo(v), mesma = (x) => x.caminho.join('/') === p.caminho.join('/'); tira(v.filter((x) => !mesma(x)), `não veio no último pacote recebido (${p.caminho.at(-1) ?? 'raiz'})`); return v.filter(mesma); };

  // Modelos da Thórus: só da 05 (ou só das entregas, se a equipe escolheu assim).
  const inst = uteis.filter((x) => INSTALACAO.includes(x.n.codigo) && x.zona !== 'externo'), daCasa = inst.filter((x) => x.zona === casa), parcial = casa === 'entrega' ? daCasa.filter((x) => (x.n.etapa ?? 4) < 4) : []; tira(parcial, 'etapa anterior do projeto');
  for (const l of agrupar(daCasa.filter((x) => !parcial.includes(x)), (x) => x.n.codigo).values()) { const v = daDisciplina(l); if (casa === 'modelos' && v.length > 1) for (const x of v) x.avisos.push(`${x.n.codigo} tem ${v.length} modelos na 05 e todos entram. Se este for cópia, toque em Retirar.`); dentro.push(...v); }

  // Arquitetura e estrutura: só da 04, do último pacote recebido.
  for (const cod of DE_FORA) {
    const todos = uteis.filter((x) => x.n.codigo === cod), l = todos.filter((x) => x.zona === 'externo'), outros = todos.filter((x) => x.zona !== 'externo'); tira(outros, (x) => `${ONDE[x.zona]}; ${NOME[cod]} vem da 04`); if (l.length) { dentro.push(...ultimoPacote(daDisciplina(l))); continue; }
    const o = novo(outros), velho = novo(itens.filter((x) => x.zona === 'obsoleto' && x.n.codigo === cod));
    avisos.push(o ? `Não há IFC de ${NOME[cod]} em 04 ARQUIVOS EXTERNOS. Existe um em ${o.caminho.join(' / ') || 'outra pasta'} (${o.nome}, de ${dia(o.quando)}): mova para a 04 ou inclua à mão.` : velho ? `O IFC de ${NOME[cod]} só existe em obsoletos (${velho.nome}, de ${dia(velho.quando)}). Peça a exportação atual ou inclua esse à mão.` : `Não achei o IFC de ${NOME[cod]} em 04 ARQUIVOS EXTERNOS.`);
  }

  // Compara com o que existe fora da 05: nada disso entra, mas a equipe precisa saber que a 05 ficou para trás.
  const temos = new Set(dentro.map((x) => fam(x.n.codigo))), resto = inst.filter((x) => x.zona !== casa);
  if (casa === 'modelos') {
    for (const [f, l] of agrupar(dentro.filter((x) => INSTALACAO.includes(x.n.codigo)), (x) => fam(x.n.codigo))) {
      const v = novo(l), r = novo(revit.filter((x) => fam(x.n.codigo) === f)), e = novo(resto.filter((x) => fam(x.n.codigo) === f)); if (r && r.quando > v.quando + 7 * 864e5) v.avisos.push(`IFC de ${dia(v.quando)}, mas o Revit (${r.nome}) foi salvo em ${dia(r.quando)}. Exporte o IFC de novo na 05.`);
      if (e && e.quando > v.quando + 864e5) v.avisos.push(`Há um IFC mais novo que ${ONDE[e.zona]}: ${e.nome} (${dia(e.quando)}). Copie para a 05 para ele valer.`);
    }
    const falta = [...agrupar(revit.filter((x) => INSTALACAO.includes(x.n.codigo) && !temos.has(fam(x.n.codigo))), (x) => fam(x.n.codigo)).values()].map(novo), so = [...agrupar(resto.filter((x) => !temos.has(fam(x.n.codigo)) && !falta.some((y) => fam(y.n.codigo) === fam(x.n.codigo))), (x) => fam(x.n.codigo)).values()].map(novo);
    if (falta.length) avisos.push(`Em 05 MODELOS há Revit sem IFC: ${falta.map((x) => `${x.n.codigo} (${dia(x.quando)})`).join(', ')}. Exporte o IFC para a mesma pasta.`);
    if (so.length) avisos.push(`Sem modelo em 05 MODELOS, mas com IFC em outra pasta: ${so.map((x) => `${x.n.codigo} (${dia(x.quando)})`).join(', ')}. Copie para a 05 ou, se o projeto já foi entregue, use a pasta de entregas.`);
    if (!daCasa.length && !revit.length && !so.length) avisos.push('Não achei nenhum modelo em 05 MODELOS.');
  } else for (const v of dentro) { const n = novo(resto.filter((x) => x.n.codigo === v.n.codigo && x.quando > v.quando + 6e4)); if (n) v.avisos.push(`Há arquivo mais novo que ${ONDE[n.zona]}, ainda não entregue: ${n.nome} (${dia(n.quando)}).`); }
  tira(resto, (x) => `${ONDE[x.zona]}; vale ${casa === 'modelos' ? 'a 05 MODELOS' : 'o entregue'}`);

  // Disciplina projetada por terceiros, como a climatização: se a Thórus não tem modelo dela, vale o último pacote recebido na 04. Precisa ter nome de projeto ou estar na pasta da disciplina; arquivo avulso é só apoio.
  const nossas = new Set([...inst, ...revit].map((x) => fam(x.n.codigo)));
  for (const [c, todosDaqui] of agrupar(uteis.filter((x) => INSTALACAO.includes(x.n.codigo) && x.zona === 'externo'), (x) => x.n.codigo)) { const l = nossas.has(fam(c)) ? [] : todosDaqui.filter((x) => x.n.etapa !== null || x.pelaPasta); tira(todosDaqui.filter((x) => !l.includes(x)), 'cópia ou apoio recebido de terceiros'); if (l.length) for (const x of ultimoPacote(daDisciplina(l))) { x.avisos.push(`Modelo de terceiros, recebido em ${dia(x.quando)}.`); dentro.push(x); } }
  tira(uteis.filter((x) => !DE_FORA.includes(x.n.codigo) && !INSTALACAO.includes(x.n.codigo)), 'disciplina fora do padrão');

  for (const v of dentro) { const n = itens.find((x) => x.zona === 'obsoleto' && x.n.chave === v.n.chave && x.n.etapa === v.n.etapa && x.n.revisao !== null && v.n.revisao !== null && x.n.revisao > v.n.revisao); if (n) v.avisos.push(`Há uma revisão maior na pasta de obsoletos: ${n.nome}.`); }

  const pedidos = new Map(); for (const id of incluir) { const m = mao[id], dele = (x) => x.id === id || (!!m && x.zona === m.zona && !m.vistos.includes(x.id) && marca(x.nome) === m.chave), l = fora.filter(dele).sort(melhor); if (!l.length || dentro.some(dele)) continue; /* ele, ou a revisão dele, já entra pela regra */ if (!pedidos.has(l[0].id)) { pedidos.set(l[0].id, id); l[0].avisos.push('Incluído à mão pela equipe.'); } for (const x of l.slice(1)) x.motivo = `superado por ${l[0].nome}`; }
  const pub = (x) => ({ id: x.id, ...(x.local ? { local: x.local } : {}), nome: x.nome, caminho: x.caminho, tamanho: x.tamanho, modificado: x.modificado, md5: x.md5, chave: x.n.chave, codigo: x.n.codigo, zona: x.zona, disciplina: x.n.codigo ? disciplinaDoArquivo(x.n.codigo) : 'auto', avisos: x.avisos, ...(pedidos.has(x.id) ? { manual: pedidos.get(x.id) } : {}) }), chaves = new Set(excluir); // "manual" é o arquivo que a equipe tocou, mesmo quando o que vale já é uma revisão dele
  return { fase: casa, escolhidos: [...dentro.filter((x) => !chaves.has(x.n.chave)), ...fora.filter((x) => pedidos.has(x.id))].map(pub), fora: [...fora.filter((x) => !pedidos.has(x.id)).map((x) => ({ ...pub(x), motivo: x.motivo })), ...dentro.filter((x) => chaves.has(x.n.chave)).map((x) => ({ ...pub(x), motivo: 'retirado à mão pela equipe' }))], avisos };
}
// Qual dos dois nomes é mais novo: etapa, passo e revisão, nesta ordem, porque a etapa nova recomeça a numeração. Zero quando o nome não decide. EXE sem número e EX2 na mesma etapa: o número ganha, mas a falta dele não faz ninguém perder.
export function porNome(a, b) { const x = lerNome(a), y = lerNome(b); if (x.etapa !== null && y.etapa !== null) { if (x.etapa !== y.etapa) return x.etapa - y.etapa; if (x.passo !== y.passo && (x.passo > y.passo || x.passo)) return x.passo - y.passo; } return x.revisao !== null && y.revisao !== null ? x.revisao - y.revisao : 0; }
// O que está salvo aqui só é trocado por algo mais novo: pelo nome ou, se ele não decide, pela data. Os dois são { nome, modificado }.
export function maisNovoQue(a, b) { const c = porNome(a.nome, b.nome); return c ? c > 0 : (Date.parse(a.modificado) || 0) > (Date.parse(b.modificado) || 0) + 1000; }

// Pranchas de instalações: das entregas quando o projeto já tem executivo entregue; antes disso, do que está em trabalho.
export const fasePranchas = (arquivos) => (arquivos.some((a) => { if (!/\.(ifc|pdf)$/i.test(a.nome) || zonaDe(a.caminho) !== 'entrega') return false; const n = lerNome(a.nome); return INSTALACAO.includes(n.codigo) && (n.etapa ?? 4) === 4 && !n.estudo; }) ? 'entrega' : 'trabalho');
// Pranchas: a revisão mais nova de cada folha, procurada pelo nome sem a revisão.
export const chavePrancha = (nome) => limpo(nome).replace(/\.PDF$/, '').replace(/[\s_-]*(RV?|REV)\.?\d{1,3}$/, '').replace(/[\s_-]+/g, '-');
export function escolherPranchas(arquivos, fase) {
  const l = arquivos.filter((a) => /\.pdf$/i.test(a.nome)).map((a) => ({ ...a, zona: zonaDe(a.caminho), n: lerNome(a.nome), quando: Date.parse(a.modificado) || 0, chave: chavePrancha(a.nome) })).map((a) => { if (DE_FORA.includes(a.n.codigo) || INSTALACAO.includes(a.n.codigo) || !['entrega', 'trabalho'].includes(a.zona)) return a; const c = codigoDaPasta(a.caminho); return INSTALACAO.includes(c) ? { ...a, n: { ...a.n, codigo: c } } : a; }) // sigla própria (cotas, octogonais, descidas) dentro da pasta de uma disciplina nossa é folha dela
    .filter((a) => !a.n.estudo && (DE_FORA.includes(a.n.codigo) ? a.zona === 'externo' : INSTALACAO.includes(a.n.codigo) && a.zona === (fase === 'entrega' ? 'entrega' : 'trabalho')));
  return new Map([...agrupar(l, (x) => x.chave)].map(([k, v]) => [k, [...v].sort(melhor)[0]]));
}
