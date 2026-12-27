// Stop `gate discard --help` asking as a change to Shield policy, for issue #118.
//
// Shield 0.93.0 models `gate discard` without knowing `--help`. In a Gate
// project, help without a path then counts as discarding the whole checkout,
// which reaches Shield's policy files.
import {findEntry} from '../shared/action-settings.mjs';
import {regex} from '../shared/allow-by-default.mjs';

// Shield decides which of these are the real Gate. A pattern, because a listed
// name would also have to be a Codex prefix, which belongs to the Gate pack.
const gate = regex('(?s)(?:.*/)?gate');
const [every, own] = ['shield-policy-argv-write-', 'shield-policy-gate-write-'];
// Words after `--` are paths, and `-rhub` names a repository, so neither is
// help. No other option is declared, so nothing else can keep this from matching.
const withoutHelp = {kind: 'options', prefix: [], flags: ['--help', '-h'], values: [], operands: true,
  unknown_options: 'skip', short_clusters: false, forbid: ['--help', '-h']};

const files = ['shield', 'grouped'].flatMap(folder => ['config-yml', 'config-local-yml', 'policy-yml', 'policy-local-yml',
  'rules-yml', 'rules-local-yml', 'shield-lock', 'shield-local-lock'].map(name => `${folder}-${name}`));
export const changedPolicyRules = files.map(file => every + file);
export const addedPolicyRules = files.map(file => own + file);

/** Leave Gate out of the rules for every program, and give it its own. */
export function exemptGateHelp(rules) {
  for (const file of files) {
    const rule = findEntry(rules, every + file);
    if (rule.conditions.executable.regex !== '.+') throw Error(`${rule.id} doesn't cover every program`);
    rules.push(structuredClone({...rule, id: own + file, conditions: {...rule.conditions, executable: gate, arguments: withoutHelp}}));
    rule.conditions.executable = {not: gate};
  }
}

/** Independent expected decisions, for a project with a gate.yml. */
export const gateHelpCases = {schema_version: 2, cases: [
  ['gate discard --help', 'allow'],
  ['gate discard -h', 'allow'],
  ['gate --json discard --help', 'allow'],
  ['gate discard -r main --help', 'allow'],
  ['gate discard --all --help', 'allow'],
  ['gate discard .shield/config.yml --help', 'allow'],
  ['/usr/local/bin/gate discard --help', 'allow'],
  ['gate discard -r main src', 'allow'],
  ['gate discard --all --dry-run', 'allow'],
  // These can discard a policy file.
  ['gate discard', 'ask'],
  ['gate discard -r main --all', 'ask'],
  ['gate discard -r main .shield/config.yml', 'ask'],
  ['gate discard -r main -- .config/shield/rules.yml', 'ask'],
  ['gate discard -rhub .shield', 'ask'],
  ['gate discard -r main .shield -- --help', 'ask'],
  ['gate discard -r main -- -h .shield', 'ask'],
  ['/usr/local/bin/gate discard -r main --all', 'ask'],
  // Elsewhere `--help` can be a file name, and `-h` another option.
  ['tee --help .shield/config.yml', 'ask'],
].map(([command, expected]) => ({name: command, argv: command.split(' '), expected}))};
