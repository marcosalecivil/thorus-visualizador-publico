// Formato da conversa entre o site e a máquina conversora: uma sequência de [tamanho][cabeçalho JSON][bytes do arquivo, quando houver].
import { createReadStream, mkdirSync, statSync } from 'node:fs'; import { open } from 'node:fs/promises'; import { dirname } from 'node:path';
export const cabecalho = (o) => { const b = Buffer.from(JSON.stringify(o)), t = Buffer.alloc(4); t.writeUInt32LE(b.length); return Buffer.concat([t, b]); };
const vazar = (s) => new Promise((ok, erro) => { const fim = (e) => { s.off('drain', bom); s.off('close', caiu); s.off('error', fim); e ? erro(e) : ok(); }, bom = () => fim(), caiu = () => fim(new Error('a conexão caiu')); s.once('drain', bom); s.once('close', caiu); s.once('error', fim); });
export const escrever = async (s, b) => { if (s.destroyed || s.writableEnded) throw new Error('a conexão caiu'); if (!s.write(b)) await vazar(s); };
export async function mandarArquivo(s, nome, arq) { const t = statSync(arq).size; await escrever(s, cabecalho({ arq: nome, t })); let n = 0; if (t) for await (const c of createReadStream(arq, { end: t - 1, highWaterMark: 262144 })) { n += c.length; await escrever(s, c); } if (n !== t) throw new Error('o arquivo mudou durante o envio'); }
export async function mandarTexto(s, chave, b) { await escrever(s, cabecalho({ [chave]: true, t: b.length })); if (b.length) await escrever(s, b); }
// Lê a sequência. Para cada cabeçalho, "ao" devolve onde gravar os bytes que vêm depois: um caminho, ou nada para receber tudo na memória em "ao(cabeçalho, bytes)".
export async function receber(fluxo, ao, { maxCab = 262144, maxMemoria = 2 ** 28 } = {}) {
  let resto = Buffer.alloc(0), cab = null, falta = 0, arq = null, partes = null;
  const fechar = async () => { if (arq) { await arq.close(); arq = null; } else if (partes) { const p = partes; partes = null; await ao(cab, Buffer.concat(p)); } cab = null; };
  try {
    for await (let c of fluxo) while (c.length) {
      if (cab) { const p = c.subarray(0, falta); if (arq) await arq.writeFile(p); else partes.push(Buffer.from(p)); falta -= p.length; c = c.subarray(p.length); if (!falta) await fechar(); continue; }
      resto = resto.length ? Buffer.concat([resto, c]) : c; if (resto.length < 4) break; const n = resto.readUInt32LE(0); if (!n || n > maxCab) throw new Error('mensagem inválida'); if (resto.length < 4 + n) break;
      const x = JSON.parse(resto.toString('utf8', 4, 4 + n)); c = resto.subarray(4 + n); resto = Buffer.alloc(0); if (x.t === undefined) { if ((await ao(x)) === false) return; continue; } if (!Number.isSafeInteger(x.t) || x.t < 0) throw new Error('mensagem inválida');
      cab = x; falta = x.t; const destino = await ao(x); if (typeof destino === 'string') { mkdirSync(dirname(destino), { recursive: true }); arq = await open(destino, 'w'); } else { if (x.t > maxMemoria) throw new Error('mensagem grande demais'); partes = []; } if (!falta) await fechar();
    }
    if (cab || resto.length) throw new Error('a conexão caiu no meio');
  } finally { await arq?.close().catch(() => {}); }
}
