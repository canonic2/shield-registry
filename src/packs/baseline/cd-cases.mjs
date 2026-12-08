// Independent expected decisions for Baseline 0.21.5's `cd`. Published cases
// avoid project paths: they cover forms that ask whatever the folders are.
// Path checks run in a test-owned project (baseline-cd.test.mjs).
const profiles = ['loose', 'recommended', 'strict'];

export function cdCases() {
  const literal = [
    // A bare cd goes to the home folder; cd - returns to an unnamed folder.
    ['cd-home', [], 'ask'],
    ['cd-previous', ['-'], 'ask'],
    ['cd-two-folders', ['src', 'docs'], 'ask'],
    ['cd-system', ['/etc'], 'ask'],
  ];
  return profiles.flatMap(profile => literal.map(([name, args, expected]) => ({
    name: `${name}-${profile}`, profile, expected,
    input: {kind: 'argv', executable: 'cd', arguments: args, original_input: {}},
  })));
}
