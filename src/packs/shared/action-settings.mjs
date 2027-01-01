// Settings that decide whether a routine action asks. Each is `allow` or
// `ask`, Allow by default. See "Add settings to a pack" in docs/maintaining.md.
import {caseDocuments} from './build-format-2.mjs';

export const actionSetting = (question, description) =>
  ({type: 'choice', values: ['allow', 'ask'], default: 'allow', description, setup: {question}});
export const asks = setting => [{setting, equals: 'ask'}];
export const allows = setting => [{setting, equals: 'allow'}];

/** Settings Git and Gate share, so one answer covers an operation in both. */
export const versionControlSettings = {
  force_pushes: actionSetting('Let the agent force-push branches other than main and master without asking?',
    'Whether replacing a remote branch with rewritten history asks first, with or without a lease. Replacing main or master, and force pushes that do not name the remote and branch, ask with either value.'),
  remote_branch_deletion: actionSetting('Let the agent delete branches on a remote, other than main and master, without asking?',
    'Whether deleting a branch on a remote asks first. This can delete commits that exist nowhere else. Force-deleting main or master asks with either value.'),
  remote_changes: actionSetting('Let the agent rename and remove remotes without asking?',
    'Whether renaming or removing a configured remote asks first. This changes the local repository only.'),
};

/** Shared inline-code setting for Python, Node and PHP packs (#140, #159). */
export const inlineCodeSetting = {
  inline_code: actionSetting('Let the agent run literal inline code without asking?',
    'Whether directly supplied literal inline code (such as python3 -c, node -e/-p or php -r) asks first when run from an approved write folder. Opaque input, piped code, standard input and startup overrides ask with either value.'),
};

/** Matches the names of main and master. */
export const protectedBranch = '(?:(?:refs/)?heads/)?(?:main|master)';

export function findEntry(entries, id) {
  const entry = entries.find(candidate => candidate.id === id);
  if (!entry) throw Error(`The pack has no ${id}`);
  return entry;
}

/** Put existing reviews behind `setting: ask`. */
export function reviewWhen(rules, setting, ids) {
  for (const id of ids) {
    const rule = findEntry(rules, id);
    if (rule.when) throw Error(`${id} already depends on a setting`);
    rule.when = asks(setting);
  }
}

/** The previous fixtures, with the named reviews now allowed. */
export async function retainedCases(previous, nowAllowed) {
  const missing = new Set(nowAllowed);
  const documents = (await caseDocuments(previous)).map(document => ({...document, cases: document.cases.map(row => {
    if (!nowAllowed.includes(row.name)) return row;
    if (row.expected !== 'ask') throw Error(`${row.name} did not ask before`);
    missing.delete(row.name);
    return {...row, expected: 'allow'};
  })}));
  if (missing.size) throw Error(`The previous fixtures have no ${[...missing].join(', ')}`);
  return documents;
}

/**
 * Cases for settings. `follows` rows are [name, request, setting]: they ask only
 * with `ask`. `always` rows are [name, request, decision] and hold with every
 * setting at `allow` and at `ask`. `fallback` is what the settings default to.
 */
export function settingCases(prefix, names, {follows, always, fallback = 'allow'}) {
  const every = value => Object.fromEntries(names.map(name => [name, value]));
  return {schema_version: 2, cases: [
    ...follows.flatMap(([name, request, setting]) => [
      {name: `${prefix}-default-${name}`, ...request, expected: fallback},
      {name: `${prefix}-allow-${name}`, ...request, settings: {[setting]: 'allow'}, expected: 'allow'},
      {name: `${prefix}-ask-${name}`, ...request, settings: {[setting]: 'ask'}, expected: 'ask'},
      // The other settings do not affect it.
      {name: `${prefix}-only-${name}`, ...request, settings: {...every('ask'), [setting]: 'allow'}, expected: 'allow'},
    ]),
    ...always.flatMap(([name, request, expected]) => [
      {name: `${prefix}-always-default-${name}`, ...request, expected},
      {name: `${prefix}-always-allow-${name}`, ...request, settings: every('allow'), expected},
      {name: `${prefix}-always-ask-${name}`, ...request, settings: every('ask'), expected},
    ]),
  ]};
}
