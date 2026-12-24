import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync, sign} from 'node:crypto';
import {mkdtemp, mkdir, readFile, writeFile, rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join, dirname} from 'node:path';
import {digest} from '../../src/registry/registry-release.mjs';
import {checkLivePublication} from '../../src/registry/live-publication.mjs';

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(),'registry-live-test-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const pair = generateKeyPairSync('ed25519');
  const key = Buffer.from(pair.publicKey.export({format:'jwk'}).x,'base64url').toString('hex');
  const path = 'packs/canonic/acme/1.0.0/pack.yml';
  const pack = Buffer.from(JSON.stringify({id:'canonic/acme',version:'1.0.0'}));
  const catalog = {schema_version:1,registry_id:'canonic-shield-main',sequence:3,
    expires_at:'2099-01-01T00:00:00Z',packs:[{id:'canonic/acme',version:'1.0.0',path,sha256:digest(pack)}]};
  const bytes = Buffer.from(JSON.stringify(catalog));
  const signature = Buffer.from(sign(null,bytes,pair.privateKey).toString('hex')+'\n');
  const files = new Map([['catalog.json',bytes],['catalog.sig',signature],['catalog-key.pub',Buffer.from(key)],[path,pack]]);
  for (const [name,content] of [...files].map(([name,content])=>['public/'+name,content]).concat([['keys/main.pub',key]])) {
    await mkdir(dirname(join(root,name)),{recursive:true});
    await writeFile(join(root,name),content);
  }
  const requests = [];
  const fetcher = async (url,options) => {
    assert.equal(url.origin,'https://canonic2.github.io');
    assert.equal(options.redirect,'error');
    assert.ok(options.signal instanceof AbortSignal);
    const name = url.pathname.replace('/shield-registry/','');
    requests.push(name);
    return files.has(name)?new Response(files.get(name)):new Response('',{status:404});
  };
  return {root,files,requests,fetcher,path,catalog,pair};
}

test('enrollment preserves the original catalog and requires both signatures locally and live',async t=>{
  const f = await fixture(t);
  const pair = generateKeyPairSync('ml-dsa-65');
  const pem = join(f.root,'reviewed.pem');
  const key = join(f.root,'test.pem');
  await writeFile(pem,pair.publicKey.export({type:'spki',format:'pem'}));
  await writeFile(key,pair.privateKey.export({type:'pkcs8',format:'pem'}),{mode:0o600});
  const pin = execFileSync(process.execPath,['scripts/registry-release.mjs','enroll-ml-dsa',f.root,key,pem],
    {env: {...process.env, CANONIC_CATALOG_ML_DSA_PRIVATE_KEY_REF: ''}});
  assert.equal(pin.toString().trim(),pair.publicKey.export({type:'spki',format:'der'}).toString('hex'));
  const name = 'catalog.ml-dsa-65.sig';
  const file = join(f.root,'public',name);
  await assert.rejects(checkLivePublication(f.root,f.fetcher),/404/);
  f.files.set(name,await readFile(file));
  assert.deepEqual(await checkLivePublication(f.root,f.fetcher),f.catalog);
  f.files.set(name,Buffer.from('0'.repeat(6618)));
  await assert.rejects(checkLivePublication(f.root,f.fetcher),/Invalid ML-DSA/);
  await rm(file);
  await assert.rejects(checkLivePublication(f.root,f.fetcher),/Missing ML-DSA/);
});

test('enrollment uses only the catalog document and writes nothing on retrieval failure',
  {skip:process.platform==='win32'}, async t=>{
    const f = await fixture(t);
    const pair = generateKeyPairSync('ml-dsa-65');
    const pem = join(f.root,'reviewed.pem');
    const op = join(f.root,'op');
    await writeFile(pem,pair.publicKey.export({type:'spki',format:'pem'}));
    await writeFile(join(f.root,'fixture.pem'),pair.privateKey.export({type:'pkcs8',format:'pem'}),{mode:0o600});
    const file = join(f.root,'.env');
    await writeFile(file,'CANONIC_CATALOG_ML_DSA_PRIVATE_KEY_REF=op://Vault/catalog/key.pem\nCANONIC_ML_DSA_OP_ACCOUNT=acme\n');
    const enroll = () => execFileSync(process.execPath, ['--env-file='+file,'scripts/registry-release.mjs',
      'enroll-ml-dsa', f.root, pem], {env:{PATH:f.root},stdio:'pipe'});
    await writeFile(op,'#!/bin/sh\necho private-fixture >&2\nexit 1\n',{mode:0o755});
    assert.throws(enroll,error=>{
      assert.match(error.message,/Cannot read the catalog signing key/);
      assert.doesNotMatch(error.message,/private-fixture|op:\/\//);
      return true;
    });
    await assert.rejects(readFile(join(f.root,'keys/main.ml-dsa-65.pub')),{code:'ENOENT'});
    const name = 'catalog.ml-dsa-65.sig';
    await assert.rejects(readFile(join(f.root,'public',name)),{code:'ENOENT'});
    await writeFile(op,'#!/bin/sh\n[ "$*" = "read --account acme op://Vault/catalog/key.pem" ] || exit 1\n/bin/cat "${0%/*}/fixture.pem"\n');
    assert.equal(enroll().toString().trim(),pair.publicKey.export({type:'spki',format:'der'}).toString('hex'));
    f.files.set(name,await readFile(join(f.root,'public',name)));
    assert.deepEqual(await checkLivePublication(f.root,f.fetcher),f.catalog);
  });

test('Live verification authenticates exact catalog/signature and served pack bytes',async t=>{
  const f=await fixture(t);
  assert.deepEqual(await checkLivePublication(f.root,f.fetcher),f.catalog);
  assert.deepEqual(f.requests,['catalog.json','catalog.sig',f.path]);
});

test('Live verification refuses a different authenticated deployment before pack downloads',async t=>{
  const f=await fixture(t);
  const bytes=Buffer.from(JSON.stringify({...f.catalog,sequence:4}));
  f.files.set('catalog.json',bytes);
  f.files.set('catalog.sig',Buffer.from(sign(null,bytes,f.pair.privateKey).toString('hex')+'\n'));
  await assert.rejects(checkLivePublication(f.root,f.fetcher),/sequence 4 does not match local sequence 3/);
  assert.deepEqual(f.requests,['catalog.json','catalog.sig']);
});

test('Live verification rejects tampered signatures',async t=>{
  const f=await fixture(t);
  f.files.set('catalog.sig',Buffer.from('0'.repeat(128)));
  await assert.rejects(checkLivePublication(f.root,f.fetcher),/Invalid catalog signature/);
});

test('Live verification rejects altered pack bytes',async t=>{
  const f=await fixture(t);
  f.files.set(f.path,Buffer.from('altered'));
  await assert.rejects(checkLivePublication(f.root,f.fetcher),/digest mismatch: canonic\/acme@1.0.0/);
});

test('Live verification reports missing resources without continuing',async t=>{
  const f=await fixture(t);
  f.files.delete('catalog.json');
  await assert.rejects(checkLivePublication(f.root,f.fetcher),/catalog.json: HTTP 404/);
  assert.deepEqual(f.requests,['catalog.json']);
});

test('Live verification bounds downloaded artifact sizes',async t=>{
  const f=await fixture(t);
  f.files.set(f.path,Buffer.alloc(1_048_577));
  await assert.rejects(checkLivePublication(f.root,f.fetcher),/artifact exceeds byte limit/);
});
