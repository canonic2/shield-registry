// Regenerate the verifier's cross-language fixture without saving a private key.
import {generateKeyPairSync, sign} from 'node:crypto';
import {checkSecondSignature} from '../src/registry/catalog-signature.mjs';

const {publicKey, privateKey} = generateKeyPairSync('ml-dsa-65');
const catalog = '{"schema_version":1}\n';
const bytes = Buffer.from(catalog);
const signature = sign(null, bytes, privateKey).toString('hex');
checkSecondSignature(bytes, signature, publicKey.export({type:'spki',format:'pem'}));
console.log(JSON.stringify({
  catalog,
  key:publicKey.export({type:'spki',format:'der'}).toString('hex'),
  signature
}, null, 2));
