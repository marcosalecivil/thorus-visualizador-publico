// Anotações do próprio servidor: quando cada pasta foi lida, como foi a última cópia de segurança e que trabalho não dá certo.
// Ficam numa tabela só delas: o banco que já existe continua como está, e a versão anterior do programa ainda abre ele. Se o banco recusar a gravação, vale o que está na memória.
export function criarLembretes({ db, um, todos, rodar }) {
  const criar = () => db.exec('CREATE TABLE IF NOT EXISTS lembretes(chave TEXT PRIMARY KEY, dados TEXT NOT NULL)'), notas = new Map(), LIMITE = 3; try { criar(); } catch (e) { console.error('Não consegui preparar as anotações: ' + e.message); }
  const lembra = (k) => { if (!notas.has(k)) { let v = null; try { v = JSON.parse(um('SELECT dados FROM lembretes WHERE chave=?', k)?.dados ?? 'null'); } catch { /* sem a anotação, começa do zero */ } notas.set(k, v); } return notas.get(k); };
  const gravar = (k, v) => (v === null ? rodar('DELETE FROM lembretes WHERE chave=?', k) : rodar('INSERT INTO lembretes VALUES(?,?) ON CONFLICT(chave) DO UPDATE SET dados=excluded.dados', k, JSON.stringify(v)));
  const lembrar = (k, v = null) => { if (v === null && lembra(k) === null) return; notas.set(k, v); try { gravar(k, v); } catch { try { criar(); gravar(k, v); } catch (e) { console.error(`Não consegui anotar ${k}: ${e.message}`); } } };
  // Trabalho que sempre dá errado para na terceira vez, em vez de acordar a conversora a cada verificação. "entrada" é o que ele recebe: quando ela muda, a conta recomeça.
  const falhas = {
    LIMITE, quantas(k, entrada) { const x = lembra('falha:' + k); return x?.entrada === entrada ? x.n : 0; }, desistiu: (k, entrada) => falhas.quantas(k, entrada) >= LIMITE, esquece: (k) => lembrar('falha:' + k),
    conta: (k, entrada, erro) => lembrar('falha:' + k, { entrada, n: falhas.quantas(k, entrada) + 1, quando: new Date().toISOString(), erro: String(erro ?? '').slice(0, 300) }),
    lista() { const l = new Set([...notas.keys()].filter((k) => k.startsWith('falha:'))); try { for (const x of todos("SELECT chave FROM lembretes WHERE chave LIKE 'falha:%'")) l.add(x.chave); } catch { /* fica com o que está na memória */ } return [...l].map((k) => [k.slice(6), lembra(k)]).filter(([, x]) => x); },
  };
  return { lembra, lembrar, falhas };
}
