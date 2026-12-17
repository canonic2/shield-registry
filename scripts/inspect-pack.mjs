// Read-only queries over a built pack, whose pack.yml is minified JSON.
//
//   node scripts/inspect-pack.mjs canonic/NAME@VERSION [options]
//
// With no option it prints a summary. Options combine; rules print as one JSON
// object per line.
//   --rule ID        the rule with this id (repeatable)
//   --match TEXT     rules whose JSON contains TEXT (repeatable; all must match)
//   --domain NAME    only rules in this domain (argv, mcp, file, ...)
//   --ids            print rule ids instead of whole rules
//   --mcp-tools      the MCP tools the rules name, per server
//   --permissions    each MCP integration's tool permissions
//
// It reads only packs/<owner>/<name>/<version>/pack.yml in this checkout and
// writes nothing.
import {readFile} from 'node:fs/promises';
import {parseArgs} from 'node:util';

const usage = 'Usage: node scripts/inspect-pack.mjs OWNER/NAME@VERSION [--rule ID] [--match TEXT] '
  + '[--domain NAME] [--ids] [--mcp-tools] [--permissions]';
const {values, positionals} = parseArgs({allowPositionals: true, options: {
  rule: {type: 'string', multiple: true, default: []},
  match: {type: 'string', multiple: true, default: []},
  domain: {type: 'string'},
  ids: {type: 'boolean', default: false},
  'mcp-tools': {type: 'boolean', default: false},
  permissions: {type: 'boolean', default: false},
  help: {type: 'boolean', short: 'h', default: false},
}});

const reference = /^([a-z0-9][a-z0-9-]*)\/([a-z0-9][a-z0-9-]*)@(\d+\.\d+\.\d+)$/;
if (values.help) {
  console.log(usage);
  process.exit(0);
}
const parsed = positionals.length === 1 && positionals[0].match(reference);
if (!parsed) {
  console.error(usage);
  process.exit(2);
}
const [, owner, name, version] = parsed;
const file = new URL(`../packs/${owner}/${name}/${version}/pack.yml`, import.meta.url);
const pack = JSON.parse(await readFile(file, 'utf8'));
const print = value => console.log(JSON.stringify(value));

// Tool names a rule's `tool` selector names, positively or by exclusion.
const toolNames = selector => typeof selector === 'string' ? [selector]
  : selector?.one_of ?? selector?.not?.one_of ?? [];

const filtering = values.rule.length || values.match.length || values.domain || values.ids;
if (filtering) {
  const rules = pack.rules.filter(rule =>
    (!values.rule.length || values.rule.includes(rule.id))
    && (!values.domain || rule.conditions?.domain === values.domain)
    && values.match.every(text => JSON.stringify(rule).includes(text)));
  for (const rule of rules) values.ids ? console.log(rule.id) : print(rule);
  if (values.rule.length) {
    const missing = values.rule.filter(id => !rules.some(rule => rule.id === id));
    if (missing.length) {
      console.error(`No rule: ${missing.join(', ')}`);
      process.exitCode = 1;
    }
  }
}
if (values['mcp-tools']) {
  const servers = {};
  for (const rule of pack.rules.filter(rule => rule.conditions?.domain === 'mcp')) {
    const tools = servers[rule.conditions.server] ??= new Set();
    for (const tool of toolNames(rule.conditions.tool)) tools.add(tool);
  }
  print(Object.fromEntries(Object.entries(servers).map(([server, tools]) => [server, [...tools].sort()])));
}
if (values.permissions)
  print(Object.fromEntries(Object.entries(pack.mcp_integrations ?? {})
    .map(([integration, entry]) => [integration, entry.permissions ?? entry.agents ?? null])));
if (!filtering && !values['mcp-tools'] && !values.permissions) {
  const domains = {};
  for (const rule of pack.rules) domains[rule.conditions?.domain] = (domains[rule.conditions?.domain] ?? 0) + 1;
  print({
    id: pack.id, version: pack.version, engines: pack.engines, capabilities: pack.capabilities,
    rules: pack.rules.length, domains, settings: Object.keys(pack.settings ?? pack.variables ?? {}),
    mcp_integrations: Object.fromEntries(Object.entries(pack.mcp_integrations ?? {}).map(([integration, entry]) =>
      [integration, {permissions: Object.keys(entry.permissions ?? {}).length}])),
    codex_executable_prefixes: pack.codex_executable_prefixes ?? [],
  });
}
