// Camadas (disciplinas) do visualizador e regras de classificação dos elementos IFC.
export const CAMADAS = [
  { id: 'estrutura', curto: 'Estrutura', nome: 'Estrutura', cor: '#A7A3AE' },
  { id: 'alvenaria', curto: 'Alvenaria', nome: 'Alvenaria', cor: '#D08C66' },
  { id: 'arquitetura', curto: 'Esquadrias', nome: 'Esquadrias e acabamentos', cor: '#8E6BB0' },
  { id: 'hidraulica', curto: 'Hidráulica', nome: 'Hidrossanitário', cor: '#2F7FD6' },
  { id: 'eletrica', curto: 'Elétrica', nome: 'Elétrica', cor: '#E9A21B' },
  { id: 'incendio', curto: 'Incêndio', nome: 'Incêndio', cor: '#D5322D' },
  { id: 'clima', curto: 'Clima', nome: 'Climatização', cor: '#1FA38A' },
  { id: 'furos', curto: 'Furos', nome: 'Furos e passagens', cor: '#E0218A' },
];
export const INSTALACOES = ['hidraulica', 'eletrica', 'incendio', 'clima'];

// Filtros que já vêm prontos; a pessoa pode criar outros.
export const FILTROS_PADRAO = [
  { id: 'tudo', nome: 'Tudo', camadas: CAMADAS.map((c) => c.id) },
  { id: 'est-hid', nome: 'Estrutura + hidráulica', camadas: ['estrutura', 'hidraulica'] },
  { id: 'est-ele', nome: 'Estrutura + elétrica', camadas: ['estrutura', 'eletrica'] },
  { id: 'est-inc', nome: 'Estrutura + incêndio', camadas: ['estrutura', 'incendio'] },
  { id: 'est-cli', nome: 'Estrutura + clima', camadas: ['estrutura', 'clima'] },
  { id: 'est-furos', nome: 'Estrutura + furos', camadas: ['estrutura', 'furos'] },
  { id: 'est-alv', nome: 'Estrutura + alvenaria', camadas: ['estrutura', 'alvenaria'] },
  { id: 'est-inst', nome: 'Estrutura + instalações', camadas: ['estrutura', ...INSTALACOES] },
  { id: 'alv-inst', nome: 'Alvenaria + instalações', camadas: ['alvenaria', ...INSTALACOES] },
  { id: 'inst', nome: 'Só instalações', camadas: [...INSTALACOES] },
];

