// Turns a pack that reviews every command into one that allows by default and
// asks for named risks, as PHP 0.1.4 did. See "Allow by default" in CLAUDE.md.
import {asks} from './action-settings.mjs';

export const regex = pattern => ({regex: pattern});
/** A request whose arguments start with these words. */
export const starts = (...prefix) => ({kind: 'sequence', prefix, rest: {kind: 'any'}});
/** A request with one of these tokens anywhere after the prefix. */
export const contains = (anyOf, prefix = []) => ({kind: 'risk_tokens', prefix, any_of: anyOf});
/** An option by name, with a separate or attached value. */
export const option = (...names) => names.flatMap(name => [name, regex(`(?s)${name}=.*`)]);

const protectedPaths = ['.git', '.shield', '.ssh', '.aws', '.env', '.mcp.json', '.codex', '.claude'];
const exclude = protectedPaths.map(path => ({root: 'project', path}));
export const readable = {path: {within: {root: 'read'}, exclude}};
export const writable = {path: {within: {root: 'write'}, exclude}};
/**
 * Every word that is not an option is checked as a path. A subcommand, package
 * or pattern resolves inside the project, so only real paths elsewhere ask.
 */
export const wordCheck = ({values = [], options = {}, words = readable, prefix = [], short_clusters: clusters} = {}) => ({
  requirements: {argument_paths: {
    grammar: {kind: 'options', prefix, flags: [], values, operands: true, unknown_options: 'skip',
      ...(clusters === undefined ? {} : {short_clusters: clusters})},
    ...(Object.keys(options).length ? {options} : {}), operands: words}},
  on_unmet: {decision: 'ask', message: 'Name files inside the approved folders, away from protected settings.'},
});
/** An attached option value outside the project or protected, which the word check skips. */
export const outsideValue = regex(String.raw`(?s)(?:-[A-Za-z]{1,3}|--?[^=]+=)(?:/|~|\.\.(?:/|$)|\.(?:git|shield|ssh|aws|env|mcp\.json|codex|claude)(?:/|$)).*`);

/** A rule for one executable. `setting` limits a review to `setting: ask`. */
export const rule = (id, executable, args, {decision = 'ask', reason, setting, ...rest}) => ({
  id, ...(setting ? {when: asks(setting)} : {}), decision, reason,
  conditions: {domain: 'argv', executable: structuredClone(executable), arguments: args}, ...rest});

/** The executables that `id` covers. */
export const executableOf = (rules, id) => {
  const found = rules.find(entry => entry.id === id);
  if (!found) throw Error(`The pack has no ${id}`);
  return found.conditions.executable;
};

/** Cases that ask in `documents`, apart from the named ones that still do. */
export function askedExcept(documents, stillAsk) {
  const asked = documents.flatMap(({cases}) => cases).filter(row => row.expected === 'ask').map(row => row.name);
  const unknown = stillAsk.filter(name => !asked.includes(name));
  if (unknown.length) throw Error(`These cases did not ask before: ${unknown.join(', ')}`);
  return asked.filter(name => !stillAsk.includes(name));
}

/** A command as an agent runs it, through a shell. */
export const shell = source => ({input: {kind: 'shell', dialect: 'bash', dialect_version: null, source, original_input: {}}});
/** Rows for `settingCases`, each run directly and through a shell. */
export const bothForms = rows => rows.flatMap(([name, command, ...rest]) => [
  [name, {argv: command.split(' ')}, ...rest], [`${name}-shell`, shell(command), ...rest]]);
