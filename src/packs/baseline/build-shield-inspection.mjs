// Baseline 0.21.26: read-only Shield commands from the shell.
//
// Shield refuses an agent's `shield` commands that change policy, setup,
// requests or session modes, whatever the packs say. Since 0.87.0 it leaves the
// commands that only show, check or preview to ordinary policy, where
// `shield-unlisted` still denied them. `shield status`, `shield rule list` and
// `shield setup --dry-run` return what the matching MCP tools return, which
// Baseline allows, so they are allowed too, with their path options checked.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {shieldInspectionCliCases} from './shield-inspection-cases.mjs';

export const version = '0.21.26';
export const previous = packDirectory('baseline', '0.21.25');
export const directory = packDirectory('baseline', version);

/** Retained rows whose command is now an allowed inspection. */
export const replacedCases = ['shield-cli-shell-status-recommended', 'shield-cli-filtered-rule-list-recommended'];

const readOptions = ['--project', '--config', '--input'];
const writeOptions = ['--cache-dir', '--debug-log-dir'];
const globals = {flags: ['--json', '--no-debug-log'], values: ['--project', '--config', ...writeOptions],
  long_equals: true, interleaved: true};
const groups = ['docs', 'history', 'pack', 'policy', 'policy-draft', 'registry', 'request', 'rule', 'suggestion'];
const verbs = ['compare', 'info', 'list', 'read', 'search', 'show'];

export const inspections = {
  'shield-inspect-project': [{one_of: ['status', 'doctor']}],
  'shield-inspect-records': [{one_of: groups}, {one_of: verbs}],
  'shield-inspect-session': ['session', {one_of: ['grant', 'mode']}, {one_of: ['list', 'show']}],
};
export const previews = {
  'shield-preview-setup': ['setup'],
  'shield-preview-mcp-setup': ['mcp', 'setup'],
  'shield-preview-migration': ['policy', 'migrate'],
};
export const ruleIds = [...Object.keys(inspections), 'shield-evaluate-policy', ...Object.keys(previews)];

function inspectionRules(help) {
  const {executable} = help.conditions;
  const readable = help.requirements.argument_paths.options['--project'];
  const writable = structuredClone(readable);
  writable.path.within = {root: 'write'};
  const options = Object.fromEntries([...readOptions.map(name => [name, readable]), ...writeOptions.map(name => [name, writable])]);
  const grammar = {kind: 'options', prefix: [], flags: ['--json', '--no-debug-log'], values: Object.keys(options),
    long_equals: true, operands: true, unknown_options: 'skip'};
  const rule = (id, args, reason, paths = {grammar, options}) => structuredClone({id,
    conditions: {domain: 'argv', executable, arguments: args}, decision: 'allow', reason,
    requirements: {argument_paths: paths},
    on_unmet: {decision: 'ask', message: 'Keep the project, configuration and input paths in approved read folders, and cache and log folders in approved write folders.'}});
  const prefix = values => ({kind: 'prefix', values, leading: globals});
  const preview = {...grammar, flags: [...grammar.flags, '--dry-run'], require_any: ['--dry-run'], leading: globals};
  return [
    ...Object.entries(inspections).map(([id, values]) => rule(id, prefix(values), 'Show Shield status, policy or records without changing them.')),
    rule('shield-evaluate-policy', prefix(['policy', 'evaluate']), 'Preview a policy decision without running the request.',
      {grammar: {...grammar, prefix: ['policy', 'evaluate'], leading: globals}, options, operands: readable}),
    ...Object.entries(previews).map(([id, values]) => rule(id, {...preview, prefix: values}, 'Preview a Shield setup or migration without writing it.')),
  ];
}

export async function shieldInspectionPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const help = pack.rules.find(rule => rule.id === 'shield-help');
  if (!help) throw Error('Baseline has no shield-help rule');
  pack.rules.push(...inspectionRules(help));
  pack.capabilities = [...new Set([...pack.capabilities, 'prefix-leading-v1', 'interleaved-leading-v1'])].sort();
  return pack;
}

/** The retained fixtures without the replaced rows, then the inspection cases. */
export async function caseFiles() {
  const seen = new Set();
  const documents = (await caseDocuments(previous)).map(document => ({...document, cases: document.cases.filter(row => {
    if (!replacedCases.includes(row.name)) return true;
    seen.add(row.name);
    return false;
  })}));
  const missing = replacedCases.filter(name => !seen.has(name));
  if (missing.length) throw Error(`Baseline has no fixture rows ${missing.join(', ')}`);
  return [...documents, shieldInspectionCliCases].map((document, index) => [caseFileName(index), document]);
}

export const guide = () => `# Baseline permissions ${version}

Shield commands that only show, check or preview are allowed from the shell,
like the matching MCP tools. Reviewed against Shield 0.91.0.

| Request | 0.21.25 | ${version} |
| --- | --- | --- |
| \`shield status\` and \`shield doctor\` | Deny | Allow |
| \`list\`, \`show\`, \`info\`, \`search\`, \`read\` and \`compare\` commands, such as \`shield rule list\`, \`shield history show ID\` and \`shield session mode show\` | Deny | Allow |
| \`shield policy evaluate FILE\` with a file in an approved read folder | Deny | Allow |
| \`--dry-run\` with \`shield setup\`, \`shield mcp setup\` or \`shield policy migrate\` | Deny | Allow |
| Any of these with \`--project\`, \`--config\` or \`--input\` outside approved read folders, or \`--cache-dir\` or \`--debug-log-dir\` outside approved write folders | Deny | Ask |
| Commands that change policy, setup, requests or session modes | Deny | Deny |

Shield itself also refuses an agent's changing commands, so no pack or project
rule can allow them. Use Shield's MCP tools, which ask you to confirm the change.

Everything else follows [0.21.25](../0.21.25/README.md).

Regenerate with \`npm run build:pack -- baseline\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-shield-inspection.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await shieldInspectionPack(), cases: await caseFiles(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
