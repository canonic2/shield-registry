// Input sent to a connected program follows the `program_input` setting,
// Allow by default. QA of a CLI connects it as a command, terminal or MCP
// target and drives it with `act`: typing, keys and MCP calls are the test
// itself. The connection keeps its review, so the user still decides which
// program runs. `program_input: ask` restores the 0.2.24 review.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {executablePrefixGuide} from '../shared/build-codex-executable-prefixes.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {programInputCases} from './program-input-cases.mjs';

export const previous = packDirectory('testrun', '0.2.24');
export const version = '0.2.25';
export const directory = packDirectory('testrun', version);

export const setting = 'program_input';
export const settingDeclaration = {
  type: 'choice',
  values: ['allow', 'ask'],
  default: 'allow',
  description: 'Whether text, keys and MCP calls sent with act to a connected command, terminal or MCP program ask first.',
  setup: {question: 'Let the agent type into, and send keys or MCP calls to, a program Testrun connected, without asking?'},
};

export const gatedRules = ['cli-testrun', 'local-cli-testrun', 'home-cli-testrun']
  .map(executable => `${executable}-program-act`).concat('mcp-program-act');
const when = [{setting, equals: 'ask'}];

// Retained fixtures that expected these reviews unconditionally.
// programInputCases decides the same requests independently, with and
// without the setting.
export const replacedCases = [
  'program-program-act-leading-target-recommended',
  'program-program-act-final-target-recommended',
  'program-mcp-program-act-recommended',
  ...['bare', 'windows', 'home'].flatMap(kind =>
    ['act-run', 'act-text-help'].map(id => `help-${kind}-ask-${id}-recommended`)),
];

export async function programInputPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  pack.settings[setting] = settingDeclaration;
  for (const id of gatedRules) {
    const rule = pack.rules.find(entry => entry.id === id);
    if (!rule) throw Error(`testrun ${previous} has no rule ${id}`);
    if (rule.when) throw Error(`${id} already has a condition on settings`);
    rule.when = when;
  }
  return pack;
}

/** The retained fixtures without the replaced rows, then the input cases. */
export async function caseFiles() {
  const seen = new Set();
  const documents = (await caseDocuments(previous)).map(document => ({...document, cases: document.cases.filter(row => {
    if (!replacedCases.includes(row.name)) return true;
    seen.add(row.name);
    return false;
  })}));
  const missing = replacedCases.filter(name => !seen.has(name));
  if (missing.length) throw Error(`testrun ${previous} has no fixture rows ${missing.join(', ')}`);
  return [...documents, programInputCases].map((document, index) => [caseFileName(index), document]);
}

export const guide = () => `# canonic/testrun ${version}

Requires Shield \`>=0.87.0, <1.0.0\`. Input sent to a connected program follows
the new \`${setting}\` setting, which is \`allow\` by default. QA of a CLI
connects it as a \`command\` or \`terminal\` target and drives it with \`act\`:
the typed text, keys and MCP calls are the test itself, so by default they no
longer ask.

| Request | 0.2.24 | 0.2.25 |
| --- | --- | --- |
| \`act\` on a \`command:\`, \`terminal:\` or \`mcp:\` target, MCP or CLI | Ask | \`${setting}\`: Allow by default, Ask with \`ask\` |
| \`connect --kind command\` or \`--kind terminal\` | Ask | Ask |
| \`disconnect --save-goal\`, \`suite run\`, \`snapshot accept\` | Ask | Ask |

Connecting the program keeps its review, so you still decide which program
runs. With \`${setting}: allow\`, Shield doesn't inspect what the agent types
into it: a connected shell runs whatever command line is typed. Set
\`${setting}: ask\` to review each input, as 0.2.24 did. Host files named in
\`act\` actions keep their path checks either way.

Everything else carries forward from [0.2.24](../0.2.24/README.md).

${executablePrefixGuide(['testrun', 'testrun.exe'])}

Regenerate with \`npm run build:pack -- testrun\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/testrun/program-input.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await programInputPack(), cases: await caseFiles(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
