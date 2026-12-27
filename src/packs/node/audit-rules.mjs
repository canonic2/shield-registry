// Allow dependency audits with Yarn and pnpm, for issue #124.
//
// `npm audit` had a rule, but `yarn npm audit`, Yarn 1's `yarn audit` and
// `pnpm audit` were reviewed as unlisted commands. An audit reads the lockfile
// and asks the configured registry about known vulnerabilities.
import {findEntry} from '../shared/action-settings.mjs';
import {bothForms} from '../shared/allow-by-default.mjs';

// No option of `yarn npm audit` writes a file or names a path, so later ones
// pass too. The other two take their manager's shared options, which can name
// folders and configuration, and pnpm's --fix, --interactive, --ignore and
// --ignore-unfixable write files. Those stay with the unlisted-command review.
const audits = {
  yarnNpm: {words: ['npm', 'audit'], options: {flags: ['--all', '-A', '--recursive', '-R', '--json', '--no-deprecations'],
    values: ['--environment', '--severity', '--exclude', '--ignore'], operands: true, unknown_options: 'skip'}},
  yarn: {words: ['audit'], options: {flags: ['--json', '--summary'], values: ['--level', '--groups'], operands: false}},
  pnpm: {words: ['audit'], options: {flags: ['--json', '--dev', '-D', '--prod', '--production', '-P', '--optional', '--no-optional', '--ignore-registry-errors'],
    values: ['--audit-level'], operands: {match: {one_of: ['signatures', 'deprecations', 'engines']}, min: 0, max: 1}}},
};
const forms = [
  ['yarn-npm-audit', 'yarn-npm-info', audits.yarnNpm],
  ['corepack-yarn-npm-audit', 'corepack-yarn-npm-info', audits.yarnNpm],
  ['yarn-folder-npm-audit', 'yarn-folder-manager-inspection', audits.yarnNpm],
  ['corepack-yarn-folder-npm-audit', 'corepack-yarn-yarn-cwd-manager-inspection', audits.yarnNpm],
  ['yarn-workspace-npm-audit', 'yarn-workspace-manager-inspection', audits.yarnNpm],
  ['yarn-audit', 'yarn-npm-info', audits.yarn],
  ['corepack-yarn-audit', 'corepack-yarn-npm-info', audits.yarn],
  ['yarn-folder-audit', 'yarn-folder-manager-inspection', audits.yarn],
  ['pnpm-audit', 'pnpm-recursive-manager-inspection', audits.pnpm],
  ['corepack-pnpm-audit', 'corepack-pnpm-pnpm-recursive-manager-inspection', audits.pnpm],
  ['pnpm-folder-audit', 'pnpm-folder-manager-inspection', audits.pnpm],
];
export const auditRuleIds = forms.map(([id]) => id);

/** The words before the subcommand: Corepack's manager, a folder or a workspace. */
function before(prefix) {
  const at = prefix.findIndex(word => word === 'npm' || word.one_of?.some(name => ['why', '--recursive'].includes(name)));
  if (at < 0) throw Error(`No subcommand in ${JSON.stringify(prefix)}`);
  return prefix.slice(0, at);
}

/** Each rule takes its programs and folder checks from the pack's lookup rule. */
export const auditRules = rules => forms.map(([id, source, {words, options}]) => {
  const {conditions, requirements, on_unmet} = structuredClone(findEntry(rules, source));
  const grammar = ({prefix, require_any, leading}) => ({kind: 'options', prefix: [...before(prefix), ...words], ...structuredClone(options),
    ...(leading ? {require_any, leading} : {})});
  conditions.arguments = grammar(conditions.arguments);
  if (requirements) requirements.argument_paths.grammar = grammar(requirements.argument_paths.grammar);
  return {id, decision: 'allow', reason: 'Check installed dependencies for known vulnerabilities.', conditions,
    ...(requirements ? {requirements, on_unmet} : {})};
});

