// Print the decision Shield makes for every case, without failing on a
// mismatch, to survey command forms against built packs.
//
//   node scripts/evaluate-cases.mjs --shield PATH --pack OWNER/NAME@VERSION
//     [--with-pack OWNER/NAME@VERSION ...] [--cwd DIR] [--profile NAME]
//     [--raw] FILE ...
//
// A FILE ending in .json is a fixture file. Any other FILE lists shell
// requests, one per line as `expected<TAB>bash source`, evaluated with
// --profile (default recommended); blank lines and lines starting with #
// are skipped. Packs are read from packs/<owner>/<name>/<version>/pack.yml in
// this checkout. Each row prints name, profile, expected, actual and whether
// they agree. Shield's fixture report has no rule ids: use policy_evaluate
// for those.
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';

const usage = 'Usage: node scripts/evaluate-cases.mjs --shield PATH --pack OWNER/NAME@VERSION '
  + '[--with-pack OWNER/NAME@VERSION ...] [--cwd DIR] [--profile NAME] [--raw] FILE ...';
const {values, positionals} = parseArgs({allowPositionals: true, options: {
  shield: {type: 'string'},
  pack: {type: 'string'},
  'with-pack': {type: 'string', multiple: true, default: []},
  cwd: {type: 'string'},
  profile: {type: 'string', default: 'recommended'},
  raw: {type: 'boolean', default: false},
}});
const reference = /^([a-z0-9][a-z0-9-]*)\/([a-z0-9][a-z0-9-]*)@(\d+\.\d+\.\d+)$/;
const packPath = name => {
  const match = reference.exec(name ?? '');
  if (!match) {
    console.error(usage);
    process.exit(2);
  }
  return fileURLToPath(new URL(`../packs/${match[1]}/${match[2]}/${match[3]}/pack.yml`, import.meta.url));
};
if (!values.shield || !positionals.length) {
  console.error(usage);
  process.exit(2);
}

const scratch = mkdtempSync(join(tmpdir(), 'evaluate-cases-'));
const shellCases = (file, index) => {
  const cases = readFileSync(file, 'utf8').split('\n').filter(line => line.trim() && !line.startsWith('#'))
    .map((line, row) => {
      const [expected, ...source] = line.split('\t');
      return {name: `${index + 1}.${row + 1} ${source.join('\t')}`, profile: values.profile, expected,
        input: {kind: 'shell', source: source.join('\t'), dialect: 'bash', dialect_version: null, original_input: {}}};
    });
  const path = join(scratch, `cases-${index + 1}.json`);
  writeFileSync(path, JSON.stringify({schema_version: 1, cases}));
  return path;
};
try {
  const files = positionals.map((file, index) => file.endsWith('.json') ? resolve(file) : shellCases(file, index));
  const args = ['__internal', 'test-pack', '--pack', packPath(values.pack),
    ...values['with-pack'].flatMap(name => ['--with-pack', packPath(name)]),
    ...files.flatMap(file => ['--cases', file]), '--json'];
  const result = spawnSync(values.shield, args, {cwd: values.cwd ?? process.cwd(), encoding: 'utf8',
    timeout: 600_000, maxBuffer: 64 * 1024 * 1024});
  if (result.error || !result.stdout) {
    console.error(result.error?.message || result.stderr?.trim() || `Shield exited ${result.status}`);
    process.exitCode = 1;
  } else {
    const report = JSON.parse(result.stdout);
    if (values.raw) console.log(JSON.stringify(report, null, 2));
    else {
      if (report.error) console.error(JSON.stringify(report.error));
      for (const file of report.files ?? [report])
        for (const row of file.cases ?? [])
          console.log([row.name, row.profile ?? '', row.expected, row.actual, row.passed ? 'ok' : 'DIFF'].join('\t'));
    }
  }
} finally {
  rmSync(scratch, {recursive: true, force: true});
}
