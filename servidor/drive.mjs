// Leitura da pasta do projeto: direto no Google Drive (conta de serviço, só leitura) ou numa pasta do computador que espelha o Drive.
// Nada aqui grava, move ou apaga no Drive: a permissão pedida ao Google é somente de leitura.
import { createSign, createHash } from 'node:crypto'; import { createReadStream, createWriteStream, readdirSync, statSync, rmSync, existsSync, readFileSync, realpathSync } from 'node:fs'; import { join, resolve, sep, basename } from 'node:path'; import { pipeline } from 'node:stream/promises'; import { Readable, Transform } from 'node:stream';
import { OBSOLETO } from './escolha.mjs';
const PASTA = 'application/vnd.google-apps.folder', ATALHO = 'application/vnd.google-apps.shortcut', espera = (ms) => new Promise((r) => setTimeout(r, ms)), b64 = (x) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x)).toString('base64url'), util = (n) => /\.(ifc|pdf|rvt)$/i.test(n), velha = (n) => OBSOLETO.test(n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase());
export class ErroDrive extends Error {}
// Erro do disco daqui, e não da conexão: insistir só gastaria a cota do Google.
const DISCO = ['ENOSPC', 'EDQUOT', 'EFBIG', 'EIO', 'EROFS', 'EACCES', 'EPERM', 'EMFILE', 'ENFILE', 'ENOENT'], doDisco = (e, nome) => (DISCO.includes(e.code) ? new ErroDrive(`Não consegui gravar ${nome} no servidor${['ENOSPC', 'EDQUOT'].includes(e.code) ? ': falta espaço no disco' : ''}.`) : null), contar = (feito) => new Transform({ transform(c, _, cb) { try { feito(c); } catch (e) { return cb(e); } cb(null, c); } });
// Onde ficam os projetos: os drives compartilhados "100_PROJETOS" a "107_PROJETOS 2026" e os dos próximos anos. Os demais não casam com este nome.
export const GAVETA = /^\d{3}_PROJETOS(\s+\d{4})?$/;
// "12345 - Construtora - Nome da obra - Cidade - UF" vira código, cliente, nome e lugar. Pasta sem código não é projeto.
export const lerProjeto = (pasta) => { const m = /^(\d{4,6}[A-Z]?)\s*[-–]\s*(.+)$/.exec(pasta.normalize('NFC').trim()); if (!m) return null; const [cliente, obra, ...lugar] = m[2].split(/\s+[-–]\s+/).map((x) => x.trim()).filter(Boolean); return { codigo: m[1], nome: obra ?? cliente, cliente: obra ? cliente : '', lugar: lugar.join(' - ') }; };
const ordenar = (l) => l.sort((a, b) => b.codigo.localeCompare(a.codigo, 'pt-BR', { numeric: true }));
export const idDaPasta = (t) => /\/folders\/([\w-]{10,})/.exec(t)?.[1] ?? /[?&]id=([\w-]{10,})/.exec(t)?.[1] ?? (/^[\w-]{10,}$/.test(t.trim()) ? t.trim() : null);

