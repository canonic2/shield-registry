// OpenSearch and Elasticsearch 0.3.0: let the settings that remote packs share
// decide about reading and changing a cluster.
//
// The clients and the local HTTP rules sort a request the same way, by its
// method and API path. Web rules have one rank and Ask wins, so each review is
// limited to the requests that its Allow does not cover.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {allows, asks, findEntry, retainedCases} from '../shared/action-settings.mjs';
import {contains, outsideValue, readable, regex, rule, wordCheck} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {remoteSettings} from '../shared/remote-settings.mjs';
import {actionSettingCases as cases, nowAllowed} from './action-setting-cases.mjs';

export {cases, nowAllowed};
export const previous = packDirectory('opensearch-elasticsearch', '0.2.0');
export const version = '0.3.0';
export const directory = packDirectory('opensearch-elasticsearch', version);
export const settings = {resource_changes: remoteSettings.resource_changes, data_reads: remoteSettings.data_reads};
export const askByDefault = ['resource_changes'];
export const changedRules = ['local-http-security', 'local-http-mutations', 'local-http-other'];
export const changedGates = [];
export const addedGates = [];
export const removedRules = [];
export const addedCapabilities = ['access-paths-v1', 'argument-paths-v1', 'location-v1', 'unknown-options-v1'];
const old = JSON.parse(await readFile(new URL('pack.yml', previous)));

// API paths. The clients accept one without its first slash.
const end = String.raw`(?:/.*)?`;
// Credentials, snapshots, the security indices, and a path written to hide its target.
const secured = String.raw`(?:.*/)?(?:_security|_snapshot|_slm|_searchable_snapshots)${end}|.*(?:\.security|\.opendistro_security|\.opendistro-security|%|\.\.|//).*`;
const administration = String.raw`(?:_cluster|_nodes|_remote|_ccr|_license|_shutdown|_dangling|_scripts|_reindex|_plugins/_replication)${end}|(?:.*/)?_delete_by_query${end}`;
const search = String.raw`(?:.*/)?(?:_search|_count|_msearch|_mget|_field_caps|_validate/query|_analyze|_search/template|_msearch/template|_rank_eval|_termvectors|_mtermvectors)|[^/]+/_explain/[^/]+|_sql|_query|_eql/search|_plugins/_(?:sql|ppl)|_render/template${end}`;
const document = String.raw`[^_/][^/]*/_doc/[^/]+`;
const metadata = String.raw`(?:_cluster/health|_cat/(?:health|indices|nodes|shards|count|aliases|plugins))/?`;
const urlPath = (...parts) => regex(`^/(?:${parts.join('|')})$`);
const cliPath = (...parts) => regex(`(?s)/?(?:${parts.join('|')})(?:\\?.*)?`);
const not = selector => ({not: selector});

/** Restrict the web reviews, and add an Allow beside each one a setting decides. */
function webRules(rules) {
  const {when, conditions: {url}} = findEntry(old.rules, 'local-http-mutations');
  const {requirements} = findEntry(old.rules, 'local-http-metadata');
  const fetch = (path, ...methods) => ({domain: 'web', action: 'fetch', url: {...url, ...(path ? {path} : {})}, method: {one_of: methods}});
  const set = (id, change) => Object.assign(findEntry(rules, id), change);
  set('local-http-security', {conditions: {domain: 'web', action: 'fetch', url: {...url, path: urlPath(secured)}}});
  const reading = fetch(not(urlPath(metadata, secured)), 'GET', 'HEAD');
  const searching = fetch(urlPath(search), 'POST');
  const changing = fetch(not(urlPath(search, secured, administration)), 'POST', 'PUT', 'PATCH');
  const deleting = fetch(urlPath(document), 'DELETE');
  set('local-http-other', {when: [...when, ...asks('data_reads')], conditions: reading, reason: 'Read documents, queries and settings.'});
  set('local-http-mutations', {when: [...when, ...asks('resource_changes')], conditions: changing, reason: 'Change documents or indices.'});
  const review = (id, setting, conditions, reason) => ({id, when: [...when, ...(setting ? asks(setting) : [])], decision: 'ask', reason, conditions});
  const allow = (id, setting, conditions, reason) => ({id, when: [...when, ...allows(setting)], decision: 'allow', reason, conditions, requirements,
    on_unmet: {decision: 'ask', message: 'Establish that this request cannot follow redirects.'}});
  return [
    review('local-http-searches', 'data_reads', searching, 'Search documents.'),
    review('local-http-document-deletion', 'resource_changes', deleting, 'Delete one document.'),
    review('local-http-deletion', undefined, fetch(not(urlPath(document)), 'DELETE'), 'Delete an index or other cluster resource.'),
    review('local-http-administration', undefined, fetch(urlPath(administration), 'POST', 'PUT', 'PATCH'), 'Change the cluster, or delete documents by query.'),
    review('local-http-other-methods', undefined, fetch(undefined, 'OPTIONS', 'TRACE', 'CONNECT'), 'Review an unusual request.'),
    allow('local-http-reads-allowed', 'data_reads', reading, 'Read documents, queries and settings.'),
    allow('local-http-searches-allowed', 'data_reads', searching, 'Search documents.'),
    allow('local-http-changes-allowed', 'resource_changes', changing, 'Change documents or indices.'),
    allow('local-http-document-deletion-allowed', 'resource_changes', deleting, 'Delete one document.'),
  ];
}

