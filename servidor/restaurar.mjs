// Volta o servidor para uma cópia de segurança.
//   node servidor/restaurar.mjs                  mostra as cópias que existem
//   node servidor/restaurar.mjs <nome da cópia>  confere a cópia e deixa o pedido, que é atendido quando o servidor ligar de novo, antes de abrir o banco
// O que está no ar hoje não se perde: vai para a pasta antes-de-restaurar-<data>, ao lado do banco. Os modelos do Drive não vêm na cópia; o servidor busca de novo na pasta do projeto.
import { DatabaseSync } from 'node:sqlite'; import { chownSync, copyFileSync, existsSync, linkSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'; import { join, resolve } from 'node:path'; import { pathToFileURL } from 'node:url';
import { pastaDados, virarDono } from './maquina.mjs';
const NOME = /^thorus-[\d-]+$/, PEDIDO = 'restaurar.json', BANCO = ['dados.db', 'dados.db-wal', 'dados.db-shm'], lista = (d) => (existsSync(d) ? readdirSync(d) : []);
export const copias = (dados) => lista(join(dados, 'copias')).filter((n) => NOME.test(n) && existsSync(join(dados, 'copias', n, 'dados.db'))).sort();
// Lê a cópia sem mexer nela: nem os arquivos auxiliares do banco são criados ali.
export function conferirCopia(dados, nome) {
  const f = join(dados, 'copias', String(nome), 'dados.db'); if (!NOME.test(nome) || !existsSync(f)) throw new Error(`Não achei a cópia ${nome}.`); const u = pathToFileURL(f); u.search = '?immutable=1'; let db;
  try { db = new DatabaseSync(u, { readOnly: true }); const r = db.prepare('PRAGMA integrity_check').all().map((x) => x.integrity_check).join(), n = (t) => db.prepare(`SELECT COUNT(*) n FROM ${t}`).get().n; if (r !== 'ok') throw new Error(r.slice(0, 200)); const x = { contas: n('usuarios'), projetos: n('projetos'), registros: n('registros') }; if (!x.contas) throw new Error('não há nenhuma conta nela'); return x; }
  catch (e) { throw new Error(`A cópia ${nome} está com defeito (${e.message}). Escolha outra.`); } finally { db?.close(); }
}
export function pedirCopia(dados, nome) { const x = conferirCopia(dados, nome); writeFileSync(join(dados, PEDIDO), JSON.stringify({ copia: nome, pedido: new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-') })); return x; }
// Atende o pedido ao ligar. Se algo der errado, o servidor liga com os dados que já tinha. Interrompido no meio, termina na próxima vez.
export function aplicarPedido(dados, dono = null, avisar = console.log) {
  const ped = join(dados, PEDIDO); if (!existsSync(ped)) return null; const banco = join(dados, 'dados.db'), novo = banco + '.nova', meu = (f) => { if (dono !== null) chownSync(f, dono, dono); }, tirados = []; let guarda = null;
  try {
    const { copia, pedido } = JSON.parse(readFileSync(ped, 'utf8')); if (!/^[\d-]+$/.test(pedido)) throw new Error('Pedido inválido.'); guarda = join(dados, 'antes-de-restaurar-' + pedido); if (existsSync(join(guarda, 'dados.db')) && existsSync(banco)) { rmSync(ped); return null; } // já tinha terminado: faltou só apagar o pedido
    const x = conferirCopia(dados, copia), de = join(dados, 'copias', copia); copyFileSync(join(de, 'dados.db'), novo); meu(novo);
    const arqs = join(dados, 'arquivos'); mkdirSync(arqs, { recursive: true }); meu(arqs); let n = 0; for (const f of lista(join(de, 'arquivos'))) { const p = join(arqs, f); if (existsSync(p)) continue; try { linkSync(join(de, 'arquivos', f), p); } catch { copyFileSync(join(de, 'arquivos', f), p); } meu(p); n++; }
    // Os auxiliares do banco antigo saem junto com ele; deixados aqui, seriam aplicados por cima da cópia.
    for (const b of BANCO) if (existsSync(join(dados, b))) { mkdirSync(guarda, { recursive: true }); meu(guarda); renameSync(join(dados, b), join(guarda, b)); tirados.push(b); }
    renameSync(novo, banco); rmSync(ped); avisar(`Cópia ${copia} restaurada: ${x.contas} contas, ${x.projetos} projetos, ${x.registros} registros e ${n} arquivos de volta. O que estava no ar ficou em ${guarda}.`); return { copia, guarda, arquivos: n, ...x };
  } catch (e) {
    console.error(`Não consegui restaurar a cópia: ${e.message} O servidor liga com os dados que já tinha.`); try { if (!existsSync(banco)) for (const b of tirados) renameSync(join(guarda, b), join(dados, b)); rmSync(novo, { force: true }); renameSync(ped, ped + '.falhou'); } catch (x) { console.error(x.message); } return null;
  }
}
if (process.argv[1] && resolve(process.argv[1]) === resolve(import.meta.filename)) {
  const dados = pastaDados(), nome = process.argv[2], hora = (n) => { const d = new Date(n.slice(7, 17) + 'T' + n.slice(18).replace('-', ':') + ':00Z'); return isNaN(d) ? '' : `   (${d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })}, hora de Brasília)`; }; /* o nome traz a hora de Londres */ virarDono(dados); const l = copias(dados), site = process.env.FLY_APP_NAME;
  if (!nome) { console.log(l.length ? `Cópias de segurança, da mais antiga para a mais nova:\n${l.map((x) => '  ' + x + hora(x)).join('\n')}\nPara voltar a uma delas, rode de novo com o nome dela no fim.` : 'Nenhuma cópia em ' + join(dados, 'copias')); process.exit(l.length ? 0 : 1); }
  try { const x = pedirCopia(dados, nome); console.log(`A cópia ${nome} está boa: ${x.contas} contas, ${x.projetos} projetos e ${x.registros} registros. Ela entra quando o servidor ligar de novo${site ? `. Rode no computador: fly apps restart ${site}` : ': pare e ligue o servidor.'}`); } catch (e) { console.error(e.message); process.exit(1); }
}
