/** Writes apps/console/app/tokens.css and apps/mobile/lib/theme/tokens.g.dart; `--check` fails when they are stale. */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { toCss, toDart, type Tokens, validate } from './generate.ts';

const root = resolve(import.meta.dirname, '../../..');
const tokens = JSON.parse(await readFile(resolve(root, 'design/tokens.json'), 'utf8')) as Tokens;
validate(tokens);
const outputs = [
  { path: resolve(root, 'apps/console/app/tokens.css'), content: toCss(tokens) },
  { path: resolve(root, 'apps/mobile/lib/theme/tokens.g.dart'), content: toDart(tokens) },
];
const check = process.argv.includes('--check');
let stale = 0;
for (const out of outputs) {
  const current = await readFile(out.path, 'utf8').catch(() => null);
  if (current === out.content) continue;
  if (check) {
    console.error(`stale: ${out.path} (run npm run tokens)`);
    stale += 1;
    continue;
  }
  await mkdir(dirname(out.path), { recursive: true });
  await writeFile(out.path, out.content);
  console.log(`wrote ${out.path}`);
}
if (stale > 0) process.exit(1);
