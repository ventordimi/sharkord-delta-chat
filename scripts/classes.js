// Adds the classes of the given stylesheets to src/app/classes.txt, see the
// README there.

import { readFileSync, writeFileSync } from 'node:fs';

const list = new URL('../src/app/classes.txt', import.meta.url);
const NAME = /\.((?:\\[\da-f]{1,6} ?|\\[^\da-f]|[a-z_-])(?:\\[\da-f]{1,6} ?|\\[^\da-f]|[\w-])*)/gi;
const ESCAPED = /\\(?:([\da-f]{1,6}) ?|(.))/gi;

const known = readFileSync(list, 'utf8').split('\n').filter(Boolean);
const found = process.argv.slice(2).flatMap((file) =>
  [...readFileSync(file, 'utf8').replace(/(?<!\\)"(?:[^"\\]|\\.)*"/g, '').matchAll(NAME)].map(([, name]) =>
    name.replace(ESCAPED, (_, code, char) => (code ? String.fromCodePoint(parseInt(code, 16)) : char))
  )
);
const all = [...new Set([...known, ...found])].sort();

writeFileSync(list, `${all.join('\n')}\n`);
console.log(`${all.length - known.length} new, ${all.length} in all`);
