// Máquina conversora: recebe um trabalho com os arquivos dele, faz a conta pesada e devolve o resultado. Não guarda nada, não tem a chave do Drive e só é vista de dentro da rede privada.
// Fica ligada enquanto há trabalho; depois de alguns minutos parada, desliga sozinha e a próxima chamada a liga de novo.
import http from 'node:http'; import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'; import { tmpdir } from 'node:os'; import { join } from 'node:path'; import { createHash, timingSafeEqual } from 'node:crypto';
import { criarVagas } from './maquina.mjs'; import { cabecalho, escrever, mandarArquivo, mandarTexto, receber } from './pacote.mjs'; import { MARCA, PECA, SCRIPTS, rodarLocal } from './executor.mjs';
const LUGAR = /^(arquivos\/[\w-]{1,64}|leves\/[\w-]{1,64}(\/[a-z]{1,8}\d{0,4})?)$/, hash = (s) => createHash('sha256').update(s).digest(), exigir = (c, m) => { if (!c) throw new Error(m); };

export function criarConversor({ segredo = '', trabalho = tmpdir(), vagas = criarVagas(), pulso = 10000, avisar = console.log } = {}) {
  mkdirSync(trabalho, { recursive: true }); for (const n of readdirSync(trabalho)) if (n.startsWith('conv-')) rmSync(join(trabalho, n), { recursive: true, force: true }); // sobra de uma parada no meio
  let ativos = 0, ultimo = Date.now(); const filhos = new Set(), certo = (h) => !segredo || timingSafeEqual(hash(h ?? ''), hash('Bearer ' + segredo));
  const srv = http.createServer(async (req, res) => {
    if (req.method === 'GET' && req.url === '/vivo') { if (req.headers.authorization || !segredo) { if (!certo(req.headers.authorization)) { res.writeHead(401); return res.end(); } ultimo = Date.now(); } res.writeHead(200, { 'Content-Type': 'text/plain' }); return res.end('ok'); } if (req.method !== 'POST' || req.url !== '/trabalho') { res.writeHead(404); return res.end(); } if (!certo(req.headers.authorization)) { res.writeHead(401, { Connection: 'close' }); return res.end(); }
    ativos++; const raiz = mkdtempSync(join(trabalho, 'conv-')), t0 = Date.now(); let filho = null, foiEmbora = false, bate = null, desistir = () => {}; res.on('close', () => { foiEmbora = true; clearInterval(bate); filho ? filho.kill('SIGKILL') : desistir(new Error('quem pediu desistiu')); }); res.on('error', () => {});
    try {
      let op = null, dados = null, completo = false; await receber(req, (c, b) => {
        if (c.script) { exigir(!op && SCRIPTS.includes(c.script), 'trabalho desconhecido'); exigir(Array.isArray(c.args) && c.args.every((a) => typeof a === 'string' && a.startsWith(MARCA + '/') && LUGAR.test(a.slice(MARCA.length + 1))) && (c.saida === null || LUGAR.test(c.saida)), 'endereço inválido'); op = c; return; }
        exigir(op, 'faltou o pedido'); if (c.arq) { exigir(LUGAR.test(c.arq), 'endereço inválido'); return join(raiz, c.arq); } if (c.dados) { if (b) dados = b.toString().replaceAll(MARCA, JSON.stringify(raiz).slice(1, -1)); return; } if (c.fim) completo = true; }); exigir(op && completo, 'pedido incompleto');
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Cache-Control': 'no-store' }); res.write(cabecalho({ vivo: 1 })); bate = setInterval(() => { if (!res.destroyed) res.write(cabecalho({ vivo: 1 })); }, pulso); for (const d of ['arquivos', 'leves']) mkdirSync(join(raiz, d), { recursive: true });
      const custo = Math.max(100, Number(op.custo) || 800), r = await new Promise((ok, no) => { desistir = no; if (foiEmbora) return no(new Error('quem pediu desistiu')); vagas.pedir(custo, (soltar) => { if (foiEmbora) return soltar();
        rodarLocal({ raiz, script: op.script, args: op.args.map((a) => join(raiz, a.slice(MARCA.length + 1))), dados, custo, heap: Number(op.heap) || undefined, tempo: Math.min(72e5, Number(op.tempo) || 9e5), linha: op.linhas ? (t) => { if (!res.destroyed) res.write(cabecalho({ linha: t })); } : null }, (f) => { filho = f; filhos.add(f); }).then((x) => { filhos.delete(filho); filho = null; soltar(); ok(x); }); }); });
      clearInterval(bate); if (r.ok) { if (op.saida) for (const n of readdirSync(join(raiz, op.saida)).filter((x) => PECA.test(x))) await mandarArquivo(res, n, join(raiz, op.saida, n)); else if (!op.linhas) await mandarTexto(res, 'texto', r.texto); }
      await escrever(res, cabecalho({ fim: true, ok: r.ok, sinal: r.sinal, erro: r.erro })); res.end(); avisar(`${op.script}: ${r.ok ? 'pronto' : 'falhou'} em ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    } catch (e) { if (!foiEmbora) avisar('Trabalho recusado ou interrompido: ' + e.message); if (!res.headersSent) { res.writeHead(400, { Connection: 'close' }); res.end(); } else res.destroy(); } finally { clearInterval(bate); ativos--; ultimo = Date.now(); rmSync(raiz, { recursive: true, force: true }); }
  }); srv.requestTimeout = 0; srv.headersTimeout = 60000; srv.keepAliveTimeout = 65000;
  srv.on('close', () => { vagas.parar(); for (const f of filhos) f.kill('SIGKILL'); });
  return { srv, vagas, get ativos() { return ativos; }, parado: () => (ativos ? 0 : Date.now() - ultimo) };
}
export function ligarConversor(e = process.env) {
  const porta = Number(e.PORT) || 8080, c = criarConversor({ segredo: e.CONVERSOR_SENHA ?? '', trabalho: join(tmpdir(), 'conversor') }), descanso = (Number(e.OCIOSO_MIN) || 5) * 6e4; if (e.FLY_APP_NAME && !e.CONVERSOR_SENHA) { console.error('Falta a senha interna (CONVERSOR_SENHA).'); process.exit(1); }
  c.srv.listen(porta, e.HOST ?? '127.0.0.1', () => console.log(`Conversora na porta ${porta}: até ${c.vagas.vagas} trabalhos ao mesmo tempo, somando ${(c.vagas.mb / 1024).toFixed(1)} GB.`)); const sair = () => { c.srv.close(() => process.exit(0)); c.srv.closeIdleConnections(); setTimeout(() => process.exit(0), 5000).unref(); };
  if (e.OCIOSO_MIN !== '0') setInterval(() => { if (c.parado() > descanso) { console.log('Sem trabalho: desligando.'); sair(); } }, Math.min(15000, descanso)).unref(); process.on('SIGTERM', sair); process.on('SIGINT', sair);
}
