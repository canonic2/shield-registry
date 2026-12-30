import {findEntry} from '../shared/action-settings.mjs';
import {regex} from '../shared/allow-by-default.mjs';

const direct = ['npm-install', 'yarn-install', 'corepack-npm-npm-install', 'corepack-yarn-yarn-install'];
const managers = {npm: 'npm', pnpm: 'pnpm|pn', yarn: 'yarn|yarnpkg'};
const executable = names => regex(`(?:/(?:bin|usr/bin|usr/local/bin|opt/homebrew/bin)/)?(?:${names})`);

// An unknown command can be a script or binary that receives --help as an
// argument. Only manager commands whose own parser handles help qualify.
const help = [
  ['command', 'npm|pnpm|pn|yarn|yarnpkg', ['install|add|remove|audit|list|why|config|cache|info|outdated|link|unlink|publish|pack|version|help']],
  ['npm', 'npm|pnpm|pn', ['i|ls|update|uninstall|view|prune|rebuild|root|bin']],
  ['ci', 'npm', ['ci|explain']],
  ['config', 'npm|pnpm|pn|yarn|yarnpkg', ['config', 'get|set|delete|list']],
  ['yarn', 'yarn|yarnpkg', ['npm', 'audit|info|publish']],
].map(([name, names, words]) => ({
  id: 'manager-help-' + name, names: names.split('|'),
  match: {executable: executable(names), arguments: {kind: 'sequence',
    prefix: [...words.map(regex), {one_of: ['--help', '-h']}], rest: {kind: 'none'}}},
}));

function inspection(pack) {
  const version = findEntry(pack.rules, 'version-help').conditions.arguments;
  for (const [manager, aliases] of Object.entries(managers)) {
    const gate = findEntry(pack.preconditions, 'manager-' + manager);
    gate.requires_any.push({executable: executable(Object.values(managers).join('|')), arguments: version});
    for (const {names, match} of help)
      if (names.some(name => !aliases.split('|').includes(name))) gate.requires_any.push(match);
  }
  for (const {id, match} of help) pack.rules.push({id, decision: 'allow',
    conditions: {domain: 'argv', ...match}, reason: 'Read built-in package manager help.'});
}

// Unknown detached values can be package operands. Accept option words only,
// including --name=value. Preserve the closed grammars for known value pairs.
// npm accepts unambiguous abbreviations and repeated no- prefixes.
const overrides = [
  'g(?:l.*)?', 'loc.*', 'pre(?:f(?:i(?:x)?)?)?', 'reg.*', 'userc.*', 'global.*', 'config.*',
  'script.*', 'node.*', 'str(?:i.*)?', 'f(?:o(?:r(?:c(?:e)?)?)?)?', 'dir', 'cwd', 'workspace.*',
  'cache.*', 'logs.*', 'tmp', 'init.*', 'proxy', 'https-proxy', 'ca', 'cafile', 'cert', 'key',
  'auth.*', 'token', 'no-ignore-scripts', 'ignore-scripts=.*', 'unsafe-perm', 'use-yarnrc', 'yarn-path', 'modules-folder',
  'link-folder', 'mutex', 'update-checksums', 'mode', 'plugins?', 'require', 'env-file', 'loader',
];
const review = String.raw`(?is)(?:|[^-].*|-|--|-[^-].+|-[gfc]|--[^a-z].*|--(?:no-)*(?:${overrides.join('|')})(?:=.*)?|--[^=]*[:_].*)`;

const installOptions = id => /(?:^|-)pnpm-install-options$/.test(id);
const declaredInstall = id => /(?:^|-)(?:npm|yarn)-install$/.test(id);

export function managerOptions(pack) {
  inspection(pack);
  for (const rule of pack.rules) {
    if (declaredInstall(rule.id)) {
      const args = rule.conditions.arguments;
      for (const flag of ['--offline', '--prefer-offline'])
        if (!args.flags.includes(flag)) args.flags.push(flag);
      if (rule.requirements?.argument_paths) rule.requirements.argument_paths.grammar.flags = [...args.flags];
    }
    if (installOptions(rule.id)) {
      const match = rule.conditions.arguments.rest.match.not;
      match.regex = match.regex.replace('(?s)', '(?is)').replace('-C|-g|', '-C|-g|-f|')
        .replace('(?:no-)?(?:dir|', '(?:no-)*(?:force|location|script-shell|node-options|dir|');
    }
  }
  for (const id of direct) {
    const rule = structuredClone(findEntry(pack.rules, id));
    rule.id += '-options';
    rule.reason = 'Install declared dependencies with local install options.';
    rule.conditions.arguments = {kind: 'sequence', prefix: rule.conditions.arguments.prefix,
      rest: {kind: 'each', match: {not: regex(review)}, min: 1, max: 256}};
    pack.rules.push(rule);
  }
}

export function indexOptions(index) {
  for (const command of index.commands) {
    for (const {id, names} of help) if (names.includes(command.name)) command.rule_ids.push(id);
    for (const id of direct) if (command.rule_ids.includes(id)) command.rule_ids.push(id + '-options');
  }
  return JSON.stringify(index, null, 2) + '\n';
}
