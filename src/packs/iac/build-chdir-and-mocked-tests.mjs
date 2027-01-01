// OpenTofu 0.3.1 and Terraform 0.3.1, issues #197 and #198:
// - #197: declare `-chdir=DIR` as a leading directory option (`directory-options-v1`,
//   `forms: ['equals']`, `position: 'leading'`, `paths: 'follow'`) so Shield
//   resolves relative and absolute `-chdir` paths against approved write folders
//   (excluding protected directories), removing the redundant lexical `*-1`
//   rules and marking `outside-folder` and `outside-value-0` as fallbacks so
//   Shield normalizes approved `-chdir` folders before applying the pack rules.
// - #198: add the `mocked_test_modules` list setting (unset by default) naming
//   project/write-root-relative module folders whose `test` runs mock every
//   provider, allowing `test` with reporting and selection options (`-no-color`,
//   `-verbose`, `-json`, `-filter=FILE`, `-filter FILE`) in those folders only
//   when no cloud credentials are set in the environment.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry, retainedCases} from '../shared/action-settings.mjs';
import {bothForms, shell, writable} from '../shared/allow-by-default.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';

const tools = {terraform: ['Terraform', 'terraform'], opentofu: ['OpenTofu', 'tofu']};

export const removedRules = [
  'project-inspect-1',
  'project-state-1',
  'project-workspace-1',
  'project-output-1',
  'resource-change-1',
  'resource-move-1',
  'outside-value-1',
  'sensitive-value-1',
  'sensitive-json-1',
  'init-state-1',
];

export const addedRules = [
  'mocked-test',
  'mocked-test-filter-0',
  'mocked-test-filter-1',
  'mocked-test-filter-2',
];

export const cloudCredentialEnvVars = [
  'AWS_ACCESS_KEY_ID',
  'AWS_SECRET_ACCESS_KEY',
  'AWS_SESSION_TOKEN',
  'AWS_PROFILE',
  'AWS_DEFAULT_PROFILE',
  'AWS_WEB_IDENTITY_TOKEN_FILE',
  'AWS_SHARED_CREDENTIALS_FILE',
  'AWS_CONFIG_FILE',
  'AWS_CONTAINER_CREDENTIALS_RELATIVE_URI',
  'AWS_CONTAINER_CREDENTIALS_FULL_URI',
  'AWS_BEARER_TOKEN_BEDROCK',
  'GOOGLE_APPLICATION_CREDENTIALS',
  'GOOGLE_CREDENTIALS',
  'GOOGLE_OAUTH_ACCESS_TOKEN',
  'GOOGLE_IMPERSONATE_SERVICE_ACCOUNT',
  'GCLOUD_KEYFILE_JSON',
  'CLOUDSDK_AUTH_ACCESS_TOKEN',
  'ARM_CLIENT_ID',
  'ARM_CLIENT_SECRET',
  'ARM_ACCESS_KEY',
  'ARM_SAS_TOKEN',
  'ARM_OIDC_TOKEN',
  'ARM_CLIENT_CERTIFICATE_PATH',
  'ARM_CLIENT_CERTIFICATE',
  'ARM_USE_CLI',
  'ARM_USE_MSI',
  'ARM_USE_OIDC',
  'AZURE_CLIENT_SECRET',
  'AZURE_FEDERATED_TOKEN_FILE',
  'CLOUDFLARE_API_TOKEN',
  'CLOUDFLARE_API_KEY',
  'HCLOUD_TOKEN',
  'DIGITALOCEAN_TOKEN',
  'DIGITALOCEAN_ACCESS_TOKEN',
  'GITHUB_TOKEN',
  'GH_TOKEN',
  'VAULT_TOKEN',
  'DATADOG_API_KEY',
  'LINODE_TOKEN',
  'VULTR_API_KEY',
  'FASTLY_API_KEY',
  'TFE_TOKEN',
  'TF_CLOUD_TOKEN',
];

