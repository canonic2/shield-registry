// Report host-handoff coverage for the latest manifest version of each pack.
import {readFile} from 'node:fs/promises';
import {isMain} from '../src/main.mjs';
import {prefixCoverage} from '../src/packs/shared/executable-prefix-coverage.mjs';

export const root = new URL('../', import.meta.url);
const json = async name => JSON.parse(await readFile(new URL(name, root)));
const compare = (a, b) => {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
};

export async function auditCodexPrefixes() {
  const latest = new Map();
  for (const path of (await json('release.json')).packs) {
    const [, id, version] = /^packs\/([^/]+\/[^/]+)\/(\d+\.\d+\.\d+)\/pack.yml$/.exec(path);
    if (!latest.has(id) || compare(version, latest.get(id).version) > 0) latest.set(id, {id, version, path});
  }
  return Promise.all([...latest.values()].sort((a, b) => a.id.localeCompare(b.id)).map(async row => {
    const pack = await json(row.path);
    const inventory = await json(row.path.replace('pack.yml', 'commands.json'));
    return {...row, ...prefixCoverage(pack, inventory)};
  }));
}

if (isMain(import.meta.url)) {
  const rows = await auditCodexPrefixes();
  for (const row of rows) console.log(`${row.id}@${row.version}: ${row.missing.length}/${row.commands.length} missing${row.missing.length ? ': ' + row.missing.join(', ') : ''}${row.unsupported.length ? '; prefix format excludes ' + row.unsupported.join(', ') : ''}`);
  console.log(`${rows.length} packs; ${rows.reduce((n, row) => n + row.missing.length, 0)} missing declarations.`);
}
