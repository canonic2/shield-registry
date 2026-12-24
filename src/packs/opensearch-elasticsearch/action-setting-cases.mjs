// Independent expected decisions for OpenSearch and Elasticsearch 0.3.0.
import {settingCases} from '../shared/action-settings.mjs';
import {bothForms, shell} from '../shared/allow-by-default.mjs';

const names = ['resource_changes', 'data_reads'];
const web = (method, path, redirects = 'none') => ({input: {kind: 'web', action: 'fetch', url: `http://localhost:9200${path}`, method, query: null,
  conditions: {redirects}, original_input: {}}});
/** Cases with the local service selected. */
const local = document => document.cases.map(row => ({...row, settings: {local_http: true, ...row.settings}}));

export const actionSettingCases = settingCases('changes', names, {fallback: 'ask', follows: [
  ['os-index-shell', shell(`opensearch-cli curl put --path example/_doc/1 --data '{"a": 1}' --profile example`), 'resource_changes'],
  ...bothForms([
  ['os-create', 'opensearch-cli curl put --path=example', 'resource_changes'],
  ['os-bulk', 'opensearch-cli curl post --path _bulk --data @data/bulk.ndjson', 'resource_changes'],
  ['os-delete-document', 'opensearch-cli curl delete --path example/_doc/1', 'resource_changes'],
  ['os-start', 'opensearch-cli ad start example', 'resource_changes'],
  ['es-index', 'elastic es index --index=example --input-file=./document.json', 'resource_changes'],
  ['es-bulk', 'elastic stack es bulk --input-file ./bulk.json', 'resource_changes'],
  ['es-create', 'elastic elasticsearch indices create --index example', 'resource_changes'],
])], always: bothForms([
  ['os-plugins', 'opensearch-plugin list', 'allow'],
  // Destroying and administration.
  ['os-delete-index', 'opensearch-cli curl delete --path example', 'ask'],
  ['os-delete-query', 'opensearch-cli curl post --path example/_delete_by_query', 'ask'],
  ['os-settings', 'opensearch-cli curl put --path _cluster/settings --data {}', 'ask'],
  ['os-detector-delete', 'opensearch-cli ad delete example', 'ask'],
  ['es-delete-index', 'elastic es indices delete --index example', 'ask'],
  ['es-delete-query', 'elastic es delete-by-query --index example', 'ask'],
  ['es-settings', 'elastic es cluster put-settings', 'ask'],
  // Credentials and snapshots.
  ['os-security', 'opensearch-cli curl get --path _plugins/_security/api/internalusers', 'ask'],
  ['os-security-slash', 'opensearch-cli curl get --path=/_security/api_key?pretty', 'ask'],
  ['os-security-encoded', 'opensearch-cli curl get --path %5fsecurity/api_key', 'ask'],
  ['os-security-parent', 'opensearch-cli curl get --path example/../_security/user', 'ask'],
  ['os-security-index', 'opensearch-cli curl get --path .opendistro_security/_search', 'ask'],
  ['os-security-write', 'opensearch-cli curl put --path _plugins/_security/api/internalusers/example', 'ask'],
  ['os-snapshot', 'opensearch-cli curl post --path _snapshot/example/backup/_restore', 'ask'],
  ['es-security', 'elastic es security create-api-key', 'ask'],
  ['es-security-index', 'elastic es search --index=.security-7', 'ask'],
  ['es-snapshot', 'elastic es snapshot restore', 'ask'],
  // Files and connections.
  ['os-body-outside', 'opensearch-cli curl post --path _bulk --data @/outside/bulk.ndjson', 'ask'],
  ['os-body-attached', 'opensearch-cli curl get --path example/_search --data=@../query.json', 'ask'],
  ['os-body-protected', 'opensearch-cli curl post --path example/_doc -d@.env', 'ask'],
  ['os-config', 'opensearch-cli curl get --path _cat/indices --config /outside/config.yml', 'ask'],
  ['os-profile', 'opensearch-cli profile list', 'ask'],
  ['es-body-outside', 'elastic es search --input-file=/outside/query.json', 'ask'],
  ['es-body-outside-separate', 'elastic es bulk --input-file /outside/bulk.json', 'ask'],
  ['es-config', 'elastic es search --config-file other.yml', 'ask'],
  // Unknown forms and other tools.
  ['os-unknown', 'opensearch-cli curl get --path _cat/indices --future', 'ask'],
  ['es-unknown', 'elastic es future', 'ask'],
  ['server', 'elasticsearch -d', 'ask'],
  ['plugin-install', 'opensearch-plugin install example', 'ask'],
  ['keystore', 'elasticsearch-keystore show example', 'ask'],
])});

