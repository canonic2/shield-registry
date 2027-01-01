// Baseline 0.21.33, issues #138, #161 (interpreter inline_code half), #193,
// #203, #204, #209 and #213:
// - #138: allow running an existing regular shell script (`sh`, `bash`, `zsh`)
//   in an approved write folder (excluding protected paths) with
//   `trust_execution: true`, matching Node 0.7.1 and Python 0.3.0.
// - #161: add the shared `inline_code` setting (`allow` default, `ask` to
//   review) with `trust_inline_code: true` (`trust-inline-code-v1`) for
//   directly supplied literal `ruby -e`, `perl -e`/`-E` (without file operands),
//   and `bun -e`/`-p`/`--eval`/`--print` from approved write folders. Baseline's
//   fallback reviews yield to language packs, and language packs' non-fallback
//   `ask` rules beat Baseline when `inline_code: ask` is chosen on the language
//   pack. Literal `sh -c`/`bash -c`/`zsh -c` inner-command evaluation remains
//   tracked upstream in canonic2/canonic#1375.
// - #193: allow `bash --version` and `zsh --version` as the only argument.
// - #209, #203, #213, #204: applied via `src/packs/baseline/file-and-text-fixes.mjs`.
// Requires Shield >=0.98.0 (canonic#1274, canonic#1296).
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {allows, findEntry, inlineCodeSetting, retainedCases, settingCases} from '../shared/action-settings.mjs';
import {bothForms, shell} from '../shared/allow-by-default.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {
  addedCopyRuleIds, addedGrepRuleIds, applyFileAndTextFixes, changedPreconditionIds,
  changedRuleIds, fileAndTextCases, fileAndTextGuide, nowAsked,
} from './file-and-text-fixes.mjs';

export const previous = packDirectory('baseline', '0.21.32');
export const version = '0.21.33';
export const directory = packDirectory('baseline', version);

export const settings = inlineCodeSetting;
export const addedCapabilities = ['trust-inline-code-v1', 'risk-token-exceptions-v1'];
export const addedRuleIds = [
  'shell-trusted-working-script',
  'shell-trusted-working-script-flags',
  'ruby-inline-code',
  'perl-inline-code',
  'bun-inline-code',
  'shell-version',
  ...addedGrepRuleIds,
  ...addedCopyRuleIds,
];
export {changedPreconditionIds, changedRuleIds, nowAsked};
export const nowAllowed = ['fallback-perl-inline-recommended'];

const shellExecutables = ['sh', '/bin/sh', '/usr/bin/sh', 'bash', '/bin/bash', '/usr/bin/bash', 'zsh', '/bin/zsh', '/usr/bin/zsh'];
const shellVersionExecutables = [
  'bash', '/bin/bash', '/usr/bin/bash', '/usr/local/bin/bash', '/opt/homebrew/bin/bash',
  'zsh', '/bin/zsh', '/usr/bin/zsh', '/usr/local/bin/zsh', '/opt/homebrew/bin/zsh',
];
const rubyExecutables = ['ruby', '/bin/ruby', '/usr/bin/ruby', '/usr/local/bin/ruby', '/opt/homebrew/bin/ruby'];
const perlExecutables = ['perl', '/bin/perl', '/usr/bin/perl', '/usr/local/bin/perl', '/opt/homebrew/bin/perl'];
const bunExecutables = ['bun', '/bin/bun', '/usr/bin/bun', '/usr/local/bin/bun', '/opt/homebrew/bin/bun'];

