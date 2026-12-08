// Independent expected decisions for Baseline 0.21.7's web searches. A search
// changes nothing; Strict asks because its query can carry project text.
const search = query => ({kind: 'web', action: 'search', query, url: null, method: null, conditions: {}, original_input: {}});
const fetch = (url, client) => ({kind: 'web', action: 'fetch', url, method: 'GET', query: null, conditions: {client, redirects: 'none'}, original_input: {}});
const searched = {loose: 'allow', recommended: 'allow', strict: 'ask'};

const searches = [
  ['search-empty', ''],
  ['search-plain', 'rust nextest stress count'],
  ['search-project-text', 'acme-widget panicked at src/main.rs:42 index out of bounds'],
  ['search-multiline', 'error[E0308]: mismatched types\nexpected `u32`, found `i64`'],
  ['search-site-operator', 'site:docs.example.com configuration reference'],
];

export function webSearchCases() {
  return ['loose', 'recommended', 'strict'].flatMap(profile => [
    ...searches.map(([name, query]) => ({name: `${name}-${profile}`, profile, input: search(query), expected: searched[profile]})),
    // Fetches keep their own rules: an agent's fetch asks even on loopback, and
    // only a shell curl or wget read of a local server is allowed outside Strict.
    {name: `fetch-remote-${profile}`, profile, input: fetch('https://docs.example.com/guide', 'agent'), expected: 'ask'},
    {name: `fetch-agent-loopback-${profile}`, profile, input: fetch('http://localhost:3000/', 'agent'), expected: 'ask'},
    {name: `fetch-shell-loopback-${profile}`, profile, input: fetch('http://localhost:3000/', 'shell'), expected: searched[profile]},
  ]);
}