// A chave pode vir de um arquivo ou do cofre de segredos do servidor, como texto (JSON puro ou em base64).
const lerChave = (c) => { const t = c.trim(); return JSON.parse(t.startsWith('{') ? t : existsSync(t) ? readFileSync(t, 'utf8') : Buffer.from(t, 'base64').toString('utf8')); };
export function googleDrive(chave, { api = 'https://www.googleapis.com', pausa = 1000 } = {}) {
  let ch; try { ch = lerChave(chave); } catch { throw new ErroDrive('Não consegui ler a chave do Google.'); } if (ch.type !== 'service_account' || !ch.private_key || !ch.client_email) throw new ErroDrive('A chave do Google não é de uma conta de serviço.');
  const tokenEm = api === 'https://www.googleapis.com' ? 'https://oauth2.googleapis.com/token' : api + '/token'; let tk = null, ate = 0;
  const token = async () => {
    if (tk && Date.now() < ate) return tk; const t = Math.floor(Date.now() / 1000), corpo = `${b64({ alg: 'RS256', typ: 'JWT' })}.${b64({ iss: ch.client_email, scope: 'https://www.googleapis.com/auth/drive.readonly', aud: tokenEm, iat: t, exp: t + 3600 })}`, s = createSign('RSA-SHA256').update(corpo).sign(ch.private_key, 'base64url');
    const r = await fetch(tokenEm, { method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${corpo}.${s}` }), signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new ErroDrive('O Google recusou a chave da conta de serviço.'); const j = await r.json(); tk = j.access_token; ate = Date.now() + (j.expires_in - 120) * 1000; return tk;
  };
  const pedir = async (cam, cab = {}, longo = false) => {
    for (let n = 0; ; n++) {
      let r, falha = false; try { r = await fetch(api + '/drive/v3/' + cam, { headers: { authorization: 'Bearer ' + (await token()), ...cab }, ...(longo ? {} : { signal: AbortSignal.timeout(60000) }) }); } catch (e) { if (e instanceof ErroDrive) throw e; falha = true; }
      if (r?.ok) return r; const motivo = r ? await r.text().catch(() => '') : '', repete = falha || r.status === 429 || r.status >= 500 || (r.status === 403 && /rateLimit|RateLimit/.test(motivo));
      if (r?.status === 401 && n < 2) { tk = null; continue; } if (repete && n < 5) { await espera(pausa * 2 ** n * (1 + Math.random() / 4)); continue; }
      if (r?.status === 404) throw new ErroDrive(`Não encontrei a pasta ou o arquivo. Confira se ${ch.client_email} é Leitor no Drive compartilhado.`); if (r?.status === 403) throw new ErroDrive('O Google negou o acesso. Confira se a API do Drive está ligada e se a conta de serviço é Leitora.'); throw new ErroDrive('O Google Drive não respondeu. Tento de novo na próxima verificação.');
    }
  };
  return {
    tipo: 'google', email: ch.client_email,
    async raiz(texto) { const id = idDaPasta(texto); if (!id) throw new ErroDrive('Cole o link da pasta do projeto no Google Drive.'); const j = await (await pedir(`files/${id}?supportsAllDrives=true&fields=id,name,mimeType,driveId,trashed`)).json(); if (j.mimeType !== PASTA) throw new ErroDrive('Este link é de um arquivo. Cole o link da pasta do projeto.'); if (j.trashed) throw new ErroDrive('A pasta do projeto está na lixeira do Google Drive.'); return { pasta: j.id, nome: j.name, drive: j.driveId ?? null }; },
    async projetos() {
      const junta = async (cam, param, campo) => { const l = []; let pag = ''; do { const j = await (await pedir(cam + '?' + new URLSearchParams({ ...param, ...(pag ? { pageToken: pag } : {}) }))).json(); l.push(...(j[campo] ?? [])); pag = j.nextPageToken ?? ''; } while (pag); return l; };
      const gavetas = (await junta('drives', { pageSize: '100', fields: 'nextPageToken,drives(id,name)' }, 'drives')).filter((d) => GAVETA.test(d.name.trim())); if (!gavetas.length) throw new ErroDrive(`A conta ${ch.client_email} ainda não é Leitora dos drives de projetos (100_PROJETOS, 101_PROJETOS 2020 e assim por diante).`);
      return ordenar((await Promise.all(gavetas.map(async (d) => (await junta('files', { q: `'${d.id}' in parents and mimeType='${PASTA}' and trashed=false`, pageSize: '1000', fields: 'nextPageToken,files(id,name)', corpora: 'drive', driveId: d.id, supportsAllDrives: 'true', includeItemsFromAllDrives: 'true' }, 'files')).map((f) => { const x = lerProjeto(f.name); return x && { pasta: f.id, gaveta: d.name.trim(), ...x }; })))).flat().filter(Boolean));
    },
    async listar({ pasta, drive }) { // desce nível por nível, com várias pastas por pedido
      const saida = []; saida.atalhos = []; let nivel = [[pasta, []]], vistas = new Set([pasta]);
      for (let prof = 0; nivel.length && prof < 14; prof++) { const prox = [];
        for (let i = 0; i < nivel.length; i += 30) { const lote = new Map(nivel.slice(i, i + 30)); let pag = '';
          do { const q = `(${[...lote.keys()].map((x) => `'${x}' in parents`).join(' or ')}) and trashed=false`, j = await (await pedir('files?' + new URLSearchParams({ q, pageSize: '1000', fields: 'nextPageToken,incompleteSearch,files(id,name,mimeType,size,modifiedTime,md5Checksum,parents,shortcutDetails(targetMimeType))', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true', ...(drive ? { corpora: 'drive', driveId: drive } : {}), ...(pag ? { pageToken: pag } : {}) }))).json(); if (j.incompleteSearch) throw new ErroDrive('O Google devolveu a lista incompleta. Tento de novo na próxima verificação.');
            for (const f of j.files) { const pai = f.parents?.find((x) => lote.has(x)), cam = lote.get(pai) ?? []; if (f.mimeType === PASTA) { if (!vistas.has(f.id) && !velha(f.name)) { vistas.add(f.id); prox.push([f.id, [...cam, f.name]]); } } else if (f.mimeType === ATALHO) { if (util(f.name) || (f.shortcutDetails?.targetMimeType === PASTA && !velha(f.name))) saida.atalhos.push({ nome: f.name, caminho: cam }); } /* o atalho pode levar a outro projeto: não é seguido, só avisado */ else if (util(f.name) && f.size) saida.push({ id: f.id, nome: f.name.normalize('NFC'), caminho: cam, tamanho: +f.size, modificado: f.modifiedTime, md5: f.md5Checksum }); } pag = j.nextPageToken ?? '';
          } while (pag); }
        nivel = prox; }
      return saida;
    },
    async baixar(a, destino, andou = () => {}) { // continua de onde parou se a conexão cair no meio
      let soma = createHash('md5'), n = 0; rmSync(destino, { force: true });
      for (let t = 0; n < a.tamanho; t++) { const antes = n; try { const r = await pedir(`files/${a.id}?alt=media&supportsAllDrives=true`, n ? { range: `bytes=${n}-` } : {}, true); if (n && r.status !== 206) throw new ErroDrive(`O Google não continuou o envio de ${a.nome}.`); let parado; const cuida = new AbortController(), adia = () => { clearTimeout(parado); parado = setTimeout(() => cuida.abort(), 90000); }; adia();
          try { await pipeline(Readable.fromWeb(r.body), contar((c) => { adia(); n += c.length; soma.update(c); andou(n); }), createWriteStream(destino, { flags: 'a' }), { signal: cuida.signal }); } finally { clearTimeout(parado); } if (n === antes) break; } catch (e) { if (e instanceof ErroDrive) throw e; const local = doDisco(e, a.nome); if (local) throw local; if (t >= 6) throw new ErroDrive(`A conexão caiu ao trazer ${a.nome}.`); await espera(pausa * 2 ** t); // espera antes de olhar: o último pedaço ainda pode estar sendo gravado
          const real = existsSync(destino) ? statSync(destino).size : 0; if (real !== n) { soma = createHash('md5'); n = 0; if (real) for await (const c of createReadStream(destino)) { soma.update(c); n += c.length; } } } } // continua do que está mesmo no disco; as tentativas não recomeçam
      if (n !== a.tamanho || (a.md5 && soma.digest('hex') !== a.md5)) { rmSync(destino, { force: true }); throw new ErroDrive(`${a.nome} chegou diferente do original. Tento de novo na próxima verificação.`); }
    },
  };
}

// Pasta do computador, por exemplo o Google Drive para computador. Só enxerga o que está dentro da base configurada no servidor.
export function pastaLocal(base) {
  const topo = realpathSync(resolve(base)), dentro = (p) => { let f; try { f = realpathSync(resolve(topo, p)); } catch { throw new ErroDrive('Não encontrei esta pasta.'); } if (f !== topo && !f.startsWith(topo + sep)) throw new ErroDrive('Não encontrei esta pasta.'); return f; };
  return { tipo: 'pasta',
    async raiz(texto) { const f = dentro(texto.trim().replace(/^[/\\]+/, '') || '.'); if (!statSync(f).isDirectory()) throw new ErroDrive('Escolha a pasta do projeto, não um arquivo.'); return { pasta: f === topo ? '.' : f.slice(topo.length + 1), nome: basename(f), drive: null }; },
    async projetos() { const pastas = (d) => readdirSync(join(topo, d), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name), g = pastas('.').filter((n) => GAVETA.test(n)); return ordenar((g.length ? g : ['.']).flatMap((d) => pastas(d).map((n) => { const x = lerProjeto(n); return x && { pasta: join(d, n), gaveta: d === '.' ? '' : d, ...x }; }).filter(Boolean))); },
    async listar({ pasta }) { const saida = [], desce = (d, cam) => { if (cam.length > 14) return; for (const e of readdirSync(d, { withFileTypes: true })) { const f = join(d, e.name), nome = e.name.normalize('NFC'); if (e.isDirectory()) { if (!velha(nome)) desce(f, [...cam, nome]); } else if (e.isFile() && util(nome)) { const s = statSync(f); if (s.size) saida.push({ id: createHash('sha1').update(f.slice(topo.length)).digest('hex'), local: f, nome, caminho: cam, tamanho: s.size, modificado: s.mtime.toISOString() }); } } }; desce(dentro(pasta), []); return saida; },
    async baixar(a, destino, andou = () => {}) { const f = dentro(a.local); let n = 0; await pipeline(createReadStream(f), contar((c) => andou((n += c.length))), createWriteStream(destino)).catch((e) => { throw doDisco(e, a.nome) ?? e; }); if (n !== a.tamanho) { rmSync(destino, { force: true }); throw new ErroDrive(`${a.nome} mudou durante a leitura. Tento de novo na próxima verificação.`); } },
  };
}
