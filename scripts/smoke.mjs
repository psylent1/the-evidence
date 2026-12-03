import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join, relative, sep } from 'node:path';

const root = 'dist';
const files = await readdir(root, {recursive: true});
const pages = files.filter(file => file.endsWith('.html')).map(file => file.split(sep).join('/'));
const html = new Map(await Promise.all(pages.map(async path => [path, await readFile(join(root, path), 'utf8')])));
for (const page of ['index.html', '404.html', 'submit/index.html', 'records/index.html', 'sources/index.html',
  'rights/index.html', 'terminology/index.html', 'methodology/index.html', 'corrections/index.html',
  'records/anatomy-of-an-evidence-record/v/1/index.html', 'records/anatomy-of-an-evidence-record/v/2/index.html']) {
  assert(html.has(page), 'Missing page: ' + page);
}
for (const [file, body] of html) {
  assert.match(body, /<html lang="en"/, file);
  assert.match(body, /<h1[ >]/, file);
  for (const match of body.matchAll(/\b(?:href|src)="(\/(?!\/)[^"]*)"/g)) {
    const url = new URL(match[1], 'https://site.invalid');
    const pathname = url.pathname.slice(1);
    const target = pathname.endsWith('/') || !pathname ? pathname + 'index.html' : pathname;
    assert(files.includes(relative(root, join(root, target))), file + ' links to missing ' + target);
    if (url.hash && html.has(target)) assert(html.get(target).includes('id="' + url.hash.slice(1) + '"'), file + ' links to missing fragment ' + url.hash);
  }
}
assert.match(html.get('records/anatomy-of-an-evidence-record/v/1/index.html'), /noindex/);
assert.match(html.get('submit/index.html'), /id="intake-fields" disabled/);
console.log('Checked ' + pages.length + ' built pages and their internal links.');
