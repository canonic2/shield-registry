const overrides = {
  aws: ['aws s3 ls', [
    'AWS_CONFIG_FILE=fixtures/config',
    'AWS_ACCESS_KEY_ID=example-key',
    'AWS_ENDPOINT_URL_S3=https://example.org',
  ]],
  doppler: ['doppler projects', [
    'DOPPLER_API_HOST=https://example.org',
    'DOPPLER_TOKEN=example-token',
  ]],
  '1password': ['op item list', [
    'OP_CONNECT_HOST=https://example.org',
    'OP_SERVICE_ACCOUNT_TOKEN=example-token',
  ]],
};

export const credentialEnvironmentCases = Object.fromEntries(
  Object.entries(overrides).map(([name, [command, assignments]]) => [name, {
    schema_version: 1,
    cases: ['loose', 'recommended', 'strict'].flatMap(profile =>
      assignments.flatMap(assignment => ['', 'env '].map(launcher => ({
        name: `${launcher ? 'env' : 'prefix'}-${assignment.split('=')[0]}-${profile}`,
        profile,
        expected: 'ask',
        input: {kind: 'shell', dialect: 'posix', dialect_version: null,
          source: `${launcher}${assignment} ${command}`, original_input: {}},
      }))),
    ),
  }]),
);
