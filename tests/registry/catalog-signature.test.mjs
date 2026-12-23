import assert from 'node:assert/strict';
import {generateKeyPairSync, sign} from 'node:crypto';
import {mkdtemp, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {checkSecondSignature, signCatalog} from '../../src/registry/catalog-signature.mjs';

test('the second signature binds the exact bytes and reviewed key', async t => {
  const folder = await mkdtemp(join(tmpdir(), 'catalog-signature-'));
  t.after(() => rm(folder, {recursive:true, force:true}));
  const path = join(folder, 'key.pem');
  const {privateKey, publicKey} = generateKeyPairSync('ml-dsa-65');
  const pin = publicKey.export({format:'pem', type:'spki'});
  await writeFile(path, privateKey.export({format:'pem', type:'pkcs8'}), {mode:0o600});
  const bytes = Buffer.from('{"schema_version":1}\n');
  const signature = await signCatalog(bytes, pin, path);
  checkSecondSignature(bytes, signature, pin);
  const padded = Buffer.concat([signature, Buffer.alloc(8192 - signature.length, 32)]);
  checkSecondSignature(bytes, padded, pin);
  assert.throws(() => checkSecondSignature(bytes, Buffer.concat([padded, Buffer.from(' ')]), pin), /8 KiB/);
  assert.throws(() => checkSecondSignature(bytes.subarray(0,-1), signature, pin));
  assert.throws(() => checkSecondSignature(bytes, signature.subarray(2), pin));
  const ed = generateKeyPairSync('ed25519');
  assert.throws(() => checkSecondSignature(bytes, sign(null, bytes, ed.privateKey), pin));
  await assert.rejects(signCatalog(bytes, pin), /requires/);
  await assert.rejects(signCatalog(bytes, ed.publicKey.export({format:'pem',type:'spki'}), path), /reviewed/);
});
