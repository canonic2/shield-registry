// Pack format 1: these releases are checked without Shield, which reads only format 2.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {destination,currentDestination,nextDestination,destination070,destination071,destination080,destination081,destination090,destination0100,destination0110,destination0111,destination0112,destination0113,destination0114,destination0115,githubPack0115,githubGuide0115,searchWidening0113,graphqlGithubPack,currentGithubPack,nextGithubPack,githubPack070,githubPack071,githubPack080,githubPack081,githubPack090,githubPack0100,githubPack0110,githubGuide0110,githubPack0111,githubGuide0111,githubPack0112,githubGuide0112,githubPack0113,githubGuide0113,githubPack0114,githubGuide0114} from '../../../src/packs/github/build-graphql-pack.mjs';
import {graphqlGithubCases,currentGithubCases,nextGithubCases,githubCases070,githubCases071,githubCases080,githubCases081,githubCases090,githubCases0100,githubCases0110,githubCases0111,githubCases0112,githubCases0113,githubCases0114,githubCases0115,repositoryRoot0114,forkRepositories} from '../../../src/packs/github/build-graphql-cases.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {splitCaseFiles} from '../../../src/validation/fixture-files.mjs';
import {destination0116, githubPack0116, githubGuide0116} from '../../../src/packs/github/build-graphql-pack.mjs';
import {githubCases0116} from '../../../src/packs/github/build-graphql-cases.mjs';

