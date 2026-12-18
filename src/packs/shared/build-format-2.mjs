// Pack format 2 releases for Shield 0.87.0, which reads no other pack format.
//
// Each release converts its pack's latest format 1 release: every rule keeps
// the decision it had in the Recommended profile, variables become settings
// with the same names, and the fixtures keep their Recommended cases. Rules,
// their order and their text are unchanged. The four packs whose format 1
// candidates were unpublished (Baseline 0.21.22, GitHub 0.11.28, Rust 0.2.15
// and Testrun 0.2.24) convert in their own builders instead, with the same
// helpers.
import {copyFile, mkdir, readFile, rm, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {packDirectory} from './build-selector-compaction.mjs';
import {format2CaseFiles, format2Pack, serializeCases, serializePack, SHIELD_RANGE} from './pack-format-2.mjs';

/** Each pack's format 1 source release and its format 2 release. */
export const releases = {
  '1password': ['0.1.2', '0.2.0'],
  android: ['0.1.2', '0.2.0'],
  ansible: ['0.1.1', '0.2.0'],
  apple: ['0.1.2', '0.2.0'],
  aws: ['0.2.4', '0.3.0'],
  'aws-cdk-sam': ['0.1.1', '0.2.0'],
  box: ['0.2.10', '0.3.0'],
  bun: ['0.1.1', '0.2.0'],
  cloudflare: ['0.1.3', '0.2.0'],
  codegraphcontext: ['0.1.1', '0.2.0'],
  doppler: ['0.1.2', '0.2.0'],
  gate: ['0.2.24', '0.3.0'],
  git: ['0.13.9', '0.14.0'],
  go: ['0.1.1', '0.2.0'],
  graphify: ['0.1.1', '0.2.0'],
  hcloud: ['0.1.1', '0.2.0'],
  hub: ['0.1.31', '0.2.0'],
  java: ['0.1.1', '0.2.0'],
  node: ['0.6.15', '0.7.0'],
  'opensearch-elasticsearch': ['0.1.1', '0.2.0'],
  opentofu: ['0.1.1', '0.2.0'],
  php: ['0.1.4', '0.2.0'],
  postgresql: ['0.1.1', '0.2.0'],
  prisma: ['0.1.1', '0.2.0'],
  python: ['0.1.2', '0.2.0'],
  repomix: ['0.1.1', '0.2.0'],
  serena: ['0.1.1', '0.2.0'],
  sqlite: ['0.1.1', '0.2.0'],
  ssh: ['0.1.1', '0.2.0'],
  terraform: ['0.1.1', '0.2.0'],
  workbench: ['0.4.4', '0.5.0'],
};

export const source = name => packDirectory(name, releases[name][0]);
export const destination = name => packDirectory(name, releases[name][1]);

/** Fixture documents of a release directory, in file order. */
export async function caseDocuments(directory) {
  return Promise.all((await caseFileNames(directory)).map(async name => JSON.parse(await readFile(new URL(name, directory)))));
}

/** The title a release guide gives its pack, such as "Git permissions" or "canonic/ssh". */
export async function guideTitle(directory) {
  const heading = (await readFile(new URL('README.md', directory), 'utf8')).split('\n')[0];
  const title = /^# (.+) \d+\.\d+\.\d+$/.exec(heading)?.[1];
  if (!title) throw Error(`Unexpected guide heading: ${heading}`);
  return title;
}

/** Text wrapped at 80 columns. */
const wrap = text => text.split(' ').reduce((lines, word) => {
  if (lines.length && `${lines.at(-1)} ${word}`.length <= 80) lines[lines.length - 1] += ` ${word}`;
  else lines.push(word);
  return lines;
}, []).join('\n');

/** Guide text describing the format 2 conversion of one release. */
export function conversionText(pack, {notes = ''} = {}) {
  const settings = Object.keys(pack.settings ?? {});
  const renamed = settings.length
    ? `\n${wrap(`Variables are now settings, with the same names and values: ${settings.map(name => `\`${name}\``).join(', ')}.`)}\n`
    : '';
  return `This release is in pack format 2 and requires Shield \`${SHIELD_RANGE}\`. Each
rule has one decision: the one it had in the Recommended profile. The Loose and
Strict profiles are gone, so the pack decides every request as the Recommended
profile did. The fixtures keep the Recommended cases.
${renamed}${notes}`;
}

export async function format2Guide(name, pack) {
  const [from, version] = releases[name];
  return `# ${await guideTitle(source(name))} ${version}

${conversionText(pack)}
Rules, settings and coverage otherwise follow [${from}](../${from}/README.md).

Regenerate with \`npm run build:pack -- ${name}\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs\`.
`;
}

/** The format 2 release of one pack: its document, fixture files and guide. */
export async function format2Release(name) {
  if (!Object.hasOwn(releases, name)) throw Error(`No format 2 release for ${name}`);
  const pack = format2Pack(JSON.parse(await readFile(new URL('pack.yml', source(name)))), {version: releases[name][1]});
  const cases = format2CaseFiles(await caseDocuments(source(name)));
  return {pack, cases, guide: await format2Guide(name, pack)};
}

/**
 * Write a format 2 release, copying the license, and the command index unless
 * `commands` gives its text, from `from`.
 */
export async function writeRelease(directory, from, {pack, cases, guide, commands}) {
  await rm(directory, {recursive: true, force: true});
  await mkdir(directory, {recursive: true});
  await copyFile(new URL('LICENSE', from), new URL('LICENSE', directory));
  if (commands) await writeFile(new URL('commands.json', directory), commands);
  else await copyFile(new URL('commands.json', from), new URL('commands.json', directory));
  await writeFile(new URL('pack.yml', directory), serializePack(pack));
  for (const [file, document] of cases) await writeFile(new URL(file, directory), serializeCases(document));
  await writeFile(new URL('README.md', directory), guide);
}

export async function build(name) {
  await writeRelease(destination(name), source(name), await format2Release(name));
}

if (isMain(import.meta.url)) {
  const names = process.argv.slice(2);
  if (!names.length || names.some(name => !Object.hasOwn(releases, name)))
    throw Error(`Usage: node src/packs/shared/build-format-2.mjs PACK...\nPacks: ${Object.keys(releases).join(', ')}`);
  for (const name of names) await build(name);
}
