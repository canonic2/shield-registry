import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { generateKeyPairSync, sign } from 'node:crypto';
import { mkdtemp, mkdir, writeFile, readFile, rm, symlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { build, checkCatalog, checkPending, checkPrevious, checkPublication, checkWithdrawn, digest } from '../../src/registry/registry-release.mjs';
import { currentFormat } from '../../src/packs/shared/pack-formats.mjs';
import { format2Cases, format2Pack } from '../../src/packs/shared/pack-format-2.mjs';

// A published release in the format Shield reads, standing in for a new one.
const asNewRelease = (name, bytes) => Buffer.from(JSON.stringify(name === 'pack.yml'
  ? {...format2Pack(currentFormat(JSON.parse(bytes))), engines: {shield: '*'}}
  : format2Cases(JSON.parse(bytes))));

const pair = generateKeyPairSync('ed25519');
const key = Buffer.from(pair.publicKey.export({ format: 'jwk' }).x, 'base64url').toString('hex');
const entry = { id: 'canonic/git', version: '0.1.0', path: 'packs/canonic/git/0.1.0/pack.yml', sha256: 'a'.repeat(64) };
const catalog = { schema_version: 1, registry_id: 'canonic-shield-main', sequence: 1,
  expires_at: '2099-01-01T00:00:00Z', packs: [entry] };
const signed = value => {
  const bytes = Buffer.from(JSON.stringify(value));
  return [bytes, sign(null, bytes, pair.privateKey).toString('hex'), key];
};
test('Accept a signed catalog and reject tampering or a foreign signing key', () => {
  const [bytes, signature] = signed(catalog);
  assert.deepEqual(checkCatalog(bytes, signature, key), catalog);
  assert.throws(() => checkCatalog(Buffer.concat([bytes, Buffer.from(' ')]), signature, key));
  const foreign = generateKeyPairSync('ed25519').publicKey.export({ format: 'jwk' });
  assert.throws(() => checkCatalog(bytes, signature, Buffer.from(foreign.x, 'base64url').toString('hex')));
});
test('Reject expired metadata, unsafe paths and duplicate releases', () => {
  for (const value of [
    { ...catalog, expires_at: '2000-01-01T00:00:00Z' },
    { ...catalog, packs: [{ ...entry, path: '../pack.yml' }] },
    { ...catalog, packs: [entry, entry] },
    { ...catalog, registry_id: 'foreign' },
  ]) assert.throws(() => checkCatalog(...signed(value)));
});
test('Catalog v2 signs bounded multi-command hints without changing release bytes', () => {
  const next = {...catalog, schema_version: 2, commands: {'canonic/git': ['git', 'acme-git']}};
  assert.deepEqual(checkCatalog(...signed(next)), next);
  const [bytes, signature] = signed(next);
  assert.throws(() => checkCatalog(Buffer.from(bytes.toString().replace('acme-git', 'other')), signature, key));
  for (const commands of [null, {'canonic/missing': ['npm']}, {'canonic/git': []},
    {'canonic/git': ['git', 'git']}, {'canonic/git': ['/usr/bin/git']},
    {'canonic/git': ['git\nother']}, {'canonic/git': Array.from({length: 17}, (_, i) => `cmd${i}`)}]) {
    assert.throws(() => checkCatalog(...signed({...next, commands})));
  }
  assert.throws(() => checkCatalog(...signed({...next, schema_version: 1})));
});
test('Retain immutable releases and require monotonic catalog publication', () => {
  assert.doesNotThrow(() => checkPrevious(catalog, { ...catalog, sequence: 2 }));
  assert.throws(() => checkPrevious(catalog, catalog));
  assert.throws(() => checkPrevious(catalog, { ...catalog, sequence: 2, packs: [] }));
  assert.throws(() => checkPrevious(catalog, { ...catalog, sequence: 2, packs: [{ ...entry, sha256: 'b'.repeat(64) }] }));
  // Only a listed withdrawal may drop a release, and it can never return.
  const withdrawn = checkWithdrawn(['canonic/git@0.1.0']);
  assert.doesNotThrow(() => checkPrevious(catalog, { ...catalog, sequence: 2, packs: [] }, withdrawn));
  assert.throws(() => checkPrevious(catalog, { ...catalog, sequence: 2 }, withdrawn), /canonic\/git@0\.1\.0 is withdrawn/);
  for (const invalid of [{}, ['canonic/git'], ['canonic/git@0.1.0', 'canonic/git@0.1.0'], [1]])
    assert.throws(() => checkWithdrawn(invalid), /Withdrawn releases/);
});
test('Verify actual publication files and reject changed artifact bytes and links', async t => {
  const project = await mkdtemp(join(tmpdir(), 'shield-registry-check-'));
  t.after(() => rm(project, { recursive: true, force: true }));
  const root = join(project, 'public');
  const bytes = Buffer.from(JSON.stringify({ id: entry.id, version: entry.version }));
  const complete = { ...catalog, packs: [{ ...entry, sha256: digest(bytes) }] };
  const [metadata, signature] = signed(complete);
  await mkdir(join(root, dirname(entry.path)), { recursive: true });
  await writeFile(join(root, entry.path), bytes);
  await writeFile(join(root, 'catalog.json'), metadata);
  await writeFile(join(root, 'catalog.sig'), signature);
  await writeFile(join(root, 'catalog-key.pub'), key);
  assert.deepEqual(await checkPublication(root), complete);
  await assert.rejects(checkPublication(root, '0'.repeat(64)), /reviewed root/);
  await writeFile(join(root, entry.path), Buffer.concat([bytes, Buffer.from(' ')]));
  await assert.rejects(checkPublication(root), /digest mismatch/);
  await rm(join(root, entry.path));
  const outside = join(root, 'outside.json');
  await writeFile(outside, bytes);
  await symlink(outside, join(root, entry.path));
  await assert.rejects(checkPublication(root), /Linked publication path/);
});

async function releaseFixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'shield-registry-build-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const put = async (path, bytes) => { await mkdir(dirname(join(root, path)), { recursive: true }); await writeFile(join(root, path), bytes); };
  for (const path of ['schemas/policy.schema.json', 'schemas/policy-legacy.schema.json', 'schemas/policy-shield-0.1.12.schema.json',
    'schemas/policy-format-1.schema.json', 'LICENSE']) {
    await put(path, await readFile(new URL(`../../${path}`, import.meta.url)));
  }
  for (const version of ['0.2.0', '0.3.0']) for (const name of ['pack.yml', 'cases.json', 'README.md', 'LICENSE', 'commands.json']) {
    const path = `packs/canonic/git/${version}/${name}`;
    // Git 0.3.0 stands in for a new release, so it uses the current format.
    const source = await readFile(new URL(`../../${path}`, import.meta.url));
    const bytes = version === '0.3.0' && ['pack.yml', 'cases.json'].includes(name) ? asNewRelease(name, source) : source;
    await put(path, bytes);
    if (version === '0.2.0') await put(`public/${path}`, bytes);
  }
  const path = 'packs/canonic/git/0.2.0/pack.yml';
  const old = { ...catalog, sequence: 1, expires_at: '2000-01-01T00:00:00Z',
    packs: [{ id: 'canonic/git', version: '0.2.0', path, sha256: digest(await readFile(join(root, path))) }] };
  const [bytes, signature] = signed(old);
  await put('public/catalog.json', bytes); await put('public/catalog.sig', signature); await put('public/catalog-key.pub', key);
  await put('keys/main.pub', key);
  await put('test-key.pem', pair.privateKey.export({ type: 'pkcs8', format: 'pem' }));
  const release = { sequence: 2, expires_at: '2099-01-01T00:00:00Z',
    packs: [path, 'packs/canonic/git/0.3.0/pack.yml'] };
  await put('release.json', JSON.stringify(release));
  return { root, put, release, old };
}
test('Current Rust validates a new structured release while authenticated expired historical bytes remain immutable',
  { skip: !process.env.SHIELD_BINARY }, async t => {
    const f = await releaseFixture(t);
    const result = await build(f.root, join(f.root, 'test-key.pem'), process.env.SHIELD_BINARY);
    assert.equal(result.catalog.sequence, 2);
    assert.equal(result.catalog.packs.length, 2);
    assert.equal(result.catalog.packs[0].sha256, f.old.packs[0].sha256);
    assert.deepEqual(await checkPublication(join(f.root, 'public'), key), result.catalog);
    assert.ok((await readFile(join(f.root, 'public/index.html'), 'utf8')).includes('main/git@0.3.0'));
    assert.deepEqual(await readFile(join(f.root, 'public/packs/canonic/git/0.3.0/commands.json')),
      await readFile(join(f.root, 'packs/canonic/git/0.3.0/commands.json')));
  });
