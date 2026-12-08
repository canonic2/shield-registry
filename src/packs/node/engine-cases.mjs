// Published Node fixtures keep the decisions Shield made when they were
// signed. A later Shield can decide a reviewed fixture differently; this maps
// each such fixture to the selected Shield's decision without changing the
// published file.
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { shieldVersion } from '../baseline/preview.mjs';

// Shield 0.78.0 lets a trusted execution rule cover a literal invocation in an
// `&&` list when every other command passes its own checks, as documented in
// policy-rules.md, "Trust a bounded command that executes code".
const trustedChains = new Map([
  ['project-node-tests: shell chain', {
    profile: 'recommended',
    variables: {project_node_tests: 'enabled'},
    source: 'node --test scripts/node-host-tests.test.mjs && node --version',
  }],
]);

/** The fixtures with the selected Shield's reviewed decisions. */
export function nodeEngineCases(cases, version = shieldVersion()) {
  const [major, minor] = version.split('.').map(Number);
  if (major !== 0 || minor < 78) return cases;
  return cases.map(fixture => {
    const form = trustedChains.get(fixture.name);
    if (!form) return fixture;
    assert.deepEqual({profile: fixture.profile, variables: fixture.variables, source: fixture.input?.source}, form,
      'A changed historical fixture needs explicit review');
    assert.ok(['ask', 'allow'].includes(fixture.expected), 'A changed historical decision needs explicit review');
    return {...fixture, expected: 'allow'};
  });
}

let owner;
/** A cases path with the selected Shield's reviewed decisions; the original when nothing changes. */
export function nodeEngineCasesPath(cases) {
  const path = cases instanceof URL ? fileURLToPath(cases) : cases;
  if (!process.env.SHIELD_BINARY) return path;
  const document = JSON.parse(readFileSync(path));
  if (!Array.isArray(document.cases)) return path;
  const adjusted = nodeEngineCases(document.cases);
  if (adjusted.every((fixture, index) => fixture === document.cases[index])) return path;
  if (!owner) {
    owner = mkdtempSync(join(tmpdir(), 'shield-node-cases-'));
    process.on('exit', () => rmSync(owner, {recursive: true, force: true}));
  }
  const copy = mkdtempSync(join(owner, 'cases-'));
  const target = join(copy, basename(path));
  writeFileSync(target, JSON.stringify({...document, cases: adjusted}));
  return target;
}