const protectedScriptPaths = [
  {root: 'project', path: '.git'},
  {root: 'project', path: '.shield'},
  {root: 'project', path: '.ssh'},
  {root: 'project', path: '.aws'},
  {root: 'project', path: '.env'},
  {root: 'project', path: '.mcp.json'},
  {root: 'project', path: '.codex'},
  {root: 'project', path: '.claude'},
];
const plainScriptGrammar = {
  kind: 'options',
  prefix: [],
  flags: [],
  values: [],
  parse: 'stop_at_operand',
  operands: {match: {regex: '(?s)[^-].*|-.+'}, min: 1, max: 256},
};
const flaggedScriptGrammar = {
  kind: 'options',
  prefix: [],
  flags: ['-e', '-u', '-x', '-v', '-f'],
  values: [],
  operands: {match: {regex: '(?s)[^-].*|-.+'}, min: 1, max: 1},
};

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  pack.engines = {shield: '>=0.98.0, <1.0.0'};
  for (const cap of addedCapabilities) {
    if (!pack.capabilities.includes(cap)) pack.capabilities.push(cap);
  }
  pack.settings = {...pack.settings, ...settings};

  // Sanity-check that syntax-check rule stays intact and distinct from script execution.
  findEntry(pack.rules, 'shell-syntax-check');

  pack.rules.push(
    {
      id: 'shell-trusted-working-script',
      decision: 'allow',
      trust_execution: true,
      reason: 'Run an existing shell script in an approved write folder, including commands it starts.',
      conditions: {
        domain: 'argv',
        executable: {one_of: shellExecutables},
        cwd: {within: {root: 'write'}},
        arguments: structuredClone(plainScriptGrammar),
        argument_paths: {
          grammar: structuredClone(plainScriptGrammar),
          operand_indices: [0],
          operands: {
            kind: 'file',
            path: {within: {root: 'write'}, exclude: structuredClone(protectedScriptPaths)},
          },
        },
      },
    },
    {
      id: 'shell-trusted-working-script-flags',
      decision: 'allow',
      trust_execution: true,
      reason: 'Run an existing shell script in an approved write folder with plain execution flags, including commands it starts.',
      conditions: {
        domain: 'argv',
        executable: {one_of: shellExecutables},
        cwd: {within: {root: 'write'}},
        arguments: structuredClone(flaggedScriptGrammar),
        argument_paths: {
          grammar: structuredClone(flaggedScriptGrammar),
          operands: {
            kind: 'file',
            path: {within: {root: 'write'}, exclude: structuredClone(protectedScriptPaths)},
          },
        },
      },
    },
    {
      id: 'ruby-inline-code',
      when: allows('inline_code'),
      decision: 'allow',
      trust_inline_code: true,
      reason: 'Run directly supplied literal inline Ruby code from an approved write folder.',
      conditions: {
        domain: 'argv',
        executable: {one_of: rubyExecutables},
        cwd: {within: {root: 'write'}},
        arguments: {
          kind: 'options',
          prefix: [],
          flags: ['-w', '-v', '-n', '-p', '-a', '-l', '-s'],
          values: ['-e'],
          require_all: ['-e'],
          parse: 'stop_at_operand',
          operands: {match: {regex: '(?s).*'}, min: 0, max: 256},
        },
      },
    },
    {
      id: 'perl-inline-code',
      when: allows('inline_code'),
      decision: 'allow',
      trust_inline_code: true,
      reason: 'Run directly supplied literal inline Perl code without file operands from an approved write folder.',
      conditions: {
        domain: 'argv',
        executable: {one_of: perlExecutables},
        cwd: {within: {root: 'write'}},
        arguments: {
          kind: 'options',
          prefix: [],
          flags: ['-w', '-W', '-n', '-p', '-a', '-l', '-s', '-T'],
          values: ['-e', '-E'],
          require_any: ['-e', '-E'],
          short_attached: false,
          operands: false,
        },
      },
    },
    {
      id: 'bun-inline-code',
      when: allows('inline_code'),
      decision: 'allow',
      trust_inline_code: true,
      reason: 'Run directly supplied literal inline Bun code from an approved write folder.',
      conditions: {
        domain: 'argv',
        executable: {one_of: bunExecutables},
        cwd: {within: {root: 'write'}},
        arguments: {
          kind: 'options',
          prefix: [],
          flags: [],
          values: ['-e', '-p', '--eval', '--print'],
          require_any: ['-e', '-p', '--eval', '--print'],
          parse: 'stop_at_operand',
          operands: {match: {regex: '(?s).*'}, min: 0, max: 256},
        },
      },
    },
    {
      id: 'shell-version',
      decision: 'allow',
      reason: 'Print the Bash or Zsh version without running code or reading startup files.',
      conditions: {
        domain: 'argv',
        executable: {one_of: shellVersionExecutables},
        arguments: {kind: 'exact', values: ['--version']},
      },
    },
  );
  applyFileAndTextFixes(pack);
  return pack;
}

export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  const additions = [
    [['sh', 'bash', 'zsh'], ['shell-trusted-working-script', 'shell-trusted-working-script-flags']],
    [['bash', 'zsh'], ['shell-version']],
    [['ruby'], ['ruby-inline-code']],
    [['perl'], ['perl-inline-code']],
    [['bun'], ['bun-inline-code']],
    [['grep'], addedGrepRuleIds],
    [['cp'], addedCopyRuleIds],
  ];
  for (const [names, ids] of additions) {
    for (const name of names) {
      const entry = index.commands.find(command => command.name === name);
      if (!entry) continue;
      for (const id of ids) {
        if (!entry.rule_ids.includes(id)) entry.rule_ids.push(id);
      }
    }
  }
  return `${JSON.stringify(index, null, 2)}\n`;
}

const paired = rows => rows.flatMap(([name, argv, source, ...rest]) => [
  [name, {argv}, ...rest], [`${name}-shell`, shell(source), ...rest]]);