test('Build signs an enrolled catalog with one 1Password read and verifies the new publication',
  { skip: !process.env.SHIELD_BINARY || process.platform === 'win32' }, async t => {
    const f = await releaseFixture(t);
    const { publicKey, privateKey } = generateKeyPairSync('ml-dsa-65');
    await f.put('keys/main.ml-dsa-65.pub', publicKey.export({type:'spki', format:'pem'}));
    const old = await readFile(join(f.root, 'public/catalog.json'));
    await f.put('public/catalog.ml-dsa-65.sig', sign(null, old, privateKey).toString('hex') + '\n');
    await writeFile(join(f.root, 'fixture.pem'), privateKey.export({type:'pkcs8', format:'pem'}), {mode:0o600});
    await writeFile(join(f.root, 'op'), [
      '#!/bin/sh',
      '[ "$*" = "read op://Vault/catalog/key.pem" ] || exit 1',
      'echo read >> "${0%/*}/calls"',
      '/bin/cat "${0%/*}/fixture.pem"',
    ].join('\n'), {mode:0o755});
    execFileSync(process.execPath, ['scripts/registry-release.mjs', 'build', f.root,
      join(f.root, 'test-key.pem'), process.env.SHIELD_BINARY], {
      env: {
        PATH: f.root + ':' + dirname(process.execPath),
        SHIELD_REPLAY_TARGET: process.env.SHIELD_REPLAY_TARGET,
        SHIELD_REPLAY_CACHE: process.env.SHIELD_REPLAY_CACHE,
        CANONIC_CATALOG_ML_DSA_PRIVATE_KEY_REF: 'op://Vault/catalog/key.pem',
      },
      stdio:'pipe',
    });
    assert.equal(await readFile(join(f.root, 'calls'), 'utf8'), 'read\n');
    assert.equal((await checkPublication(join(f.root, 'public'), key)).sequence, 2);
  });
