// Baseline 0.21.28: leave Docker removals to the Docker pack, and allow tar
// with a checked `-C` folder.
//
// Baseline's reviews of `docker rm`, `rmi`, `volume rm` and `system prune` were
// regular rules, and an Ask outranks another pack's Allow. With the Docker pack
// installed they asked about containers it allows and ignored its
// `volume_removal` setting. As fallback rules they apply only when no other
// pack decides, like Baseline's other Docker reviews.
//
// `tar -C` was refused by the archive rules because Shield resolves members from
// the working folder, not from the `-C` folder. The folder is checked instead,
// and members must be relative names that stay below it. Extraction needs a
// folder below an approved write folder, so it can't replace a project's own
// settings at its root.
//
// `cargo run` was both allowed, beside `cargo test`, and reviewed with publishing
// and installing. The review won, even over the Rust pack.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry, retainedCases} from '../shared/action-settings.mjs';
import {bothForms, shell} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';

export const version = '0.21.28';
export const previous = packDirectory('baseline', '0.21.27');
export const directory = packDirectory('baseline', version);
export const ruleIds = ['deny-docker-system-prune', 'deny-docker-volume-rm', 'deny-docker-rm', 'deny-docker-rmi'];

export const cargoReview = 'cargo-publish-or-install';
export const extractRule = 'archive-tar-extract';
const createRules = ['archive-tar-create', 'archive-tar-create-long'];
const folderOptions = ['-C', '--directory'];
const inFolder = id => [`${id}-in-folder`, `${id}-in-folder-long`];
export const addedRules = [...createRules, extractRule].flatMap(inFolder);
// `..` could climb out of the folder a previous -C selected.
const folderValue = {not: {regex: '(?s)(?:.*/)?[.][.](?:/.*)?'}};
// Members resolve from the folder, so none may climb out of it with `..` or name
// credentials below it. bsdtar reads `@FILE` as another archive.
const members = {kind: 'sequence', prefix: [], rest: {kind: 'each', min: 1, max: 256, match: {not: {regex:
  '(?s)@.*|(?:.*[/=]|-[A-Za-z]+)?[.][.](?:/.*)?|(?:.*/)?(?:[.]ssh|[.]aws|[.]kube|[.]config/gcloud)(?:/.*)?'}}}};
const checkFolder = grammar => {
  grammar.values = grammar.values.map(value => folderOptions.includes(value) ? {name: value, match: folderValue} : value);
  grammar.forbid = grammar.forbid.filter(name => !folderOptions.includes(name));
  return grammar;
};

function createInFolder({conditions: {arguments: args, argument_paths: paths, ...conditions}}, option, id) {
  const grammar = checkFolder(structuredClone(args));
  grammar.require_all.push(option);
  const folder = paths.operands;
  return structuredClone({id, decision: 'allow', reason: 'Archive files from an approved readable folder into an approved writable archive.',
    conditions: {...conditions, arguments: grammar},
    requirements: {arguments: members, argument_paths: {grammar, operands: {path: folder.path}, options: {...paths.options, '-C': folder, '--directory': folder}}},
    on_unmet: {decision: 'ask', message: 'Archive approved folders, and name members relative to the -C folder without "..".'}});
}

/** Review extraction that names no folder, and check the folder it names. */
function extractRules(review, create) {
  const modes = ['-x', '--extract', '--get'];
  const {arguments: args, argument_paths: paths} = create.conditions;
  const plain = {kind: 'options', prefix: [], unknown_options: 'skip', flags: args.flags,
    values: args.values.map(value => value.name ?? value), operands: true, require_any: modes};
  review.conditions.arguments = structuredClone({...plain, forbid: folderOptions});
  // Renaming could move a member out of the folder.
  const grammar = checkFolder(structuredClone(args));
  grammar.flags.push('--recursive-unlink');
  grammar.require_any = modes;
  delete grammar.require_all;
  grammar.forbid = [...grammar.forbid.filter(name => ![...modes, '--file'].includes(name)), '-c', '--create', '-s', '--transform', '--recursive-unlink'];
  const archive = {path: paths.operands.path};
  const folder = paths.options['-f'];
  return folderOptions.map((option, index) => structuredClone({id: inFolder(extractRule)[index], decision: 'allow',
    reason: 'Extract an approved archive into a folder below an approved write folder.',
    conditions: {domain: 'argv', executable: create.conditions.executable, arguments: {...plain, require_all: [option]}},
    requirements: {argument_paths: {grammar, options: {'-f': archive, '--file': archive, '-C': folder, '--directory': folder}}},
    on_unmet: {decision: 'ask', message: 'Extracting can replace existing files. Name a folder inside the project or scratch folder with -C.'}}));
}