const releases = [['0.4.0',destination,graphqlGithubPack,graphqlGithubCases],['0.5.0',currentDestination,currentGithubPack,currentGithubCases],['0.6.0',nextDestination,nextGithubPack,nextGithubCases],['0.7.0',destination070,githubPack070,githubCases070],['0.7.1',destination071,githubPack071,githubCases071]];
const files = cases => splitCaseFiles({schema_version:1,cases:cases()});
releases.push(['0.8.0',destination080,githubPack080,githubCases080],['0.8.1',destination081,githubPack081,githubCases081],['0.9.0',destination090,githubPack090,githubCases090]);
releases.push(['0.10.0',destination0100,githubPack0100,githubCases0100]);
releases.push(['0.11.0',destination0110,githubPack0110,githubCases0110]);
releases.push(['0.11.1',destination0111,githubPack0111,githubCases0111]);
releases.push(['0.11.2',destination0112,githubPack0112,githubCases0112]);
releases.push(['0.11.3',destination0113,githubPack0113,githubCases0113]);
releases.push(['0.11.4',destination0114,githubPack0114,githubCases0114]);
releases.push(['0.11.5',destination0115,githubPack0115,githubCases0115]);
releases.push(['0.11.6',destination0116,githubPack0116,githubCases0116]);
const releaseCases = new Map(releases.map(([,root,,cases])=>[root.href,cases]));
// Run every fixture file of a release and combine their case reports.
const run = (root,extra=[]) => {
  const reports=files(releaseCases.get(root.href)).map(([name])=>{
    const result=spawnSync(process.env.SHIELD_BINARY,['__internal','test-pack','--pack',new URL('pack.yml',root).pathname,'--cases',new URL(name,root).pathname,...extra],{encoding:'utf8',timeout:120000,maxBuffer:32*1024*1024});
    return {result,report:JSON.parse(result.stdout||'{}')};
  });
  const failed=reports.find(({result})=>result.status!==0);
  return {result:failed?.result??reports[0].result,report:failed?.report??{cases:reports.flatMap(({report})=>report.cases??[])}};
};
for (const [version,root,pack,cases] of releases) {
  const read = name => JSON.parse(readFileSync(new URL(name,root)));
  test(`GitHub GraphQL ${version} artifacts reproduce and satisfy the source schema`,()=>{
    assert.deepEqual(read('pack.yml'),pack());
    const validate=schemaValidator(schema);
    assert.equal(validate(read('pack.yml')),true,JSON.stringify(validate.errors));
    for (const [name,document] of files(cases)) {
      assert.deepEqual(read(name),document,name);
      assert.equal(validate(read(name)),true,JSON.stringify(validate.errors));
    }
  });
  for (const baseline of [false,true]) test(`GitHub GraphQL ${version} reads preserve targets, profiles and unsupported-input boundaries${baseline?' with Baseline':''}`, {skip:!process.env.SHIELD_BINARY},()=>{
    const companions=baseline?['--with-pack',new URL('../../../packs/canonic/baseline/0.11.1/pack.yml',import.meta.url).pathname]:[];
    const {result,report}=run(root,companions);
    assert.equal(result.status,0,JSON.stringify(report.cases?.filter(row=>!row.passed)??report)+result.stderr);
  });
}
test('GitHub workflow watch retains existing independent cases and declares its generated release',async()=>{
  assert.deepEqual(githubCases0110().slice(0, githubCases0100().length), githubCases0100());
  assert.equal(readFileSync(new URL('README.md', destination0110), 'utf8'), await githubGuide0110());
  const inventory = JSON.parse(readFileSync(new URL('commands.json', destination0110)));
  assert.ok(inventory.commands.find(row=>row.name==='gh').rule_ids.includes('run-watch'));
  const manifest = JSON.parse(readFileSync(new URL('../../../release.json', import.meta.url)));
  assert.equal(manifest.packs.filter(path=>path==='packs/canonic/github/0.11.0/pack.yml').length,1);
  // Later releases add commands (actionlint in 0.11.9); gh stays first.
  assert.equal(manifest.commands['canonic/github'][0], 'gh');
});
test('GitHub 0.11.1 retains independent cases and reproduces its release companions', async () => {
  const previous = githubCases0110();
  assert.deepEqual(githubCases0111().slice(0, previous.length), previous);
  assert.equal(readFileSync(new URL('README.md', destination0111), 'utf8'), await githubGuide0111());
  for (const name of ['commands.json', 'LICENSE']) {
    assert.deepEqual(readFileSync(new URL(name, destination0111)), readFileSync(new URL(name, destination0110)));
  }
  const manifest = JSON.parse(readFileSync(new URL('../../../release.json', import.meta.url)));
  assert.equal(manifest.packs.filter(path => path === 'packs/canonic/github/0.11.1/pack.yml').length, 1);
});
test('GitHub 0.11.2 retains independent cases and reproduces its release companions', async () => {
  const previous = githubCases0111();
  assert.deepEqual(githubCases0112().slice(0, previous.length), previous);
  assert.equal(readFileSync(new URL('README.md', destination0112), 'utf8'), await githubGuide0112());
  for (const name of ['commands.json', 'LICENSE']) {
    assert.deepEqual(readFileSync(new URL(name, destination0112)), readFileSync(new URL(name, destination0111)));
  }
  const manifest = JSON.parse(readFileSync(new URL('../../../release.json', import.meta.url)));
  assert.equal(manifest.packs.filter(path => path === 'packs/canonic/github/0.11.2/pack.yml').length, 1);
});
test('GitHub 0.11.3 changes only the lowercase operator expectations and reproduces its companions', async () => {
  const previous = githubCases0112();
  const current = githubCases0113().slice(0, previous.length);
  const changed = previous.filter((row, index) => row.expected !== current[index].expected).map(row => row.name);
  assert.deepEqual(changed, ['loose', 'recommended', 'strict'].map(profile => `scoped-search-lowercase-or-${profile}`));
  assert.deepEqual(current.map(({expected: _, ...row}) => row), previous.map(({expected: _, ...row}) => row));
  const pack = githubPack0113();
  const scope = pack.preconditions.find(gate => gate.id === 'cli-scope');
  assert.ok(scope.requires_any.some(({arguments: args}) => args?.rest?.match?.not?.regex?.startsWith(searchWidening0113)));
  assert.equal(readFileSync(new URL('README.md', destination0113), 'utf8'), await githubGuide0113());
  for (const name of ['commands.json', 'LICENSE']) {
    assert.deepEqual(readFileSync(new URL(name, destination0113)), readFileSync(new URL(name, destination0112)));
  }
  const manifest = JSON.parse(readFileSync(new URL('../../../release.json', import.meta.url)));
  assert.equal(manifest.packs.filter(path => path === 'packs/canonic/github/0.11.3/pack.yml').length, 1);
});
test('GitHub 0.11.4 keeps earlier expectations and checks expressions as option values', async () => {
  const previous = githubCases0113();
  const current = githubCases0114().slice(0, previous.length);
  // Only a listed repository's bare endpoint changes, from Deny to Allow.
  const roots = previous.filter(item => repositoryRoot0114.test(item.name));
  assert.equal(roots.length, 6);
  assert.ok(roots.every(item => item.expected === 'deny'));
  assert.deepEqual(current, previous.map(item => repositoryRoot0114.test(item.name) ? {...item, expected: 'allow'} : item));
  const pack = githubPack0114();
  assert.ok(!pack.rules.some(rule => rule.id === 'read-output-expression'));
  assert.ok(pack.preconditions.some(gate => gate.id === 'cli-output-expression'));
  assert.ok(pack.preconditions.find(gate => gate.id === 'cli-scope').requires_any.length <= 16);
  assert.equal(readFileSync(new URL('README.md', destination0114), 'utf8'), await githubGuide0114());
  const inventory = JSON.parse(readFileSync(new URL('commands.json', destination0114)));
  const before = JSON.parse(readFileSync(new URL('commands.json', destination0113)));
  assert.deepEqual(inventory.commands[0].rule_ids, before.commands[0].rule_ids.filter(id => id !== 'read-output-expression'));
  const manifest = JSON.parse(readFileSync(new URL('../../../release.json', import.meta.url)));
  assert.equal(manifest.packs.filter(path => path === 'packs/canonic/github/0.11.4/pack.yml').length, 1);
});
test('GitHub 0.11.5 keeps earlier expectations and adds release downloads', async () => {
  const previous = githubCases0114();
  assert.deepEqual(githubCases0115().slice(0, previous.length), previous);
  const pack = githubPack0115();
  const old = githubPack0114();
  const added = ['release-download', 'release-download-stdout'];
  assert.deepEqual(pack.rules.filter(rule => !added.includes(rule.id)), old.rules);
  assert.ok(pack.preconditions.find(gate => gate.id === 'cli-scope').requires_any.length <= 16);
  assert.ok(pack.preconditions.some(gate => gate.id === 'cli-release-scope'));
  assert.equal(readFileSync(new URL('README.md', destination0115), 'utf8'), await githubGuide0115());
  const inventory = JSON.parse(readFileSync(new URL('commands.json', destination0115)));
  const before = JSON.parse(readFileSync(new URL('commands.json', destination0114)));
  assert.deepEqual(inventory.commands[0].rule_ids.filter(id => !added.includes(id)), before.commands[0].rule_ids);
  const manifest = JSON.parse(readFileSync(new URL('../../../release.json', import.meta.url)));
  assert.equal(manifest.packs.filter(path => path === 'packs/canonic/github/0.11.5/pack.yml').length, 1);
});

