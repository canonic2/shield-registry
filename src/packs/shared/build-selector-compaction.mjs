import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';

export const releases = [
  ['cloudflare', '0.1.0', '0.1.1'],
  ['node', '0.6.3', '0.6.4'],
  ['python', '0.1.0', '0.1.1'],
  ['box', '0.2.8', '0.2.9'],
  ['hub', '0.1.20', '0.1.21'],
  ['github', '0.11.7', '0.11.8'],
  ['rust', '0.2.6', '0.2.7'],
];

export const packDirectory = (name, version) =>
  new URL(`../../../packs/canonic/${name}/${version}/`, import.meta.url);
const readJSON = async (directory, name) => JSON.parse(await readFile(new URL(name, directory)));

function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
}

function literals(selector) {
  if (typeof selector === 'string') return [selector];
  if (!selector || Object.keys(selector).length !== 1 || !Array.isArray(selector.one_of)) return [];
  return selector.one_of.every(word => typeof word === 'string') ? selector.one_of : [];
}

function selectors(rule) {
  const {conditions, invocation} = rule;
  const paths = [['executable'], ['server'], ['tool'], ['host'], ['method']]
    .filter(([key]) => (key !== 'executable' || !invocation) && literals(conditions[key]).length);
  const args = conditions.arguments;
  // Exact argv lists take literal strings. Keep their rank and token count.
  const field = {prefix: 'values', sequence: 'prefix', options: 'prefix', risk_tokens: 'prefix'}[args?.kind];
  args?.[field]?.forEach((token, index) => {
    if (literals(token).length) paths.push(['arguments', field, index]);
  });
  return paths;
}

function slot(conditions, path) {
  return path.slice(0, -1).reduce((owner, key) => owner[key], conditions);
}

export function compactSelectors(source) {
  const pack = structuredClone(source);
  const groups = new Map();
  for (const rule of pack.rules) {
    const {id, ...body} = rule;
    for (const path of [[], ...selectors(rule)]) {
      const signature = structuredClone(body);
      if (path.length) slot(signature.conditions, path)[path.at(-1)] = null;
      const key = JSON.stringify([path, canonical(signature)]);
      if (!groups.has(key)) groups.set(key, {path, rules: []});
      groups.get(key).rules.push(rule);
    }
  }
  // Prefer the largest disjoint group. Never widen two dimensions together:
  // (a,x) and (b,y) do not authorize (a,y) or (b,x).
  const candidates = [...groups.values()].filter(group => group.rules.length > 1)
    .sort((a, b) => b.rules.length - a.rules.length || Number(!b.path.length) - Number(!a.path.length));
  const consumed = new Set();
  const replacements = new Map();
  for (const {path, rules} of candidates) {
    const available = rules.filter(rule => !consumed.has(rule.id));
    if (available.length < 2) continue;
    const [first, ...rest] = available;
    if (path.length) {
      const key = path.at(-1);
      const values = available.flatMap(rule => literals(slot(rule.conditions, path)[key]));
      slot(first.conditions, path)[key] = {one_of: [...new Set(values)]};
    }
    for (const rule of available) consumed.add(rule.id);
    for (const rule of rest) replacements.set(rule.id, first.id);
  }
  pack.rules = pack.rules.filter(rule => !replacements.has(rule.id));
  return {pack, replacements};
}

export async function compactRelease(name, previousVersion, version) {
  const previous = packDirectory(name, previousVersion);
  const {pack, replacements} = compactSelectors(await readJSON(previous, 'pack.yml'));
  pack.version = version;
  const inventory = await readJSON(previous, 'commands.json');
  for (const command of inventory.commands) {
    command.rule_ids = [...new Set(command.rule_ids.map(id => replacements.get(id) ?? id))];
  }
  const readme = `# ${pack.id} ${version}

Shared selectors consolidate equivalent rules for existing commands and tools.
The retained fixtures cover the decisions from [${previousVersion}](../${previousVersion}/README.md).
See that release for supported invocations, profiles and settings.

Generate with \`node scripts/build-selector-compaction.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/selector-compaction.test.mjs\`.
`;
  return {pack, inventory, readme};
}

async function build(name, previousVersion, version) {
  const previous = packDirectory(name, previousVersion);
  const destination = packDirectory(name, version);
  const {pack, inventory, readme} = await compactRelease(name, previousVersion, version);
  await mkdir(destination, {recursive: true});
  for (const file of ['LICENSE', ...await caseFileNames(previous)]) {
    await copyFile(new URL(file, previous), new URL(file, destination));
  }
  await writeFile(new URL('pack.yml', destination), JSON.stringify(pack) + '\n');
  await writeFile(new URL('commands.json', destination), JSON.stringify(inventory, null, 2) + '\n');
  await writeFile(new URL('README.md', destination), readme);
}

if (isMain(import.meta.url)) {
  const name = process.argv[2];
  const selected = name ? releases.filter(([pack]) => pack === name) : releases;
  if (!selected.length) throw Error(`No selector compaction recipe for ${name}`);
  for (const release of selected) await build(...release);
}
