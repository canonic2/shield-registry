// GitHub 0.11.34, issue #181. Accept `--allow-escape-sequences` on all allowed
// `gh api` GET requests (and in every `cli-api-*` scope precondition) instead
// of limiting the flag to completed job logs.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry, retainedCases} from '../shared/action-settings.mjs';
import {shell} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';

export const previous = packDirectory('github', '0.11.33');
export const version = '0.11.34';
export const directory = packDirectory('github', version);

const flag = '--allow-escape-sequences';
export const changedRules = ['api-read', 'api-read-scoped', 'api-read-query', 'api-read-query-method'];
export const nowAllowed = [
  'job-log-non-numeric-job-recommended',
  'job-log-run-logs-archive-recommended',
  'job-log-other-endpoint-recommended',
  'job-log-paginate-recommended',
  'job-log-include-headers-recommended',
  'job-log-unconfigured-recommended',
];

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;

  for (const id of changedRules) {
    const rule = findEntry(pack.rules, id);
    rule.conditions.arguments.forbid = rule.conditions.arguments.forbid.filter(name => name !== flag);
  }

  for (const gate of pack.preconditions) {
    if (!gate.id.startsWith('cli-api-')) continue;
    for (const part of [gate.conditions, ...(gate.requires_any ?? [])]) {
      const args = part?.arguments;
      if (args?.kind === 'options' && Array.isArray(args.flags) && !args.flags.includes(flag)) {
        args.flags.push(flag);
      }
    }
  }

  return pack;
}

const scoped = {repository: ['acme/app']};
const rows = [
  ['flag-before', ['repos/acme/app/actions/runs/123', '--allow-escape-sequences'], 'allow', scoped],
  ['flag-first', ['--allow-escape-sequences', 'repos/acme/app/actions/runs/123'], 'allow', scoped],
  ['paginate', ['--allow-escape-sequences', 'repos/acme/app/issues', '--paginate'], 'allow', scoped],
  ['query-short-get', ['-X', 'GET', 'repos/acme/app/issues', '-f', 'state=open', '--allow-escape-sequences'], 'allow', scoped],
  ['query-long-get', ['--method', 'GET', '--allow-escape-sequences', 'repos/acme/app/issues', '-f', 'state=open'], 'allow', scoped],
  ['search-code', ['--allow-escape-sequences', 'search/code?q=discard+repo:acme/app'], 'allow', scoped],
  ['unscoped-get', ['--allow-escape-sequences', 'repos/acme/app/issues'], 'allow', {}],
  ['read-list-allowed', ['--allow-escape-sequences', 'repos/other/app/issues'], 'allow', {...scoped, read_repositories: ['other/app']}],
  ['read-all-allowed', ['--allow-escape-sequences', 'repos/other/app/issues'], 'allow', {...scoped, read_all_repositories: true}],
  ['unlisted-repo-denied', ['--allow-escape-sequences', 'repos/other/app/issues'], 'deny', scoped],
  ['post-write', ['--allow-escape-sequences', 'repos/acme/app/issues', '-X', 'POST', '-f', 'title=x'], 'ask', scoped],
  ['implicit-post-field', ['--allow-escape-sequences', 'repos/acme/app/issues', '-f', 'title=x'], 'ask', scoped],
  ['other-host', ['repos/acme/app/issues', '--allow-escape-sequences', '--hostname', 'ghe.example.com'], 'ask', scoped],
  ['other-host-flag-first', ['--allow-escape-sequences', 'repos/acme/app/issues', '--hostname', 'ghe.example.com'], 'deny', scoped],
  ['custom-header', ['--allow-escape-sequences', 'repos/acme/app/issues', '-H', 'X-Custom: 1'], 'ask', scoped],
];

export const cases = {
  schema_version: 2,
  cases: rows.flatMap(([name, args, expected, settings]) => {
    const argv = ['gh', 'api', ...args];
    const source = argv.map(word => /[\s?+]/.test(word) ? `'${word}'` : word).join(' ');
    const extra = Object.keys(settings).length ? {settings} : {};
    return [
      {name: `escape-sequences-${name}`, argv, ...extra, expected},
      {name: `escape-sequences-${name}-shell`, ...shell(source), ...extra, expected},
    ];
  }),
};

export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# canonic/github ${version}

\`gh api\` GET requests now accept \`--allow-escape-sequences\` in any position,
not only for completed job logs. The flag only lets \`gh\` print terminal escape
sequences from the response and does not change the HTTP method, host,
repository or endpoint.

\`\`\`sh
gh api --allow-escape-sequences repos/acme/app/actions/runs/123
gh api repos/acme/app/issues --allow-escape-sequences --paginate
\`\`\`

Repository scope checks (including \`read_repositories\` and
\`read_all_repositories\`), writes (\`-X POST\` or \`-f\` without \`-X GET\`), custom
headers and other hosts keep their existing decisions.

Other decisions follow [0.11.33](../0.11.33/README.md).

Regenerate with \`npm run build:pack -- github\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/github/github-api-escape-sequences.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