test('A withdrawn release leaves the catalog and the site; only a listed withdrawal may drop one',
  { skip: !process.env.SHIELD_BINARY }, async t => {
    const f = await releaseFixture(t);
    const [old, next] = f.release.packs;
    await f.put('release.json', JSON.stringify({...f.release, packs: [next]}));
    await assert.rejects(build(f.root, join(f.root, 'test-key.pem'), process.env.SHIELD_BINARY), /immutable/);
    await f.put('release.json', JSON.stringify({...f.release, packs: [next], withdrawn: ['canonic/git@0.2.0']}));
    const result = await build(f.root, join(f.root, 'test-key.pem'), process.env.SHIELD_BINARY);
    assert.deepEqual(result.catalog.packs.map(entry => entry.version), ['0.3.0']);
    await assert.rejects(readFile(join(f.root, 'public', dirname(old), 'pack.yml')), {code: 'ENOENT'});
    assert.deepEqual(await checkPublication(join(f.root, 'public'), key), result.catalog);
    // The withdrawn version can't come back, even with its original bytes.
    await f.put('release.json', JSON.stringify({...f.release, sequence: 3, withdrawn: ['canonic/git@0.2.0']}));
    await assert.rejects(build(f.root, join(f.root, 'test-key.pem'), process.env.SHIELD_BINARY), /canonic\/git@0\.2\.0 is withdrawn/);
  });