test('GitHub 0.11.6 adds only scoped issue batch label edits', async () => {
  const previous = githubPack0115();
  const {version, rules, ...pack} = githubPack0116();
  assert.equal(version, '0.11.6');
  assert.deepEqual({...pack, version: previous.version, rules: rules.slice(0, -1)}, previous);
  assert.equal(rules.at(-1).id, 'issue-batch-label-edit');
  assert.deepEqual(githubCases0116().slice(0, githubCases0115().length), githubCases0115());
  assert.equal(readFileSync(new URL('README.md', destination0116), 'utf8'), await githubGuide0116());
  const inventory = JSON.parse(readFileSync(new URL('commands.json', destination0116)));
  assert.ok(inventory.commands[0].rule_ids.includes('issue-batch-label-edit'));
  const manifest = JSON.parse(readFileSync(new URL('../../../release.json', import.meta.url)));
  assert.equal(manifest.packs.filter(path => path === 'packs/canonic/github/0.11.6/pack.yml').length, 1);
});

// Paths resolve from the project, so these run in a test-owned one.
test('GitHub 0.11.5 release downloads allow approved folders and ask for others', {skip: !process.env.SHIELD_BINARY}, t => {
  const project = mkdtempSync(join(tmpdir(), 'shield-github-download-'));
  t.after(() => rmSync(project, {recursive: true, force: true}));
  for (const folder of ['dist', '.git', '.shield', '.claude']) mkdirSync(join(project, folder));
  const download = ['gh', 'release', 'download', 'v1.2.0', '-R', 'acme/web'];
  const read = ['allow', 'allow', 'ask'], asked = ['ask', 'ask', 'ask'];
  const requests = [
    ['working-folder', [...download, '--pattern', '*.zip'], read, read],
    ['folder', [...download, '--dir', 'dist', '--clobber'], read, read],
    ['folder-attached', [...download, '-Ddist', '-p', '*.tar.gz'], read, read],
    ['absolute-folder', [...download, '--dir', join(project, 'dist')], read, read],
    ['new-folder', [...download, '--dir', 'dist/assets'], read, read],
    ['output-file', [...download, '-O', 'dist/acme.zip', '--skip-existing'], read, read],
    ['standard-output', [...download, '--pattern', 'checksums.txt', '-O', '-'], read, read],
    ['standard-output-attached', [...download, '--output=-', '--archive', 'tar.gz'], read, read],
    // Standard output with a folder matches neither download rule and asks.
    ['standard-output-and-folder', [...download, '-O', '-', '--dir', '/etc'], asked, asked],
    ['source-archive', [...download, '--archive', 'zip', '--dir', 'dist'], read, read],
    ['latest-release', ['gh', 'release', 'download', '-R', 'acme/web', '--dir', 'dist'], read, read],
    ['parent-folder', [...download, '--dir', '..'], asked, asked],
    ['git-folder', [...download, '--dir', '.git'], asked, asked],
    ['shield-folder', [...download, '--dir', '.shield'], asked, asked],
    ['agent-settings', [...download, '-O', '.claude/settings.json'], asked, asked],
    ['other-repository', ['gh', 'release', 'download', 'v1.2.0', '-R', 'other/web', '--dir', 'dist'], read, ['deny', 'deny', 'deny']],
  ];
  const profiles = ['loose', 'recommended', 'strict'];
  const cases = profiles.flatMap((profile, index) => requests.flatMap(([name, argv, unscoped, scoped]) => [
    {name: `unscoped-${name}-${profile}`, profile, argv, expected: unscoped[index]},
    {name: `scoped-${name}-${profile}`, profile, variables: {repository: forkRepositories}, argv, expected: scoped[index]}]));
  const path = join(project, 'cases.json');
  writeFileSync(path, JSON.stringify({schema_version: 1, cases}));
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', new URL('pack.yml', destination0115).pathname, '--cases', path],
    {cwd: project, encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 * 1024});
  const report = JSON.parse(result.stdout || '{}');
  assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
  assert.equal(report.cases.length, cases.length);
});

