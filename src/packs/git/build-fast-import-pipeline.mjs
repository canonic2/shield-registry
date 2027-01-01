// Git 0.15.3, issue #153: allow verified local `git fast-export | git fast-import`
// pipelines targeting an approved writable repository (outside the project's
// `.git`), controlled by the `fast_import_pipelines` setting (`allow` by default,
// `ask` to review). Standalone `git fast-import`, arbitrary streams, `--force`,
// `--allow-unsafe-features`, mark files, `-c` overrides and unapproved
// destinations keep asking with either value. Requires Shield >=0.98.0
// (`git-fast-import-pipeline-v1`, canonic#1372).
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {actionSetting, allows, settingCases} from '../shared/action-settings.mjs';
import {shell} from '../shared/allow-by-default.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';

export const previous = packDirectory('git', '0.15.2');
export const version = '0.15.3';
export const directory = packDirectory('git', version);

export const addedRuleId = 'fast-import-local-pipeline';
export const settings = {
  fast_import_pipelines: actionSetting(
    'Let the agent run local git fast-export | git fast-import pipelines into approved writable repositories without asking?',
    'Whether a verified local git fast-export | git fast-import pipeline targeting an approved writable repository asks first. Standalone git fast-import, arbitrary input streams, --force, --allow-unsafe-features, mark files and destinations outside approved write folders or in the project .git directory ask with either value.',
  ),
};

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  pack.engines = {shield: '>=0.98.0, <1.0.0'};
  if (!pack.capabilities.includes('git-fast-import-pipeline-v1')) {
    pack.capabilities.push('git-fast-import-pipeline-v1');
  }
  pack.settings = {...pack.settings, ...settings};

  pack.rules.push({
    id: addedRuleId,
    when: allows('fast_import_pipelines'),
    decision: 'allow',
    invocation: 'git',
    reason: 'Run a verified local git fast-export | git fast-import pipeline into an approved writable repository.',
    conditions: {
      domain: 'argv',
      executable: 'git',
      arguments: {
        kind: 'options',
        prefix: ['fast-import'],
        flags: ['--done', '--quiet', '--stats'],
        values: ['--date-format', '--max-pack-size', '--big-file-threshold', '--depth', '--active-branches'],
        operands: false,
      },
    },
    requirements: {
      git_fast_import_pipeline: {
        producer: 'local_git_fast_export',
        destination: {
          within: {root: 'write'},
          exclude: [
            {root: 'project', path: '.git'},
            {root: 'project', path: '.shield'},
            {root: 'project', path: '.ssh'},
            {root: 'project', path: '.aws'},
          ],
        },
      },
    },
    on_unmet: {
      decision: 'ask',
      message: 'Review git fast-import unless fed directly by a local git fast-export pipeline targeting an approved writable repository outside the project .git folder.',
    },
  });
  return pack;
}

// Positive pipelines target the minimal bare-repository fixture under
// `fixtures/git/bare-repo` (which satisfies Shield's repository layout check
// without embedding a nested `.git` directory). Additional tests with real
// `git init --bare` repositories live in `tests/packs/git/git-fast-import-pipeline.test.mjs`.
export const cases = settingCases('fast-import', ['fast_import_pipelines'], {
  follows: [
    ['issue-153-pipeline', shell('git fast-export --signed-commits=verbatim --use-done-feature --branches --tags | git -C fixtures/git/bare-repo fast-import --done --quiet'), 'fast_import_pipelines'],
    ['stats-pipeline', shell('git fast-export --all | git -C fixtures/git/bare-repo fast-import --done --quiet --stats'), 'fast_import_pipelines'],
  ],
  always: [
    ['standalone-argv', {argv: ['git', 'fast-import', '--done', '--quiet']}, 'ask'],
    ['standalone-shell', shell('git fast-import --done --quiet'), 'ask'],
    ['standalone-chdir', shell('git -C fixtures/git/bare-repo fast-import --done --quiet'), 'ask'],
    ['cat-pipe', shell('cat README.md | git -C fixtures/git/bare-repo fast-import --done --quiet'), 'ask'],
    ['project-git-dest', shell('git fast-export --all | git fast-import --done --quiet'), 'ask'],
    ['force-flag', shell('git fast-export --all | git -C fixtures/git/bare-repo fast-import --force --done'), 'ask'],
    ['unsafe-features', shell('git fast-export --all | git -C fixtures/git/bare-repo fast-import --allow-unsafe-features --done'), 'ask'],
    ['export-marks-producer', shell('git fast-export --export-marks=marks --all | git -C fixtures/git/bare-repo fast-import --done'), 'ask'],
    ['import-marks-consumer', shell('git fast-export --all | git -C fixtures/git/bare-repo fast-import --import-marks=marks --done'), 'ask'],
    ['outside-dest', shell('git fast-export --all | git -C /outside/converted.git fast-import --done --quiet'), 'ask'],
  ],
});

export const caseFiles = async () => [...await caseDocuments(previous), cases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# Git permissions ${version}

Requires Shield \`>=0.98.0, <1.0.0\`.

## Verified local \`git fast-export | git fast-import\` pipelines

A direct local pipeline from an allowed \`git fast-export\` into a bounded
\`git fast-import\` targeting an existing approved writable repository outside
the project's own \`.git\` folder now follows the \`fast_import_pipelines\`
setting (\`allow\` by default; choose \`ask\` to review):

\`\`\`sh
git fast-export --signed-commits=verbatim --use-done-feature --branches --tags \\
  | git -C target/converted.git fast-import --done --quiet
\`\`\`

Shield verifies the producer, the consumer options and the destination
repository together through \`git-fast-import-pipeline-v1\`.

Standalone \`git fast-import\`, arbitrary input streams, \`--force\`,
\`--allow-unsafe-features\`, \`--bare\`, mark files (\`--export-marks\`,
\`--import-marks*\`), \`-c\` / \`GIT_*\` overrides, importing into the project's own
\`.git\` folder, and destinations outside approved write folders continue to ask
with either value.

Everything else follows [0.15.2](../0.15.2/README.md).

Regenerate with \`npm run build:pack -- git\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/git/git-fast-import-pipeline.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {
    pack: await buildPack(),
    cases: await caseFiles(),
    guide: guide(),
  });
}

if (isMain(import.meta.url)) await build();
