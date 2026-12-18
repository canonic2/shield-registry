// Baseline 0.21.24: inline awk programs that only filter text (issue #108).
//
// `read-awk` and `stdin-awk-read` accept one program shape, `{print $N}`, so
// printing matching lines, replacing text or passing `-v` asked through
// `review-awk`. The new `read-awk-program` and `stdin-awk-program` rules accept
// any inline program that names none of the forms with other effects: `system`,
// `|` to or from a command, `getline`, `>` and `>>` redirection, `@` directives
// and indirect calls, `ARGV` and `ENVIRON`. `>=` stays allowed: awk never reads
// it as a redirection. A program that starts with `-` is an option, so it never
// counts as the program. `-v NAME=VALUE` joins `-F` as a leading option; it
// assigns a variable and runs nothing.
//
// `read-awk` checks its operands through Shield's awk model, which only models
// `{print $N}`; for other programs it has no read evidence and denies. The new
// rule checks its operands with `argument_paths` instead, like the cat and diff
// checked-operand rules, so operands outside approved folders fall to
// `review-awk` and ask. `read-awk` and `stdin-awk-read` are unchanged.
//
// The checks are textual. A comparison with `>` or a regex containing `|` still
// asks, since the pack can't tell it from redirection or a pipe.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {format2CaseFiles} from '../shared/pack-format-2.mjs';
import {awkProgramCases} from './awk-program-cases.mjs';

export const version = '0.21.24';
export const previous = packDirectory('baseline', '0.21.23');
export const directory = packDirectory('baseline', version);
export const readRule = 'read-awk';
export const stdinRule = 'stdin-awk-read';
export const programRule = 'read-awk-program';
export const stdinProgramRule = 'stdin-awk-program';
export const fallbackRule = 'review-awk';
export const oldProgram = {regex: '\\{\\s*print\\s+\\$[0-9]+(?:\\s*,\\s*\\$[0-9]+)*\\s*\\}'};
/** Programs that are options, or that run commands, read or write other files, or read the environment. */
export const effects = '(?s)-.*|.*(?:system|getline|ARGV|ENVIRON|[|@]|>[^=]|>$).*';
export const program = {not: {regex: effects}};
export const assignment = {name: '-v', match: {regex: '(?s)[A-Za-z_][A-Za-z0-9_]*=.*'}};
export const guidance = 'Use an inline awk program without system, getline, |, >, >>, @, ARGV or ENVIRON, '
  + 'and file operands in approved folders.';

export async function awkProgramPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const index = id => {
    const found = pack.rules.findIndex(rule => rule.id === id);
    if (found < 0) throw Error(`Baseline has no ${id} rule`);
    return found;
  };
  const read = pack.rules[index(readRule)];
  const stdin = pack.rules[index(stdinRule)];
  for (const rule of [read, stdin]) {
    if (JSON.stringify(rule.conditions.arguments.prefix) !== JSON.stringify([oldProgram]))
      throw Error(`Baseline rule ${rule.id} has an unexpected program`);
  }
  const executable = structuredClone(read.conditions.executable);
  const grammar = operands => ({kind: 'options', prefix: [program], flags: [], values: [], operands,
    leading: {flags: [], values: [{name: '-F', match: {regex: '.+'}}, assignment]}});
  pack.rules.splice(index(readRule) + 1, 0, {
    id: programRule,
    conditions: {domain: 'argv', executable, arguments: grammar({match: {regex: '.+'}, min: 1, max: 256}),
      argument_paths: {grammar: grammar(true), operands: {path: structuredClone(read.requirements.targets.all)}}},
    decision: 'allow',
    reason: 'Filter text from files in approved folders with an inline awk program.',
  });
  pack.rules.splice(index(stdinRule) + 1, 0, {
    id: stdinProgramRule,
    conditions: {domain: 'argv', executable: structuredClone(executable), arguments: grammar(false)},
    decision: 'allow',
    reason: 'Filter standard input with an inline awk program.',
  });
  const fallback = pack.rules[index(fallbackRule)];
  if (!fallback.fallback) throw Error(`Baseline rule ${fallbackRule} is not a fallback`);
  fallback.guidance.message = guidance;
  return pack;
}

/** 0.21.23's fixtures unchanged, then the awk program cases. */
export const caseFiles = async () => format2CaseFiles([...await caseDocuments(previous), awkProgramCases]);

export const guide = () => `# Baseline permissions ${version}

An inline awk program reading files in approved folders, or standard input, is
allowed when it only filters text:

\`\`\`sh
awk '/acme/{print "x"; next} {print}' README.md
awk -v f=acme -F: '$1 == f {print $2}' config.txt
awk 'NR >= 3 {sub(/acme/, "corp"); print}' README.md
sort notes.txt | awk '!seen[$0]++'
\`\`\`

Earlier versions allowed only \`{print $N}\`. A program still asks when it names
a form with other effects:

- \`system\`, and \`|\` to or from a command
- \`getline\`, which can read files that aren't operands
- \`>\` and \`>>\`, which write files
- \`@\` directives and indirect calls
- \`ARGV\`, which can add input files, and \`ENVIRON\`, which can print secrets

The check reads the program as text, so a comparison with \`>\`, such as
\`$3 > 100\`, or a regex containing \`|\` also asks; \`>=\` is allowed. Program
files and extensions (\`-f\`, \`-i\`, \`-l\`) and options other than \`-F\` and
\`-v\` still ask. So do these programs with file operands outside approved
folders or in protected folders such as \`.ssh\`; \`{print $N}\` there is
still denied.

Other behavior follows [0.21.23](../0.21.23/README.md), including the retained
\`protection_set\` confirmation for older Shield clients.

Regenerate with \`npm run build:pack -- baseline\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-awk-programs.test.mjs\`.
`;

export async function build() {
  const pack = await awkProgramPack();
  await writeRelease(directory, previous, {pack, cases: await caseFiles(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