test('Scoped workflow refusals name the invoked command', {skip: !process.env.SHIELD_BINARY}, () => {
  const {result, report} = run(destination0111, ['--details']);
  assert.equal(result.status, 0, result.stderr);
  const cases = new Map(report.cases.map(row => [row.name, row]));
  for (const [name, command] of [['view-with-watch-option', 'view'], ['zero-interval', 'watch']]) {
    const row = cases.get(`scoped-workflow-watch-${name}-recommended`);
    const guidance = row.evaluation.guidance;
    assert.deepEqual(guidance.map(item => item.rule_ref.rule_id), [`cli-run-${command}-scope`]);
    assert.match(guidance[0].message, new RegExp(`^For gh run ${command},`));
  }
});
// A scoped refusal names one gate: GraphQL selections for decoded inline queries,
// the literal path for REST reads of the repository, the API boundary otherwise.
test('GitHub 0.5.0 scoped gh api refusals carry exactly one gate message', {skip:!process.env.SHIELD_BINARY},()=>{
  const {result,report}=run(currentDestination,['--details']);
  assert.equal(result.status,0,result.stderr);
  const gates=new Map();
  const api=new Set(currentGithubCases().filter(row=>row.argv?.[1]==='api').map(row=>row.name));
  for (const row of report.cases.filter(row=>row.variables && row.actual==='deny' && api.has(row.name))) {
    const ids=row.evaluation.guidance.map(item=>item.rule_ref.rule_id);
    assert.equal(ids.length,1,`${row.name}: ${ids}`);
    gates.set(row.name.replace(/-(loose|recommended|strict)$/,''),ids[0]);
  }
  for (const name of ['rest-field-post','rest-full-url','rest-placeholders','rest-sibling-name','rest-jq','graphql-review-lines-mutation','graphql-input-only','api-bare'])
    assert.equal(gates.get(`scoped-${name}`),'cli-api-scope',name);
  for (const name of ['rest-dot-segments','rest-percent-escape','rest-inner-placeholder'])
    assert.equal(gates.get(`scoped-${name}`),'cli-api-path',name);
  for (const name of ['graphql-review-lines-unlisted-field','graphql-review-lines-comment-repository','graphql-review-lines-other-owner','graphql-outside'])
    assert.equal(gates.get(`scoped-${name}`),'cli-graphql-scope',name);
});
// With the right repository, an unsupported option or operand names only the
// command shape; a wrong -R/--repo also names the repository refusal.
test('GitHub 0.6.0 scoped CLI refusals name the shape or the repository', {skip:!process.env.SHIELD_BINARY},()=>{
  const {result,report}=run(nextDestination,['--details']);
  assert.equal(result.status,0,result.stderr);
  const cli=new Set(nextGithubCases().slice(currentGithubCases().length).map(row=>row.name));
  const gates=new Map(report.cases.filter(row=>row.variables && row.actual==='deny' && cli.has(row.name))
    .map(row=>[row.name.replace(/-(loose|recommended|strict)$/,''),row.evaluation.guidance.map(item=>item.rule_ref.rule_id).sort().join(',')]));
  for (const name of ['search-or','search-repo-qualifier','search-parentheses','pr-view-url','pr-view-fork-head','pr-view-branch-web','pr-view-missing-repository'])
    assert.equal(gates.get(`scoped-${name}`),'cli-scope',name);
  for (const name of ['search-other-repository','pr-view-branch-other-repository'])
    assert.equal(gates.get(`scoped-${name}`),'cli-repository,cli-scope',name);
});
// A scoped refusal names its one cause: the target or option shape, a wrong
// -R/--repo value, or a missing -R/--repo.
test('GitHub 0.7.0 scoped CLI refusals name the target shape or the repository', {skip:!process.env.SHIELD_BINARY},()=>{
  const {result,report}=run(destination070,['--details']);
  assert.equal(result.status,0,result.stderr);
  const gates=new Map(report.cases.filter(row=>row.variables && row.actual==='deny' && row.evaluation.guidance)
    .map(row=>[row.name.replace(/-(loose|recommended|strict)$/,''),row.evaluation.guidance.map(item=>item.rule_ref.rule_id).sort().join(',')]));
  for (const name of ['search-or','search-repo-qualifier','pr-view-url','pr-view-fork-head','pr-view-url-web','pr-view-repository-hash','issue-comment-url','pr-list-unlisted-search-or','leading-repository-unlisted','workflow-view'])
    assert.equal(gates.get(`scoped-${name}`),'cli-scope',name);
  for (const name of ['pr-view-unlisted-other-repository','pr-edit-unlisted-other-repository'])
    assert.equal(gates.get(`scoped-${name}`),'cli-repository',name);
  for (const name of ['pr-view-missing-repository','pr-view-unlisted-missing-repository'])
    assert.equal(gates.get(`scoped-${name}`),'cli-repository-required',name);
});
// Unlisted or malformed mutations refuse at the API boundary, whose message names
// listed mutations; a listed mutation's Ask comes from the unverified-target rule.
test('GitHub 0.6.0 scoped mutations ask for the unverified target or refuse at the API gate', {skip:!process.env.SHIELD_BINARY},()=>{
  const {result,report}=run(nextDestination,['--details']);
  assert.equal(result.status,0,result.stderr);
  const rows=new Map(report.cases.map(row=>[row.name,row]));
  for (const name of ['mutation-unlisted','mutation-listed-and-unlisted','mutation-duplicate-input-key','mutation-payload-repository','mutation-paginate']) {
    const ids=rows.get(`scoped-${name}-recommended`).evaluation.guidance.map(item=>item.rule_ref.rule_id);
    assert.deepEqual(ids,['cli-api-scope'],name);
  }
  for (const [name,rule] of [['scoped-mutation-resolve-threads-loose','graphql-mutation-unverified-target'],['scoped-ask-mutation-resolve-threads-loose','graphql-mutation-unverified-target-ask'],['scoped-profile-mutation-resolve-threads-loose','graphql-mutation-routine']])
    assert.equal(JSON.stringify(rows.get(name).evaluation).includes(`"rule_id":"${rule}"`),true,name);
});
