// Extend the published baseline with read-only loopback fetches, without
// rewriting historical artifacts.
import {readFile, writeFile, copyFile, mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {shieldHelpTopicCases, shieldRecurringProposalCases} from './baseline-shield-cases.mjs';
import {loopbackFetchCases, loopbackIpv6Cases} from './loopback-fetch-cases.mjs';
import {applyEffectPolicy} from './baseline-effect-policy.mjs';
import {baselineEffectCases, updateBaselineEffectExpectations} from './baseline-effect-cases.mjs';

export const previous = new URL('../packs/canonic/baseline/0.16.0/', import.meta.url);
export const destination = new URL('../packs/canonic/baseline/0.17.0/', import.meta.url);
const read = async name => JSON.parse(await readFile(new URL(name, previous)));
export const engine = '>=0.49.0, <1.0.0';
export const ruleId = 'fetch-loopback';
export const capability = 'url-subdomains-v1';

export async function loopbackPack() {
  const pack = await read('pack.yml');
  pack.version = '0.17.0';
  pack.engines = {shield: engine};
  pack.capabilities = [...new Set([...pack.capabilities, capability])].sort();
  pack.rules.push({
    id: ruleId,
    conditions: {
      domain: 'web',
      action: 'fetch',
      // `localhost` with subdomains covers `*.localhost`, which resolves to
      // loopback (RFC 6761); the IP literal matches exactly. IPv6 `[::1]` URLs
      // are curl globbing syntax to Shield's recognizer and never reach here.
      url: {schemes: ['http', 'https'], hosts: ['localhost', '127.0.0.1'], subdomains: true},
      method: {one_of: ['GET', 'HEAD']},
      // A followed redirect could leave this machine without being observed.
      request_fields: {'/client': {exact: 'shell'}, '/redirects': {exact: 'none'}},
    },
    decision: {loose: 'allow', recommended: 'allow', strict: 'ask'},
    reason: 'Read local development servers on this machine with a recognized curl or wget fetch that does not follow redirects.',
  });
  return pack;
}

export async function loopbackCommands() {
  const commands = await read('commands.json');
  for (const entry of commands.commands) {
    if (['curl', 'wget'].includes(entry.name)) {
      entry.rule_ids = [...new Set([ruleId, ...entry.rule_ids])];
      entry.source_rule_ids = [...new Set([ruleId, ...entry.source_rule_ids])];
    }
  }
  return commands;
}

export async function loopbackReleaseCases() {
  const cases = await read('cases.json');
  cases.cases.push(...loopbackFetchCases());
  return cases;
}

export async function build() {
  await mkdir(destination, {recursive: true});
  for (const [name, document] of [
    ['pack.yml', await loopbackPack()], ['cases.json', await loopbackReleaseCases()], ['commands.json', await loopbackCommands()],
  ]) await writeFile(new URL(name, destination), JSON.stringify(document, null, 2) + '\n');
  await copyFile(new URL('LICENSE', previous), new URL('LICENSE', destination));
  await writeFile(new URL('README.md', destination), `# Baseline permissions 0.17.0

Supports Shield \`${engine}\`.

Read-only fetches from development servers on this machine are allowed in
Loose and Recommended, and ask in Strict. They cover \`localhost\` and every
\`*.localhost\` name, such as \`http://api.acme.localhost:8080/\`, plus
\`127.0.0.1\`, over HTTP or HTTPS on any port. The fetch must be
a GET or HEAD request from a recognized curl or wget command that does not
follow redirects, for example \`curl -fsS http://localhost:3000/health\` or
\`curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8080/ready\`.

Other forms keep their review. \`curl -L\`, and wget without
\`--max-redirect=0\`, can follow a redirect off this machine, so they ask. Other
loopback addresses such as \`127.0.0.2\` and IPv6 URLs such as
\`http://[::1]:8080/\`, whose brackets curl treats as globbing, lookalike names such as
\`localhost.example.com\`, uploads, other methods and credential options
(\`-u\`, \`-n\`) also ask. An output file named with \`-o\` or \`-O\` keeps the
existing write boundary: paths outside the approved locations and protected
files are refused. This rule applies to shell fetches only; an agent's own fetch
tool keeps its existing decision.

Other rules, profiles and cases match [0.16.0](../0.16.0/README.md).

Generate with \`node scripts/build-baseline-loopback.mjs\`. Validate with
\`npm test -- --shield /absolute/path/to/shield scripts/baseline-loopback.test.mjs\`.
Published previous releases retain their original bytes. This source candidate
does not activate policy in existing projects.

Licensed under MIT.
`);
}
export const ipv6Previous = new URL('../packs/canonic/baseline/0.21.2/', import.meta.url);
export const ipv6Destination = new URL('../packs/canonic/baseline/0.21.3/', import.meta.url);
export const ipv6Companions = ['LICENSE'];

export async function loopbackIpv6Release() {
  const readPrevious = async name => JSON.parse(await readFile(new URL(name, ipv6Previous)));
  const pack = await readPrevious('pack.yml');
  pack.version = '0.21.3';
  pack.engines = {shield: '>=0.65.1, <1.0.0'};
  pack.rules.find(rule => rule.id === ruleId).conditions.url.hosts.push('[::1]');
  const inheritedRuleIds = new Set(pack.rules.map(rule => rule.id));
  applyEffectPolicy(pack);
  // `shield help <command words>` prints the same help as `--help`.
  const help = pack.rules.find(rule => rule.id === 'shield-help');
  pack.rules.splice(pack.rules.indexOf(help) + 1, 0, {id: 'shield-help-topic', decision: 'allow',
    conditions: {domain: 'argv', executable: structuredClone(help.conditions.executable),
      arguments: {kind: 'options', prefix: ['help'], flags: [], values: [], operands: {match: {regex: '^[a-z][a-z-]*$'}}}},
    reason: 'Print Shield help for a command without opening policy.'});
  const firstCases = updateBaselineEffectExpectations(await readPrevious('cases.json'));
  const cases = await readPrevious('cases-2.json');
  cases.cases.push(...loopbackIpv6Cases(), ...shieldRecurringProposalCases(), ...shieldHelpTopicCases());
  updateBaselineEffectExpectations(cases);
  const commands = await readPrevious('commands.json');
  const commandEntries = new Map(commands.commands.map(entry => [entry.name, entry]));
  for (const rule of pack.rules.filter(rule => !inheritedRuleIds.has(rule.id))) {
    for (const name of rule.conditions.executable?.one_of ?? []) {
      if (name.includes('/')) continue;
      if (!commandEntries.has(name)) commandEntries.set(name, {name, rule_ids: [], source_rule_ids: []});
      const entry = commandEntries.get(name);
      entry.rule_ids.push(rule.id);
      entry.source_rule_ids.push(rule.id);
    }
  }
  const shield = commandEntries.get('shield');
  for (const list of [shield.rule_ids, shield.source_rule_ids]) list.splice(list.indexOf('shield-help') + 1, 0, 'shield-help-topic');
  commands.commands = [...commandEntries.values()];
  return {'pack.yml': pack, 'cases.json': firstCases, 'cases-2.json': cases,
    'cases-3.json': {schema_version: 1, cases: baselineEffectCases()}, 'commands.json': commands};
}

export const ipv6Guide = `# Baseline permissions 0.21.3

The loopback fetch rule covers HTTP and HTTPS GET and HEAD requests to
\`localhost\`, names ending in \`.localhost\`, \`127.0.0.1\`, and \`[::1]\` on any
port. Loose and Recommended allow recognized shell fetches without redirects.
Strict asks. Quote IPv6 URLs in shell commands, for example
\`curl -I 'http://[::1]:3000/health'\`.

Redirects, uploads, credentials, and explicit proxies retain their existing
review. The Shield client still checks written output and can require review
when native client configuration or proxy environment changes the request.
This candidate requires Shield 0.65.1 or later for its checked shell forms.

All profiles allow Shield 0.63.0's \`policy_propose\` with \`command_checks\`
on the matching Shield MCP connection. Shield checks the samples while
preparing the proposal. Applying it still requires human review.

Baseline checks ordinary reader inputs without requiring an inventory of output
flags. For example, \`wc -L README.md\` is allowed and an unsupported \`wc -r\`
with approved operands can reach the utility's own diagnostics. Indirect input
lists, rotating log names, extensions and unverified reader paths are refused.
Unclassified shell commands are refused with a rewrite or scoped policy route.
Regular rules in other selected packs take precedence over Baseline’s fallback.
Use the reviewed Shield MCP workflow for policy and setup operations.
Approval is used for identified operations such as package installation,
overwriting a sorted output file, changing the system clock and running external
script code.

All profiles allow Shield's built-in help: \`shield --help\`, \`-h\` after
command words, and \`shield help <command>\`, from any folder.

All profiles allow recursive listing with \`ls -R\` in approved readable paths.
Shield checks the listed trees: plain \`-R\` skips hidden names, while \`-a\` or
\`-A\` reaches every existing entry, so an excluded folder such as \`.ssh\`
inside the tree blocks the listing. \`-L\` link following stays unsupported.

All profiles allow \`shasum\` and \`xxd\` to read approved files or stdin. Shield
checks explicit file paths. Checksum manifests, Perl environment overrides and
explicit hex dump output paths require a separate rule.

Other rules and requirements match [Baseline 0.21.2](../0.21.2/README.md).

Generate with \`node scripts/build-baseline-loopback.mjs 0.21.3\`. Validate
with \`npm test -- --shield /absolute/path/to/shield scripts/baseline-loopback-ipv6.test.mjs scripts/baseline-shield.test.mjs\`.

Licensed under MIT.
`;

async function buildIpv6() {
  await mkdir(ipv6Destination, {recursive: true});
  for (const name of ipv6Companions) await copyFile(new URL(name, ipv6Previous), new URL(name, ipv6Destination));
  for (const [name, document] of Object.entries(await loopbackIpv6Release())) {
    await writeFile(new URL(name, ipv6Destination), JSON.stringify(document, null, 2) + '\n');
  }
  await writeFile(new URL('README.md', ipv6Destination), ipv6Guide);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const version = process.argv[2];
  if (version === '0.21.3') await buildIpv6();
  else if (version === undefined || version === '0.17.0') await build();
  else throw Error(`Unsupported Baseline loopback version ${version}`);
}
