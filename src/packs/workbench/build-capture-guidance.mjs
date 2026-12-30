// Issue #149. Workbench documents the project copy. Baseline's file-read
// rule supplies the refusal, so Workbench needs no new file permissions.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {bothForms} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';

export const previous = packDirectory('workbench', '0.5.1');
export const version = '0.5.2';
export const directory = packDirectory('workbench', version);

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  return pack;
}

const cases = {schema_version: 2, cases: [
  ...bothForms([
    ['capture', 'workbench page screenshot pages/home.html --project . --size laptop --json', 'allow'],
    ['capture-save', 'workbench page screenshot pages/home.html --project . --size laptop --json --save', 'allow'],
  ]).map(([name, request, expected]) => ({name, ...request, expected})),
]};
export const caseFiles = async () => [...await caseDocuments(previous), cases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = `# Workbench permissions ${version}

To inspect a CLI screenshot, save a copy in the project:

\`\`\`sh
workbench page screenshot pages/home.html --project . --size laptop --json --save
\`\`\`

Open the path in \`saved\` under \`.canonic/.handoffs/\`. The \`file\` path can point
outside approved read folders. Baseline 0.21.31 includes the \`--save\` example
in file-read refusals. This grants no access to the manager’s files.

Other decisions follow [0.5.1](../0.5.1/README.md).

Regenerate with \`npm run build:pack -- workbench\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/workbench/workbench-capture-guidance.test.mjs\`.
`;

if (isMain(import.meta.url))
  await writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), guide});
