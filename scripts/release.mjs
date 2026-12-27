// One-step maintainer release: update release.json, admit the pending packs,
// run the affected tests against a real Shield, then sign and verify public/.
// With --publish it also commits, pushes and confirms the deployment.
// Usage: npm run release -- ID@VERSION [--key PATH] [--ml-dsa-key PATH] [--shield PATH] [--hub PATH] [--jobs N] [--full] [--publish]
//        npm run release -- --publish   (finish a signed release)
import { readFile, writeFile, access } from 'node:fs/promises';
import { createInterface } from 'node:readline/promises';
import { availableParallelism, homedir } from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import {createPrivateKey, createPublicKey} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import { checkPending, checkPublication, checkReleaseInventory, reviewedPin } from '../src/registry/registry-release.mjs';
import { catalogSigner } from '../src/registry/catalog-signature.mjs';
import {checkLivePublication} from '../src/registry/live-publication.mjs';
import {publish} from '../src/registry/publish.mjs';
import { runTests } from '../test-support/runner.mjs';
import { changedPaths, scriptSources, selectTests } from '../test-support/selection.mjs';

const root = resolve(import.meta.dirname, '..');
// The versions the last full test run used; ignored by Git. Paths come from `.env`.
const settingsPath = resolve(root, '.release-tested.json');
// Accept pasted paths with surrounding quotes and a leading ~.
const expand = path => resolve(path.trim().replace(/^(['"])(.*)\1$/, '$2').replace(/^~(?=$|\/)/, homedir()));

/** The key and executable paths: an option wins over its `.env` variable. */
export function releasePaths(options, env) {
  const path = (option, variable) => {
    const given = options[option] || env[variable];
    return given ? expand(given) : undefined;
  };
  return {key: path('key', 'CANONIC_CATALOG_ED25519_PRIVATE_KEY_PATH'),
    shield: path('shield', 'CANONIC_RELEASE_SHIELD_PATH'), hub: path('hub', 'CANONIC_RELEASE_HUB_PATH')};
}

/** Add the pack to the manifest and move the sequence one past the signed catalog. */
export function planRelease(release, publishedSequence, path) {
  const packs = release.packs.includes(path) ? release.packs : [...release.packs, path];
  const catalog_version=release.catalog_version??2;
  checkReleaseInventory(packs, catalog_version);
  return { ...release, catalog_version, sequence: publishedSequence + 1, packs };
}

/**
 * Why every test must run, or null when the affected tests are enough. Tested
 * executables are recorded by reported version: a new Shield can change any
 * pack's decisions, while rebuilding the same version does not.
 */
export function fullRunReason(previous = {}, current, full = false) {
  if (full) return '--full';
  if (previous.shield !== current.shield) return `Shield changed from ${previous.shield ?? 'no full run'} to ${current.shield}`;
  return null;
}

function reportedVersion(executable, name) {
  const result = spawnSync(executable, ['--version'], {encoding:'utf8',timeout:10000});
  if (result.error || result.status !== 0) throw Error(`${name} executable unavailable: ${result.error?.message ?? result.stderr}`);
  return result.stdout.trim();
}

async function ask(prompt) {
  if (!process.stdin.isTTY) return '';
  const readline = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = (await readline.question(`${prompt}: `)).trim();
    return answer ? expand(answer) : '';
  } finally { readline.close(); }
}

async function main(args) {
  const { values, positionals: [reference] } = parseArgs({ args, allowPositionals: true,
    options: { key: { type: 'string' }, 'ml-dsa-key': { type: 'string' }, shield: { type: 'string' }, hub: { type: 'string' },
      preflight:{type:'boolean'}, 'check-live':{type:'boolean'}, full:{type:'boolean'}, publish:{type:'boolean'},
      jobs: {type:'string', default:String(availableParallelism())} } });
  const jobs = Number(values.jobs);
  if (!Number.isSafeInteger(jobs) || jobs < 1) throw Error('--jobs must be a positive integer');
  if (values['check-live']) {
    if (reference || values.preflight) throw Error('--check-live takes no release reference or --preflight');
    const catalog = await checkLivePublication(root);
    console.log(`Verified live catalog sequence ${catalog.sequence} and all ${catalog.packs.length} current pack digests.`);
    return;
  }
  if (!reference && values.publish && !values.preflight) {
    // Finish a signed release: its commit, push or deployment.
    await checkPublication(resolve(root,'public'),(await readFile(resolve(root,'keys/main.pub'),'utf8')).trim());
    await publish(root);
    return;
  }
  const match = /^(canonic\/[a-z0-9-]+)@(\d+\.\d+\.\d+)$/.exec(reference ?? '');
  if (!match) throw Error('Usage: npm run release -- canonic/PACK@VERSION [--key PATH] [--ml-dsa-key PATH] [--shield PATH] [--hub PATH] [--jobs N] [--full] [--publish]');
  const path = `packs/${match[1]}/${match[2]}/pack.yml`;
  await access(resolve(root, path)).catch(() => { throw Error(`Missing ${path}; generate the pack first`); });

  let settings = {};
  try { settings = JSON.parse(await readFile(settingsPath, 'utf8')); } catch {}
  const paths = releasePaths(values, process.env);
  const key = paths.key ?? await ask('Private signing key path');
  const shield = paths.shield ?? await ask('Shield binary path');
  const {hub} = paths;
  if (!key || !shield) throw Error('Copy .env.example to .env and set the Ed25519 key and Shield paths, or pass --key PATH and --shield PATH');
  const privateKey = createPrivateKey(await readFile(key));
  const publicKey = Buffer.from(createPublicKey(privateKey).export({format:'jwk'}).x,'base64url').toString('hex');
  if (privateKey.asymmetricKeyType !== 'ed25519'
    || publicKey !== (await readFile(resolve(root,'keys/main.pub'),'utf8')).trim())
    throw Error('Private key does not match the reviewed Ed25519 public root');
  const pin = await reviewedPin(root);
  const pqPath = values['ml-dsa-key'] && expand(values['ml-dsa-key']);
  const pqKey = await catalogSigner(pin, pqPath, process.env);
  const tested = { shield: reportedVersion(shield, 'Shield'), ...(hub ? { hub: reportedVersion(hub, 'Hub') } : {}) };
  const published = await checkLivePublication(root).catch(error => {
    throw Error(`${error.message}. To finish a signed release, run npm run release -- --publish`);
  });
  const manifestPath = resolve(root, 'release.json');
  const originalManifest = await readFile(manifestPath);
  const release = JSON.parse(originalManifest);
  const next = planRelease(release, published.sequence, path);
  const local = await checkPublication(resolve(root,'public'),publicKey);
  const retained = new Set((local.releases??local.packs).map(entry=>entry.path));
  const pending = next.packs.filter(entry=>!retained.has(entry));
  const withdrawn = new Set(next.withdrawn ?? []);
  const withdrawing = (local.releases??local.packs).map(entry=>`${entry.id}@${entry.version}`).filter(release=>withdrawn.has(release));
  console.log(`Preflight passed: ${tested.shield}, live sequence ${published.sequence}, pending ${pending.join(', ') || 'none'}`
    + `${withdrawing.length ? `, withdrawing ${withdrawing.join(', ')}` : ''}.`);
  if (values.preflight || pending.length + withdrawing.length === 0) return;
  // Fail on a missing companion file or an unadmitted pack in seconds, not
  // after the test suite.
  const manifest = Buffer.from(JSON.stringify(next, null, 2) + '\n');
  const sign = await checkPending(root, shield, pending, manifest);
  console.log(`Admitted ${pending.length} pending pack${pending.length === 1 ? '' : 's'} and their companion files.`);

  if (!(await readFile(manifestPath)).equals(originalManifest))
    throw Error('release.json changed during pack admission; restart the release');
  await writeFile(manifestPath, manifest);
  console.log(`Releasing ${reference} as catalog sequence ${next.sequence}.`);

  // A different Shield version reruns everything; a different Hub version
  // reruns the tests that use it.
  const reason = fullRunReason(settings.tested, tested, values.full);
  const selection = reason ? { full: true, reason }
    : selectTests(await scriptSources(root), changedPaths(root), settings.tested?.hub !== tested.hub ? ['HUB_BINARY'] : []);
  if (selection.full) console.log(`Running every test: ${selection.reason}.`);
  else console.log(`Running ${selection.tests.length} affected test file${selection.tests.length === 1 ? '' : 's'}: ${selection.tests.join(', ') || 'none'}.`);
  const tests = selection.full ? undefined : selection.tests;
  if (tests?.length !== 0) {
    console.log(`Test worker limit: ${jobs}.`);
    // --full also repeats the checks of published packs that passed before.
    if (await runTests(shield, tests, undefined, hub, jobs, {past: !values.full}) !== 0) throw Error('Tests failed; nothing was signed');
  }
  if (selection.full) await writeFile(settingsPath, JSON.stringify({ tested }, null, 2) + '\n');

  const { catalog } = await sign(key, pqKey);
  const verified = await checkPublication(resolve(root, 'public'), (await readFile(resolve(root, 'keys/main.pub'), 'utf8')).trim());
  const entry = (verified.releases??catalog.packs).find(pack => pack.path === path);
  console.log(`Signed ${reference} (sha256 ${entry.sha256}) in public/.`);
  if (values.publish) await publish(root);
  else console.log('Review and commit the source and public/ together, or rerun with --publish.');
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2)).catch(error => { console.error(error.message); process.exitCode = 1; });
}
