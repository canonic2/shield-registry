import {createPrivateKey, createPublicKey, sign, verify} from 'node:crypto';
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

export async function catalogSigner(pin, path) {
  if (!pin) throw Error('Missing reviewed ML-DSA-65 public root');
  if (!path) throw Error('The reviewed ML-DSA-65 pin requires --ml-dsa-key PATH');
  const key = createPrivateKey(await readFile(path));
  if (key.asymmetricKeyType !== 'ml-dsa-65' || !createPublicKey(key).equals(createPublicKey(pin)))
    throw Error('ML-DSA-65 signing key does not match the reviewed root');
  return key;
}

export async function signCatalog(bytes, pin, path) {
  const key = await catalogSigner(pin, path);
  const signature = Buffer.from(sign(null, bytes, key).toString('hex') + '\n');
  checkSecondSignature(bytes, signature, pin);
  return signature;
}
