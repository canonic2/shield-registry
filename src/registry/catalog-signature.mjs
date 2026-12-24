import {createPrivateKey, createPublicKey, sign, verify} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';

export const sidecar = 'catalog.ml-dsa-65.sig';

export function checkSecondSignature(bytes, signature, pem) {
  if (signature.length > 8192) throw Error('ML-DSA-65 signature file exceeds 8 KiB');
  if (!pem.toString().startsWith('-----BEGIN PUBLIC KEY-----')) throw Error('Expected SPKI public key');
  const pin = createPublicKey(pem);
  const hex = signature.toString('utf8').trim();
  if (pin.asymmetricKeyType !== 'ml-dsa-65' || !/^[0-9a-f]{6618}$/.test(hex)
      || !verify(null, bytes, pin, Buffer.from(hex, 'hex')))
    throw Error('Invalid ML-DSA-65 catalog signature');
}

function documentKey(reference, account) {
  if (!/^op:\/\/[^/?#\r\n]+\/[^/?#\r\n]+\/[^/?#\r\n]+$/.test(reference))
    throw Error('Expected an op://vault/item/filename signing key reference');
  const args = ['read', ...(account ? ['--account', account] : []), reference];
  const {status, stdout, error} = spawnSync('op', args, {
    stdio: ['ignore','pipe','ignore'], maxBuffer: 64 * 1024, timeout: 60_000, killSignal: 'SIGKILL', windowsHide: true,
  });
  try {
    if (error?.code === 'ETIMEDOUT') throw Error('Signing key lookup timed out. Unlock 1Password and retry.');
    if (error || status !== 0 || !stdout?.length) throw Error('Cannot read the catalog signing key from 1Password');
    return createPrivateKey(stdout);
  } finally {
    stdout?.fill(0);
  }
}

export async function catalogSigner(pin, path, env = {}) {
  const reference = env.CANONIC_CATALOG_ML_DSA_PRIVATE_KEY_REF;
  if (!pin && !path && !reference) return;
  if (!pin) throw Error('Missing reviewed ML-DSA-65 public root');
  if (path && reference) throw Error('Choose either a signing key file or a 1Password reference');
  const key = reference
    ? documentKey(reference, env.CANONIC_ML_DSA_OP_ACCOUNT)
    : path && createPrivateKey(await readFile(path));
  return checkedKey(pin, key);
}

function checkedKey(pin, key) {
  if (!pin) throw Error('Missing reviewed ML-DSA-65 public root');
  if (!key) throw Error('The reviewed ML-DSA-65 pin requires --ml-dsa-key PATH or CANONIC_CATALOG_ML_DSA_PRIVATE_KEY_REF');
  if (key.type !== 'private' || key.asymmetricKeyType !== 'ml-dsa-65' || !createPublicKey(key).equals(createPublicKey(pin)))
    throw Error('ML-DSA-65 signing key does not match the reviewed root');
  return key;
}

export function signCatalog(bytes, pin, key) {
  // Recheck the preflight key against the publication root after pack tests.
  const signature = Buffer.from(sign(null, bytes, checkedKey(pin, key)).toString('hex') + '\n');
  checkSecondSignature(bytes, signature, pin);
  return signature;
}