test('Signing uses admitted bytes and rejects changes before writing public files',
  { skip: !process.env.SHIELD_BINARY }, async t => {
    const f = await releaseFixture(t);
    const [path] = f.release.packs.slice(-1);
    const sign = await checkPending(f.root, process.env.SHIELD_BINARY, [path]);
    const keyPath = join(f.root, 'test-key.pem');
    const previous = await readFile(join(f.root, 'public/catalog.json'));
    for (const input of ['release.json', 'schemas/policy.schema.json', path,
      `${dirname(path)}/cases.json`, `${dirname(path)}/README.md`]) {
      const bytes = await readFile(join(f.root, input));
      await f.put(input, Buffer.concat([bytes, Buffer.from('\n')]));
      await assert.rejects(sign(keyPath), error => error.message.includes(`${input} changed after pack admission`));
      assert.deepEqual(await readFile(join(f.root, 'public/catalog.json')), previous);
      await f.put(input, bytes);
    }
    const extra = `${dirname(path)}/cases-2.json`;
    await f.put(extra, await readFile(join(f.root, dirname(path), 'cases.json')));
    await assert.rejects(sign(keyPath), /fixture files changed after pack admission/);
    await rm(join(f.root, extra));
    assert.equal((await sign(keyPath)).catalog.sequence, 2);
  });
test('An oversized manifest fails before key access, validation or public writes', async t => {
  const f = await releaseFixture(t);
  const previous = await readFile(join(f.root, 'public/catalog.json'));
  f.release.packs = Array.from({length:65}, (_, i) => `packs/canonic/acme/1.0.${i}/pack.yml`);
  await f.put('release.json', JSON.stringify(f.release));
  await assert.rejects(build(f.root, join(f.root, 'missing-key.pem'), '/unused-validator'),
    /65 releases; current clients support at most 64/);
  assert.deepEqual(await readFile(join(f.root, 'public/catalog.json')), previous);
});
test('Publication evaluates every fixture file and retains each published shard exactly',
  {skip:!process.env.SHIELD_BINARY},async t=>{
    const f=await releaseFixture(t);
    const prefix='packs/canonic/git/0.3.0';
    const fixture=JSON.parse(await readFile(join(f.root,`${prefix}/cases.json`)));
    const extra=JSON.stringify({...fixture,cases:[fixture.cases[0]]});
    await f.put(`${prefix}/cases-2.json`,extra);
    await build(f.root,join(f.root,'test-key.pem'),process.env.SHIELD_BINARY);
    assert.equal(await readFile(join(f.root,`public/${prefix}/cases-2.json`),'utf8'),extra);
    f.release.sequence=3;
    await f.put('release.json',JSON.stringify(f.release));
    await build(f.root,join(f.root,'test-key.pem'),'/unused-validator');
    const catalogBefore=await readFile(join(f.root,'public/catalog.json'));
    await f.put(`${prefix}/cases-2.json`,extra+'\n');
    await assert.rejects(build(f.root,join(f.root,'test-key.pem'),'/unused-validator'),/Historical release assets changed/);
    assert.deepEqual(await readFile(join(f.root,'public/catalog.json')),catalogBefore);
    await f.put(`${prefix}/cases-2.json`,extra);
    await rm(join(f.root,`${prefix}/cases-2.json`));
    await assert.rejects(build(f.root,join(f.root,'test-key.pem'),'/unused-validator'),/Historical release assets changed/);
    assert.deepEqual(await readFile(join(f.root,'public/catalog.json')),catalogBefore);
  });