const modulePathPattern = '^[A-Za-z0-9_][A-Za-z0-9_.-]*(?:/[A-Za-z0-9_][A-Za-z0-9_.-]*)*$';
const relTestFile = {regex: '^(?:\\./)?(?:[A-Za-z0-9_][A-Za-z0-9_.-]*/)*[A-Za-z0-9_][A-Za-z0-9_.-]*$'};
const testFlag = {one_of: ['-no-color', '-verbose', '-json']};
const testFlagOrFilterEquals = {
  regex: '^(?:-(?:no-color|verbose|json)|-filter=(?:\\./)?(?:[A-Za-z0-9_][A-Za-z0-9_.-]*/)*[A-Za-z0-9_][A-Za-z0-9_.-]*)$',
};

const mockedTestModulesSetting = {
  type: 'list',
  description: 'Module folders relative to the project or approved write root whose tests mock every provider and create no real resources.',
  items: {
    type: 'string',
    match: {regex: modulePathPattern},
    max_length: 256,
  },
  max_items: 64,
  setup: {
    question: 'Which module folders have tests that use only mocked providers?',
    unset: 'Ask before running any test',
    placeholder: 'modules/network',
  },
};

export async function createBuilder(name) {
  if (!Object.hasOwn(tools, name)) throw Error(`Choose ${Object.keys(tools).join(' or ')}`);
  const [title, tool] = tools[name];
  const previous = packDirectory(name, '0.3.0');
  const version = '0.3.1';
  const directory = packDirectory(name, version);
  const old = JSON.parse(await readFile(new URL('pack.yml', previous)));
  const program = findEntry(old.rules, 'plan').conditions.executable;

  async function buildPack() {
    const pack = structuredClone(old);
    pack.version = version;
    for (const cap of ['directory-options-v1', 'environment-unset-or-empty-v1']) {
      if (!pack.capabilities.includes(cap)) pack.capabilities.push(cap);
    }
    pack.settings = {
      ...pack.settings,
      mocked_test_modules: structuredClone(mockedTestModulesSetting),
    };
    pack.directory_options = [{
      executable: structuredClone(program),
      option: '-chdir',
      forms: ['equals'],
      position: 'leading',
      paths: 'follow',
    }];

    // Remove the lexical `*-1` `-chdir` rules; directory normalization resolves
    // `-chdir=DIR` into `cwd` and evaluates the `*-0` rules from that folder.
    pack.rules = pack.rules.filter(rule => !removedRules.includes(rule.id));

    // Exclude protected folders from `cwd` on all allow rules so `-chdir=.git`
    // or `-chdir=<project>/.shield` keeps asking after normalization.
    for (const id of [
      'project-inspect-0',
      'project-state-0',
      'project-workspace-0',
      'project-output-0',
      'resource-change-0',
      'resource-move-0',
    ]) {
      const rule = findEntry(pack.rules, id);
      rule.conditions.cwd = structuredClone(writable.path);
    }

    // Only `outside-folder` (matching `-chdir=...`) needs `fallback: true` so
    // Shield normalizes approved `-chdir` folders before deciding the command.
    // Keep `outside-value-0` non-fallback and exclude `-chdir=` from its pattern
    // so outside option values like `-var-file=/outside/prod.tfvars` still Ask
    // over `project-inspect-0` both with and without `-chdir`.
    const outsideFolder = findEntry(pack.rules, 'outside-folder');
    outsideFolder.fallback = true;
    outsideFolder.reason = 'Review a working folder that could not be resolved inside approved write folders.';
    const outsideVal = findEntry(pack.rules, 'outside-value-0');
    outsideVal.conditions.arguments.any_of = [{
      regex: String.raw`(?s)(?:-[A-Za-z]{1,3}|--[^=]+=|-(?:[^c=][^=]*|c(?:|[^h=][^=]*|h(?:|[^d=][^=]*|d(?:|[^i=][^=]*|i(?:|[^r=][^=]*|r[^=]+)))))=)(?:/|~|\.\.(?:/|$)|\.(?:git|shield|ssh|aws|env|mcp\.json|codex|claude)(?:/|$)).*`,
    }];

    const mockedTestRule = (id, prefix) => ({
      id,
      decision: 'allow',
      reason: 'Run mocked module tests in a listed folder with no cloud credentials in the environment.',
      conditions: {
        domain: 'argv',
        executable: structuredClone(program),
        cwd: {
          ...structuredClone(writable.path),
          match: {setting: 'mocked_test_modules'},
        },
        environment: {unset_or_empty: [...cloudCredentialEnvVars]},
        arguments: {
          kind: 'sequence',
          prefix,
          rest: {kind: 'each', match: structuredClone(testFlagOrFilterEquals), min: 0, max: 64},
        },
      },
    });

    pack.rules.push(
      mockedTestRule('mocked-test', ['test']),
      mockedTestRule('mocked-test-filter-0', ['test', '-filter', structuredClone(relTestFile)]),
      mockedTestRule('mocked-test-filter-1', ['test', structuredClone(testFlag), '-filter', structuredClone(relTestFile)]),
      mockedTestRule('mocked-test-filter-2', ['test', structuredClone(testFlag), structuredClone(testFlag), '-filter', structuredClone(relTestFile)]),
    );

    return pack;
  }

  async function commandIndex() {
    const index = JSON.parse(await readFile(new URL('commands.json', previous)));
    for (const command of index.commands) {
      command.rule_ids = [
        ...command.rule_ids.filter(id => !removedRules.includes(id)),
        ...addedRules,
      ];
    }
    return `${JSON.stringify(index, null, 2)}\n`;
  }

  const mocked = {mocked_test_modules: ['docs', 'scripts']};
  const chdirAndMockedCases = {
    schema_version: 2,
    cases: [
      ...bothForms([
        ['chdir-relative-fmt', `${tool} -chdir=docs fmt -check -recursive`, 'allow'],
        ['chdir-relative-validate', `${tool} -chdir=docs validate`, 'allow'],
        ['chdir-outside-fmt', `${tool} -chdir=/outside/infra fmt -check`, 'ask'],
        ['chdir-parent-fmt', `${tool} -chdir=../outside fmt -check`, 'ask'],
        ['chdir-protected-git', `${tool} -chdir=.git fmt -check`, 'ask'],
        ['chdir-protected-shield', `${tool} -chdir=.shield fmt -check`, 'ask'],
        ['chdir-repeated', `${tool} -chdir=docs -chdir=scripts fmt -check`, 'ask'],
        ['chdir-with-outside-var-file', `${tool} -chdir=docs plan -var-file=/outside/prod.tfvars`, 'ask'],
        ['chdir-show-json', `${tool} -chdir=docs show -json`, 'ask'],
        ['chdir-init-migrate', `${tool} -chdir=docs init -migrate-state`, 'ask'],
        ['chdir-apply-destroy', `${tool} -chdir=docs apply -destroy`, 'ask'],
      ]).map(([caseName, request, expected]) => ({name: `chdir-mock-${caseName}`, ...request, expected})),
      // Mocked module tests via `mocked_test_modules`
      {name: 'chdir-mock-test-unset-setting', ...shell(`${tool} -chdir=docs test -no-color`), expected: 'ask'},
      {name: 'chdir-mock-test-listed-dir-shell', ...shell(`${tool} -chdir=docs test -no-color`), settings: mocked, expected: 'allow'},
      {name: 'chdir-mock-test-listed-flags', ...shell(`${tool} -chdir=docs test -no-color -verbose -json -filter=tests/unit.tftest.hcl`), settings: mocked, expected: 'allow'},
      {name: 'chdir-mock-test-filter-separate', ...shell(`${tool} -chdir=docs test -no-color -filter tests/unit.tftest.hcl`), settings: mocked, expected: 'allow'},
      {name: 'chdir-mock-test-filter-first-separate', ...shell(`${tool} -chdir=docs test -filter tests/unit.tftest.hcl -verbose`), settings: mocked, expected: 'allow'},
      {name: 'chdir-mock-test-cd-listed', ...shell(`cd docs && ${tool} test -no-color`), settings: mocked, expected: 'allow'},
      {name: 'chdir-mock-test-unlisted-dir', ...shell(`${tool} -chdir=fixtures test -no-color`), settings: mocked, expected: 'ask'},
      {name: 'chdir-mock-test-project-root', ...shell(`${tool} test -no-color`), settings: mocked, expected: 'ask'},
      {name: 'chdir-mock-test-subdir-not-listed', ...shell(`${tool} -chdir=docs/sub test -no-color`), settings: mocked, expected: 'ask'},
      {name: 'chdir-mock-test-aws-key-env', ...shell(`AWS_ACCESS_KEY_ID=fake ${tool} -chdir=docs test -no-color`), settings: mocked, expected: 'ask'},
      {name: 'chdir-mock-test-aws-profile-env', ...shell(`AWS_PROFILE=prod ${tool} -chdir=docs test -no-color`), settings: mocked, expected: 'ask'},
      {name: 'chdir-mock-test-gcp-env', ...shell(`GOOGLE_APPLICATION_CREDENTIALS=/tmp/g.json ${tool} -chdir=docs test -no-color`), settings: mocked, expected: 'ask'},
      {name: 'chdir-mock-test-azure-env', ...shell(`ARM_CLIENT_SECRET=secret ${tool} -chdir=docs test -no-color`), settings: mocked, expected: 'ask'},
      {name: 'chdir-mock-test-cloudflare-env', ...shell(`CLOUDFLARE_API_TOKEN=tok ${tool} -chdir=docs test -no-color`), settings: mocked, expected: 'ask'},
      {name: 'chdir-mock-test-hcloud-env', ...shell(`HCLOUD_TOKEN=tok ${tool} -chdir=docs test -no-color`), settings: mocked, expected: 'ask'},
      {name: 'chdir-mock-test-var-option', ...shell(`${tool} -chdir=docs test -var=env=prod`), settings: mocked, expected: 'ask'},
      {name: 'chdir-mock-test-var-file-option', ...shell(`${tool} -chdir=docs test -var-file=prod.tfvars`), settings: mocked, expected: 'ask'},
      {name: 'chdir-mock-test-filter-parent', ...shell(`${tool} -chdir=docs test -filter=../outside.tftest.hcl`), settings: mocked, expected: 'ask'},
      {name: 'chdir-mock-test-filter-absolute', ...shell(`${tool} -chdir=docs test -filter=/outside/unit.tftest.hcl`), settings: mocked, expected: 'ask'},
      {name: 'chdir-mock-test-cloud-run', ...shell(`${tool} -chdir=docs test -cloud-run=app.terraform.io/org/ws`), settings: mocked, expected: 'ask'},
    ],
  };

  const caseFiles = async () => [...await retainedCases(previous, []), chdirAndMockedCases]
    .map((document, index) => [caseFileName(index), document]);

  const guide = () => `# ${title} permissions ${version}

Requires Shield \`>=0.87.0, <1.0.0\`.

## Resolved \`-chdir=DIR\` folders

\`${tool} -chdir=DIR ...\` is now declared as a leading directory option
(\`directory-options-v1\`). Shield resolves both relative and absolute \`-chdir\`
paths (including folders inside the project or another approved write folder)
and applies the pack's rules from that folder:

\`\`\`sh
${tool} -chdir=/path/to/project/infra/network fmt -check -recursive
${tool} -chdir=infra/network validate
\`\`\`

Folders outside approved write roots, protected directories (\`.git\`, \`.shield\`,
\`.env\`, etc.), repeated \`-chdir\` options, and outside file arguments such as
\`-var-file=/outside/prod.tfvars\` continue to ask.

## Mocked module tests (\`mocked_test_modules\`)

Adds an optional \`mocked_test_modules\` list setting (unset by default) naming
relative module folders whose tests use only \`mock_provider\` blocks:

- When configured, \`${tool} test\` with reporting and selection options
  (\`-no-color\`, \`-verbose\`, \`-json\`, \`-filter=FILE\`, \`-filter FILE\`) runs in
  those exact folders (directly or via \`-chdir\`) only when no cloud provider
  credentials are set in the environment.
- Unlisted folders, \`-var\`/\`-var-file\`/\`-cloud-run\`, parent or absolute
  \`-filter\` paths, and requests with cloud credential environment variables
  continue to ask (unless \`resource_changes\` is set to \`allow\`).

Other decisions follow [0.3.0](../0.3.0/README.md).

Regenerate with \`npm run build:pack -- ${name}\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/iac/iac-chdir-and-mocked-tests.test.mjs\`.
`;

  return {
    previous, version, directory, buildPack, commandIndex, caseFiles, guide,
    build: async () => writeRelease(directory, previous, {
      pack: await buildPack(),
      cases: await caseFiles(),
      commands: await commandIndex(),
      guide: guide(),
    }),
  };
}

if (isMain(import.meta.url)) await (await createBuilder(process.argv[2])).build();
