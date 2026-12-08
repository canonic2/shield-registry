import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkPublication } from '../../scripts/registry-release.mjs';

const root = new URL('../../public/', import.meta.url);
const key = new URL('../../keys/main.pub', import.meta.url);
let verified;

// These tests share the checkout's signed publication. Tests that create or
// change a publication call checkPublication directly on their own directory.
export async function publishedCatalog() {
  verified ??= checkPublication(fileURLToPath(root), readFileSync(key, 'utf8').trim());
  return structuredClone(await verified);
}