export async function dockerReviewsPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  for (const id of ruleIds) {
    const rule = findEntry(pack.rules, id);
    if (rule.decision !== 'ask' || rule.fallback) throw Error(`${id} is not a regular review`);
    rule.fallback = true;
  }
  const [verbs] = findEntry(pack.rules, cargoReview).conditions.arguments.values;
  if (!verbs.one_of.includes('run')) throw Error(`${cargoReview} does not review cargo run`);
  verbs.one_of = verbs.one_of.filter(verb => verb !== 'run');
  const creates = createRules.map(id => findEntry(pack.rules, id));
  const extracts = extractRules(findEntry(pack.rules, extractRule), creates[0]);
  pack.rules.push(...creates.flatMap(rule => folderOptions.map((option, index) =>
    createInFolder(rule, option, inFolder(rule.id)[index]))), ...extracts);
  return pack;
}

const ask = command => ({name: `docker-review-${command.replaceAll(/[^a-z]+/g, '-')}`, argv: command.split(' '), expected: 'ask'});
/** Without the Docker pack every removal still asks. */
export const dockerReviewCases = {schema_version: 2, cases: ['docker rm -f acme', 'docker rmi acme/web', 'docker volume rm acme-data',
  'docker system prune -af'].map(ask)};
/** The same removals with Docker 0.4.0 installed. */
export const combinedCases = {schema_version: 2, cases: [
  ['rm', 'docker rm -f acme', 'allow'], ['rmi', 'docker rmi acme/web', 'allow'],
  ['volume-rm', 'docker volume rm acme-data', 'allow'], ['system-prune', 'docker system prune -af', 'ask'],
].map(([name, command, expected]) => ({name: `docker-combined-${name}`, argv: command.split(' '), expected}))};

