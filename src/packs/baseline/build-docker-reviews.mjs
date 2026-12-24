// Baseline 0.21.28: leave Docker removals to the Docker pack.
//
// Baseline's reviews of `docker rm`, `rmi`, `volume rm` and `system prune` were
// regular rules, and an Ask outranks another pack's Allow. With the Docker pack
// installed they asked about containers it allows and ignored its
// `volume_removal` setting. As fallback rules they apply only when no other
// pack decides, like Baseline's other Docker reviews.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry} from '../shared/action-settings.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';

export const version = '0.21.28';
export const previous = packDirectory('baseline', '0.21.27');
export const directory = packDirectory('baseline', version);
export const ruleIds = ['deny-docker-system-prune', 'deny-docker-volume-rm', 'deny-docker-rm', 'deny-docker-rmi'];

export async function dockerReviewsPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  for (const id of ruleIds) {
    const rule = findEntry(pack.rules, id);
    if (rule.decision !== 'ask' || rule.fallback) throw Error(`${id} is not a regular review`);
    rule.fallback = true;
  }
  return pack;
}

const ask = command => ({name: `docker-review-${command.replaceAll(/[^a-z]+/g, '-')}`, argv: command.split(' '), expected: 'ask'});
/** Without the Docker pack every removal still asks. */
export const dockerReviewCases = {schema_version: 2, cases: ['docker rm -f acme', 'docker rmi acme/web', 'docker volume rm acme-data',
  'docker system prune -af'].map(ask)};
/** The same removals with Docker 0.4.0 installed. */
export const combinedCases = {schema_version: 2, cases: [
  ['rm', 'docker rm -f acme', 'allow'], ['rmi', 'docker rmi acme/web', 'allow'],
  ['volume-rm', 'docker volume rm acme-data', 'allow'], ['system-prune', 'docker system prune -af', 'ask'],
].map(([name, command, expected]) => ({name: `docker-combined-${name}`, argv: command.split(' '), expected}))};

export const caseFiles = async () => [...await caseDocuments(previous), dockerReviewCases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# Baseline permissions ${version}

Baseline's reviews of \`docker rm\`, \`docker rmi\`, \`docker volume rm\` and
\`docker system prune\` now apply only when no other pack decides the command.

| Request | 0.21.27 | ${version} |
| --- | --- | --- |
| Without the Docker pack | Ask | Ask |
| \`docker rm\` and \`docker rmi\` with the Docker pack | Ask | Allow, as that pack decides |
| \`docker volume rm\` with the Docker pack | Ask | The pack's \`volume_removal\` setting decides |
| \`docker system prune\` with the Docker pack | Ask | Ask |

Everything else follows [0.21.27](../0.21.27/README.md).

Regenerate with \`npm run build:pack -- baseline\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-docker-reviews.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await dockerReviewsPack(), cases: await caseFiles(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
