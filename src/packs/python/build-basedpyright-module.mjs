// Python 0.3.1, issue #172. Add basedpyright to the trusted development modules
// allowed via `python -m`, matching `pyright` and the direct `basedpyright` command.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry, retainedCases} from '../shared/action-settings.mjs';
import {bothForms} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';

export const previous = packDirectory('python', '0.3.0');
export const version = '0.3.1';
export const directory = packDirectory('python', version);

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const mod = findEntry(pack.rules, 'python-module');
  for (const list of [mod.conditions.arguments.prefix[1].one_of, mod.requirements.argument_paths.grammar.prefix[1].one_of]) {
    if (!list.includes('basedpyright')) list.push('basedpyright');
  }
  return pack;
}

const rows = bothForms([
  ['python', 'python -m basedpyright src', 'allow'],
  ['python3', 'python3 -m basedpyright src', 'allow'],
  ['venv', '.venv/bin/python -m basedpyright src', 'allow'],
  ['venv-python3', '.venv/bin/python3 -m basedpyright src', 'allow'],
  ['dot-venv', './.venv/bin/python -m basedpyright src', 'allow'],
  ['plain-venv', 'venv/bin/python -m basedpyright src', 'allow'],
  ['options', '.venv/bin/python -m basedpyright --project pyproject.toml src', 'allow'],
  ['outside', '.venv/bin/python -m basedpyright /outside/src', 'ask'],
  ['protected', '.venv/bin/python -m basedpyright .env', 'ask'],
  ['other-module', '.venv/bin/python -m http.server', 'ask'],
  ['inline', '.venv/bin/python -c pass', 'ask'],
]);

export const cases = {schema_version: 2, cases: rows.map(([name, request, expected]) => ({
  name: `basedpyright-module-${name}`, ...request, expected,
}))};

export const caseFiles = async () => [...await retainedCases(previous, []), cases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# Python permissions ${version}

\`python -m basedpyright\` is allowed on the same terms as \`python -m pyright\`
and the \`basedpyright\` command, including through \`.venv/bin/python\` and
\`venv/bin/python\`.

\`\`\`sh
.venv/bin/python -m basedpyright src
python3 -m basedpyright --project pyproject.toml src
\`\`\`

Files outside the approved write folders, protected files such as \`.env\`,
unlisted modules and inline code still ask.

Other decisions follow [0.3.0](../0.3.0/README.md).

Regenerate with \`npm run build:pack -- python\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/python/python-basedpyright-module.test.mjs\`.
`;

if (isMain(import.meta.url)) await writeRelease(directory, previous, {
  pack: await buildPack(), cases: await caseFiles(), guide: guide(),
});
