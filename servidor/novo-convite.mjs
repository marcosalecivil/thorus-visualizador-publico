// Link de acesso novo para uma conta que já existe: node servidor/novo-convite.mjs <e-mail>. Serve para o administrador que esqueceu a senha e não tem outro para gerar o link pelo aplicativo.
// Quem roda isto já tem acesso ao servidor. O link vale 7 dias, uma vez só, e troca a senha; o anterior deixa de valer.
import { DatabaseSync } from 'node:sqlite'; import { existsSync } from 'node:fs'; import { join } from 'node:path'; import { pastaDados, virarDono } from './maquina.mjs'; import { criarConvite } from './servidor.mjs';
const sai = (m) => { console.error(m); process.exit(1); }, email = String(process.argv[2] ?? '').trim().toLowerCase(), dados = pastaDados(), banco = join(dados, 'dados.db'), site = process.env.FLY_APP_NAME;
if (!email) sai('Uso: node servidor/novo-convite.mjs <e-mail da conta>'); if (!existsSync(banco)) sai('Não achei o banco em ' + dados); virarDono(banco); // como administrador da máquina, os arquivos auxiliares do banco nasceriam fora do alcance do servidor
const db = new DatabaseSync(banco); db.exec('PRAGMA busy_timeout=5000'); const u = db.prepare('SELECT id,ativo FROM usuarios WHERE email=?').get(email);
if (!u) { db.close(); sai('Não há conta com o e-mail ' + email + '.'); } if (!u.ativo) { db.close(); sai('Esta conta está desativada. Peça a um administrador para reativar.'); }
const t = criarConvite(db, u.id); db.close(); console.log(`Abra este endereço em até 7 dias e escolha uma senha nova:\n${site ? `https://${site}.fly.dev` : '<endereço do site>'}/#convite=${t}`);
