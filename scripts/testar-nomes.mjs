// Nome usado e nunca criado só quebra quando alguém toca naquele botão. Aqui quebra antes de publicar.
import { readdirSync, readFileSync } from 'node:fs'; import { join, resolve } from 'node:path'; import { parseAst } from 'rolldown/parseAst';
const raiz = resolve(import.meta.dirname, '..'); let ruins = 0;
const G = new Set([...Object.getOwnPropertyNames(globalThis), ...'window document location history localStorage navigator screen matchMedia addEventListener removeEventListener requestAnimationFrame cancelAnimationFrame getComputedStyle innerWidth innerHeight devicePixelRatio scrollY scrollTo print caches indexedDB Image Path2D ResizeObserver MutationObserver DOMMatrix Worker self OffscreenCanvas createImageBitmap ImageData FileReader alert confirm IDBKeyRange DeviceOrientationEvent isSecureContext speechSynthesis arguments undefined XMLHttpRequest open postMessage clients skipWaiting registration sessionStorage WheelEvent prompt'.split(' ')]);
for (const dir of ['src', 'servidor', 'scripts']) for (const f of readdirSync(join(raiz, dir)).filter((x) => /\.m?js$/.test(x))) {
  const t = readFileSync(join(raiz, dir, f), 'utf8'), decl = new Set(), uso = new Map(), ast = parseAst(t);
  const pad = (n) => { if (!n) return; if (n.type === 'Identifier') decl.add(n.name); else if (n.type === 'ObjectPattern') n.properties.forEach((p) => pad(p.type === 'RestElement' ? p.argument : p.value)); else if (n.type === 'ArrayPattern') n.elements.forEach(pad); else if (n.type === 'AssignmentPattern') pad(n.left); else if (n.type === 'RestElement') pad(n.argument); };
  const anda = (n, pai, k) => { if (!n || typeof n !== 'object') return; if (Array.isArray(n)) return n.forEach((x) => anda(x, pai, k)); if (!n.type) return;
    if (n.type === 'VariableDeclarator') pad(n.id); if (/Function/.test(n.type)) { pad(n.id); n.params?.forEach(pad); n.params?.items?.forEach((p) => pad(p.pattern ?? p)); } if (n.type === 'ClassDeclaration') pad(n.id); if (n.type === 'CatchClause') pad(n.param); if (/^Import.*Specifier$/.test(n.type)) decl.add(n.local.name);
    if (n.type === 'Identifier' && !(pai.type === 'MemberExpression' && k === 'property' && !pai.computed) && !(/Property|MethodDefinition/.test(pai.type) && k === 'key' && !pai.computed && !pai.shorthand) && !/Specifier|LabeledStatement|BreakStatement|ContinueStatement|MetaProperty/.test(pai.type)) uso.set(n.name, t.slice(0, n.start).split('\n').length);
    for (const c of Object.keys(n)) if (c !== 'type') anda(n[c], n, c); };
  anda(ast, {}, ''); const s = [...uso].filter(([n]) => !decl.has(n) && !G.has(n)); if (s.length) ruins++, console.error('Nome que não existe em ' + dir + '/' + f, s.map(([n, l]) => n + ':' + l).join(' '));
}
if (ruins) process.exit(1); console.log('Nomes OK');
