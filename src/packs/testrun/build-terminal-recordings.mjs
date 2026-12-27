import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {executablePrefixGuide} from '../shared/build-codex-executable-prefixes.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {recordingCases} from './terminal-recording-cases.mjs';

export const previous = packDirectory('testrun', '0.3.0');
export const directory = packDirectory('testrun', '0.3.1');

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = '0.3.1';
  const prefix = ['snapshot', 'render'];
  for (const kind of ['cli', 'home-cli', 'local-cli']) {
    const {domain, executable, arguments: {leading}} =
      pack.preconditions.find(gate => gate.id === kind + '-snapshot-paths').conditions;
    const grammar = {kind: 'options', prefix, leading, flags: ['--json', '--help', '-h'],
      values: ['--target', '--at-ms'], operands: true, unknown_options: 'skip'};
    pack.preconditions.push({
      id: kind + '-recording-paths',
      conditions: {domain, executable, arguments: {kind: 'prefix', leading, values: prefix}},
      requires_any: [{argument_paths: {grammar, operands: {path: {within: {root: 'read'}}}}}],
      on_unmet: {decision: 'ask', message: 'Review reading a terminal recording outside the approved folders.'},
    });
  }
  return pack;
}

export const caseFiles = async () => [...await caseDocuments(previous), recordingCases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# canonic/testrun 0.3.1

Requires Shield \`>=0.87.0, <1.0.0\`. Covers the terminal evidence additions
following Testrun 0.29.0. The CLI reads a local recording with
\`snapshot render FILE [--at-ms N]\`. A file outside approved read folders
asks for review. Rendering uses Testrun's own evidence storage and does
not start a program or replace an expected snapshot.

\`observe --screenshot\` and MCP \`observe\` with \`screenshot: true\` read an
already connected terminal or command and use that same storage. No extra
path or server is selected. Program, suite and snapshot settings, published
tools and retained aliases carry forward from [0.3.0](../0.3.0/README.md).

${executablePrefixGuide(['testrun', 'testrun.exe'])}

Regenerate with \`npm run build:pack -- testrun\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/testrun/terminal-recordings.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