/** opensearch-cli: each Allow lists its options. Another form keeps its review. */
function openSearchRules() {
  const {executable} = findEntry(old.rules, 'opensearch-cli-operations').conditions;
  const leading = {flags: [], values: ['--profile', '-p'], interleaved: true};
  const valued = (match, ...names) => names.map(name => ({name, match}));
  // A body is text, or a file in the project with no hidden folder in its path.
  const segment = '[A-Za-z0-9_][A-Za-z0-9_.-]*';
  const body = regex(`(?s)[^@].*|@(?:\\./)?(?:${segment}/)*${segment}`);
  const options = [...valued(body, '--data', '-d'), ...valued(regex('(?i)content-type: ?[a-z0-9/+.-]+'), '--headers', '-H'),
    ...valued(regex('[^@].*'), '--query-params', '-q', '--output-format', '-o', '--output-filter-path', '-f')];
  const allow = (id, setting, args, reason) => rule(`opensearch-cli-${id}`, executable, args, {decision: 'allow', reason, when: allows(setting)});
  const curl = (id, setting, methods, path, reason) => allow(id, setting, {kind: 'options', prefix: ['curl', {one_of: methods}], leading,
    flags: ['--pretty'], values: [...options, ...leading.values, ...valued(path, '--path', '-P')], operands: false, require_any: ['--path', '-P']}, reason);
  const command = (id, setting, words, reason) => allow(id, setting, {kind: 'options', prefix: words, leading, flags: [], values: leading.values,
    operands: {match: regex('[^-@].*'), min: 0, max: 16}}, reason);
  return [
    curl('reads', 'data_reads', ['get'], not(cliPath(secured)), 'Read documents, queries and settings.'),
    curl('searches', 'data_reads', ['post'], cliPath(search), 'Search documents.'),
    curl('changes', 'resource_changes', ['post', 'put'], not(cliPath(search, secured, administration)), 'Change documents or indices.'),
    curl('document-deletion', 'resource_changes', ['delete'], cliPath(document), 'Delete one document.'),
    command('plugin-reads', 'data_reads', [{one_of: ['ad', 'knn']}, {one_of: ['get', 'stats']}], 'Read detectors or statistics.'),
    command('plugin-changes', 'resource_changes', [{one_of: ['ad', 'knn']}, {one_of: ['start', 'stop', 'warmup']}], 'Start, stop or warm up a resource.'),
  ];
}

// `elastic es` commands: single words, then words after a group.
const elasticReads = [[{one_of: ['search', 'count', 'get', 'get-source', 'exists', 'exists-source', 'mget', 'msearch', 'explain', 'field-caps', 'info', 'ping', 'termvectors', 'mtermvectors', 'rank-eval', 'search-shards', 'validate-query']}],
  ['cat', regex('[a-z][a-z-]*')], ['cluster', {one_of: ['health', 'state', 'stats', 'get-settings', 'pending-tasks', 'allocation-explain']}],
  ['indices', {one_of: ['get', 'exists', 'exists-alias', 'get-alias', 'get-mapping', 'get-field-mapping', 'get-settings', 'get-index-template', 'get-data-stream', 'stats', 'segments', 'recovery', 'resolve-index', 'analyze', 'validate-query']}],
  ['nodes', {one_of: ['info', 'stats']}]];
const elasticChanges = [[{one_of: ['index', 'create', 'update', 'bulk', 'delete', 'update-by-query']}],
  ['indices', {one_of: ['create', 'refresh', 'flush', 'forcemerge', 'open', 'close', 'rollover', 'put-alias', 'update-aliases', 'put-mapping', 'put-settings', 'put-index-template', 'create-data-stream', 'clone', 'split', 'shrink']}]];

