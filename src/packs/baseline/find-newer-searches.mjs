// `find` tests that compare with another file, such as `-newer FILE`. Baseline
// denied them because Shield couldn't check that file. Shield 0.94.0 does, so
// the unchanged `read-find` rule allows a readable one and still denies others.
import {findEntry} from '../shared/action-settings.mjs';

export const newerSearches = ['find-newer-recommended', 'find-anewer-recommended', 'find-cnewer-recommended',
  'find-newermm-recommended', 'find-links-newer-recommended'];
export const newerRule = 'read-find';

/** Replace the advice that Shield can't check these tests. */
export function updateNewerAdvice(rules) {
  const {alternatives} = findEntry(rules, newerRule).on_unmet;
  const index = alternatives.findIndex(text => text.startsWith('Shield must model reference-file reads'));
  if (index < 0) throw Error(`${newerRule} has no advice about reference files`);
  alternatives[index] = 'Compare only with a readable file: Shield 0.94.0 or later checks the one that -newer, -anewer, -cnewer or a file-based -newerXY names. Otherwise use -mtime for a comparison relative to the current time.';
}

/** Fixture documents that expect these searches to be allowed. */
export function withNewerSearches(documents) {
  const missing = new Set(newerSearches);
  const changed = documents.map(document => ({...document, cases: document.cases.map(row => {
    if (!newerSearches.includes(row.name)) return row;
    if (row.expected !== 'deny' || !missing.delete(row.name)) throw Error(`${row.name} was not denied once before`);
    return {...row, expected: 'allow'};
  })}));
  if (missing.size) throw Error(`The previous fixtures have no ${[...missing].join(', ')}`);
  return changed;
}
