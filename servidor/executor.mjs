// Onde roda o trabalho pesado (converter, conferir, posicionar e cruzar). Sem CONVERSOR_URL, em outro processo desta máquina.
// Com CONVERSOR_URL, na máquina conversora do Fly: ela liga quando chega trabalho, recebe só os arquivos daquele trabalho, devolve o resultado e desliga.
import http from 'node:http'; import { spawn } from 'node:child_process'; import { randomUUID } from 'node:crypto'; import { existsSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'; import { join, relative, sep } from 'node:path'; import { createInterface } from 'node:readline';
import { emSegundoPlano, heapMB } from './maquina.mjs'; import { cabecalho, escrever, mandarArquivo, mandarTexto, receber } from './pacote.mjs';
export const SCRIPTS = ['preparar', 'preparar-prancha', 'alinhar', 'encaixar', 'coordenar'], MARCA = '@RAIZ@', PECA = /^[a-z]{1,8}\d{0,4}$/;
// O processo que abre arquivos de fora não recebe os segredos do servidor.
const AMBIENTE = ['PATH', 'HOME', 'TMPDIR', 'TZ', 'LANG', 'NODE_ENV', 'DETALHE', 'QUALIDADE'], ambiente = () => Object.fromEntries(AMBIENTE.filter((k) => process.env[k] !== undefined).map((k) => [k, process.env[k]]));
const espera = (ms) => new Promise((r) => setTimeout(r, ms)), naRaiz = (raiz, p) => relative(raiz, p).split(sep).join('/');

// Pedido: { script, args, dados, precisa, saida, custo, tempo, linha }. Resposta: { ok, texto, erro, sinal }. "sinal" diz que foi interrompido, e não que o arquivo está ruim.
export function rodarLocal({ raiz, script, args = [], dados = null, custo = 800, heap = heapMB(custo), tempo = 9e5, linha = null }, aoNascer = () => {}) {
  return new Promise((ok) => {
    const lista = dados ? join(raiz, `tarefa-${randomUUID()}.json`) : null; if (lista) writeFileSync(lista, typeof dados === 'string' ? dados : JSON.stringify(dados)); let erro = '', acabou = false; const partes = [];
    const f = emSegundoPlano(spawn(process.execPath, ['--max-old-space-size=' + heap, join(import.meta.dirname, script + '.mjs'), ...(lista ? [lista] : args)], { stdio: ['ignore', 'pipe', 'pipe'], timeout: tempo, killSignal: 'SIGKILL', env: ambiente() })); aoNascer(f);
    const fim = (c, sinal) => { if (acabou) return; acabou = true; if (lista) rmSync(lista, { force: true }); ok({ ok: c === 0, texto: Buffer.concat(partes), erro: erro.trim(), sinal: sinal ?? null }); };
    if (linha) createInterface({ input: f.stdout }).on('line', linha); else f.stdout.on('data', (d) => partes.push(d)); f.stderr.on('data', (d) => (erro = (erro + d).slice(-2000))); f.on('error', (e) => { erro = e.message; fim(1); }); f.on('close', fim);
  });
}

export function criarExecutor({ raiz, url = null, segredo = '', avisar = () => {}, silencio = 90000, paciencia = 120000 }) {
  const vivos = new Set(); let fechado = false; const autoriza = segredo ? { authorization: 'Bearer ' + segredo } : {};
  const local = async (op) => { let filho; const r = await rodarLocal({ raiz, ...op }, (f) => { filho = { kill: () => f.kill('SIGKILL') }; vivos.add(filho); }); vivos.delete(filho); return r; };
  // Acorda a máquina: a primeira chamada espera ela ligar.
  const acordar = async () => { const ate = Date.now() + paciencia; for (let n = 0; !fechado; n++) { let st = 0; try { const r = await fetch(url + '/vivo', { headers: autoriza, signal: AbortSignal.timeout(30000) }); await r.arrayBuffer(); st = r.status; } catch { /* ainda ligando */ } if (st === 200) return; if (st === 401) throw new Error('a máquina conversora recusou a senha interna'); if (Date.now() > ate) throw new Error('a máquina conversora não respondeu'); await espera(Math.min(5000, 300 * 2 ** n)); } throw new Error('o servidor está desligando'); };
  async function umaVez({ script, args = [], dados = null, precisa = [], saida = null, custo = 800, heap, tempo = 9e5, linha = null }) {
    await acordar(); const parte = saida && saida + '.parte', r = { ok: false, texto: Buffer.alloc(0), erro: '', sinal: 'caiu' }; let fim = false; if (parte) { rmSync(parte, { recursive: true, force: true }); mkdirSync(parte, { recursive: true }); }
    const req = http.request(url + '/trabalho', { method: 'POST', agent: false, headers: { 'content-type': 'application/octet-stream', ...autoriza } }), mata = { kill: () => req.destroy(new Error('o servidor está desligando')) }; vivos.add(mata); req.setTimeout(silencio, () => req.destroy(new Error('a máquina conversora parou de responder')));
    const resposta = new Promise((ok, no) => { req.on('response', ok); req.on('error', no); req.on('close', () => no(new Error('a conexão caiu'))); }); resposta.catch(() => {});
    try {
      const envio = (async () => {
        await escrever(req, cabecalho({ script, args: args.map((a) => MARCA + '/' + naRaiz(raiz, a)), saida: saida ? naRaiz(raiz, saida) : null, custo, heap, tempo, linhas: !!linha }));
        for (const f of new Set(precisa)) await mandarArquivo(req, naRaiz(raiz, f), f); if (dados) await mandarTexto(req, 'dados', Buffer.from(JSON.stringify(dados).replaceAll(JSON.stringify(raiz).slice(1, -1), MARCA))); await escrever(req, cabecalho({ fim: true })); req.end();
      })(); envio.catch((e) => req.destroy(e)); const res = await resposta; if (res.statusCode !== 200) { res.resume(); throw new Error('a máquina conversora respondeu ' + res.statusCode); }
      await receber(res, (c, b) => { if (c.linha !== undefined) return linha?.(c.linha); if (c.texto) { if (b) r.texto = b; return; } if (c.arq) { if (!parte || !PECA.test(c.arq)) throw new Error('resposta inválida'); return join(parte, c.arq); } if (c.fim) { fim = true; Object.assign(r, { ok: !!c.ok, erro: c.erro ?? '', sinal: c.sinal ?? null }); } });
      if (!fim) throw new Error('a conexão caiu'); if (r.ok && saida) { if (!readdirSync(parte).length) throw new Error('o resultado veio vazio'); rmSync(saida, { recursive: true, force: true }); renameSync(parte, saida); }
    } catch (e) { Object.assign(r, { ok: false, erro: e.message, sinal: e.code === 'ENOENT' ? null : 'caiu' }); /* arquivo que falta deste lado não é queda: tentar de novo não resolve */ } finally { vivos.delete(mata); req.destroy(); if (parte && existsSync(parte)) rmSync(parte, { recursive: true, force: true }); }
    return r;
  }
  const remoto = async (op) => { let r; for (let n = 0; n < 3 && !fechado; n++) { try { r = await umaVez(op); } catch (e) { r = { ok: false, texto: Buffer.alloc(0), erro: e.message, sinal: 'caiu' }; } if (r.sinal !== 'caiu') break; if (n < 2 && !fechado) { avisar(`Conversão interrompida (${r.erro}). Tento de novo.`); await espera(1000 * 4 ** n); } } return r ?? { ok: false, texto: Buffer.alloc(0), erro: 'o servidor está desligando', sinal: 'caiu' }; };
  return { remoto: !!url, rodar: url ? remoto : local, local, parar() { fechado = true; for (const x of vivos) x.kill(); } };
}
