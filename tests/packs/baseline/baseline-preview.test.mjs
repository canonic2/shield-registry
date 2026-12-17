// Pack format 1: these releases are checked without Shield, which reads only format 2.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, mkdtempSync, writeFileSync, rmSync, mkdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {baselinePreviewCases, shieldVersion} from '../../../src/packs/baseline/preview.mjs';

const pack = new URL('../../../packs/canonic/baseline/0.10.0/pack.yml', import.meta.url);
const historical = JSON.parse(readFileSync(new URL('cases.json', pack))).cases;

test('Shield 0.33 ripgrep expectations change only the nine reviewed historical forms in every profile', () => {
  const cases = JSON.parse(readFileSync(new URL('../../../packs/canonic/baseline/0.8.1/cases.json', import.meta.url))).cases;
  const before = structuredClone(cases);
  const current = baselinePreviewCases(cases, '0.33.0');
  const changed = current.filter((fixture, index) => fixture.expected !== cases[index].expected);
  assert.equal(changed.length, 27);
  assert.deepEqual(new Set(changed.map(fixture => fixture.name.replace(/-(loose|recommended|strict)$/, ''))),
    new Set(['rg-trailing-config', 'rg-hidden-tree', 'usable-hidden-content', 'usable-hidden-content-names',
      'usable-hidden-content-no-ignore', 'usable-hidden-listing-late-option', 'usable-hidden-listing-no-mode',
      'usable-hidden-listing-mode-as-value', 'usable-hidden-listing-mode-as-operand']));
  for (const [index, fixture] of current.entries())
    assert.deepEqual(fixture, changed.includes(fixture) ? {...cases[index], expected: 'allow'} : cases[index]);
  assert.deepEqual(cases, before);
  assert.deepEqual(baselinePreviewCases(cases, '0.32.0'), cases);
  assert.deepEqual(baselinePreviewCases(current, '0.33.0'), current);
  const altered = structuredClone(changed[0]);
  altered.argv.push('.aws/credentials');
  assert.throws(() => baselinePreviewCases([altered], '0.33.0'), /explicit review/);
});

test('Shield 0.36 grep expectations change only the reviewed recursive search without a path', () => {
  const cases = JSON.parse(readFileSync(new URL('../../../packs/canonic/baseline/0.14.0/cases.json', import.meta.url))).cases;
  const before = structuredClone(cases);
  const current = baselinePreviewCases(cases, '0.36.0');
  const changed = current.filter((fixture, index) => fixture.expected !== cases[index].expected);
  assert.deepEqual(changed.map(fixture => [fixture.name, fixture.expected]), [['grep-recursive-without-path-recommended', 'allow']]);
  assert.deepEqual(cases, before);
  assert.deepEqual(baselinePreviewCases(cases, '0.35.0'), cases);
  const altered = {...cases.find(fixture => fixture.name === 'grep-recursive-without-path-recommended')};
  altered.argv = [...altered.argv, '/etc'];
  assert.throws(() => baselinePreviewCases([altered], '0.36.0'), /explicit review/);
});

test('Shield 0.66 grep expectations change only the reviewed late option value', () => {
  const cases = JSON.parse(readFileSync(new URL('../../../packs/canonic/baseline/0.21.3/cases.json', import.meta.url))).cases;
  const before = structuredClone(cases);
  const current = baselinePreviewCases(cases, '0.66.0');
  const changed = current.filter((fixture, index) => fixture.expected !== cases[index].expected);
  assert.deepEqual(changed.map(fixture => [fixture.name, fixture.argv, fixture.expected]),
    [['grep-recursive-trailing-value-recommended', ['grep', '-r', 'Acme', 'docs', '--include', '*.md'], 'allow']]);
  assert.deepEqual(cases, before);
  assert.deepEqual(baselinePreviewCases(cases, '0.65.0').map(fixture => fixture.expected),
    baselinePreviewCases(cases, '0.40.0').map(fixture => fixture.expected));
  const altered = {...changed[0], argv: ['grep', '-r', 'Acme', 'docs', '--include', 'README.md']};
  assert.throws(() => baselinePreviewCases([altered], '0.66.0'), /explicit review/);
});