function elasticRules() {
  const {executable, arguments: {leading}} = findEntry(old.rules, 'elastic-es-1').conditions;
  const before = {...leading, values: leading.values.filter(name => name !== '--config-file')};
  return [['stack', 'es'], ['es'], ['elasticsearch']].flatMap((route, index) => [
    ...[['reads', elasticReads, 'data_reads', 'Read documents, queries and settings.'], ['changes', elasticChanges, 'resource_changes', 'Change documents or indices.']]
      .flatMap(([name, commands, setting, reason]) => commands.map((words, group) => ({
        ...rule(`elastic-es-${index}-${name}-${group}`, executable, {kind: 'options', prefix: [...route, ...words], leading: before, flags: [],
          values: ['--input-file', '--config-file'], operands: true, unknown_options: 'skip', forbid: ['--config-file']}, {decision: 'allow', reason, when: allows(setting)}),
        ...wordCheck({values: ['--input-file'], options: {'--input-file': readable}}),
      }))),
    rule(`elastic-es-${index}-files`, executable, contains([outsideValue, regex(String.raw`(?s).*\.(?:security|opendistro_security|opendistro-security).*`)], route),
      {reason: 'Review a file outside the project, or an index that holds credentials.'}),
  ]);
}

function build() {
  const rules = structuredClone(old.rules);
  const added = [...webRules(rules), ...openSearchRules(), ...elasticRules(),
    ...['elasticsearch-plugin', 'opensearch-plugin'].map(name => rule(`${name}-list`, findEntry(old.rules, `${name}-operations`).conditions.executable,
      {kind: 'exact', values: ['list']}, {decision: 'allow', reason: 'List installed plugins.'}))];
  return {rules: [...rules, ...added], addedRules: added.map(({id}) => id)};
}
const built = build();
export const {addedRules} = built;

export async function buildPack() {
  return structuredClone({...old, version, settings: {...old.settings, ...settings},
    capabilities: [...new Set([...old.capabilities, ...addedCapabilities])], rules: built.rules});
}
export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  const added = built.rules.filter(({id, conditions}) => addedRules.includes(id) && conditions.domain === 'argv');
  for (const command of index.commands) command.rule_ids.push(...added.filter(({conditions}) => conditions.executable.one_of[0] === command.name).map(({id}) => id));
  return `${JSON.stringify(index, null, 2)}\n`;
}
export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases].map((document, index) => [caseFileName(index), document]);
export const guide = () => `# canonic/opensearch-elasticsearch ${version}

Requires Shield \`${old.engines.shield}\`. Two settings decide about reading and
changing a cluster, through \`opensearch-cli\`, \`elastic\` and, with
\`local_http: true\`, HTTP requests to port 9200 on this machine.

## Settings

| Setting | Default | Covers |
| --- | --- | --- |
| \`data_reads\` | \`allow\` | \`opensearch-cli curl get\`, searches sent with \`curl post\`, \`elastic es search\`, \`get\`, \`count\` and \`cat\`, and reading mappings, settings and cluster state |
| \`resource_changes\` | \`ask\` | Indexing, updating and bulk requests, deleting one document, creating indices, and changing mappings, aliases and index settings |
| \`local_http\` | \`false\` | Applies the two settings above to \`localhost:9200\` and \`127.0.0.1:9200\`, with \`curl\` for example |

The command shows a profile or context, not whether its cluster is production,
so the settings cover both. A bulk request can delete documents, and Shield does
not read its body.

Without \`local_http\`, other packs decide about local HTTP requests. Baseline
allows reading.

## Asks with any setting

- deleting an index, and deleting documents by query;
- security APIs and indices, users, keys and snapshots;
- cluster and node settings, scripts and reindexing;
- \`--config\`, \`--config-file\`, \`opensearch-cli profile\` and \`elastic config\`;
- request bodies from files outside the approved folders;
- server programs and administration tools, except help and \`plugin list\`;
- \`npx @elastic/cli\`, other hosts over HTTP, and commands this pack does not
  name.

This pack refuses nothing.

Regenerate with \`npm run build:pack -- opensearch-elasticsearch\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/opensearch-elasticsearch/search-action-settings.test.mjs\`.
`;
export const buildRelease = async () => writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide()});

if (isMain(import.meta.url)) await buildRelease();
