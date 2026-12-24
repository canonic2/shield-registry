// Terraform 0.3.0 and OpenTofu 0.3.0: allow planning and inspection, and let a
// setting, `ask` by default, decide about changes to infrastructure.
//
// Each Allow names its subcommand. The old reviews stay for the rest, because
// an unknown subcommand of these tools can change real infrastructure.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {allows, findEntry, retainedCases} from '../shared/action-settings.mjs';
import {contains, outsideValue, regex, rule, wordCheck, writable} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {remoteSettings} from '../shared/remote-settings.mjs';
import {actionSettingCases, retainedAllows} from './action-setting-cases.mjs';

const tools = {terraform: ['Terraform', 'terraform'], opentofu: ['OpenTofu', 'tofu']};

export async function createBuilder(name) {
  if (!Object.hasOwn(tools, name)) throw Error(`Choose ${Object.keys(tools).join(' or ')}`);
  const [title, tool] = tools[name];
  const previous = packDirectory(name, '0.2.0');
  const version = '0.3.0';
  const directory = packDirectory(name, version);
  const settings = {resource_changes: remoteSettings.resource_changes};
  const old = JSON.parse(await readFile(new URL('pack.yml', previous)));
  const program = findEntry(old.rules, 'plan').conditions.executable;
  const packFields = {code_variables: ['TF_CLI_ARGS', ...['apply', 'destroy', 'import', 'init', 'plan', 'refresh', 'test'].map(command => `TF_CLI_ARGS_${command}`), 'TF_CLI_CONFIG_FILE']
    .map(variable => ({name: variable, reason: `Adds options or configuration to ${title} that the command does not show.`}))};

  const built = [[], [regex('-chdir=.+')]].flatMap((lead, index) => {
    const each = match => ({kind: 'each', min: 0, max: 256, match});
    const allow = (id, prefix, rest, reason, extra) => {
      const entry = {...rule(`${id}-${index}`, program, {kind: 'sequence', prefix: [...lead, ...prefix], rest},
        {decision: 'allow', reason, ...wordCheck({short_clusters: false, words: writable})}), ...extra};
      entry.conditions.cwd = {within: {root: 'write'}};
      return entry;
    };
    const ask = (id, prefix, tokens, reason) => rule(`${id}-${index}`, program, {...contains(tokens), prefix: [...lead, ...prefix]}, {reason});
    const changes = {when: allows('resource_changes')};
    const notDestroy = each({not: regex('--?destroy(?:=.*)?')});
    return [
      allow('project-inspect', [{one_of: ['fmt', 'get', 'graph', 'init', 'metadata', 'modules', 'plan', 'providers', 'show', 'validate']}], {kind: 'any'}, 'Plan, check or inspect the project\'s infrastructure.'),
      allow('project-state', ['state', {one_of: ['list', 'show']}], {kind: 'any'}, 'Read recorded resources. Sensitive values stay hidden.'),
      allow('project-workspace', ['workspace', {one_of: ['list', 'show', 'select', 'new']}], {kind: 'any'}, 'List, choose or create a workspace.'),
      allow('project-output', ['output'], each({one_of: ['-no-color']}), 'List outputs. Sensitive values stay hidden.'),
      allow('resource-change', [{one_of: ['apply', 'import', 'refresh', 'taint', 'untaint', 'test']}], notDestroy, 'Change infrastructure or its recorded state.', changes),
      allow('resource-move', ['state', 'mv'], {kind: 'any'}, 'Rename a recorded resource.', changes),
      ask('outside-value', [], [outsideValue], 'Review a file outside the project. Use a project-relative path.'),
      ask('sensitive-value', [], [regex('--?show-sensitive(?:=.*)?')], 'Show sensitive values.'),
      ask('sensitive-json', ['show'], [regex('--?json(?:=.*)?')], 'JSON output includes sensitive values.'),
      ask('init-state', ['init'], [regex('--?(?:migrate-state|force-copy|from-module)(?:=.*)?')], 'Move state to another backend, or copy a remote module into the project.'),
    ];
  });
  // `-chdir` itself can name an outside folder.
  built.push(rule('outside-folder', program, contains([regex(String.raw`-chdir=(?:/|~|.*\.\.).*`)]), {reason: 'Work in a folder outside the project.'}));

  const addedRules = built.map(({id}) => id);
  // The old `fmt` rule checked every file under a folder, so the project root
  // always asked. Formatting rewrites configuration files only.
  const removedRules = ['fmt', 'fmt-recursive-review'];
  const cases = actionSettingCases(tool);
  const nowAllowed = retainedAllows(tool);

  async function buildPack() {
    const pack = structuredClone(old);
    pack.version = version;
    Object.assign(pack, structuredClone(packFields));
    pack.settings = structuredClone(settings);
    pack.capabilities = [...new Set([...pack.capabilities, 'settings-v1', 'code-variables-v1'])];
    pack.rules = [...pack.rules.filter(({id}) => !removedRules.includes(id)), ...structuredClone(built)];
    return pack;
  }
  async function commandIndex() {
    const index = JSON.parse(await readFile(new URL('commands.json', previous)));
    for (const command of index.commands) command.rule_ids = [...command.rule_ids.filter(id => !removedRules.includes(id)), ...addedRules];
    return `${JSON.stringify(index, null, 2)}\n`;
  }
  const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases].map((document, index) => [caseFileName(index), document]);
  const guide = () => `# ${title} permissions ${version}

Requires Shield \`>=0.87.0, <1.0.0\`.

## Allowed by default

Planning and inspection run in the approved write folders without asking:

\`\`\`sh
${tool} init
${tool} plan -out=build/saved.plan
${tool} -chdir=infra validate
${tool} state list
\`\`\`

These run provider and module code that the project declares, with your cloud
credentials.

## Settings

| Setting | Default | Covers |
| --- | --- | --- |
| \`resource_changes\` | \`ask\` | \`apply\`, \`import\`, \`refresh\`, \`taint\`, \`untaint\`, \`state mv\`, and \`test\`, which can create real resources |

Unlike most settings, this one asks by default, because it changes real
infrastructure. With \`allow\`, an \`apply\` can still replace or delete resources
when the configuration or a saved plan says so. Shield does not read plans.

## Asks with any setting

- \`destroy\`, which the Baseline pack refuses, and \`apply -destroy\`;
- \`state rm\`, \`state push\`, \`force-unlock\`, \`workspace delete\`, and moving
  state with \`init -migrate-state\`;
- commands that can print secrets: \`output\` for one value or as JSON,
  \`show -json\`, \`state pull\` and \`console\`;
- a file or \`-chdir\` folder outside the approved folders, or a protected file;
- signing in or out, inline \`TF_CLI_ARGS\` options, and commands this pack does
  not name.

Regenerate with \`npm run build:pack -- ${name}\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/iac/iac-action-settings.test.mjs\`.
`;
  return {previous, version, directory, settings, askByDefault: ['resource_changes'], addedCapabilities: [], changedRules: [], changedGates: [], addedGates: [], removedRules, addedRules,
    packFields, buildPack, commandIndex, nowAllowed, cases, caseFiles, guide,
    build: async () => writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide()})};
}

if (isMain(import.meta.url)) await (await createBuilder(process.argv[2])).build();