// Fixtures run in the registry checkout; use an existing project file for positive
// shell-script cases and test dedicated temp/scratch `.sh` scripts in the Shield
// integration test.
const shellScriptRows = [
  ...bothForms([
    ['sh-existing-file', 'sh README.md', 'allow'],
    ['bash-existing-file', 'bash README.md', 'allow'],
    ['zsh-existing-file', 'zsh README.md', 'allow'],
    ['sh-with-args', 'sh README.md tests/unit --verbose', 'allow'],
    ['sh-eu-file', 'sh -eu README.md', 'allow'],
    ['bash-eux', 'bash -eux README.md', 'allow'],
    ['zsh-no-rcs', 'zsh -f README.md', 'allow'],
    ['bin-sh', '/bin/sh README.md', 'allow'],
    ['bash-syntax-check', 'bash -n README.md', 'allow'],
    ['sh-stdin-flag', 'sh -s', 'ask'],
    ['bash-interactive', 'bash -i README.md', 'ask'],
    ['sh-stdin-dash', 'sh -', 'ask'],
    ['sh-bare', 'sh', 'ask'],
    ['bash-unlisted-opt', 'bash -o pipefail README.md', 'ask'],
    ['bash-rcfile', 'bash --rcfile README.md README.md', 'ask'],
    ['sh-plus-opt', 'sh +e README.md', 'ask'],
    ['sh-missing-file', 'sh scripts/does-not-exist.sh', 'ask'],
    ['sh-directory', 'sh scripts', 'ask'],
    ['sh-outside', 'sh /outside/check.sh', 'ask'],
    ['sh-protected', 'sh .shield/config.yml', 'ask'],
    ['bash-version', 'bash --version', 'allow'],
    ['bin-bash-version', '/bin/bash --version', 'allow'],
    ['homebrew-bash-version', '/opt/homebrew/bin/bash --version', 'allow'],
    ['zsh-version', 'zsh --version', 'allow'],
    ['bin-zsh-version', '/bin/zsh --version', 'allow'],
    ['bash-version-extra-arg', 'bash --version README.md', 'ask'],
    ['bash-version-extra-flag', 'bash --version --norc', 'ask'],
    ['zsh-version-extra-arg', 'zsh --version README.md', 'ask'],
    ['sh-version', 'sh --version', 'ask'],
  ]),
  ...paired([
    ['sh-inline-c', ['sh', '-c', 'echo hi'], "sh -c 'echo hi'", 'ask'],
    ['bash-inline-c', ['bash', '-c', 'echo hi'], "bash -c 'echo hi'", 'ask'],
    ['zsh-inline-c', ['zsh', '-c', 'echo hi'], "zsh -c 'echo hi'", 'ask'],
    ['zsh-version-with-c', ['zsh', '--version', '-c', 'echo hi'], "zsh --version -c 'echo hi'", 'ask'],
  ]),
];

const inlineCases = settingCases('inline', ['inline_code'], {
  follows: paired([
    ['ruby-e', ['ruby', '-e', 'puts 1'], "ruby -e 'puts 1'", 'inline_code'],
    ['ruby-w-e', ['ruby', '-w', '-e', 'puts 1'], "ruby -w -e 'puts 1'", 'inline_code'],
    ['perl-e', ['perl', '-e', 'print 1'], "perl -e 'print 1'", 'inline_code'],
    ['perl-E', ['perl', '-E', 'say 1'], "perl -E 'say 1'", 'inline_code'],
    ['perl-w-e', ['perl', '-w', '-e', 'print 1'], "perl -w -e 'print 1'", 'inline_code'],
    ['bun-e', ['bun', '-e', 'console.log(1)'], "bun -e 'console.log(1)'", 'inline_code'],
    ['bun-p', ['bun', '-p', '1 + 1'], "bun -p '1 + 1'", 'inline_code'],
    ['bun-eval', ['bun', '--eval', 'console.log(1)'], "bun --eval 'console.log(1)'", 'inline_code'],
    ['bun-print', ['bun', '--print=1 + 1'], "bun --print='1 + 1'", 'inline_code'],
  ]),
  always: [
    ...paired([
      ['ruby-require', ['ruby', '-r', 'net/http', '-e', 'puts 1'], "ruby -r net/http -e 'puts 1'", 'ask'],
      ['perl-module', ['perl', '-MAcme', '-e', 'print 1'], "perl -MAcme -e 'print 1'", 'ask'],
      ['perl-attached', ['perl', '-eprint 1'], "perl -e'print 1'", 'ask'],
      ['bun-smol-eval', ['bun', '--smol', '--eval', '1'], "bun --smol --eval '1'", 'ask'],
    ]),
    ...bothForms([
      ['bun-stdin', 'bun -', 'ask'],
    ]),
    ['ruby-opaque', shell('ruby -e "$(echo 1)"'), 'ask'],
    ['perl-opaque', shell('perl -e "$(echo 1)"'), 'ask'],
    ['bun-opaque', shell('bun -e "$(echo 1)"'), 'ask'],
    ['rubyopt-env', shell("RUBYOPT=-rnet/http ruby -e 'puts 1'"), 'ask'],
    ['perl5opt-env', shell("PERL5OPT=-MAcme perl -e 'print 1'"), 'ask'],
    ['bun-options-env', shell("BUN_OPTIONS=--smol bun -e '1'"), 'ask'],
    ['curl-pipe-sh', shell('curl -s https://example.com/a.sh | sh'), 'deny'],
  ],
});

