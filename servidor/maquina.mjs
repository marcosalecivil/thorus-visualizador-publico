// Quanto trabalho pesado cabe ao mesmo tempo nesta máquina. No Fly, a conta é da máquina conversora (4 núcleos, 8 GB) e vem do fly.toml: até 3 conversões juntas, desde que a soma da memória caiba.
import { availableParallelism, totalmem, setPriority } from 'node:os'; import { existsSync, readdirSync, rmSync, statSync, statfsSync } from 'node:fs'; import { join, resolve } from 'node:path';
const MB = 1048576, num = (v) => (v !== undefined && v !== '' && Number.isFinite(+v) && +v > 0 ? +v : null);
export const memoriaMB = () => { const limite = process.constrainedMemory?.() ?? 0, total = totalmem(); return Math.round((limite > 0 && limite < total ? limite : total) / MB); };
export const capacidade = (env = process.env, memoria = memoriaMB(), nucleos = availableParallelism()) => ({ vagas: Math.round(num(env.CONVERSORES) ?? Math.min(4, Math.max(1, nucleos - 1))), mb: Math.round(num(env.CONVERSOR_MB) ?? Math.max(1500, (memoria - 2500) * 0.75)) });
// Medido no conversor: cerca de 0,4 GB fixos mais 2,3 vezes o tamanho do IFC. Aqui com folga.
export const custoMB = (tipo, bytes = 0) => Math.round(tipo === 'ifc' ? 500 + (2.7 * bytes) / MB : tipo === 'prancha' ? 900 : tipo === 'cruzar' ? 3000 : tipo === 'encaixar' ? 1800 : 800);
export const heapMB = (custo) => Math.min(6144, Math.max(1536, Math.round(custo * 1.5)));

export function criarVagas({ vagas, mb } = capacidade()) {
  const fila = []; let usado = 0, ativos = 0, parado = false;
  function girar() {
    for (let i = 0; i < fila.length && ativos < vagas && !parado; ) {
      const j = fila[i]; if (ativos && usado + j.custo > mb) { if (++j.pulos > 12) break; i++; continue; } // o pequeno passa na frente do que não cabe, mas não para sempre
      fila.splice(i, 1); usado += j.custo; ativos++; let solto = false; const soltar = () => { if (solto) return; solto = true; usado -= j.custo; ativos--; girar(); };
      try { j.fn(soltar); } catch (e) { console.error(e); soltar(); }
    }
  }
  return { mb, vagas, pedir(custo, fn) { fila.push({ custo: Math.min(custo, mb), fn, pulos: 0 }); girar(); }, parar() { parado = true; fila.length = 0; }, get ativos() { return ativos; }, get usado() { return usado; } };
}
export const emSegundoPlano = (p) => { try { if (p?.pid) setPriority(p.pid, 10); } catch { /* sem permissão: segue na prioridade normal */ } return p; };
// Para os programas chamados à mão, dentro da máquina: onde estão os dados, e trabalhar com o usuário dono deles em vez do administrador.
export const pastaDados = (e = process.env) => e.DADOS ?? (['/dados/dados.db', '/dados/copias'].some((f) => existsSync(f)) ? '/dados' : resolve(import.meta.dirname, '../dados'));
export const virarDono = (f) => { if (process.getuid?.() !== 0 || !existsSync(f)) return; const { uid, gid } = statSync(f); if (uid) { process.setgroups([gid]); process.setgid(gid); process.setuid(uid); } };
export const disco = (pasta) => { const s = statfsSync(pasta); return { livre: s.bavail * s.bsize, total: s.blocks * s.bsize }; };

// Arrumação do disco. Só mexe no que veio do Drive e já foi trocado por uma versão mais nova há alguns dias: apaga o original, que é o arquivo grande, e guarda a versão leve das últimas revisões, usada para mostrar o que mudou.
// Arquivo enviado à mão, foto, documento e modelo sem substituto nunca são tocados.
export function arrumar({ todos, um, caminho, leves, pasta, dias = 7, guardar = 2, agora = Date.now(), aoLigar = false }) {
  let bytes = 0, n = 0; const apaga = (f) => { try { if (!existsSync(f)) return; const s = statSync(f), t = s.isDirectory() ? readdirSync(f).reduce((t, x) => t + statSync(join(f, x)).size, 0) : s.size; rmSync(f, { recursive: true, force: true }); bytes += t; n++; } catch (e) { console.error('Não consegui apagar ' + f + ': ' + e.message); } }; // um arquivo que não sai não impede a limpeza dos outros
  if (aoLigar) for (const d of ['arquivos', 'leves']) if (existsSync(join(pasta, d))) for (const f of readdirSync(join(pasta, d))) if (f.endsWith('.parte')) apaga(join(pasta, d, f)); // sobra de um envio ou conversão interrompidos
  const grupos = new Map(); for (const a of todos("SELECT a.id,a.projeto,a.tipo,a.ativo,a.revisao,a.criado,o.dados FROM arquivos a JOIN origens o ON o.arquivo=a.id WHERE a.tipo IN ('ifc','prancha')")) { let g; try { g = JSON.parse(a.dados).grupo; } catch { continue; } if (!g) continue; const k = `${a.projeto}|${a.tipo}|${g}`; (grupos.get(k) ?? grupos.set(k, []).get(k)).push(a); }
  for (const l of grupos.values()) {
    const atual = l.find((a) => a.ativo === 1); if (!atual || agora - Date.parse(atual.criado) < dias * 864e5) continue;
    l.filter((a) => a.ativo === 0 && a.revisao < atual.revisao).sort((a, b) => b.revisao - a.revisao).forEach((a, i) => { apaga(caminho(a.id)); if (i >= guardar) apaga(leves(a.id)); });
  }
  return { itens: n, bytes };
}