const PISTAS = [
  ['furos', /(^|[^A-Z])(FUR|FUROS|FURACAO|PAS|PASSAGENS)([^A-Z]|$)/],
  ['incendio', /(^|[^A-Z])(INC|PCI|PPCI|PRV|EPR|PSC|PRESSURIZACAO|SPK|SPRINKLER|INCENDIO|PREVENTIVO)([^A-Z]|$)/],
  ['clima', /(^|[^A-Z])(CLI|AVAC|HVAC|ACO|VEN|EXA|VENTILACAO|CLIMATIZACAO|EXAUSTAO)([^A-Z]|$)/],
  ['eletrica', /(^|[^A-Z])(ELE|ELT|EEC|OCT|TEL|COM|AUT|SPDA|SPD|PDA|ELETRICO|ELETRICA|CFTV|DADOS)([^A-Z]|$)/],
  ['hidraulica', /(^|[^A-Z])(HID|HDS|SAN|SDR|DRE|ESG|PLU|GAS|GLP|PIS|IRR|AF|AQ|HIDRAULICO|HIDROSSANITARIO|SANITARIO)([^A-Z]|$)/],
  ['estrutura', /(^|[^A-Z])(EST|STR|FUN|ESTRUTURA|ESTRUTURAL|FUNDACAO)([^A-Z]|$)/],
  ['alvenaria', /(^|[^A-Z])(ALV|ALVENARIA|VEDACAO)([^A-Z]|$)/],
  ['arq', /(^|[^A-Z])(ARQ|ARC|ARQUITETURA|ARQUITETONICO)([^A-Z]|$)/],
];
// Nome por extenso da prancha, pelo código da Thórus no arquivo: quem está na obra lê "Elétrica", não "ELE-EXE-0006".
const CODIGOS = { ARQ: 'Arquitetura', EST: 'Estrutura', HID: 'Hidráulica', SAN: 'Sanitário', SDR: 'Sanitário e drenagem', DRE: 'Drenagem', ELE: 'Elétrica', EEC: 'Elétrica, cotas', OCT: 'Elétrica', COM: 'Comunicação', TEL: 'Comunicação', PCI: 'Incêndio', CLI: 'Climatização', VEN: 'Ventilação', EPR: 'Pressurização de escadas', PSC: 'Pressurização de escadas', SPD: 'SPDA', SPDA: 'SPDA', PDA: 'SPDA', SPK: 'Sprinklers', EXA: 'Exaustão', PIS: 'Piscina', GLP: 'Gás', GAS: 'Gás', FUR: 'Furos', PAS: 'Furos' };
export function nomePrancha({ nome, meta }) { const s = nome.replace(/\.pdf$/i, ''), d = s.toUpperCase().split(/[^A-Z]+/).map((x) => CODIGOS[x]).find(Boolean) ?? (/PRO[ ._-]DES\b/i.test(s) ? 'Elétrica' : undefined), r = s.replace(/^.*?(?:PBA|EX-\d+)[\s-]*/i, '').replace(/-?RV?\d+$/i, '').trim(); const t = meta?.titulo || r || s; return d ? `${d} · ${t}` : t; }
// Nome curto do modelo para quem está na obra: "Elétrica 4", "Estrutura". O número só aparece quando a disciplina tem mais de um arquivo.
const ZONAS = { TOR: 'torre', TIP: 'tipo', EMB: 'embasamento', SUB: 'subsolo', GER: 'geral' };
export function nomeModelo(nome, todos = [], disciplina = null) {
  const cod = (n) => n.toUpperCase().split(/[^A-Z]+/).find((x) => CODIGOS[x]), c = cod(nome), num = nome.match(/[-_](\d{4})[-_]/)?.[1]; if (!c) { const d = disciplina ?? disciplinaDoArquivo(nome); return d === 'arq' ? 'Arquitetura' : CAMADAS.find((x) => x.id === d)?.nome ?? nome.replace(/\.ifc$/i, '').replace(/[\s_-]*(?:RV?|REV)\d+$/i, ''); }
  if (todos.filter((n) => cod(n) === c).length < 2) return CODIGOS[c]; const z = nome.toUpperCase().split(/[^A-Z]+/).map((x) => ZONAS[x]).find(Boolean); return CODIGOS[c] + (num ? ' ' + +num : z ? ', ' + z : '');
}
export const revisaoDe = (nome) => { const m = [...nome.replace(/\.\w+$/, '').matchAll(/(?:^|[^A-Z])(?:RV?|REV)(\d{1,3})(?=$|[^\d])/gi)].at(-1); return m ? 'R' + +m[1] : ''; };
export function disciplinaDoArquivo(nome) {
  const n = nome.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  return PISTAS.find(([, re]) => re.test(n))?.[0] ?? 'auto';
}

const EH_PAREDE = /^IfcWall/i;
const EH_ESTRUTURA = /^Ifc(Column|Beam|Slab|Footing|Pile|Member|Plate|Reinforcing|Stair|Ramp|Tendon)/i;
const EH_INCENDIO = /^Ifc(FireSuppression|Alarm)/i;
const EH_ELETRICA = /^Ifc(Cable|Junction|Light|Lamp|Outlet|Electric|Switching|Protective|Transformer|Communication|AudioVisual|Solar)/i;
const EH_CLIMA = /^Ifc(Duct|AirTerminal|Air|Unitary|Fan|Damper|Chiller|Coil|Compressor|Condenser|Evaporat|Cooling)/i;
const EH_HIDRAULICA = /^Ifc(Pipe|Sanitary|Valve|Pump|Tank|Waste|FlowMeter|Interceptor|StackTerminal)/i;
export function camadaDe(tipo, disciplina) {
  if (disciplina === 'arq') return EH_PAREDE.test(tipo) ? 'alvenaria' : 'arquitetura';
  if (disciplina && disciplina !== 'auto') return disciplina;
  if (EH_PAREDE.test(tipo)) return 'alvenaria';
  if (EH_ESTRUTURA.test(tipo)) return 'estrutura';
  if (EH_INCENDIO.test(tipo)) return 'incendio';
  if (EH_ELETRICA.test(tipo)) return 'eletrica';
  if (EH_CLIMA.test(tipo)) return 'clima';
  if (EH_HIDRAULICA.test(tipo) || /^Ifc(Flow|Distribution)/i.test(tipo)) return 'hidraulica';
  return 'arquitetura';
}