test('A failed decision in a secondary fixture prevents signing and public writes',
  {skip:!process.env.SHIELD_BINARY},async t=>{
    const f=await releaseFixture(t);
    const prefix='packs/canonic/git/0.3.0';
    const fixture=JSON.parse(await readFile(join(f.root,`${prefix}/cases.json`)));
    const row={...fixture.cases[0],expected:fixture.cases[0].expected==='allow'?'deny':'allow'};
    await f.put(`${prefix}/cases-2.json`,JSON.stringify({...fixture,cases:[row]}));
    const catalogBefore=await readFile(join(f.root,'public/catalog.json'));
    await assert.rejects(build(f.root,join(f.root,'test-key.pem'),process.env.SHIELD_BINARY),
      error => error.message.includes('Shield validation failed') && error.message.includes('cases-2.json')
        && error.message.includes(`${row.name}: expected ${row.expected}`));
    assert.deepEqual(await readFile(join(f.root,'public/catalog.json')),catalogBefore);
  });
test('Indexed publication signs and retains old pins beyond 64 releases',
  {skip:!process.env.SHIELD_BINARY},async t=>{
    const f=await releaseFixture(t);
    const template=JSON.parse(await readFile(join(f.root,'packs/canonic/git/0.3.0/pack.yml')));
    for(let index=0;index<63;index++) {
      const prefix=`packs/canonic/git/1.0.${index}`;
      for(const name of ['cases.json','README.md','LICENSE','commands.json'])
        await f.put(`${prefix}/${name}`,await readFile(join(f.root,`packs/canonic/git/0.3.0/${name}`)));
      await f.put(`${prefix}/pack.yml`,JSON.stringify({...template,version:`1.0.${index}`}));
      f.release.packs.push(`${prefix}/pack.yml`);
    }
    f.release.catalog_version=3;
    await f.put('release.json',JSON.stringify(f.release));
    const result=await build(f.root,join(f.root,'test-key.pem'),process.env.SHIELD_BINARY);
    assert.equal(result.catalog.schema_version,3);
    assert.equal(result.catalog.packs.length,1);
    const checked=await checkPublication(join(f.root,'public'),key);
    assert.equal(checked.releases.length,65);
    assert.deepEqual(checked.releases.find(entry=>entry.version==='0.2.0'),f.old.packs[0]);
    // A later renewal reads retained indexed metadata and preserves all companions.
    f.release.sequence=3;
    await f.put('release.json',JSON.stringify(f.release));
    await build(f.root,join(f.root,'test-key.pem'),'/unused-validator');
    assert.equal((await checkPublication(join(f.root,'public'),key)).releases.length,65);
  });
test('Historical retention cannot bypass authentication, source integrity or an absent prior catalog', async t => {
  for (const change of ['source', 'signature', 'asset', 'missing', 'unpublished']) {
    const f = await releaseFixture(t);
    if (change === 'source') await f.put(f.old.packs[0].path, Buffer.from('{}'));
    if (change === 'signature') await f.put('public/catalog.sig', '0'.repeat(128));
    if (change === 'asset') await f.put('packs/canonic/git/0.2.0/cases.json', '{}');
    if (change === 'missing') await rm(join(f.root, 'public/catalog.json'));
    if (change === 'unpublished') await rm(join(f.root, 'public'), { recursive: true });
    await assert.rejects(build(f.root, join(f.root, 'test-key.pem'), process.env.SHIELD_BINARY || '/unused-validator'));
  }
});

test('Authenticated structured releases retain exact assets without reinterpreting historical fixtures', async t => {
  for (const tamper of [false, true]) {
    const f = await releaseFixture(t);
    const prefix = 'packs/canonic/git/0.3.0';
    for (const name of ['pack.yml', 'cases.json', 'README.md', 'LICENSE', 'commands.json']) {
      await f.put(`public/${prefix}/${name}`, await readFile(join(f.root, prefix, name)));
    }
    const path = `${prefix}/pack.yml`;
    f.old.packs.push({ id: 'canonic/git', version: '0.3.0', path, sha256: digest(await readFile(join(f.root, path))) });
    const [bytes, signature] = signed(f.old);
    await f.put('public/catalog.json', bytes);
    await f.put('public/catalog.sig', signature);
    if (tamper) await f.put(`${prefix}/cases.json`, '{}');
    // No new release: the validator must not run on authenticated old fixtures.
    if (tamper) {
      await assert.rejects(build(f.root, join(f.root, 'test-key.pem'), '/unused-validator'), /Historical release assets changed/);
      assert.deepEqual(await readFile(join(f.root, 'public/catalog.json')), bytes);
    } else {
      const result = await build(f.root, join(f.root, 'test-key.pem'), '/unused-validator');
      assert.deepEqual(result.catalog.packs, f.old.packs);
    }
  }
});

