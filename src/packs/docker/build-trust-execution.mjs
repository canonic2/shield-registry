import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {compatibilityCases, trustedCaseNames} from './trust-execution-cases.mjs';

export const previous = packDirectory('docker', '0.3.0');
export const directory = packDirectory('docker', '0.3.1');
export async function release() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = '0.3.1';
  pack.engines.shield = '>=0.88.0, <1.0.0';
  pack.capabilities = pack.capabilities.filter(name => name !== 'docker-context-exec-trust-v1');
  pack.capabilities.push('trust-execution-v1');
  for (const rule of pack.rules.filter(rule => rule.id.endsWith('-trusted-context'))) rule.trust_execution = true;
  const cases = (await caseDocuments(previous)).map((document, index) => [`cases${index ? `-${index + 1}` : ''}.json`,
    {...document, cases: document.cases.map(row => trustedCaseNames.includes(row.name) ? {...row, expected: 'allow'} : row)}]);
  cases.push([`cases-${cases.length + 1}.json`, compatibilityCases()]);
  return {pack, cases, guide: `# Docker permissions 0.3.1

Requires Shield \`>=0.88.0, <1.0.0\`. The bounded direct exec and container
exec rules use \`trust-execution-v1\` and \`trust_execution: true\`. Both
\`docker_contexts\` and \`docker_trusted_exec_contexts\` must select the
explicit context. Existing env-file path requirements remain in force.
Unknown launched programs and shell scripts are trusted; explicit child Ask
and Deny decisions still apply. Implicit, repeated and unselected contexts,
host overrides, privileged exec and outside env files retain their restrictions.

Migrate from 0.3.0 by updating the pack with Shield 0.88.0; keep the context
settings. The retired Docker-specific capability is replaced by general
execution trust. Other policy and retained CLI compatibility follow
[0.3.0](../0.3.0/README.md); no Docker command coverage is retired, and the
three subsequent published feature release retention window is unchanged.
Reads inside containers follow ordinary rules for the launched program;
Shield does not query Docker or verify container mounts.

Regenerate with \`npm run build:pack -- docker\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/shared/shield-088-compatibility.test.mjs\`.
`};
}
export async function build() { await writeRelease(directory, previous, await release()); }
if (isMain(import.meta.url)) await build();
