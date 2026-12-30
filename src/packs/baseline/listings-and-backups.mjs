import {findEntry} from '../shared/action-settings.mjs';
import {regex, shell} from '../shared/allow-by-default.mjs';

// Shield observes the listing itself, including its default directory, hidden
// entries and recursive traversal. An unknown spelling goes to review before
// the read-path check, which still refuses an unapproved target.
export function listingOptions(rules) {
  const listing = findEntry(rules, 'read-ls');
  delete listing.requirements.arguments;
  listing.conditions.arguments = {kind: 'options', prefix: [], operands: true,
    flags: [...Array.from('aAbBcCdDeEfFgGhHiIklLmnopPqQrRsStTuUvVwWxXZ1', flag => '-' + flag),
      '--all', '--almost-all', '--author', '--escape', '--ignore-backups', '--directory', '--dired',
      '--file-type', '--group-directories-first', '--no-group', '--human-readable', '--si', '--inode',
      '--literal', '--numeric-uid-gid', '--quote-name', '--hide-control-chars', '--show-control-chars',
      '--reverse', '--recursive', '--size', '--full-time', '--zero', '--context', '--help', '--version',
      '--dereference', '--dereference-command-line', '--dereference-command-line-symlink-to-dir'],
    values: ['--block-size', '--format', '--hide', '--ignore', '--indicator-style', '--quoting-style',
      '--sort', '--tabsize', '--time', '--time-style', '--width'],
    optional_values: ['--classify', '--color', '--colour', '--hyperlink']};
  listing.on_unmet.message = 'List approved paths without following links recursively. Check that options and paths are unambiguous.';
}

export const backupRules = ['edit-sed-backup', 'edit-sed-backup-expressions'];

export function sedBackups({rules, preconditions}) {
  // The block grammar checks only explicit operands. Never let an attached
  // --in-place value reach that grammar without checking the backup too.
  for (const id of ['edit-sed', 'edit-sed-blocks']) {
    const rule = findEntry(rules, id);
    const args = rule.conditions.arguments;
    for (const phase of [args, args.leading]) {
      delete phase.optional_values;
      phase.flags.push('--in-place');
    }
    if (rule.requirements.argument_paths) rule.requirements.argument_paths.grammar = structuredClone(args);
  }

  // Keep Shield's read and write targets, including every appended suffix
  // and the files named in a script. A suffix with * rewrites the whole name.
  for (const [index, source] of ['edit-sed', 'edit-sed-expressions'].entries()) {
    const rule = structuredClone(findEntry(rules, source));
    rule.id = backupRules[index];
    const args = rule.conditions.arguments;
    for (const phase of [args, args.leading].filter(Boolean)) {
      const suffix = regex(String.raw`[^*/\\\r\n]+`);
      phase.flags = phase.flags.filter(flag => flag !== '--in-place');
      phase.values = phase.values.filter(option => option.name !== '-i');
      phase.values.push({name: '-i', match: suffix, repeat: 'forbid'});
      phase.optional_values = [{name: '--in-place', match: suffix, repeat: 'forbid'}];
    }
    // GNU sed may interpret a later option as another edit instruction.
    args.operands.match = regex('(?s)[^-].*');
    // A short value option also accepts a separate word. In that spelling
    // GNU sed executes the word as a script and BSD sed uses it as a suffix.
    // Limit this check to the new grammars so -i '' keeps its normal rule.
    preconditions.push({id: rule.id + '-attached', conditions: rule.conditions,
      requires_any: [{arguments: {kind: 'sequence', prefix: [], rest: {kind: 'each', match: {not: '-i'}}}}],
      on_unmet: {decision: 'ask', message: 'Attach the backup suffix to -i, as in -i.bak, so both versions of sed read it as a suffix.'}});
    rules.push(rule);
  }
}

const rows = [
  ['time', ['ls', '-la', '--time-style=long-iso', 'docs'], 'allow'],
  ['zero', ['ls', '--zero', 'docs'], 'allow'],
  ['sort', ['ls', '--sort', 'size', '--group-directories-first', '--color=auto', 'docs'], 'allow'],
  ['cwd', ['ls', '--color', '--full-time'], 'allow'],
  ['short', ['ls', '-lhFGX', 'docs'], 'allow'],
  ['outside', ['ls', '--color', '../outside'], 'deny'],
  ['second', ['ls', '--zero', 'docs', '.ssh'], 'deny'],
  ['separator', ['ls', '--time-style=iso', '--', '.aws'], 'deny'],
  ['links', ['ls', '--recursive', '--dereference', 'docs'], 'deny'],
  ['unknown', ['ls', '--acme-output', 'docs'], 'ask'],
  ['backup', ['sed', '-i.bak', 's/one/two/', 'README.md'], 'allow'],
  ['expression', ['sed', '-i.bak', '-e', 's/one/two/', 'README.md'], 'allow'],
  ['long', ['sed', '--in-place=.orig', 's/one/two/', 'README.md'], 'allow'],
  ['expressions', ['sed', '-E', '--in-place=~', '-e', '1d', '-e', '2p', 'README.md', 'package.json'], 'allow'],
  ['write', ['sed', '-i.old', 'w .git/config', 'README.md'], 'deny'],
  ['input', ['sed', '-i.bak', '1p', '.aws/config'], 'deny'],
  ['additional', ['sed', '--in-place=.orig', '1p', 'README.md', '../outside'], 'deny'],
  ['protected-backup', ['sed', '-iit', '1p', '.g'], 'deny'],
  ['protected-long', ['sed', '--in-place=iew', '-e', '1p', '.shield/rev'], 'deny'],
  ['slash', ['sed', '-i/elsewhere', '1p', 'README.md'], 'ask'],
  ['separate', ['sed', '-i', '.bak', '1p', 'README.md'], 'ask'],
  ['separate-expression', ['sed', '-i', '.bak', '-e', '1p', 'README.md'], 'ask'],
  ['star', ['sed', '--in-place=*.old', '1p', 'README.md'], 'ask'],
  ['execute', ['sed', '-i.bak', 's/a/b/e', 'README.md'], 'ask'],
  ['block', ['sed', '--in-place=.old', '/a/{n;p;}', 'README.md'], 'ask'],
];
export const fileCases = rows.flatMap(([name, argv, expected]) => [
  {name: 'files-' + name, argv, expected},
  {name: 'files-' + name + '-shell', ...shell(argv.map(word => /[ *;{}~]/.test(word) ? `'${word}'` : word).join(' ')), expected},
]);
