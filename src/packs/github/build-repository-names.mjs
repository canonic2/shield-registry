// GitHub 0.11.29: compare the repository setting without letter case, as GitHub
// does (canonic issue #290), explain a refusal of another repository instead of
// advising a spelling change (canonic issue #369), add opt-in reads of other
// repositories (canonic issue #329), and let the `workflow_runs` setting decide
// whether starting a workflow asks.
//
// 0.11.28 compared names exactly, so with `acme/web` in the setting it refused
// `gh pr list -R Acme/Web`, which reads the same repository.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {changedDecision, repositoryNameCases} from './repository-names-cases.mjs';
import {addUnlistedReadAccess} from './unlisted-read-access.mjs';
import {unlistedReadCases} from './unlisted-read-cases.mjs';
import {runsNowAllowed, workflowRunCases} from './workflow-run-cases.mjs';
import {addWorkflowRuns, workflowRunsInventory} from './workflow-runs.mjs';

export const previous = packDirectory('github', '0.11.28');
export const version = '0.11.29';
export const directory = packDirectory('github', version);
// The first Shield release with `ignore_case` selectors.
export const shieldRange = '>=0.92.0, <1.0.0';

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
// `{setting: repository}`, with or without `split`. `set` and `equals` tests
// in `when` compare no name.
const isName = value => isObject(value) && value.setting === 'repository'
  && Object.keys(value).every(key => key === 'setting' || key === 'split');
// Literal text joined with the setting, such as `{prefix: ['repos/', NAME, '/']}`.
// A command grammar also has a `prefix` list, beside its `kind`.
const isJoined = value => isObject(value) && Object.keys(value).length === 1
  && [value.prefix, value.exact].some(parts => Array.isArray(parts) && parts.some(isName));

/** A copy of `value` whose comparisons with the repository setting ignore letter case. */
export function ignoreRepositoryCase(value) {
  if (isName(value) || isJoined(value)) return {ignore_case: value};
  if (Array.isArray(value)) return value.map(ignoreRepositoryCase);
  if (!isObject(value)) return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, ignoreRepositoryCase(item)]));
}

const setting = "the project's GitHub repository setting";
const outside = `The repository in this gh api endpoint is not in ${setting}.`;
const approve = 'the user can approve this one request or add the repository to that setting';
const another = `To use a repository that isn't listed, ${approve}`;
const form = `${outside} Put repos/OWNER/REPO of a listed repository right after api. ${another}.`;
const closed = `${another}. For reads only, the user can list it in read_repositories, or turn on unlisted_reads to review them.`;
const reviewed = `${another}. Without approval, only a plain GET of one endpoint can be reviewed, without --method, headers, fields, a body or --paginate.`;
// The repository root's check reads a closed option list, so an option it
// doesn't know refuses a listed repository too.
const root = `This gh api request names a repository outside ${setting}, or has an option this check can't read.`;
const target = `This names a repository outside ${setting}. Pass a number or branch with -R, or put the https://github.com/OWNER/REPO URL of a listed repository right after the command. ${another}.`;

/** The new refusal text of each gate that refuses a repository outside the setting. */
export const messages = {
  'cli-repository': `-R or --repo must name a repository listed in ${setting}, as OWNER/REPO without a host or URL. ${another}.`,
  'cli-other-target': target,
  'cli-other-target-form': target,
  'cli-repo-target': `Put a repository listed in ${setting} right after the command, such as gh repo view OWNER/REPO: without one, gh uses the local checkout's repository. ${another}.`,
  'cli-label-clone-source': `gh label clone reads another repository. Name a source listed in ${setting}, right after clone. ${another}.`,
  'cli-issue-transfer-scope': `Use gh issue transfer NUMBER DESTINATION -R SOURCE, with DESTINATION and SOURCE both listed as OWNER/REPO in ${setting}. ${another}.`,
  'cli-graphql-scope': `This GraphQL query names a repository outside ${setting}. Use listed repositories, one per query. ${another}.`,
  'mcp-repository-scope': `This request names a repository outside ${setting}, or doesn't name one. ${another}.`,
  'cli-api-target': `${outside} ${closed}`,
  'cli-api-repository': `${root} ${closed}`,
  'cli-api-target-unlisted-form': `${outside} ${reviewed}`,
  'cli-api-repository-unlisted-form': `${root} ${reviewed}`,
  'cli-api-target-form': form,
  'cli-api-target-query': form,
  'cli-api-target-slash': form,
  'cli-api-repository-slash': form,
};

const replaceOnce = (text, from, to) => {
  if (text.split(from).length !== 2) throw Error(`GitHub 0.11.28 text changed: ${from}`);
  return text.replace(from, to);
};

export async function repositoryNamesPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  pack.engines.shield = shieldRange;
  pack.capabilities.push('ignore-case-selectors-v1');
  const {repository} = pack.settings;
  repository.description = replaceOnce(repository.description, 'Optional exact OWNER/REPO values for CLI and MCP, such as a fork and its upstream.',
    'Optional OWNER/REPO values for CLI and MCP, such as a fork and its upstream, in any letter case.');
  pack.preconditions = ignoreRepositoryCase(pack.preconditions);
  pack.rules = ignoreRepositoryCase(pack.rules);
  for (const [id, message] of Object.entries(messages)) {
    const gate = pack.preconditions.find(entry => entry.id === id);
    if (!gate) throw Error(`GitHub 0.11.28 has no ${id}`);
    gate.on_unmet.message = message;
  }
  addUnlistedReadAccess(pack);
  addWorkflowRuns(pack);
  return pack;
}

