import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import { packDirectory } from './build-selector-compaction.mjs';
import { caseFileNames } from '../../validation/fixture-files.mjs';
import { credentialEnvironmentCases } from './credential-environment-cases.mjs';

export const releases = {
  aws: {
    previous: '0.2.0',
    version: '0.2.1',
    docs: 'https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-envvars.html',
    variables: {
      AWS_CONFIG_FILE: 'Changes the AWS CLI configuration file.',
      AWS_SHARED_CREDENTIALS_FILE: 'Changes the AWS CLI credentials file.',
      AWS_ACCESS_KEY_ID: 'Overrides the AWS access key ID.',
      AWS_SECRET_ACCESS_KEY: 'Overrides the AWS secret access key.',
      AWS_SESSION_TOKEN: 'Overrides the AWS session token.',
      AWS_PROFILE: 'Changes the AWS configuration profile.',
      AWS_ENDPOINT_URL: 'Overrides the AWS service endpoint.',
      'AWS_ENDPOINT_URL_*': 'Overrides the endpoint for an AWS service.',
    },
  },
  doppler: {
    previous: '0.1.0',
    version: '0.1.1',
    docs: 'https://docs.doppler.com/docs/environment-based-configuration',
    variables: {
      DOPPLER_API_HOST: 'Changes the host to which Doppler sends API requests.',
      DOPPLER_TOKEN: 'Overrides the token used for Doppler API requests.',
      DOPPLER_CONFIG_DIR: 'Changes the Doppler CLI configuration directory.',
      DOPPLER_CONFIG: 'Selects a different Doppler configuration.',
      DOPPLER_PROJECT: 'Selects a different Doppler project.',
    },
  },
  '1password': {
    previous: '0.1.0',
    version: '0.1.1',
    docs: 'https://www.1password.dev/cli/environment-variables',
    variables: {
      OP_ACCOUNT: 'Changes the selected 1Password account.',
      OP_CONFIG_DIR: 'Changes the 1Password CLI configuration directory.',
      OP_CONNECT_HOST: 'Changes the 1Password Connect server.',
      OP_CONNECT_TOKEN: 'Overrides the 1Password Connect token.',
      OP_SESSION: 'Sets the 1Password CLI session token.',
      OP_SERVICE_ACCOUNT_TOKEN: 'Authenticates as a 1Password service account.',
    },
  },
};

export function credentialEnvironmentDirectory(name) {
  return packDirectory(name, releases[name].version);
}

export async function credentialEnvironmentPack(name) {
  const { previous, version, variables } = releases[name];
  const directory = packDirectory(name, previous);
  const pack = JSON.parse(await readFile(new URL('pack.yml', directory)));
  pack.version = version;
  pack.engines.shield = '>=0.73.0, <1.0.0';
  pack.capabilities.push('code-variables-v1');
  pack.code_variables = Object.entries(variables).map(([name, reason]) => ({ name, reason }));
  return pack;
}

if (isMain(import.meta.url)) {
  const pack = process.argv[2];
  if (pack && !Object.hasOwn(releases, pack)) throw Error(`No credential environment recipe for ${pack}`);
  const selected = pack ? [pack] : Object.keys(releases);
  for (const name of selected) {
    const { previous, version, docs, variables } = releases[name];
    const source = packDirectory(name, previous);
    const destination = packDirectory(name, version);
    const fixtures = await caseFileNames(source);
    const nextFixture = `cases-${fixtures.length + 1}.json`;
    await mkdir(destination, { recursive: true });
    for (const file of ['LICENSE', 'commands.json', ...fixtures]) {
      await copyFile(new URL(file, source), new URL(file, destination));
    }
    await writeFile(new URL('pack.yml', destination), JSON.stringify(await credentialEnvironmentPack(name)) + '\n');
    await writeFile(new URL(nextFixture, destination), JSON.stringify(credentialEnvironmentCases[name], null, 2) + '\n');
    await writeFile(new URL('README.md', destination), `# canonic/${name} ${version}

Requires Shield \`>=0.73.0, <1.0.0\`. Literal assignments to these [CLI environment
variables](${docs}) require review in every profile:

${Object.entries(variables).map(([variable, reason]) => `- \`${variable}\` — ${reason}`).join('\n')}

See [${previous}](../${previous}/README.md) for command and MCP coverage.
`);
  }
}
