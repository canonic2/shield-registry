// Each published release keeps the document format it was published in.
// Releases for Shield 0.1.12 and earlier declare a single `engine` range;
// later releases declare `engines: {shield: RANGE}`, which Shield 0.1.13 and
// later require. Pack format 1 carried protection profiles and variables;
// Shield 0.87.0 reads only format 2. Older releases were checked with a
// compatible Shield when they were published, so the current Shield does not
// evaluate them again: their bytes, digests and signatures stay checked.
import { readFileSync, mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { schemaValidator } from '../../validation/schema-validation.mjs';
import { formatOneSchema, schema } from '../../validation/policy-schema.mjs';

const previous = JSON.parse(readFileSync(new URL('../../../schemas/policy-shield-0.1.12.schema.json', import.meta.url)));
const formatOne = formatOneSchema;

/** Whether a pack uses the format read by Shield 0.1.12 and earlier. */
export const singleEngine = pack => Object.hasOwn(pack, 'engine');

/** Whether a pack, or a fixture document, is in pack format 2, the only one Shield 0.87.0 reads. */
export const formatTwo = document => !singleEngine(document) && document.schema_version === 2;

/** The schema validator for the format a pack, or its fixtures, were published in. */
export const validatorFor = pack => schemaValidator(singleEngine(pack) ? previous : formatTwo(pack) ? schema : formatOne);

/** The configured Shield binary when it can evaluate this pack; otherwise undefined. */
export function shieldFor(pack) {
  if (!formatTwo(pack) || !process.env.SHIELD_BINARY) return undefined;
  const owner = mkdtempSync(join(tmpdir(), 'shield-admission-'));
  try {
    const path = join(owner, 'pack.json');
    writeFileSync(path, JSON.stringify(pack));
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'validate', '--pack', path],
      { encoding: 'utf8', timeout: 120000 });
    if (result.status === 0) return process.env.SHIELD_BINARY;
    const output = JSON.parse(result.stdout || '{}');
    // Shield 0.78.0 names the pack, its range and the running version.
    if (result.status === 2 && output.error?.code === 'invalid-contract'
      && (output.error.message === 'invalid policy: pack requires a different Shield version'
        || /^pack \S+ requires Shield .+, which excludes the running Shield \S+$/.test(output.error.message)))
      return undefined;
    throw Error(`Shield admission failed: ${result.error || result.stderr || result.stdout}`);
  } finally { rmSync(owner, { recursive: true, force: true }); }
}

/** Select an actually admitted source release for current-engine composition tests. */
export function compatibleDirectory(directories) {
  return directories.find(directory => shieldFor(JSON.parse(readFileSync(new URL('pack.yml', directory)))));
}

/** A copy of a pack in the current format, keeping its Shield version range. */
export function currentFormat(pack) {
  if (!singleEngine(pack)) return pack;
  const { engine, ...rest } = pack;
  const converted = {};
  for (const [key, value] of Object.entries(rest)) {
    converted[key] = value;
    if (key === 'maintainers') converted.engines = { shield: engine };
  }
  return converted;
}
