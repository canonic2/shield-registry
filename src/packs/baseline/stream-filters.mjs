import {findEntry} from '../shared/action-settings.mjs';
import {regex} from '../shared/allow-by-default.mjs';
import {multilineScript} from './sed-scripts.mjs';

// #163. BSD and GNU sed can disagree about which slash closes the pattern.
// Accept one stdin substitution only. Even if a bracket slash ends the
// pattern early, nothing later can be an e or w flag or a command separator.
// No free-form escapes, nested classes or trailing commands.
function bracketSubstitution() {
  const bracket = String.raw`\[\^?[, :._]*/[, :._]*\][+*?]?`;
  const field = String.raw`(?:${bracket}|\(${bracket}\))`;
  const literal = String.raw`(?:[A-DF-VX-Za-df-vx-z0-9 _:,=]|\.\*)*`;
  const pattern = String.raw`\^?${literal}(?:${field}${literal})+\$?`;
  return regex(String.raw`s/${pattern}/(?:[_ &-]|\\[1-9])*/g?p?`);
}

export const bracketRules = ['stdin-sed-brackets', 'stdin-sed-brackets-expression'];
export const multilineRules = ['stdin-sed-read', 'stdin-sed-read-expressions', 'read-sed-blocks', 'edit-sed-blocks',
  'read-sed-expressions-blocks', 'edit-sed-expressions-blocks'];

export function streamSubstitutions(rules) {
  for (const [index, id] of ['stdin-sed-read', 'stdin-sed-read-expressions'].entries()) {
    const rule = structuredClone(findEntry(rules, id));
    rule.id = bracketRules[index];
    rule.reason = 'Replace text on standard input with a slash in a simple bracket expression.';
    const args = rule.conditions.arguments;
    if (args.prefix.length) args.prefix = [bracketSubstitution()];
    else args.values = [{name: '-e', match: bracketSubstitution(), repeat: 'forbid'}];
    rules.push(rule);
  }
  // The block rules already check each file operand independently and
  // accept no script that opens a second file. Leave named r/w rules alone.
  for (const id of multilineRules) {
    const rule = findEntry(rules, id);
    const args = rule.conditions.arguments;
    if (args.prefix.length) args.prefix = [regex(multilineScript)];
    else args.values.find(({name}) => name === '-e').match = regex(multilineScript);
    if (rule.requirements) rule.requirements.argument_paths.grammar = structuredClone(args);
  }
  findEntry(rules, 'review-sed').guidance.message =
    "Use simple s, y, p, d or n commands and name each file. Escape a line break in an s replacement with a backslash. If brackets contain the delimiter, use another one, as in s|[,/]|_|g. For blocks, edit with sed -i '' SCRIPT FILE on macOS or sed --in-place SCRIPT FILE on Linux. Keep named file commands outside blocks.";
}

// #166. Recognize the whole action. A substring exception for getline could
// also read a file or a command, including across a line continuation.
export function currentInput(rules) {
  const rule = structuredClone(findEntry(rules, 'read-awk-program'));
  rule.id = 'read-awk-next-record';
  rule.reason = 'Advance the current awk input stream and optionally print the next record or a field.';
  const number = String.raw`(?:NR|FNR)[ \t]*(?:==|!=|<=?|>=?)[ \t]*[0-9]+`;
  const pattern = String.raw`/(?:[^/\\\r\n\[]|\\[^\r\n]|\[[^/\\\r\n\[\]]+\])+/`;
  const separator = String.raw`[ \t]*(?:;|\n)\s*`;
  const print = String.raw`print(?:[ \t]+\$[0-9]+)?`;
  const program = regex(String.raw`\s*(?:${number}|${pattern})?\s*\{\s*getline(?:${separator}${print})?\s*;?\s*\}\s*`);
  const {arguments: args, argument_paths: paths} = rule.conditions;
  args.prefix = [program];
  args.operands.min = 0;
  paths.grammar.prefix = [program];
  rules.push(rule);
}
