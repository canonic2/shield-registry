export function jqGuidanceCases() {
  const invocations = [
    ['stdout', ['jq', '-c', 'del(.a)', 'package.json'], 'allow'],
    ['output-file', ['jq', '-c', 'del(.a)', 'package.json', '--output-file', 'out.json'], 'deny'],
    ['output-file-leading', ['jq', '--output-file', 'out.json', '.', 'package.json'], 'deny'],
    ['output-file-attached', ['jq', '.', 'package.json', '--output-file=out.json'], 'deny'],
    ['output-file-missing', ['jq', '.', '--output-file'], 'deny'],
    ['other-unknown-option', ['jq', '--unknown-option', '.'], 'deny'],
    ['environment', ['jq', 'env'], 'ask'],
  ];
  return ['loose', 'recommended', 'strict'].flatMap(profile => [
    ...invocations.map(([name, argv, expected]) => ({name: `jq-${name}-${profile}`, profile, argv, expected})),
    {
      name: `jq-redirect-${profile}`,
      profile,
      input: {kind: 'shell', dialect: 'bash', dialect_version: null,
        source: "jq -c 'del(.a)' package.json > baseline.json", original_input: {}},
      expected: profile === 'strict' ? 'ask' : 'allow',
    },
  ]);
}