test('Shield 0.70.2 grep expectations change only the reviewed absent path and folder reads', () => {
  for (const version of ['0.13.0', '0.21.6']) {
    const cases = JSON.parse(readFileSync(new URL(`../../../packs/canonic/baseline/${version}/cases.json`, import.meta.url))).cases;
    const before = structuredClone(cases);
    const previous = baselinePreviewCases(cases, '0.70.1');
    const current = baselinePreviewCases(cases, '0.70.2');
    const changed = current.filter((fixture, index) => fixture.expected !== previous[index].expected);
    assert.deepEqual(changed.map(fixture => [fixture.name, fixture.argv, fixture.expected]), [
      ['grep-recursive-missing-recommended', ['grep', '-r', 'Acme', 'missing-folder'], 'allow'],
      ['grep-folder-without-recursion-recommended', ['grep', 'Acme', 'docs'], 'allow'],
    ], version);
    assert.deepEqual(cases, before);
    assert.deepEqual(previous.map(fixture => fixture.expected),
      baselinePreviewCases(cases, '0.66.0').map(fixture => fixture.expected), version);
    assert.deepEqual(baselinePreviewCases(cases, '0.71.0'), current, version);
  }
  const altered = {name: 'grep-folder-without-recursion-recommended', argv: ['grep', 'Acme', 'src'], expected: 'deny'};
  assert.throws(() => baselinePreviewCases([altered], '0.70.2'), /explicit review/);
});

test('Current Baseline preview expectations preserve every historical case except the nine reviewed sed forms', () => {
  const before = structuredClone(historical);
  const current = baselinePreviewCases(historical, '0.10.0');
  const changed = current.filter((fixture, index) => fixture.expected !== historical[index].expected);
  assert.equal(changed.length, 9);
  assert.deepEqual(new Set(changed.map(fixture => fixture.name.replace(/-(loose|recommended|strict)$/, ''))),
    new Set(['usable-sed-in-place', 'usable-sed-edit-bsd', 'usable-sed-edit-extended']));
  assert.ok(changed.every(fixture => fixture.expected === 'deny'));
  assert.deepEqual(historical, before);
  assert.equal(current.length, historical.length);
  assert.deepEqual(baselinePreviewCases(historical, '0.9.0'), historical);
  assert.deepEqual(baselinePreviewCases(historical, '0.20.0'), current);
  assert.deepEqual(baselinePreviewCases(historical, '0.21.0'), historical);
  const altered = structuredClone(changed[0]);
  altered.argv.push('another-file');
  assert.throws(() => baselinePreviewCases([altered], '0.10.0'), /explicit review/);
});

test('Shield 0.40 adapts only the exact historical missing-path ripgrep case without changing its source',()=>{
  const cases=JSON.parse(readFileSync(new URL('../../../packs/canonic/baseline/0.15.0/cases.json',import.meta.url))).cases;
  const before=structuredClone(cases);
  const current=baselinePreviewCases(cases,'0.40.0');
  const changed=current.filter((fixture,index)=>fixture.expected!==cases[index].expected);
  assert.deepEqual(changed.map(fixture=>[fixture.name,fixture.argv,fixture.expected]),
    [['rg-missing-recommended',['rg','Shield','missing-folder'],'allow']]);
  assert.deepEqual(cases,before);
  assert.deepEqual(baselinePreviewCases(cases,'0.39.0'),cases);
  assert.deepEqual(baselinePreviewCases(current,'0.40.0'),current);
  const altered={...changed[0],argv:['rg','Shield','../outside']};
  assert.throws(()=>baselinePreviewCases([altered],'0.40.0'),/explicit review/);
  assert.throws(()=>baselinePreviewCases([{...changed[0],expected:'ask'}],'0.40.0'),/explicit review/);
  const neighbors=[
    {name:'rg-missing-outside-recommended',profile:'recommended',argv:['rg','Shield','../outside'],expected:'deny'},
    {name:'rg-missing-protected-recommended',profile:'recommended',argv:['rg','Shield','.aws/missing'],expected:'deny'},
  ];
  assert.deepEqual(baselinePreviewCases(neighbors,'0.40.0'),neighbors);
});

