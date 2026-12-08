const profiles = ['loose', 'recommended', 'strict'];

// These options bind data from literal files. Use ordinary Registry files so
// the signed fixtures also run from the Registry root during publication.
const cases = [
  ['slurp', ['jq', '-n', '--slurpfile', 'data', 'package.json', '$data'], 'allow'],
  ['raw', ['jq', '-n', '--rawfile', 'text', 'README.md', '$text'], 'allow'],
  ['multiple', ['jq', '--slurpfile', 'data', 'package.json',
    '--rawfile', 'text', 'README.md', '$data', 'package.json'], 'allow'],
  ['outside', ['jq', '-n', '--rawfile', 'text', '../outside.txt', '$text'], 'deny'],
  ['protected', ['jq', '-n', '--slurpfile', 'data', '.aws/credentials', '$data'], 'deny'],
  ['protected-operand', ['jq', '--rawfile', 'text', 'README.md', '.', '.ssh/config'], 'deny'],
  ['directory', ['jq', '-n', '--rawfile', 'text', 'docs', '$text'], 'deny'],
  ['missing-value', ['jq', '--rawfile', 'text'], 'deny'],
  ['environment', ['jq', '--slurpfile', 'data', 'package.json', '$ENV'], 'ask'],
  ['input-builtin', ['jq', '--rawfile', 'text', 'README.md', 'inputs'], 'deny'],
  ['module', ['jq', '--slurpfile', 'data', 'package.json', 'include "helper"; .'], 'ask'],
  ['program-file', ['jq', '-f', 'program.jq', 'package.json'], 'ask'],
  ['from-file', ['jq', '--from-file', 'program.jq', 'package.json'], 'ask'],
];

export function jqDataFileCases() {
  return {
    schema_version: 1,
    cases: profiles.flatMap(profile => cases.map(([name, argv, expected]) => ({
      name: `jq-data-${name}-${profile}`, profile, argv, expected,
    })).concat({
      name: `jq-data-shell-${profile}`,
      profile,
      input: {kind: 'shell', dialect: 'bash', dialect_version: null, original_input: {},
        source: "jq -n --rawfile text README.md '$text'"},
      expected: 'allow',
    })),
  };
}
