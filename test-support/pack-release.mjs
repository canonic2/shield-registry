// Checks every direct builder's release shares: the written files match the
// builder, follow the schema and pass Shield's fixture runner.
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {promisify} from 'node:util';
import {caseFileNames} from '../src/validation/fixture-files.mjs';
import {schema} from '../src/validation/policy-schema.mjs';
import {schemaValidator} from '../src/validation/schema-validation.mjs';

export const json = (name, directory) => JSON.parse(readFileSync(new URL(name, directory)));

/** Compare the release directory with its builder's pack, guide and case files. */
export async function assertRelease({directory, pack, guide, files}) {
  assert.deepEqual(json('pack.yml', directory), pack);
  assert.equal(readFileSync(new URL('README.md', directory), 'utf8'), guide);
  assert.deepEqual(await caseFileNames(directory), files.map(([name]) => name));
  const validate = schemaValidator(schema);
  assert.equal(validate(pack), true, JSON.stringify(validate.errors));
  for (const [name, document] of files) {
    assert.deepEqual(json(name, directory), document, name);
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
  }
  const entry = `packs/${pack.id}/${pack.version}/pack.yml`;
  assert.equal(json('../release.json', import.meta.url).packs.filter(path => path === entry).length, 1);
}

/**
 * Validate the pack and decide each of its fixture files with `SHIELD_BINARY`.
 * `fixtures` can replace a file's path, such as for a published version.
 */
export async function assertShieldFixtures(directory, fixtures = file => file) {
  const path = name => fileURLToPath(new URL(name, directory));
  const shield = async args => {
    const {stdout} = await promisify(execFile)(process.env.SHIELD_BINARY, ['__internal', ...args],
      {encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024}).catch(error => error);
    return JSON.parse(stdout || '{}');
  };
  const validation = await shield(['validate', '--pack', path('pack.yml')]);
  assert.ok(!validation.error, JSON.stringify(validation));
  // Three at a time: a fixture file can take a minute on a debug build.
  const files = await caseFileNames(directory);
  const reports = [];
  await Promise.all([0, 1, 2].map(async worker => {
    for (const file of files.filter((_, index) => index % 3 === worker))
      reports.push([file, await shield(['test-pack', '--pack', path('pack.yml'), '--cases', fixtures(path(file))])]);
  }));
  // Report the failures of every file at once.
  const failures = reports.flatMap(([file, report]) => report.cases?.filter(row => !row.passed)
    .map(row => `${file}: ${row.name}: expected ${row.expected}, got ${row.actual}`) ?? [`${file}: ${JSON.stringify(report)}`]);
  assert.equal(failures.join('\n'), '');
  for (const [file, report] of reports) assert.equal(report.cases.length, json(file, directory).cases.length, file);
}
