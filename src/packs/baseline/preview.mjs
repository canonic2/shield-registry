// Published Baseline fixtures are immutable. Shield 0.10–0.20 previews lack
// complete GNU/BSD sed footprints; Shield 0.21 models both readings. Shield
// 0.33 parses trailing ripgrep options and checks hidden walks against existing
// entries. These fixture projects contain no protected hidden descendants.
// Shield 0.36 checks the working directory a recursive grep without a path walks.
// Shield 0.40 verifies stable missing ripgrep paths through existing ancestors.
// Shield 0.66 models a late grep option value that names no existing path.
// Shield 0.70.2 lets grep name a verified-absent path and read a folder without
// -r through the read rule, checked as the walk -r would make.
import assert from 'node:assert/strict';
import {existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

let selectedVersion;
export function shieldVersion() {
  if (selectedVersion) return selectedVersion;
  const result = spawnSync(process.env.SHIELD_BINARY, ['--version'], {encoding: 'utf8', timeout: 10000});
  assert.equal(result.status, 0, result.stderr || String(result.error ?? 'Shield version failed'));
  selectedVersion = /^shield (\d+\.\d+\.\d+)\b/.exec(result.stdout)?.[1];
  assert.ok(selectedVersion, 'Shield must report its version');
  return selectedVersion;
}

const forms = new Map([
  ['usable-sed-in-place', ['sed', '-i', '', '1p', 'README.md']],
  ['usable-sed-edit-bsd', ['sed', '-i', '', 's/acme/example/', 'README.md']],
  ['usable-sed-edit-extended', ['sed', '-E', '-i', '', 's/(acme)/\\1-example/', 'README.md']],
]);

const ripgrepForms = new Map([
  ['rg-trailing-config', ['rg', 'Acme', '--no-config', 'README.md']],
  ['rg-hidden-tree', ['rg', '--no-config', '--no-ignore', '--hidden', 'Acme', '.']],
  ['usable-hidden-content', ['rg', '--hidden', 'Acme', '.']],
  ['usable-hidden-content-names', ['rg', '--hidden', '--files-with-matches', 'Acme', '.']],
  ['usable-hidden-content-no-ignore', ['rg', '--no-ignore', '--hidden', 'Acme', '.']],
  ['usable-hidden-listing-late-option', ['rg', '--files', '.', '--hidden']],
  // In both forms '.' is the search pattern, with an implicit cwd operand.
  // In the latter, '--files' is a glob value rather than a listing flag.
  ['usable-hidden-listing-no-mode', ['rg', '--hidden', '.']],
  ['usable-hidden-listing-mode-as-value', ['rg', '--hidden', '-g', '--files', '.']],
  // After '--', '--files' is a literal search pattern, not an option.
  ['usable-hidden-listing-mode-as-operand', ['rg', '--hidden', '--', '--files']],
]);

const grepForms = new Map([
  ['grep-recursive-without-path', ['grep', '-r', 'Acme']],
]);
// Shield 0.66 reads a late grep option's value as that option's value when it
// names no existing path, so either reading searches only the named folder.
const lateGrepValueForms = new Map([
  ['grep-recursive-trailing-value', ['grep', '-r', 'Acme', 'docs', '--include', '*.md']],
]);
const missingRipgrepForms = new Map([
  ['rg-missing', ['rg', 'Shield', 'missing-folder']],
]);
// Shield 0.77.3 models jq data-file bindings, so a verified --slurpfile input
// gets the jq read rule's decision. Baseline 0.21.14 records the same change.
const jqDataFileForms = new Map([
  ['jq-slurp-file-recommended', ['jq', '--slurpfile', 'data', 'package.json', '$data']],
]);
// Shield 0.70.2 gives these Recommended reads the read rule's decision. The
// fixture project has no excluded folder inside docs.
const grepReadForms = new Map([
  ['grep-recursive-missing-recommended', ['grep', '-r', 'Acme', 'missing-folder']],
  ['grep-folder-without-recursion-recommended', ['grep', 'Acme', 'docs']],
]);

/** Whether a Baseline lacks the jq review rule that keeps asking for data files. */
export const jqDataFilesRead = pack => !pack.rules.some(rule => rule.id === 'jq-load-or-read-environment');

export function baselinePreviewCases(cases, version = shieldVersion(), {jqRead = false} = {}) {
  const [major, minor, patch] = version.split('.').map(Number);
  if (major === 0 && minor >= 33) return cases.map(fixture => {
    const name = fixture.name.replace(/-(loose|recommended|strict)$/, '');
    // Baselines from 0.21.3 on review --slurpfile in a rule, which still asks.
    const jq = jqRead && (minor > 77 || (minor === 77 && patch >= 3)) && jqDataFileForms.get(fixture.name);
    if (jq) {
      assert.deepEqual(fixture.argv, jq, 'A changed historical fixture needs explicit review');
      assert.ok(['ask', 'allow'].includes(fixture.expected), 'A changed historical decision needs explicit review');
      return {...fixture, expected: 'allow'};
    }
    const read =(minor > 70 || (minor === 70 && patch >= 2)) && grepReadForms.get(fixture.name);
    if (read) {
      assert.deepEqual(fixture.argv, read, 'A changed historical fixture needs explicit review');
      assert.ok(['ask', 'deny'].includes(fixture.expected), 'A changed historical decision needs explicit review');
      return {...fixture, expected: 'allow'};
    }
    const missing = minor >= 40 && missingRipgrepForms.get(name);
    if (missing) {
      assert.deepEqual(fixture.argv, missing, 'A changed historical fixture needs explicit review');
      assert.ok(['deny', 'allow'].includes(fixture.expected), 'A changed historical decision needs explicit review');
      return {...fixture, expected: 'allow'};
    }
    const lateValue = minor >= 66 && lateGrepValueForms.get(name);
    if (lateValue) {
      assert.deepEqual(fixture.argv, lateValue, 'A changed historical fixture needs explicit review');
      assert.ok(['ask', 'deny', 'allow'].includes(fixture.expected), 'A changed historical decision needs explicit review');
      return {...fixture, expected: 'allow'};
    }
    const grep = minor >= 36 && grepForms.get(name);
    if (grep) {
      assert.deepEqual(fixture.argv, grep, 'A changed historical fixture needs explicit review');
      assert.ok(['ask', 'allow'].includes(fixture.expected), 'A changed historical decision needs explicit review');
      return {...fixture, expected: 'allow'};
    }
    const argv = ripgrepForms.get(name);
    if (!argv) return fixture;
    assert.deepEqual(fixture.argv, argv, 'A changed historical fixture needs explicit review');
    assert.ok(['deny', 'allow'].includes(fixture.expected), 'A changed historical decision needs explicit review');
    return fixture.expected === 'deny' ? {...fixture, expected: 'allow'} : fixture;
  });
  if (major !== 0 || minor < 10 || minor >= 21) return cases;
  return cases.map(fixture => {
    const argv = forms.get(fixture.name.replace(/-(loose|recommended|strict)$/, ''));
    if (!argv) return fixture;
    assert.deepEqual(fixture.argv, argv, 'A changed historical fixture needs explicit review');
    assert.equal(fixture.expected, fixture.profile === 'strict' ? 'ask' : 'allow');
    return {...fixture, expected: 'deny'};
  });
}

/** Writes a published cases file with the selected Shield's expectations; removed after the test. */
export function baselinePreviewCasesPath(t, cases) {
  const owner = mkdtempSync(join(tmpdir(), 'shield-baseline-cases-'));
  t.after(() => rmSync(owner, {recursive: true, force: true}));
  const document = JSON.parse(readFileSync(cases));
  const pack = new URL('pack.yml', cases instanceof URL ? cases : pathToFileURL(cases));
  const jqRead = existsSync(pack) && jqDataFilesRead(JSON.parse(readFileSync(pack)));
  const path = join(owner, 'cases.json');
  writeFileSync(path, JSON.stringify({...document, cases: baselinePreviewCases(document.cases, undefined, {jqRead})}));
  return path;
}
