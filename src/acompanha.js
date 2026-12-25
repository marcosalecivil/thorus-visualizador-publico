// Qual prancha acompanha o que está ligado no 3D. Só regra, sem tela: dá para conferir com nomes de arquivo.
import { disciplinaDoArquivo } from './camadas.js';
export const LIDERES = ['hidraulica', 'eletrica', 'incendio', 'clima', 'furos']; // disciplinas que têm prancha própria e podem mandar na planta
// Código do arquivo → [disciplina, ordem dentro dela]. De 2 em diante é folha complementar: gás não faz as vezes da hidráulica.
const COD = { ARQ: ['arq', 0], ARC: ['arq', 0], EST: ['estrutura', 0], HID: ['hidraulica', 0], HDS: ['hidraulica', 0], SAN: ['hidraulica', 1], SDR: ['hidraulica', 1], ESG: ['hidraulica', 1], DRE: ['hidraulica', 2], PLU: ['hidraulica', 2], PIS: ['hidraulica', 3], IRR: ['hidraulica', 3], GAS: ['hidraulica', 3], GLP: ['hidraulica', 3], ELE: ['eletrica', 0], ELT: ['eletrica', 0], COM: ['eletrica', 2], TEL: ['eletrica', 2], AUT: ['eletrica', 2], SPD: ['eletrica', 3], SPDA: ['eletrica', 3], PDA: ['eletrica', 3], OCT: ['eletrica', 4], DES: ['eletrica', 4], EEC: ['eletrica', 4], PCI: ['incendio', 0], PPCI: ['incendio', 0], INC: ['incendio', 0], SPK: ['incendio', 1], EPR: ['incendio', 3], PSC: ['incendio', 3], CLI: ['clima', 0], AVAC: ['clima', 0], VEN: ['clima', 1], EXA: ['clima', 1], FUR: ['furos', 0], PAS: ['furos', 0] };
const limpo = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\.\w{3,4}$/, '');
export const codigoDe = (nome) => limpo(nome).split(/[^A-Z]+/).find((x) => COD[x]) ?? null;
export const disciplinaDaPrancha = (nome) => COD[codigoDe(nome)]?.[0] ?? disciplinaDoArquivo(nome);
// Folha de apoio (cotas, descidas, alimentadores…) só abre se a pessoa pedir: a principal do pavimento vem antes.
const MODOS = [[/\bULTIM/, 4], [/DESCIDA|OCTOGON|ALIMENTADOR|REBAIXADOR|ILUMINA|\bCOTAS?\b|PAREDE|DETALHE|ESQUEMA|ISOMETR|VERTICA/, 3], [/ENTERRAD|SUBTERR/, 2], [/\(PISO\)/, 1]];
export function modoDe(a) { const s = limpo(a.nome + ' ' + (a.meta?.titulo ?? '')); return MODOS.find(([re]) => re.test(s))?.[1] ?? 0; }
const niveis = (a) => (a.meta?.zs ?? [0]).length, ordem = (a) => COD[codigoDe(a.nome)]?.[1] ?? 0;
// Ordem das folhas de uma disciplina num pavimento: código principal, folha principal, a feita só para este pavimento.
export function ordenar(l, codigos = null) { const n = (a) => [codigos?.size && !codigos.has(codigoDe(a.nome)) ? 1 : 0, ordem(a), modoDe(a), niveis(a)]; return [...l].sort((a, b) => { const x = n(a), y = n(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }); }); }
// filtrados: códigos dos modelos que sobraram depois de a pessoa filtrar sistemas (só esgoto → SAN). visiveis: códigos com peça neste pavimento.
// antes: última folha que a pessoa escolheu nesta disciplina, para continuar no mesmo assunto ao trocar de andar.
export function escolher(l, { filtrados = null, visiveis = null, antes = null, temPrincipal = true } = {}) {
  if (!l.length) return null; const v = ordenar(l, filtrados); if (antes) { const m = v.find((a) => codigoDe(a.nome) === antes.cod && modoDe(a) === antes.modo) ?? v.find((a) => codigoDe(a.nome) === antes.cod); if (m) return m; }
  const a = v[0], c = codigoDe(a.nome); if (ordem(a) < 2 || !temPrincipal) return a; const s = filtrados?.size ? filtrados : visiveis; return s?.has(c) && ![...s].some((x) => (COD[x]?.[1] ?? 0) < 2) ? a : null; // só sobrou folha complementar: vale quando é mesmo só isso que há para ver
}
export const temFolhaPrincipal = (pranchas, d) => pranchas.some((a) => disciplinaDaPrancha(a.nome) === d && ordem(a) < 2);