actionSettingCases.cases.push(
  ...settingCases('reads', names, {always: [], follows: bothForms([
    ['os-get', 'opensearch-cli curl get --path _cat/indices --pretty', 'data_reads'],
    ['os-search', 'opensearch-cli -p example curl post -P example/_search -d @queries/a.json', 'data_reads'],
    ['os-mapping', 'opensearch-cli curl get --path=/example/_mapping', 'data_reads'],
    ['os-stats', 'opensearch-cli knn stats', 'data_reads'],
    ['es-search', 'elastic es search --index example --size 5', 'data_reads'],
    ['es-cat', 'elastic --json stack es cat indices', 'data_reads'],
    ['es-mapping', 'elastic es indices get-mapping --index=example', 'data_reads'],
  ])}).cases,
  ...local(settingCases('local-reads', names, {always: [], follows: [
    ['get', web('GET', '/example/_doc/1'), 'data_reads'], ['settings', web('GET', '/_cluster/settings'), 'data_reads'],
    ['search', web('POST', '/example/_search'), 'data_reads'], ['count', web('POST', '/_count'), 'data_reads'],
    ['shell', shell('curl -s http://localhost:9200/example/_mapping'), 'data_reads'],
  ]})),
  ...local(settingCases('local-changes', names, {fallback: 'ask', follows: [
    ['index', web('PUT', '/example/_doc/1'), 'resource_changes'], ['bulk', web('POST', '/_bulk'), 'resource_changes'],
    ['create', web('PUT', '/example'), 'resource_changes'], ['delete-document', web('DELETE', '/example/_doc/1'), 'resource_changes'],
  ], always: [
    ['health', web('GET', '/_cluster/health'), 'allow'],
    ['delete-index', web('DELETE', '/example'), 'ask'], ['delete-all', web('DELETE', '/_all'), 'ask'],
    ['delete-query', web('POST', '/example/_delete_by_query'), 'ask'], ['cluster', web('PUT', '/_cluster/settings'), 'ask'],
    ['reindex', web('POST', '/_reindex'), 'ask'], ['security', web('GET', '/_security/api_key'), 'ask'],
    ['security-encoded', web('GET', '/%5fsecurity/api_key'), 'ask'], ['security-parent', web('GET', '/example/../_security/user'), 'ask'], ['security-index', web('GET', '/.security-7/_search'), 'ask'],
    ['snapshot', web('PUT', '/_snapshot/example'), 'ask'], ['method', web('OPTIONS', '/example'), 'ask'],
    ['redirect', web('GET', '/example/_search', 'follow'), 'ask'], ['redirect-change', web('PUT', '/example/_doc/1', 'follow'), 'ask'],
    ['shell-delete', shell('curl -X DELETE http://localhost:9200/example'), 'ask'],
    ['shell-file-outside', shell('curl -X POST http://localhost:9200/_bulk --data-binary @/outside/bulk.ndjson'), 'ask'],
  ]})));

/** Retained cases that are now allowed. The traversal resolves to a search. */
export const nowAllowed = ['cli-os-health', 'cli-os-leading-profile', 'cli-os-search-body', 'cli-es-search', 'cli-es-alias-search', 'cli-es-leading-context',
  'http-search', 'http-traversal', 'http-document', 'http-cluster-settings', 'http-search-post', 'shell-query'].map(name => `${name}-recommended`);
