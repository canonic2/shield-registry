// Node 0.8.1: allow `yarn npm audit`, `yarn audit` and `pnpm audit`. The rules
// are in audit-rules.mjs.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry, retainedCases} from '../shared/action-settings.mjs';
import {readable} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {auditCases, auditRuleIds, auditRules} from './audit-rules.mjs';
import {projectTestCases, testsNowAllowed} from './project-test-default-cases.mjs';

export const version = '0.8.1';
export const previous = packDirectory('node', '0.8.0');
export const directory = packDirectory('node', version);
export const addedRules = auditRuleIds;

export async function auditPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  // Keep the existing 'enabled' value so configured projects still load.
  pack.settings.project_node_tests = {
    type: 'choice', values: ['enabled', 'ask'], default: 'enabled',
    description: 'Run node --test in the project, including test discovery, imports and child processes. Explicit test files must exist inside the project. Startup overrides still ask.',
    setup: {question: 'Let the agent run Node project tests without asking?'},
  };
  // The bounded execution rule already checks this setting. The direct
  // command and the two older Codex prefixes must respect the same choice
  // or an explicit ask could still match an Allow.
  for (const id of ['node-test', 'node-host-project-tests', 'node-codex-test-prefix']) {
    const rule = findEntry(pack.rules, id);
    (rule.when ??= []).push({setting: 'project_node_tests', equals: 'enabled'});
  }
  // As for node FILE, a bare argv preview has no startup environment.
  // Only grant execution trust when Shield observes a clean environment.
  const trusted = findEntry(pack.rules, 'node-trusted-project-tests');
  trusted.conditions.environment = trusted.requirements.environment;
  delete trusted.requirements.environment;
  trusted.requirements.argument_paths.operands.path.exclude = readable.path.exclude;
  trusted.on_unmet.message = 'Use existing test files inside the project, away from protected settings.';
  const preview = findEntry(pack.rules, 'node-test');
  trusted.conditions.executable = preview.conditions.executable;
  preview.conditions.arguments = trusted.conditions.arguments;
  preview.requirements = structuredClone(trusted.requirements);
  delete preview.requirements.argument_paths.operands.kind;
  preview.on_unmet = {decision: 'ask', message: 'Use test paths inside the project, away from protected settings.'};
  preview.reason = 'Run tests with node --test in the project.';
  delete preview.guidance;
  pack.rules.push(...auditRules(pack.rules));
  return pack;
}

/** The command index, listing each new rule beside the rules for its command. */
export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  const {rules} = await auditPack();
  for (const command of index.commands)
    command.rule_ids.push(...rules.filter(({id, conditions}) => addedRules.includes(id) && conditions.executable.one_of.includes(command.name)).map(({id}) => id));
  return `${JSON.stringify(index, null, 2)}\n`;
}

export const caseFiles = async () => [...await retainedCases(previous, testsNowAllowed), auditCases, projectTestCases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# Node permissions ${version}

## Project tests

\`project_node_tests\` defaults to \`enabled\`. Shield allows \`node --test\` in
the project, including automatic discovery and existing project test files.
Tests can load other code and start child processes. Startup overrides such as
\`--import\` and \`NODE_OPTIONS\` still ask, as do test files outside the project.

Choose \`ask\` to review these runs, even with a Codex test prefix enabled.
The host access settings keep their existing defaults.

## Dependency audits

Dependency audits with Yarn and pnpm no longer ask, like \`npm audit\`:

\`\`\`sh
yarn npm audit --all --recursive --environment production --severity moderate
yarn audit --level moderate
pnpm audit --prod --audit-level high
\`\`\`

They read the lockfile and ask the configured registry about known
vulnerabilities. The same commands are allowed through Corepack and in an
approved folder, with \`yarn --cwd FOLDER\` or \`pnpm --dir FOLDER\`.

These still ask:

- \`pnpm audit\` with \`--fix\`, \`--interactive\`, \`--ignore\` or
  \`--ignore-unfixable\`, and \`npm audit fix\`, which change project files;
- another \`--registry\`, which would receive the list of dependencies;
- a folder outside the approved ones.

Everything else follows [0.8.0](../0.8.0/README.md).

Regenerate with \`npm run build:pack -- node\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/node/node-audits.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await auditPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