/** Retained cases that asked in 0.21.27. */
export const nowAllowed = ['archive-tar-extract-directory-recommended'];
const scratch = 'build/acme';
/** Independent expected decisions for tar with a `-C` folder. */
export const tarFolderCases = {schema_version: 2, cases: [
  ...bothForms([
    ['create', 'tar -czf build/src.tar.gz -C src packs', 'allow'],
    ['create-everything', 'tar --exclude target --exclude .agents -cf build/src.tar -C src .', 'allow'],
    ['create-long', 'tar --create --file=build/src.tar --directory=src packs shared', 'allow'],
    ['create-no-metadata', 'tar --no-xattrs --no-mac-metadata --exclude target --exclude .agents -cf build/src.tar -C src .', 'allow'],
    ['create-from-outside', 'tar -cf build/etc.tar -C /etc hosts', 'ask'],
    ['create-into-outside', 'tar -cf /outside/src.tar -C src packs', 'ask'],
    ['create-parent-member', 'tar -cf build/src.tar -C src ../../outside', 'ask'],
    ['create-absolute-member', 'tar -cf build/src.tar -C src /etc/hosts', 'ask'],
    ['create-secret-member', 'tar -cf build/src.tar -C src .ssh/id_acme', 'ask'],
    ['create-archive-member', 'tar -cf build/src.tar -C src @/outside/other.tar', 'ask'],
    ['create-climbing-folder', 'tar -cf build/src.tar -C src -C .. packs', 'ask'],
    ['create-links', 'tar -chf build/src.tar -C src packs', 'ask'],
    ['create-remove', 'tar -cf build/src.tar --remove-files -C src packs', 'ask'],
    ['create-program', 'tar -I ./helper -cf build/src.tar -C src packs', 'deny'],
    ['extract', `tar -xf build/src.tar -C ${scratch}`, 'allow'],
    ['extract-options', `tar -xzvf build/src.tar.gz --strip-components=1 -C ${scratch}`, 'allow'],
    ['extract-long', `tar --extract --file build/src.tar --directory ${scratch}`, 'allow'],
    ['extract-here', 'tar -xf build/src.tar', 'ask'],
    ['extract-project-root', 'tar -xf build/src.tar -C .', 'ask'],
    ['extract-outside', 'tar -xf build/src.tar -C /outside', 'ask'],
    ['extract-climbing', 'tar -xf build/src.tar -C build/../..', 'ask'],
    ['extract-git', 'tar -xf build/src.tar -C .git', 'ask'],
    ['extract-from-outside', `tar -xf /outside/src.tar -C ${scratch}`, 'ask'],
    ['extract-remote', `tar -xf host.example:src.tar -C ${scratch}`, 'ask'],
    ['extract-absolute-names', `tar -xPf build/src.tar -C ${scratch}`, 'ask'],
    ['extract-rename', `tar -xf build/src.tar --transform s,^,../, -C ${scratch}`, 'ask'],
    ['extract-unlink', `tar -xf build/src.tar --recursive-unlink -C ${scratch}`, 'ask'],
    ['extract-program', `tar -xf build/src.tar --to-command=sh -C ${scratch}`, 'deny'],
  ]),
  ...bothForms([['cargo-run', 'cargo run -- --port 3000', 'allow'], ['cargo-publish', 'cargo publish', 'ask'], ['cargo-install', 'cargo install acme-tool', 'ask']]),
  ['environment', shell("COPYFILE_DISABLE=1 tar --exclude target --exclude '.env*' -cf build/src.tar -C src ."), 'allow'],
  ['then-list', shell("COPYFILE_DISABLE=1 tar -czf build/src.tar.gz --exclude '.env*' -C src packs && ls -lh build/src.tar.gz && tar -tzf build/src.tar.gz | grep -cE '\\.mjs$'"), 'allow'],
].map(([name, request, expected]) => ({name: `tar-folder-${name}`, ...request, expected}))};

/** The command index, with each new rule beside the one it came from. */
export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  for (const command of index.commands)
    command.rule_ids = command.rule_ids.flatMap(id => [...createRules, extractRule].includes(id) ? [id, ...inFolder(id)] : [id]);
  return `${JSON.stringify(index, null, 2)}\n`;
}

export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), dockerReviewCases, tarFolderCases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# Baseline permissions ${version}

Baseline's reviews of \`docker rm\`, \`docker rmi\`, \`docker volume rm\` and
\`docker system prune\` now apply only when no other pack decides the command.

| Request | 0.21.27 | ${version} |
| --- | --- | --- |
| Without the Docker pack | Ask | Ask |
| \`docker rm\` and \`docker rmi\` with the Docker pack | Ask | Allow, as that pack decides |
| \`docker volume rm\` with the Docker pack | Ask | The pack's \`volume_removal\` setting decides |
| \`docker system prune\` with the Docker pack | Ask | Ask |

## tar with a folder

\`tar -C FOLDER\` no longer asks when the folder is approved:

| Request | 0.21.27 | ${version} |
| --- | --- | --- |
| \`tar -czf build/src.tar.gz -C src .\` | Ask | Allow |
| \`tar -xf build/src.tar -C build/acme\` | Ask | Allow |
| \`tar -xf build/src.tar\`, or with \`-C .\` | Ask | Ask |

When creating, name members relative to the folder, without \`..\`. Extracting
can replace files, so it needs a folder below the project or another approved
write folder. Absolute names, renaming, followed links and lists of files still
ask, and options that run a program are still refused.

## cargo run

\`cargo run\` is allowed, as \`cargo test\` and \`cargo build\` were. Without the
Rust pack, \`cargo publish\`, \`install\`, \`uninstall\` and \`yank\` still ask.

Everything else follows [0.21.27](../0.21.27/README.md).

Regenerate with \`npm run build:pack -- baseline\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-docker-reviews.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await dockerReviewsPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