export const cases = {
  schema_version: 2,
  cases: [
    ...shellScriptRows.map(([name, request, expected]) => ({name: `shell-script-${name}`, ...request, expected})),
    {name: 'shell-script-bash-env-set', ...shell('BASH_ENV=/tmp/rc bash README.md'), expected: 'ask'},
    {name: 'shell-script-env-set', ...shell('ENV=/tmp/rc sh README.md'), expected: 'ask'},
    {name: 'shell-script-zdotdir-set', ...shell('ZDOTDIR=/tmp/z zsh README.md'), expected: 'ask'},
    ...fileAndTextCases,
    ...inlineCases.cases,
  ],
};

export const caseFiles = async () => [
  ...(await retainedCases(previous, nowAllowed)).map(document => ({
    ...document,
    cases: document.cases.map(row => (nowAsked.includes(row.name) ? {...row, expected: 'ask'} : row)),
  })),
  cases,
].map((document, index) => [caseFileName(index), document]);

export const guide = () => `# Baseline permissions ${version}

Requires Shield \`>=0.98.0, <1.0.0\`.

## Shell scripts in approved write folders

\`sh FILE\`, \`bash FILE\` and \`zsh FILE\` (including \`/bin/\` and \`/usr/bin/\`
paths) are now allowed when run from an approved write folder and the first
operand is an existing regular file inside an approved write folder (such as
the project or a session temporary folder, excluding protected paths), using
\`trust_execution: true\`:

\`\`\`sh
sh scripts/check.sh tests/unit
bash -eu scripts/check.sh
zsh -f scripts/check.sh
\`\`\`

Plain execution flags (\`-e\`, \`-u\`, \`-x\`, \`-v\`, \`-f\`) are accepted for single
script files (\`shell-trusted-working-script-flags\`); plain launches without
leading shell flags accept trailing script arguments
(\`shell-trusted-working-script\`). \`bash -n FILE\` continues to be decided by
\`shell-syntax-check\`.

Inline execution (\`-c\`), standard input (\`-s\`, \`-\`, bare shell), interactive
or unlisted options (\`-i\`, \`-o\`, \`--rcfile\`, \`+e\`), startup environment
overrides (\`BASH_ENV\`, \`ENV\`, \`ZDOTDIR\`, enforced natively by Shield 0.98.0),
missing files, directories, protected files and scripts outside approved write
folders continue to ask.

## Inline Ruby, Perl and Bun code (\`inline_code\`)

Adds the shared \`inline_code\` setting (\`allow\` by default; choose \`ask\` to
review) with \`trust_inline_code: true\` (\`trust-inline-code-v1\`) for directly
supplied literal inline code from approved write folders:

- \`ruby -e\` (with harmless flags \`-w\`, \`-v\`, \`-n\`, \`-p\`, \`-a\`, \`-l\`, \`-s\`)
- \`perl -e\` / \`-E\` without file operands (with harmless flags \`-w\`, \`-W\`,
  \`-n\`, \`-p\`, \`-a\`, \`-l\`, \`-s\`, \`-T\`, preserving \`edit-perl\` and
  \`review-perl-attached\` for file edits and attached flags)
- \`bun -e\` / \`-p\` / \`--eval\` / \`--print\` (respecting \`canonic/bun\`'s own
  \`inline_code\` choice when the Bun pack is installed)

Startup environment overrides (\`RUBYOPT\`, \`RUBYLIB\`, \`PERL5OPT\`, \`PERL5LIB\`,
\`PERLLIB\`, \`BUN_OPTIONS\`, \`NODE_OPTIONS\`), unlisted flags, opaque shell
substitutions, piped downloads and running outside approved write folders
continue to ask or be refused.

## Shell version queries

\`bash --version\` and \`zsh --version\` (including standard system and Homebrew
paths) are allowed when \`--version\` is the only argument (\`shell-version\`).
Any additional argument or option continues to ask.

${fileAndTextGuide}
Other decisions follow [0.21.32](../0.21.32/README.md).

Regenerate with \`npm run build:pack -- baseline\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-shell-scripts.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {
    pack: await buildPack(),
    cases: await caseFiles(),
    commands: await commandIndex(),
    guide: guide(),
  });
}

if (isMain(import.meta.url)) await build();