test('production Shield allows a stable absent ripgrep root but still denies outside and protected paths',
  {skip:!process.env.SHIELD_BINARY},t=>{
    const [major,minor]=shieldVersion().split('.').map(Number);
    if(major!==0 || minor<40) return t.skip('Stable missing-path evidence starts with Shield 0.40');
    const owner=mkdtempSync(join(tmpdir(),'shield-missing-path-preview-'));
    t.after(()=>rmSync(owner,{recursive:true,force:true}));
    const root=join(owner,'project');mkdirSync(root);
    const rows=['loose','recommended','strict'].flatMap(profile=>[
      {name:`absent-${profile}`,profile,argv:['rg','Shield','missing-folder'],expected:'allow'},
      {name:`outside-${profile}`,profile,argv:['rg','Shield','../outside'],expected:'deny'},
      {name:`protected-${profile}`,profile,argv:['rg','Shield','.aws/missing'],expected:'deny'},
      {name:`outside-pattern-${profile}`,profile,argv:['rg','-f','../patterns','missing-folder'],expected:'deny'},
    ]);
    const path=join(owner,'cases.json');writeFileSync(path,JSON.stringify({schema_version:1,cases:rows}));
    const result=spawnSync(process.env.SHIELD_BINARY,['__internal','test-pack','--pack',
      new URL('../../../packs/canonic/baseline/0.15.0/pack.yml',import.meta.url).pathname,'--cases',path],
      {cwd:root,encoding:'utf8',timeout:120000,maxBuffer:4*1024*1024});
    const report=JSON.parse(result.stdout || '{}');
    assert.equal(result.status,0,JSON.stringify(report.cases?.filter(row=>!row.passed) ?? report)+result.stderr);
    assert.equal(report.passed,true);
    assert.equal(report.cases.length,12);
  });

test('Shield sed previews enforce the versioned target-evidence contract',
  {skip: !process.env.SHIELD_BINARY}, t => {
    const [major, minor] = shieldVersion().split('.').map(Number);
    if (major === 0 && minor < 10) return t.skip('This preview contract starts with Shield 0.10');
    const conservative = major === 0 && minor < 21;
    const names = new Set(baselinePreviewCases(historical, '0.10.0')
      .filter((fixture, index) => fixture.expected !== historical[index].expected).map(fixture => fixture.name));
    const cases = baselinePreviewCases(historical.filter(fixture => names.has(fixture.name)));
    const owner = mkdtempSync(join(tmpdir(), 'shield-sed-preview-'));
    t.after(() => rmSync(owner, {recursive: true, force: true}));
    const path = join(owner, 'cases.json');
    writeFileSync(path, JSON.stringify({schema_version: 1, cases}));
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', pack.pathname,
      '--cases', path, '--details'], {encoding: 'utf8', timeout: 120000, maxBuffer: 4 * 1024 * 1024});
    assert.equal(result.status, 0, result.stderr + result.stdout);
    const report = JSON.parse(result.stdout);
    assert.equal(report.passed, true);
    assert.equal(report.cases.length, 9);
    for (const fixture of report.cases) {
      const checks = conservative ? fixture.evaluation.requirement_checks
        : fixture.evaluation.matches.find(match => match.applied && match.rule_id === 'edit-sed').requirement_checks;
      assert.ok(checks.length > 0);
      assert.ok(checks.every(check => check.code === (conservative ? 'evidence_unavailable' : 'requirement_met')
        && check.predicate_path === '/requirements/targets' && check.rule_ref.rule_id === 'edit-sed'));
    }
  });
