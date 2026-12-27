// O que parou de funcionar sem ninguém perceber: saúde do servidor, para o Fly e para quem vigia de fora, e avisos em português para a equipe.
import { readdirSync, statSync } from 'node:fs'; import { join } from 'node:path';
const H = 36e5, dia = (t) => new Date(t).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' });
export const poucoEspaco = (d) => d.livre < d.total * 0.1, emGB = (n) => (n / 1073741824).toFixed(1).replace('.', ',');
const TRABALHO = { conferir: 'comparar a posição dos modelos', encaixar: 'posicionar as pranchas', cruzar: 'cruzar as disciplinas' };

export function criarAlertas({ um, todos, rodar, lembra, lembrar, falhas, versao, espaco, pasta, comDrive = false, comCopia = false }) {
  const tenta = (f, se) => { try { return f(); } catch { return se; } };
  // Cópia de segurança: a cada 20 a 26 horas. O código de saída do programa diz se a última deu certo; a pasta diz de quando é a última que existe.
  if (comCopia && !lembra('copia')?.desde) lembrar('copia', { ...lembra('copia'), desde: new Date().toISOString() });
  const anotarCopia = (codigo) => lembrar('copia', { desde: new Date().toISOString(), ...lembra('copia'), codigo, quando: new Date().toISOString() });
  const ultimaCopia = () => tenta(() => Math.max(0, ...readdirSync(join(pasta, 'copias')).filter((n) => /^thorus-[\d-]+$/.test(n)).map((n) => statSync(join(pasta, 'copias', n)).mtimeMs)), 0);
  const copia = () => { if (!comCopia) return null; const c = lembra('copia') ?? {}, u = ultimaCopia(), desde = Math.max(u, Date.parse(c.desde) || 0); return c.codigo ? `A última cópia de segurança falhou, em ${dia(c.quando)}. Avise quem cuida do servidor.` : Date.now() - desde > 30 * H ? `A cópia de segurança não é feita desde ${dia(desde)}. Avise quem cuida do servidor.` : null; };
  // Pasta que não é lida há mais de um dia: conta da última leitura boa ou, se nunca houve, da primeira falha.
  const pastas = () => (comDrive ? todos('SELECT f.projeto,f.visto,f.erro,p.nome FROM fontes f JOIN projetos p ON p.id=f.projeto WHERE p.ativo=1') : []).map((x) => { const desde = x.visto ?? lembra('leitura:' + x.projeto)?.falhou; return { ...x, desde, parada: !!desde && Date.now() - Date.parse(desde) > 24 * H }; });
  const ligado = (p) => !!um('SELECT 1 FROM fontes WHERE projeto=?', p); // sem pasta do Drive, a tela não mostra "Atualizar agora"
  function alertas() {
    const l = [], poe = (id, texto) => texto && l.push({ id, texto }), d = tenta(espaco, null); poe('copia', copia()); if (d && poucoEspaco(d)) poe('disco', `Restam ${emGB(d.livre)} GB livres no disco do servidor. Arquivos grandes podem não entrar.`);
    for (const x of pastas()) if (x.parada) poe('drive:' + x.projeto, `${x.nome}: a pasta do Drive não é conferida desde ${dia(x.desde)}. ${x.erro ?? 'O motivo está em Arquivos do projeto.'}`);
    for (const [k, x] of falhas.lista()) { if (x.n < falhas.LIMITE) continue; const [tipo, id] = k.split(':');
      if (tipo === 'preparar') { const a = x.entrada === versao && um('SELECT a.nome,a.projeto pid,p.nome projeto FROM arquivos a JOIN projetos p ON p.id=a.projeto WHERE a.id=? AND a.ativo IN (1,2) AND p.ativo=1', id); if (a) poe('conversao:' + id, `${a.projeto}: não consegui converter ${a.nome} em ${falhas.LIMITE} tentativas. Exporte de novo${ligado(a.pid) ? ' ou toque em Atualizar agora, em Arquivos do projeto' : ' e repita o envio'}.`); }
      else if (TRABALHO[tipo]) { const p = um('SELECT nome FROM projetos WHERE id=? AND ativo=1', id); if (p) poe(tipo + ':' + id, `${p.nome}: não consegui ${TRABALHO[tipo]} em ${falhas.LIMITE} tentativas. ${ligado(id) ? 'Toque em Atualizar agora, em Arquivos do projeto.' : 'Tento de novo quando um arquivo do projeto mudar.'}`); } }
    return l;
  }
  // O Fly tira o site do ar quando "banco" falha; por isso ele olha só isso. O resto é para vigiar de fora, e a gravação de teste acontece no máximo uma vez por minuto.
  const banco = () => tenta(() => (um('SELECT id FROM usuarios LIMIT 1'), true), false); let sonda = { em: 0, ok: true };
  const grava = () => { if (Date.now() - sonda.em >= 6e4) sonda = { em: Date.now(), ok: tenta(() => (rodar("INSERT INTO lembretes VALUES('sonda',?) ON CONFLICT(chave) DO UPDATE SET dados=excluded.dados", JSON.stringify(new Date().toISOString())), true), false) }; return sonda.ok; };
  const saude = () => { const r = { banco: banco(), grava: grava(), copia: tenta(() => !copia(), false), drive: tenta(() => { const l = pastas(); return !l.length || l.some((x) => !x.parada); }, false), disco: tenta(() => !poucoEspaco(espaco()), false) }; return { ok: Object.values(r).every(Boolean), ...r }; };
  return { alertas, banco, saude, anotarCopia };
}
