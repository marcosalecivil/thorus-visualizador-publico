// Porta de entrada do contêiner: node servidor/entrada.mjs (site) ou node servidor/entrada.mjs conversor.
// O disco do Fly chega pertencendo ao administrador da máquina. Aqui ele passa para o usuário comum, e só então o programa começa, já sem privilégios.
import { chownSync, mkdirSync } from 'node:fs';
const UID = 1000, conversor = process.argv[2] === 'conversor';
if (process.getuid?.() === 0) { if (!conversor) { const d = process.env.DADOS ?? '/dados'; mkdirSync(d, { recursive: true }); chownSync(d, UID, UID); } process.setgroups([UID]); process.setgid(UID); process.setuid(UID); process.env.HOME = '/tmp'; }
if (conversor) (await import('./conversor.mjs')).ligarConversor(); else (await import('./servidor.mjs')).ligarServidor();
