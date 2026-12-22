// Baseline 0.21.25: no text about the removed Strict profile, checksums of files
// another command may have changed, and variables set with `env`.
//
// `unclassified-argv` allows programs no pack covers, but kept guidance written
// for Strict. Shield shows an applied rule's guidance in place of its own
// explanation, so a command that asked for another reason, such as a `cd` Shield
// couldn't resolve, was reported as "Strict asks before running a program no
// installed pack covers". The rule now has no guidance, like every other Allow
// rule, and Shield names the cause itself. Other reasons drop their mention of
// Strict.
//
// The checksum rules required an existing regular file. After a command that may
// change files, Shield can't establish that, so `cargo build; shasum -a 256
// target/debug/acme` matched no rule and the fallback asked. The tools only read
// the file and report a missing one themselves, so the rules now check the path
// alone, like the tar listing rules since 0.21.22. `shasum` is a Perl program and
// keeps its check that no Perl variable is set.
//
// Shield decides `env NAME=value COMMAND` on COMMAND and asks for variables that
// choose code to run, such as PATH. It also decides `env` itself, which
// `review-unparsed-known` asked for, so `env ACME_LOGS=logs pnpm run test` asked
// while `ACME_LOGS=logs pnpm run test` didn't. The new rules need a command after
// the variables, because `env NAME=value` alone prints the environment.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {format2CaseFiles} from '../shared/pack-format-2.mjs';
import {checksumCases} from './checksum-cases.mjs';
import {envCases} from './env-cases.mjs';
import {withResolvedUrl} from './resolved-url-case.mjs';

export const version = '0.21.25';
export const previous = packDirectory('baseline', '0.21.24');
export const directory = packDirectory('baseline', version);
export const fallbackRule = 'unclassified-argv';
export const checksumRules = ['read-shasum-artifact', 'read-digest'];
export const reasons = {
  'Review a destructive or host-wide change; Strict refuses it.': 'Review a destructive or host-wide change.',
  'Search the web; the query can include project text, so Strict asks.':
    'Search the web; the query can include project text.',
};

const assignment = {regex: '[A-Za-z_][A-Za-z0-9_]*=(?s:.*)'};
/** One rule per number of variables, because a sequence has a fixed prefix. */
export const envRules = Array.from({length: 8}, (_, index) => ({
  id: `env-assignments-${index + 1}`,
  conditions: {domain: 'argv', executable: {one_of: ['env', '/bin/env', '/usr/bin/env']},
    arguments: {kind: 'sequence', prefix: [...Array(index + 1).fill(assignment), {regex: '[^-=][^=]*'}],
      rest: {kind: 'any'}}},
  reason: 'Set variables for a command, which Shield decides on its own.',
  decision: 'allow',
}));

export async function profileWordingPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const fallback = pack.rules.find(rule => rule.id === fallbackRule);
  if (fallback?.decision !== 'allow' || !fallback.guidance)
    throw Error(`Baseline rule ${fallbackRule} is not an Allow with guidance`);
  delete fallback.guidance;
  for (const [before, after] of Object.entries(reasons)) {
    const rules = pack.rules.filter(rule => rule.reason === before);
    if (!rules.length) throw Error(`Baseline has no rule with the reason: ${before}`);
    for (const rule of rules) rule.reason = after;
  }
  for (const id of checksumRules) {
    const operands = pack.rules.find(rule => rule.id === id)?.conditions.argument_paths.operands;
    if (operands?.kind !== 'file') throw Error(`Baseline rule ${id} has no file check`);
    delete operands.kind;
  }
  pack.rules.push(...structuredClone(envRules));
  return pack;
}

/** 0.21.24's fixtures with one decision updated for Shield 0.91.0, then the checksum and env cases. */
export const caseFiles = async () =>
  format2CaseFiles([...withResolvedUrl(await caseDocuments(previous)), checksumCases, envCases]);

export const guide = () => `# Baseline permissions ${version}

Checksums of files in approved folders are allowed after a command that may
change files, such as a build:

\`\`\`sh
cargo build --locked; shasum -a 256 target/debug/acme
\`\`\`

Earlier versions required proof that the file existed, which Shield can't give
there. This covers \`shasum\`, \`sha1sum\` to \`sha512sum\`, \`md5sum\`,
\`b2sum\`, \`cksum\` and \`md5\`. Files outside approved folders or in
protected ones such as \`.ssh\`, and checksum lists (\`--check\`), still ask.
So does \`shasum\` when a Perl variable such as \`PERL5OPT\` is set.

Setting variables with \`env\` no longer asks by itself:

\`\`\`sh
env ACME_LOGS=logs PORT=3000 pnpm run dev
\`\`\`

Shield decides the command after the variables, so \`env ACME_MODE=1 rm -rf /\`
is still denied. Variables that choose code to run, such as \`PATH\`, \`HOME\`,
\`LD_PRELOAD\` or one that a selected pack declares, still ask. So do \`env -S\`,
more than eight variables, and \`env NAME=value\` without a command, which prints
the environment.

Approval prompts no longer mention Strict, a profile that pack format 2 removed.

Baseline allows programs that no installed pack covers. When a command with such
a program asked for another reason, the prompt said "Strict asks before running
a program no installed pack covers". Shield now gives its own explanation, such
as a \`cd\` it couldn't resolve.

With Shield 0.91.0 or later, an unquoted IPv6 loopback URL is allowed like the
quoted one, as in \`curl -s http://[::1]:8080/status\`. Earlier Shield versions
ask for it. Quoting the URL works in both.

Other behavior follows [0.21.24](../0.21.24/README.md).

Regenerate with \`npm run build:pack -- baseline\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-profile-wording.test.mjs\`.
`;

export async function build() {
  const pack = await profileWordingPack();
  await writeRelease(directory, previous, {pack, cases: await caseFiles(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
