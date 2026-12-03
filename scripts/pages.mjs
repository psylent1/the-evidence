import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

// Pages hosts this repository under a path prefix. Cloudflare serves it at root.
const prefix = '/' + process.env.GITHUB_REPOSITORY.split('/')[1];
for (const file of await readdir('dist', {recursive:true})) {
  if (!file.endsWith('.html')) continue;
  const path = join('dist', file);
  const html = await readFile(path, 'utf8');
  await writeFile(path, html.replace(/(href|src)="\/(?!\/)/g, '$1="' + prefix + '/'));
}
