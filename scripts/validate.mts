import { execFileSync } from 'node:child_process';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { records, sources, rights } from '../src/content.mts';
import { checkHistory, checkRegistryHistory, validatePublication } from '../src/gates.mts';

const problems = validatePublication();
const base = process.env.PUBLICATION_BASE;
if (base && !/^([a-f0-9]{40}|origin\/main)$/.test(base)) throw new Error('Invalid publication baseline');
if (base && !/^0+$/.test(base)) {
  const paths = execFileSync('git', ['ls-tree', '--name-only', base, './src/content.mts'], {encoding: 'utf8'});
  if (paths.trim()) {
    const dir = await mkdtemp(join(tmpdir(), 'evidence-history-'));
    try {
      const path = join(dir, 'content.mts');
      await writeFile(path, execFileSync('git', ['show', base + ':src/content.mts']));
      const previous = await import(pathToFileURL(path).href);
      problems.push(
        ...checkHistory(previous.records, records),
        ...checkRegistryHistory(previous.sources, sources, 'source'),
        ...checkRegistryHistory(previous.rights, rights, 'rights'),
      );
    } finally {
      await rm(dir, {recursive: true, force: true});
    }
  }
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exitCode = 1;
} else {
  console.log('Publication gates passed.');
}
