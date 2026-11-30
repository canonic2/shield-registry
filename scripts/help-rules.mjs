// Built-in help for clap subcommand CLIs. `--help` and `-h` print help and
// exit before a command runs, and these CLIs pass child commands only after
// `--`, so a request made of lowercase command words and a help flag cannot
// reach a workspace, project, host file or other program. Help is Allow in
// every profile and from any folder, for known and unknown command paths.

const allow = {loose: 'allow', recommended: 'allow', strict: 'allow'};
const reason = 'Print built-in help for a command.';
const commandWord = '^[a-z][a-z0-9-]*$';
const word = {regex: commandWord};
const helpFlags = ['--help', '-h'];

/** The pack guide's description of these rules. */
export function helpGuide(name, group) {
  return `Built-in help is Allow in every profile and from any folder: \`${name} --help\`,
\`${name} help <command>\`, and any path of lowercase command words followed by
\`--help\` or \`-h\`, such as \`${name} ${group} --help\`, including subcommands
this version does not list. \`--json\` may appear among the words. A help
request carries no option values, files or \`--\` separator, so it cannot
start the command it describes. Forms with option values keep the command's
own decision, and so can extra words after a listed command where that
command asks.

`;
}

/** The argument grammar of a help request: command words, a help flag and
 *  the tool's flag-only global options, with no values, files or separator. */
export const helpGrammar = leadingFlags => ({kind: 'options', prefix: [],
  flags: [...new Set([...helpFlags, ...leadingFlags])], values: [], require_any: helpFlags,
  operands: {match: word}});

/** The argument grammar of `help <command words>`. */
export const helpTopicGrammar = leadingFlags => ({kind: 'options', prefix: ['help'],
  flags: [...new Set(leadingFlags)], values: [], operands: {match: word}});

/**
 * Add help rules to a pack built from subcommand rules:
 * - exact `<words> --help` and `<words> -h` for every command and command
 *   group named by the pack's prefix rules, so they outrank a stricter rule
 *   for the same words;
 * - `help-path`, any lowercase command path with a help flag and the listed
 *   global flags, for subcommands the pack does not name.
 * Rules for help forms the pack already lists are kept unchanged.
 */
export function addHelpRules(pack, executable, leadingFlags = []) {
  const argv = pack.rules.filter(rule => rule.conditions.domain === 'argv');
  const listed = new Set(argv.filter(rule => rule.conditions.arguments.kind === 'exact')
    .map(rule => JSON.stringify(rule.conditions.arguments.values)));
  const paths = new Map();
  for (const rule of argv) {
    const {kind, values} = rule.conditions.arguments;
    if (kind !== 'prefix' || !values.every(value => typeof value === 'string' && new RegExp(commandWord).test(value))) continue;
    for (let length = 1; length <= values.length; length += 1) {
      const words = values.slice(0, length);
      paths.set(words.join(' '), words);
    }
  }
  const ids = new Set(pack.rules.map(rule => rule.id));
  for (const words of paths.values()) {
    for (const flag of helpFlags) {
      const values = [...words, flag];
      if (listed.has(JSON.stringify(values))) continue;
      const id = `help-path-${words.join('-')}${flag === '-h' ? '-short' : ''}`;
      if (ids.has(id)) throw new Error(`Duplicate help rule ${id}`);
      ids.add(id);
      pack.rules.push({id, conditions: {domain: 'argv', executable: structuredClone(executable),
        arguments: {kind: 'exact', values}}, decision: allow, reason});
    }
  }
  pack.rules.push({id: 'help-path', conditions: {domain: 'argv', executable: structuredClone(executable),
    arguments: helpGrammar(leadingFlags)}, decision: allow, reason});
  return pack;
}
