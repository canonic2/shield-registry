// Baseline 0.21.18: local file forms that fell through to the fallback.
//
// - tar's `--file` is the long form of `-f` (issue #79). The published grammars
//   didn't declare it, so they refused it as a possible abbreviation of
//   `--files-from`. Both spellings now get the same archive check; using both
//   stays refused.
// - gzip to standard output, its listing and its integrity test read the named
//   files and write nothing (issue #75).
// - `mktemp` with one literal template creates an empty file or folder beside
//   it, like `touch` and `mkdir` (issue #69).
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {localFileCases} from './local-file-cases.mjs';

export const version = '0.21.18';
export const previous = packDirectory('baseline', '0.21.17');
export const candidate = packDirectory('baseline', version);
const read = async name => JSON.parse(await readFile(new URL(name, previous)));
const executables = names => ({one_of: names.flatMap(name => [name, `/bin/${name}`, `/usr/bin/${name}`])});

function tarFileRules(rule) {
  const withGrammar = (id, change, options) => {
    const {argument_paths: paths} = rule.conditions;
    const grammar = change(structuredClone(rule.conditions.arguments));
    return {...rule, id, conditions: {...rule.conditions, arguments: grammar, argument_paths: {...paths, grammar, options}}};
  };
  const {'-f': archive, ...others} = rule.conditions.argument_paths.options;
  const long = grammar => {
    const short = grammar.values.find(value => value.name === '-f');
    grammar.values.push({...short, name: '--file'});
    return grammar;
  };
  return [
    withGrammar(rule.id, grammar => ({...long(grammar), forbid: [...grammar.forbid, '--file']}), {...others, '-f': archive}),
    withGrammar(`${rule.id}-long`, grammar => ({...long(grammar), require_all: ['--file'], forbid: [...grammar.forbid, '-f']}),
      {...others, '--file': archive}),
  ];
}

function gzipRules(path) {
  const quiet = ['-q', '--quiet', '-v', '--verbose'];
  const expand = ['-d', '--decompress', '--uncompress'];
  const stdout = ['-c', '--stdout', '--to-stdout'];
  const modifiers = ['-k', '--keep', '-f', '--force', '-n', '--no-name', '-N', '--name', '--fast', '--best',
    ...Array.from({length: 9}, (_, index) => `-${index + 1}`), ...quiet];
  // Options from the GZIP variable can't widen these forms: output stays on
  // standard output and each operand is a checked regular file.
  const rule = (id, names, reason, options, files) => {
    const grammar = {kind: 'options', prefix: [], values: [], ...options,
      operands: files ? {match: {regex: '[^-].*'}, min: 1, max: 256} : false};
    return {id, decision: 'allow', reason, conditions: {domain: 'argv', executable: executables(names), arguments: grammar,
      ...(files && {argument_paths: {grammar, operands: {path, kind: 'file'}}})}};
  };
  const gzip = ['gzip', 'gunzip'];
  return [
    rule('read-gzip-stdout', gzip, 'Write approved files, compressed or expanded, to standard output.',
      {flags: [...stdout, ...expand, ...modifiers], require_any: stdout}, true),
    rule('read-gzip-inspect', gzip, 'List or test approved gzip files.',
      {flags: ['-l', '--list', '-t', '--test', ...quiet], require_any: ['-l', '--list', '-t', '--test']}, true),
    rule('stdin-gzip', gzip, 'Compress or expand standard input to standard output.',
      {flags: [...stdout, ...expand, ...modifiers]}, false),
    rule('read-gzcat', ['gzcat', 'zcat'], 'Write approved compressed files, expanded, to standard output.',
      {flags: ['-f', '--force', ...quiet]}, true),
    rule('stdin-gzcat', ['gzcat', 'zcat'], 'Expand standard input to standard output.', {flags: ['-f', '--force', ...quiet]}, false),
  ];
}