const rows = [
  ['yarn-npm', 'yarn npm audit', 'allow'],
  ['yarn-npm-reported', 'yarn npm audit --all --recursive --environment production --severity moderate', 'allow'],
  ['yarn-npm-short', 'yarn npm audit -AR --json', 'allow'],
  ['yarn-npm-exceptions', 'yarn npm audit --no-deprecations --exclude acme --ignore 1234567', 'allow'],
  ['yarn-npm-attached', 'yarn npm audit --environment=production --severity=high', 'allow'],
  ['yarn-npm-corepack', 'corepack yarn npm audit --all', 'allow'],
  ['yarn-npm-corepack-version', 'corepack yarn@4.5.0 npm audit --all', 'allow'],
  ['yarn-npm-folder', 'yarn --cwd packages/acme npm audit --recursive', 'allow'],
  ['yarn-npm-folder-corepack', 'corepack yarn --cwd packages/acme npm audit', 'allow'],
  ['yarn-npm-workspace', 'yarn workspace acme npm audit', 'allow'],
  ['yarn', 'yarn audit --level moderate --groups dependencies --json', 'allow'],
  ['yarn-corepack', 'corepack yarn audit --summary', 'allow'],
  ['yarn-folder', 'yarn --cwd packages/acme audit', 'allow'],
  ['pnpm', 'pnpm audit', 'allow'],
  ['pnpm-options', 'pnpm audit --prod --audit-level high --json', 'allow'],
  ['pnpm-signatures', 'pnpm audit signatures', 'allow'],
  ['pnpm-corepack', 'corepack pnpm audit --audit-level=high', 'allow'],
  ['pnpm-folder', 'pnpm --dir packages/acme audit', 'allow'],
  // Folders outside the approved ones.
  ['yarn-npm-outside', 'yarn --cwd /outside npm audit', 'ask'],
  ['yarn-npm-climbing', 'yarn --cwd ../acme npm audit', 'ask'],
  ['yarn-outside', 'yarn --cwd /outside audit', 'ask'],
  ['yarn-outside-later', 'yarn audit --cwd /outside', 'ask'],
  ['yarn-configuration', 'yarn audit --use-yarnrc /outside/yarnrc', 'ask'],
  ['pnpm-outside', 'pnpm --dir /outside audit', 'ask'],
  ['pnpm-outside-later', 'pnpm audit --dir /outside', 'ask'],
  // Another registry would receive the list of dependencies.
  ['yarn-registry', 'yarn audit --registry https://registry.example.com', 'ask'],
  ['pnpm-registry', 'pnpm audit --registry=https://registry.example.com', 'ask'],
  // These change the lockfile or the project's configuration.
  ['pnpm-fix', 'pnpm audit --fix', 'ask'],
  ['pnpm-fix-update', 'pnpm audit --fix=update', 'ask'],
  ['pnpm-fix-abbreviated', 'pnpm audit --fi', 'ask'],
  ['pnpm-interactive', 'pnpm audit -i', 'ask'],
  ['pnpm-interactive-cluster', 'pnpm audit -Pi', 'ask'],
  ['pnpm-ignore', 'pnpm audit --ignore GHSA-aaaa-bbbb-cccc', 'ask'],
  ['pnpm-ignore-unfixable', 'corepack pnpm audit --ignore-unfixable', 'ask'],
  ['pnpm-folder-fix', 'pnpm --dir packages/acme audit --fix', 'ask'],
  ['npm-fix', 'npm audit fix', 'ask'],
  // The neighbouring registry commands.
  ['yarn-login', 'yarn npm login', 'ask'],
  ['yarn-tag', 'yarn npm tag add acme@1.0.0 beta', 'ask'],
];
/** Independent expected decisions, run from the registry's root. */
export const auditCases = {schema_version: 2, cases: bothForms(rows).map(([name, request, expected]) => ({name: `audit-${name}`, ...request, expected}))};
