import {isDeepStrictEqual} from 'node:util';
import {findEntry} from '../shared/action-settings.mjs';
import {regex} from '../shared/allow-by-default.mjs';

const skipCheck = {one_of: ['--config.verifyDepsBeforeRun=false', '--config.verify-deps-before-run=false']};
const variants = ['script', 'dir', 'dir-equals', 'before-dir', 'before-dir-equals'];
const ruleId = (base, variant) => base + '-skip-check-' + variant;

// Keep the pack below 1 MiB. These shared manager rules enumerate the
// same four names in the same five locations. Shield matches whole words.
function compactManagers(rules) {
  const managers = findEntry(rules, 'manager-scripts').conditions.executable;
  const compact = regex('(?:/(?:bin|usr/bin|usr/local/bin|opt/homebrew/bin)/)?(?:pnpm|pn|yarn|yarnpkg)');
  for (const rule of rules) {
    if (isDeepStrictEqual(rule.conditions.executable, managers)) rule.conditions.executable = compact;
    // RegExp.escape hex-encoded the initial letters and hyphens in
    // these literal alternatives. Neither needs escaping here.
    if (/(?:^|-)(?:pnpm|yarn)-folder-(?:equals-)?scripts$/.test(rule.id)) {
      const script = rule.conditions.arguments.prefix.at(-1).not;
      script.regex = script.regex.replace(/\\x(2d|6[1-9a-f]|7[0-9a])/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    }
  }
}

export function pnpmScripts({rules}) {
  compactManagers(rules);
  for (const base of ['pnpm', 'corepack-pnpm']) {
    const source = findEntry(rules, base + '-folder-scripts');
    const manager = source.requirements.argument_paths.grammar.prefix;
    const script = source.conditions.arguments.prefix.at(-1);
    for (const variant of variants) {
      const rule = structuredClone(source);
      rule.id = ruleId(base, variant);
      rule.reason = 'Run a pnpm script without checking dependencies first.';
      const words = rule.conditions.arguments;
      if (variant === 'script') {
        words.prefix = [...manager, skipCheck, script];
        delete rule.requirements;
        delete rule.on_unmet;
      } else {
        const dir = variant.endsWith('equals') ? [regex('--dir=.+')] : words.prefix.slice(manager.length, -1);
        const grammar = rule.requirements.argument_paths.grammar;
        if (variant.startsWith('before-')) {
          words.prefix = [...manager, skipCheck, ...dir, script];
          grammar.prefix.push(skipCheck);
        } else {
          words.prefix = [...manager, ...dir, skipCheck, script];
          // The sequence above checks the exact dotted option. The path
          // grammar only extracts folders and cannot declare dotted names.
          grammar.unknown_options = 'skip';
          delete grammar.parse;
        }
      }
      words.rest = {kind: 'each', match: {not: regex('(?s)--config[.].*')}};
      rules.push(rule);
    }
  }
  for (const rule of rules) {
    if (/^(?:corepack-pnpm-)?manager-unlisted(?:-review)?$/.test(rule.id)) {
      rule.guidance.message = 'Review unlisted manager commands and options. For pnpm scripts, use --config.verifyDepsBeforeRun=false or --config.verify-deps-before-run=false. Other --config.<key> overrides need review.';
    }
  }
}

export function indexScripts(index) {
  for (const command of index.commands) {
    for (const base of ['pnpm', 'corepack-pnpm']) {
      if (command.rule_ids.includes(base + '-folder-scripts'))
        command.rule_ids.push(...variants.map(variant => ruleId(base, variant)));
    }
  }
  return index;
}
