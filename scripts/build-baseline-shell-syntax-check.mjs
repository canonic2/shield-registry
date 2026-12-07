// Baseline 0.21.13 allows parse-only shell syntax checks of approved script files (#67).
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {shellSyntaxCheckCases} from './baseline-shell-syntax-check-cases.mjs';
import {caseFileNames} from './fixture-files.mjs';

export const version = '0.21.13';
export const previous = new URL('../packs/canonic/baseline/0.21.12/', import.meta.url);
export const destination = new URL(`../packs/canonic/baseline/${version}/`, import.meta.url);
const read = async name => JSON.parse(await readFile(new URL(name, previous)));

const shells = name => [name, `/bin/${name}`, `/usr/bin/${name}`];
// One script operand. A leading `-` or `+` is an option to these shells: `+n`
// clears noexec, and `-` or no operand reads the script from stdin.
const scriptOperand = {match: {regex: '[^-+].*'}, min: 1, max: 1};
const reason = 'Parse a shell script for syntax errors without running it.';

function syntaxCheckRule(id, executables, values, readPath) {
  const grammar = {kind: 'options', prefix: ['-n'], flags: [], values, operands: scriptOperand};
  return {
    id,
    conditions: {
      domain: 'argv',
      executable: {one_of: executables},
      arguments: grammar,
      argument_paths: {grammar: structuredClone(grammar), operands: {path: structuredClone(readPath)}},
    },
    decision: {loose: 'allow', recommended: 'allow', strict: 'allow'},
    reason,
  };
}

export async function shellSyntaxCheckRelease() {
  const pack = await read('pack.yml');
  pack.version = version;
  // Reuse wc's checked-operand path: within the read roots, credential folders excluded.
  const readPath = pack.rules.find(rule => rule.id === 'read-wc-checked-operands')
    .conditions.argument_paths.operands.path;
  const shellRule = syntaxCheckRule('shell-syntax-check',
    [...shells('bash'), ...shells('sh'), ...shells('zsh')], [], readPath);
  const bashRule = syntaxCheckRule('bash-syntax-check-options', shells('bash'), [
    {name: '-o', match: {regex: 'posix'}},
    {name: '-O', match: {regex: 'extglob'}},
  ], readPath);
  pack.rules.push(shellRule, bashRule);
  const inventory = await read('commands.json');
  for (const command of inventory.commands) {
    if (command.name === 'bash') command.rule_ids.push(shellRule.id, bashRule.id);
    else if (['sh', 'zsh'].includes(command.name)) command.rule_ids.push(shellRule.id);
  }
  return {'pack.yml': pack, 'commands.json': inventory};
}

export const guide = `# Baseline permissions ${version}

\`bash -n\`, \`sh -n\` and \`zsh -n\` check one script for syntax errors and are
allowed in every profile when the script is an approved file inside the read
roots, outside credential folders such as \`.ssh\` and \`.aws\`. With \`-n\`,
the shell parses the script without running it or any startup file
(\`BASH_ENV\`, \`ENV\`, \`ZDOTDIR\`, login profiles). Bash may also take
\`-o posix\` and \`-O extglob\`, which change what parses.

Other forms keep their previous decision: running a script, \`-c\`, \`-i\`,
\`+n\`, reading the script from stdin, more than one operand, and other
options.

See [Baseline 0.21.12](../0.21.12/README.md) for the preceding release.

Generate with \`node scripts/build-baseline-shell-syntax-check.mjs\`. Validate
with \`npm test -- --shield /absolute/path/to/shield scripts/baseline-shell-syntax-check.test.mjs\`.

Licensed under MIT.
`;

export async function fixtureName() {
  return `cases-${(await caseFileNames(previous)).length + 1}.json`;
}

export async function build() {
  await mkdir(destination, {recursive: true});
  for (const name of ['LICENSE', ...await caseFileNames(previous)])
    await copyFile(new URL(name, previous), new URL(name, destination));
  const {'pack.yml': pack, 'commands.json': inventory} = await shellSyntaxCheckRelease();
  await writeFile(new URL('pack.yml', destination), JSON.stringify(pack) + '\n');
  await writeFile(new URL('commands.json', destination), JSON.stringify(inventory, null, 2) + '\n');
  await writeFile(new URL(await fixtureName(), destination), JSON.stringify(shellSyntaxCheckCases(), null, 2) + '\n');
  await writeFile(new URL('README.md', destination), guide);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await build();
