# canonic/opensearch-elasticsearch 0.3.0

Requires Shield `>=0.87.0, <1.0.0`. Two settings decide about reading and
changing a cluster, through `opensearch-cli`, `elastic` and, with
`local_http: true`, HTTP requests to port 9200 on this machine.

## Settings

| Setting | Default | Covers |
| --- | --- | --- |
| `data_reads` | `allow` | `opensearch-cli curl get`, searches sent with `curl post`, `elastic es search`, `get`, `count` and `cat`, and reading mappings, settings and cluster state |
| `resource_changes` | `ask` | Indexing, updating and bulk requests, deleting one document, creating indices, and changing mappings, aliases and index settings |
| `local_http` | `false` | Applies the two settings above to `localhost:9200` and `127.0.0.1:9200`, with `curl` for example |

The command shows a profile or context, not whether its cluster is production,
so the settings cover both. A bulk request can delete documents, and Shield does
not read its body.

Without `local_http`, other packs decide about local HTTP requests. Baseline
allows reading.

## Asks with any setting

- deleting an index, and deleting documents by query;
- security APIs and indices, users, keys and snapshots;
- cluster and node settings, scripts and reindexing;
- `--config`, `--config-file`, `opensearch-cli profile` and `elastic config`;
- request bodies from files outside the approved folders;
- server programs and administration tools, except help and `plugin list`;
- `npx @elastic/cli`, other hosts over HTTP, and commands this pack does not
  name.

This pack refuses nothing.

Regenerate with `npm run build:pack -- opensearch-elasticsearch`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/opensearch-elasticsearch/search-action-settings.test.mjs`.
