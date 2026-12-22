import assert from 'node:assert/strict';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {caseFiles, directory} from '../../../src/packs/baseline/build-profile-wording.mjs';
import {envCases} from '../../../src/packs/baseline/env-cases.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';

const path = name => fileURLToPath(new URL(name, directory));
const skip = !process.env.SHIELD_BINARY;

test('Shield decides the command behind env', {skip}, async () => {
  const [name, document] = (await caseFiles()).at(-1);
  assert.deepEqual(document, envCases);
  const {count} = runShieldFixtures(process.env.SHIELD_BINARY, path('pack.yml'), [path(name)]);
  assert.equal(count, envCases.cases.length);
});

test('With the Node pack, variables before a project script are allowed', {skip}, t => {
  const root = mkdtempSync(join(tmpdir(), 'baseline-env-'));
  t.after(() => rmSync(root, {recursive: true, force: true}));
  const rows = [
    ['env ACME_LOGS=/tmp/acme-logs pnpm --dir packages/acme run test:focus src/a.test.js scripts/b.test.cjs', 'allow'],
    ['env ACME_LOGS=logs npm run dev', 'allow'],
    ['env ACME_LOGS=logs npm publish', 'ask'],
    ['env ACME_LOGS=logs pnpm --dir packages/acme config get _authToken', 'deny'],
  ];
  const cases = rows.map(([source, expected]) => ({name: source, expected,
    input: {kind: 'shell', dialect: 'bash', dialect_version: null, source, original_input: {}}}));
  const file = join(root, 'cases.json');
  writeFileSync(file, JSON.stringify({schema_version: 2, cases}));
  const node = fileURLToPath(new URL('../../../packs/canonic/node/0.7.0/pack.yml', import.meta.url));
  assert.equal(runShieldFixtures(process.env.SHIELD_BINARY, path('pack.yml'), [file], {withPacks: [node]}).count, rows.length);
});
