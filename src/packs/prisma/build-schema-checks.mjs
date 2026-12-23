// Prisma 0.3.0: schema checks and generation in approved folders.
//
// 0.2.0 asked for every Prisma command. `validate` and a `migrate diff` between
// two schema files only read schemas, and `generate` with a named schema writes
// generated code, so an agent drafting a schema in its session scratchpad was
// stopped at each step (canonic issue #1064). These forms are now allowed when
// the files they name are in approved folders.
//
// A database is reached only through other options, such as `--from-url`,
// `--from-migrations` and `--shadow-database-url`. The grammars list the options
// they allow, so those forms, and every other command, keep asking.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {changedDecision, schemaCheckCases} from './schema-check-cases.mjs';

export const version = '0.3.0';
export const previous = packDirectory('prisma', '0.2.0');
export const directory = packDirectory('prisma', version);

const excluded = (root, paths) => ({path: {within: {root}, exclude: paths.map(path => ({root, path}))}});
const readable = excluded('read', ['.ssh', '.aws', '.config/gcloud', '.kube']);
const writable = excluded('write', ['.git', '.shield']);
const schemas = ['--from-schema', '--to-schema', '--from-schema-datamodel', '--to-schema-datamodel'];
const targets = ['--to-empty', '--to-schema', '--to-schema-datamodel'];
export const operations = {
  validate: {words: ['validate'], flags: [], values: [], paths: {'--schema': readable},
    reason: 'Check a Prisma schema without changing it.'},
  'schema-diff': {words: ['migrate', 'diff'], flags: ['--from-empty', '--to-empty', '--script', '--exit-code'], values: [],
    paths: {...Object.fromEntries(schemas.map(name => [name, readable])), '-o': writable, '--output': writable},
    require: {require_any: targets}, reason: 'Compare two Prisma schema files without a database.'},
  'generate-schema': {words: ['generate'], flags: ['--no-hints', '--no-engine'], values: ['--generator'],
    paths: {'--schema': writable}, require: {require_all: ['--schema']},
    reason: 'Generate code from a named Prisma schema in an approved write folder.'},
};
const runnerFlags = ['--yes', '-y', '--no-install', '--offline', '--silent'];

/** The allowed operations of one route, which its fallback review describes. */
function routeRules(review) {
  const {executable, arguments: route} = review.conditions;
  const id = review.id.replace(/-review$/, '');
  // The direct routes match the program alone. A runner's last word is Prisma's
  // package. Without a version, a runner uses the project's installed copy.
  const runner = route.kind === 'prefix' && [...route.values.slice(0, -1), {one_of: ['prisma', 'prisma7']}];
  return Object.entries(operations).map(([name, {words, flags, values, paths, require = {}, reason}]) => {
    const grammar = {kind: 'options', prefix: [...runner || [], ...words], ...runner && {leading: {flags: runnerFlags, values: []}},
      flags, values: [...values, ...Object.keys(paths)], operands: false, ...require};
    return structuredClone({id: `${id}-${name}`, decision: 'allow', reason,
      conditions: {domain: 'argv', executable, cwd: {within: {root: 'write'}}, arguments: grammar, argument_paths: {grammar, options: paths}}});
  });
}

export async function schemaChecksPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  // `dlx` always downloads the package, so it keeps its review.
  const routes = pack.rules.filter(rule => rule.id.endsWith('-review') && !rule.conditions.arguments.values?.includes('dlx'));
  if (routes.length !== 11) throw Error('Prisma 0.2.0 routes changed');
  pack.rules.push(...routes.flatMap(routeRules));
  pack.capabilities = [...new Set([...pack.capabilities, 'access-paths-v1', 'argument-paths-v1', 'location-v1'])].sort();
  return pack;
}

export async function caseFiles() {
  const retained = (await caseDocuments(previous)).map(document => ({...document,
    cases: document.cases.map(row => ({...row, expected: changedDecision(row) ?? row.expected}))}));
  return [...retained, schemaCheckCases].map((document, index) => [caseFileName(index), document]);
}

/** The command index, with each added rule under the program it names. */
export async function inventory() {
  const added = (await schemaChecksPack()).rules.filter(rule => rule.decision === 'allow');
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  for (const command of index.commands) command.rule_ids.push(...added
    .filter(rule => rule.conditions.executable.one_of.includes(command.name)).map(rule => rule.id));
  return index;
}

export const guide = () => `# canonic/prisma ${version}

Checking, comparing and generating from schema files no longer asks when the
files are in approved folders. The project and the agent's temporary folders,
including its session scratchpad, are approved.

| Request | 0.2.0 | ${version} |
| --- | --- | --- |
| \`prisma validate\`, with or without \`--schema\` | Ask | Allow |
| \`prisma migrate diff\` between schema files or \`--from-empty\`/\`--to-empty\`, with \`--script\`, \`--exit-code\` or \`--output\` | Ask | Allow |
| \`prisma generate --schema PATH\`, with \`PATH\` in an approved write folder | Ask | Allow |
| The same with a schema or output outside approved folders, a schema in a credential folder, or an output in \`.git\` or \`.shield\` | Ask | Ask |
| \`migrate diff\` with a database URL, a migrations folder or a shadow database | Ask | Ask |
| \`prisma generate\` without \`--schema\`, and \`--config\` with any command | Ask | Ask |
| \`migrate deploy\`, \`db push\` and every other command | Ask | Ask |
| \`migrate reset\`, \`db push --force-reset\` and \`--accept-data-loss\` | Deny | Deny |

This covers \`prisma\` and \`prisma7\` run directly or through \`npx\`, \`npm exec\`,
\`pnpm\`, \`pnpm exec\`, \`yarn\`, \`yarn exec\`, \`bunx\` and \`bun x\`. A named version,
such as \`npx prisma@7\`, and \`pnpm dlx\` or \`yarn dlx\` still ask, because they
can download another release. \`npx prisma\` downloads Prisma when the folder has
no installed copy.

Two things Shield can't see from the command:

- Prisma loads \`prisma.config.ts\` from the current folder, which runs its code.
- \`prisma generate\` runs the generators the schema names and writes where the
  schema says. The rule checks where the schema is, not that output path.

Everything else follows [0.2.0](../0.2.0/README.md).

Regenerate with \`npm run build:pack -- prisma\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/prisma/prisma-schema-checks.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await schemaChecksPack(), cases: await caseFiles(), guide: guide(),
    commands: `${JSON.stringify(await inventory(), null, 2)}\n`});
}

if (isMain(import.meta.url)) await build();
