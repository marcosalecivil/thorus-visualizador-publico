// Sistemas dentro de cada disciplina: "Esgoto", "Água fria", "Pilares", "Portas". É o segundo nível das chaves de visualização.
const SISTEMAS = [
  [/exhaust|exaust/i, 'Exaustão'], [/supply air|fornecimento|insufl/i, 'Insuflamento'], [/return air|retorno de ar|ar de retorno/i, 'Retorno de ar'],
  [/domestic cold|agua fria|\bAF\b|potavel/i, 'Água fria'], [/domestic hot|agua quente|\bAQ\b/i, 'Água quente'], [/pluvial|storm|drenagem/i, 'Água pluvial e drenagem'],
  [/sanitary|esgoto|\bESG\b/i, 'Esgoto'], [/^vent$|ventilacao/i, 'Ventilação'], [/fire protection|incendio|sprinkler|hidrante/i, 'Rede de incêndio'], [/\bgas\b|\bGLP\b/i, 'Gás'],
];
const CATEGORIAS = [
  [/^IfcColumn/i, 'Pilares'], [/^IfcBeam/i, 'Vigas'], [/^IfcSlab/i, 'Lajes e pisos'], [/^Ifc(Footing|Pile)/i, 'Fundações'], [/^IfcStair/i, 'Escadas'], [/^IfcRamp/i, 'Rampas'], [/^IfcReinforcing|^IfcTendon/i, 'Armaduras'], [/^Ifc(Member|Plate)/i, 'Perfis e chapas'],
  [/^IfcWall/i, 'Paredes'], [/^IfcDoor/i, 'Portas'], [/^IfcWindow/i, 'Janelas'], [/^IfcCurtainWall/i, 'Pele de vidro'], [/^IfcRailing/i, 'Guarda-corpos'], [/^IfcCovering/i, 'Forros e revestimentos'], [/^IfcRoof/i, 'Cobertura'], [/^IfcFurni|^IfcSystemFurniture/i, 'Mobiliário'],
  [/^IfcSanitaryTerminal/i, 'Louças e metais'], [/^Ifc(Light|Lamp)/i, 'Luminárias'], [/^Ifc(Outlet|Switching)/i, 'Tomadas e interruptores'], [/^Ifc(FlowTerminal|AirTerminal|FireSuppression|StackTerminal|WasteTerminal)$/i, 'Terminais'], [/^Ifc(FlowController|Valve|Damper|Protective|FlowMeter|Alarm)/i, 'Registros e controles'],
  [/^Ifc(FlowMovingDevice|FlowStorage|FlowTreatment|EnergyConversion|Pump|Fan|Tank|Unitary|Boiler|Chiller|Electric|Transformer)/i, 'Equipamentos'], [/Fitting/i, 'Conexões'], [/^Ifc(FlowSegment|Pipe|Duct|Cable)/i, 'Tubos, dutos e cabos'],
];
const semAcento = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
// "Tipos de tubos:Tubo PVC 100mm:1234567" vira "Tubo PVC 100mm": quem está na obra não precisa do código do Revit.
export function nomeLimpo(n) { const p = String(n).replace(/:\d+$/, '').split(':').map((x) => x.trim()).filter(Boolean), f = p.at(-1) ?? ''; return p.length > 1 && f.length > 5 && !/^padr[aã]o$/i.test(f) ? f : p.length > 1 && f !== p[0] ? `${p[0]} · ${f}` : p[0] || 'Elemento'; }
export function sistemaLegivel(s) {
  const n = semAcento(String(s ?? '')).trim(); if (!n || /^(undefined|indefinido|outros?|other|nao definido)$/i.test(n)) return ''; const c = SISTEMAS.find(([re]) => re.test(n)); if (c) return c[1];
  return String(s).trim().replace(/^[.\-_\s]+|^[A-Z]\./, '').replace(/[_-]+/g, ' ').replace(/([a-zà-ú])([A-Z])/g, '$1 $2').replace(/([A-Z])([A-Z][a-zà-ú])/g, '$1 $2').replace(/\s+/g, ' ').trim();
}
const FURO = { HID: 'Hidráulica', SAN: 'Esgoto', SDR: 'Esgoto e drenagem', ELE: 'Elétrica', PCI: 'Incêndio', INC: 'Incêndio', CLI: 'Climatização', GAS: 'Gás', COM: 'Comunicação', CS: 'Caixa sifonada', AGR: 'Agrupados', VEN: 'Ventilação', EPR: 'Pressurização' };
const NAO_AR = new Set(['Exaustão', 'Insuflamento', 'Retorno de ar']); // o SPDA costuma ser modelado com dutos: o nome do sistema ali não diz nada
export function grupoDe(tipo, nome, sistema, camada) {
  if (camada === 'furos') { const c = String(nome).match(/:\s*([A-Z]{2,3})\b/)?.[1]; return FURO[c] ? 'Furos · ' + FURO[c] : 'Outros furos'; }
  const s = sistemaLegivel(sistema); if (s && ['hidraulica', 'clima', 'incendio', 'eletrica'].includes(camada) && !(camada === 'eletrica' && NAO_AR.has(s))) return s;
  if (/^Ifc(BuildingElementProxy|Flow|Distribution)/i.test(tipo)) { const n = semAcento(String(nome)); for (const [re, r] of [[/eletroduto|conduite|condulete/i, 'Eletrodutos'], [/eletrocalha|leito|perfilado/i, 'Eletrocalhas'], [/cabo|cordoalha|barra chata/i, 'Cabos e barras'], [/tomada|interruptor/i, 'Tomadas e interruptores'], [/luminaria/i, 'Luminárias'], [/quadro|painel/i, 'Quadros'], [/placa.*saida|sinaliza/i, 'Sinalização'], [/extintor/i, 'Extintores'], [/caixa/i, 'Caixas']]) if (re.test(n)) return r; }
  return CATEGORIAS.find(([re]) => re.test(tipo))?.[1] ?? 'Outros elementos';
}
// Cores para "colorir por": doze tons bem separados, legíveis sobre a prancha branca.
export const PALETA = ['#2F7FD6', '#D5322D', '#1FA38A', '#E9A21B', '#7B3FB0', '#5B8C1A', '#E0218A', '#0E7C9B', '#B4602A', '#4A4FC4', '#8A8D00', '#7A7285'];