function mktempRule(mkdirRule) {
  // Both GNU and BSD mktemp replace the last run of Xs in the final name. A
  // template without one, -t, -p and --suffix depend on TMPDIR or differ
  // between the two, so they stay outside this rule.
  const grammar = {kind: 'options', prefix: [], flags: ['-d', '--directory', '-q', '--quiet'], values: [],
    operands: {match: {regex: '(?:[^-].*)?XXX[^/]*'}, min: 1, max: 1}};
  return {id: 'write-mktemp', decision: mkdirRule.decision, reason: 'Create one empty file or folder at a template in an approved writable folder.',
    conditions: {domain: 'argv', executable: executables(['mktemp']), arguments: grammar,
      argument_paths: {grammar, operands: {path: mkdirRule.requirements.targets.all}}}};
}

export async function localFilesPack() {
  const pack = await read('pack.yml');
  pack.version = version;
  const find = id => pack.rules.find(rule => rule.id === id);
  const added = [...gzipRules(find('read-cat').requirements.targets.all), mktempRule(find('write-mkdir'))];
  pack.rules = pack.rules.flatMap(rule => ['archive-tar-create', 'archive-tar-list'].includes(rule.id) ? tarFileRules(rule) : [rule]);
  pack.rules.push(...added);
  return pack;
}

export async function localFilesInventory() {
  const inventory = await read('commands.json');
  for (const command of inventory.commands)
    command.rule_ids = command.rule_ids.flatMap(id => ['archive-tar-create', 'archive-tar-list'].includes(id) ? [id, `${id}-long`] : [id]);
  const rules = {gzip: ['read-gzip-stdout', 'read-gzip-inspect', 'stdin-gzip'], gunzip: ['read-gzip-stdout', 'read-gzip-inspect', 'stdin-gzip'],
    gzcat: ['read-gzcat', 'stdin-gzcat'], zcat: ['read-gzcat', 'stdin-gzcat'], mktemp: ['write-mktemp']};
  for (const [name, rule_ids] of Object.entries(rules)) {
    if (inventory.commands.some(command => command.name === name)) throw Error(`${name} is already in the inventory`);
    inventory.commands.push({name, rule_ids});
  }
  return inventory;
}

export const casesFile = async () => `cases-${(await caseFileNames(previous)).length + 1}.json`;

const guide = `# Baseline permissions ${version}

## Archives

\`tar --file=ARCHIVE\` gets the same decision as \`tar -f ARCHIVE\`. Listing
needs an archive in an approved readable folder. Creating needs approved members
and an archive in an approved writable folder. Give the archive once: a command
with both \`-f\` and \`--file\` is refused, because tar can use the second one.

\`\`\`sh
tar --list --file=build/acme.tar.gz
tar --create --gzip --file=build/acme.tar.gz src
\`\`\`

## gzip

All profiles allow gzip commands that only read: writing to standard output with
\`-c\`, listing with \`-l\`, testing with \`-t\`, and \`gzcat\` or \`zcat\`. Named
files need the same approved folders as \`cat\`. Standard input needs no file
check.

\`\`\`sh
gzip -dc build/acme.log.gz
curl -s https://example.com/acme.json.gz | gunzip
\`\`\`

\`gzip FILE\` and \`gzip -d FILE\` replace the file, so they stay outside these
rules, as do \`--recursive\` and \`--suffix\`.

## Temporary files

Loose and Recommended allow \`mktemp\` and \`mktemp -d\` with one template, such
as \`mktemp -d /private/tmp/acme.XXXXXX\`, when its folder is an approved writable
folder. Strict asks. Name the folder in the template: forms that choose it from
the environment, such as \`mktemp -d\` alone, \`-t\` and \`-p\`, stay outside this
rule.

Other rules match [Baseline 0.21.17](../0.21.17/README.md).

Generate with \`npm run build:pack -- baseline\`. Validate with
\`npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-local-files.test.mjs\`.

Licensed under MIT.
`;

export async function build() {
  await mkdir(candidate, {recursive: true});
  for (const name of ['LICENSE', ...await caseFileNames(previous)]) await copyFile(new URL(name, previous), new URL(name, candidate));
  await writeFile(new URL('pack.yml', candidate), JSON.stringify(await localFilesPack()) + '\n');
  await writeFile(new URL('commands.json', candidate), JSON.stringify(await localFilesInventory(), null, 2) + '\n');
  await writeFile(new URL(await casesFile(), candidate), JSON.stringify(localFileCases, null, 2) + '\n');
  await writeFile(new URL('README.md', candidate), guide);
}

if (isMain(import.meta.url)) await build();