test('Publication prepares authenticated command hints from the release manifest', async t => {
  const f = await releaseFixture(t);
  f.release.packs = [f.old.packs[0].path];
  f.release.commands = {'canonic/git': ['git', 'acme-git']};
  await f.put('release.json', JSON.stringify(f.release));
  const result = await build(f.root, join(f.root, 'test-key.pem'), '/unused-validator');
  assert.equal(result.catalog.schema_version, 2);
  assert.deepEqual(result.catalog.commands, f.release.commands);
  assert.deepEqual((await checkPublication(join(f.root, 'public'), key)).commands, f.release.commands);
});
test('A changed schema is enforced after a prior publication compiled another schema', async t => {
  const first = await releaseFixture(t);
  first.release.packs = [first.old.packs[0].path];
  await first.put('release.json', JSON.stringify(first.release));
  await build(first.root, join(first.root, 'test-key.pem'), '/unused-validator');
  const changed = await releaseFixture(t);
  await changed.put('schemas/policy.schema.json', JSON.stringify({not: {}}));
  await assert.rejects(build(changed.root, join(changed.root, 'test-key.pem'), '/unused-validator'), /Structured schema validation failed/);
});
test('A baseline release retains its inventory and publishes its own coverage', {skip:!process.env.SHIELD_BINARY},async t=>{
  const f=await releaseFixture(t);
  const prefix='packs/canonic/baseline/0.1.0';
  for(const name of ['pack.yml','cases.json','README.md','LICENSE','commands.json']){
    const bytes=await readFile(new URL(`../../${prefix}/${name}`,import.meta.url));
    await f.put(`${prefix}/${name}`,['pack.yml','cases.json'].includes(name)?asNewRelease(name,bytes):bytes);
  }
  f.release.packs.push(`${prefix}/pack.yml`);
  await f.put('release.json',JSON.stringify(f.release));
  const result=await build(f.root,join(f.root,'test-key.pem'),process.env.SHIELD_BINARY);
  assert.equal(result.catalog.packs.length,3);
  assert.ok(result.catalog.packs.some(p=>p.id==='canonic/baseline'));
  const page=await readFile(join(f.root,'public/index.html'),'utf8');
  assert.ok(page.includes('Standard commands and file operations within approved read/write paths'));
  assert.deepEqual(await readFile(join(f.root,`public/${prefix}/commands.json`)),await readFile(join(f.root,`${prefix}/commands.json`)));
});
test('A structurally valid new rule still requires Rust semantics and every expected fixture before signing',
  { skip: !process.env.SHIELD_BINARY }, async t => {
    for (const change of ['pattern', 'expected']) {
      const f = await releaseFixture(t);
      const path = change === 'pattern' ? 'packs/canonic/git/0.3.0/pack.yml' : 'packs/canonic/git/0.3.0/cases.json';
      const value = JSON.parse(await readFile(join(f.root, path)));
      if (change === 'pattern') { value.rules[0].conditions.executable = { regex: '(' }; value.capabilities.push('regex-v1'); }
      else value.cases[0].expected = value.cases[0].expected === 'allow' ? 'deny' : 'allow';
      await f.put(path, JSON.stringify(value));
      const previous = await readFile(join(f.root, 'public/catalog.json'));
      await assert.rejects(build(f.root, join(f.root, 'test-key.pem'), process.env.SHIELD_BINARY), /Shield validation failed/);
      assert.deepEqual(await readFile(join(f.root, 'public/catalog.json')), previous);
    }
  });