export const commandIndex = async () =>
  workflowRunsInventory(JSON.parse(await readFile(new URL('commands.json', previous))));

/** The retained fixtures, with the letter-case refusals and workflow runs now allowed, then the new cases. */
export async function caseFiles() {
  const decision = row => runsNowAllowed.includes(row.name) ? 'allow' : changedDecision(row) ?? row.expected;
  const retained = (await caseDocuments(previous)).map(document => ({...document,
    cases: document.cases.map(row => ({...row, expected: decision(row)}))}));
  return [...retained, repositoryNameCases, unlistedReadCases, workflowRunCases].map((document, index) => [caseFileName(index), document]);
}

export const guide = () => `# canonic/github ${version}

Requires Shield \`${shieldRange}\`, the first release whose text selectors can
ignore letter case.

## Repository names in any letter case

GitHub treats \`acme/web\` and \`Acme/Web\` as one repository. The \`repository\`
setting now does too, wherever a request names a repository: \`-R\` and
\`--repo\`, GitHub URLs, \`gh repo\` and \`gh label clone\` operands, issue
transfers, REST paths, GraphQL \`repository(owner, name)\` roots and MCP
arguments.

| Request, with \`acme/web\` in the setting | 0.11.28 | ${version} |
| --- | --- | --- |
| \`gh pr list -R Acme/Web\` | Deny | Allow |
| \`gh api repos/Acme/Web/issues\` | Deny | Allow |
| \`gh pr list -R acme/website\` | Deny | Deny |
| \`gh api Repos/acme/web/issues\` | Deny | Deny |

Only ASCII letters are compared without case. In a GitHub URL, that includes
\`https://github.com/\`. The rest of a REST path stays exact, and a repository
outside the setting is still refused.

## Refusals of another repository

Some refusals advised copying the listed spelling, even when the request named a
different repository, and others only pointed at listed repositories. They now
also say that the user can approve the one request or add the repository to the
setting.

## Reads of other repositories

With the \`repository\` setting, \`gh api\` can't read a repository outside it.
Two optional settings open those reads. Both are off by default.

| Setting | Allows without asking |
| --- | --- |
| \`read_repositories\` | Reads of up to four listed owners (\`OWNER\`) or repositories (\`OWNER/REPO\`) |
| \`read_all_repositories\` | Reads of every repository, account-wide reads such as \`search/issues\`, and every GraphQL query |

\`gh\` reads with the signed-in account, and Shield can't tell whether a
repository is public. A listed owner includes its private repositories that the
account can open, and \`read_all_repositories\` includes every private repository
the account can open.

| Request, with \`acme/web\` in \`repository\` | \`read_repositories: [example-org, example/tools]\` | \`read_all_repositories: true\` |
| --- | --- | --- |
| \`gh api repos/example-org/api/contents/README.md\` | Allow | Allow |
| \`gh api 'repos/example/tools/issues?state=all'\` | Allow | Allow |
| \`gh api repos/example/other\` | Deny | Allow |
| \`gh api search/issues?q=crash\` | Ask | Allow |
| \`gh api repos/example-org/api/issues -f title=x\` | Deny | Deny |
| \`gh issue list -R example-org/api\` | Deny | Deny |

- A REST read is a GET on github.com with one endpoint. Put parameters in the
  endpoint, not in \`-f\` or \`-F\`. Fields, bodies and custom headers other than
  \`Accept\` are refused.
- A GraphQL query of another repository needs its owner listed. An \`OWNER/REPO\`
  entry covers REST endpoints only.
- \`unlisted_reads\` still asks about \`repos/OWNER/REPO\` endpoints that aren't
  listed. With \`read_repositories\` too, that includes \`--paginate\` and the
  other options of a plain GET.
- Writes, other \`gh\` commands and MCP tools stay limited to \`repository\`.

## Starting workflows

\`gh workflow run\` follows the new \`workflow_runs\` setting. It is \`allow\` by
default, so starting a workflow no longer asks. A started workflow can publish
or deploy, whatever its name: choose \`ask\` to review each start, as 0.11.28
did.

| Request | \`allow\` (default) | \`ask\` |
| --- | --- | --- |
| \`gh workflow run ci.yml -R acme/web --ref main\` | Allow | Ask |
| \`gh workflow run deploy.yml -R acme/web\` | Allow | Ask |
| \`gh workflow run ci.yml -R acme/web -F notes=@notes.txt\` | Ask | Ask |
| \`gh workflow enable ci.yml -R acme/web\` | Ask | Ask |
| \`gh workflow disable ci.yml -R acme/web\` | Ask | Ask |

An input written as \`name=@path\` sends a local file's content to the workflow,
so it asks with either value. Starting a workflow through \`gh api\` is still an
API write, which asks. With the \`repository\` setting, runs in other
repositories are still refused.

Everything else carries forward from [0.11.28](../0.11.28/README.md).

Regenerate with \`npm run build:pack -- github\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/github/github-repository-names.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await repositoryNamesPack(), cases: await caseFiles(), guide: guide(),
    commands: JSON.stringify(await commandIndex()) + '\n'});
}

if (isMain(import.meta.url)) await build();
