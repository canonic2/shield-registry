// Independent expected decisions for actionlint in GitHub 0.11.9, from
// actionlint 1.7.12's documented flags. Published cases avoid project files:
// path-dependent forms run in a test-owned project (github-actionlint.test.mjs).
const profiles = ['loose', 'recommended', 'strict'];
const all = decision => [decision, decision, decision];
const lint = ['allow', 'allow', 'ask'];

// [name, arguments, [loose, recommended, strict]]
export const actionlintRequests = [
  ['version', ['-version'], all('allow')],
  ['version-double-dash', ['--version'], all('allow')],
  ['help', ['-h'], all('allow')],
  ['help-long', ['-help'], all('allow')],
  ['help-extra-argument', ['-h', 'x'], all('ask')],
  // No operands: lint the nearest .github/workflows from the working folder.
  ['default', [], lint],
  ['output-options', ['-oneline', '-no-color', '-verbose'], lint],
  // A separate value is checked as a path; this template names nothing outside.
  ['json-format', ['-format', '{{json .}}'], lint],
  ['json-format-attached', ['-format={{json .}}'], lint],
  ['repeated-ignore', ['-ignore=SC2086', '-ignore=label ".+" is unknown'], lint],
  ['checkers-disabled', ['-shellcheck=', '-pyflakes='], lint],
  ['checkers-default-names', ['-shellcheck=shellcheck', '-pyflakes=pyflakes'], lint],
  ['stdin', ['-'], lint],
  ['stdin-named', ['-stdin-filename=ci.yml', '-no-color', '-'], lint],
  // A separate value before `-` is not a reviewed token for standard input.
  ['stdin-named-separate', ['-stdin-filename', 'ci.yml', '-'], all('ask')],
  // Checker programs: a separate value is not checked; custom ones run code.
  ['checker-separate-default', ['-shellcheck', 'shellcheck'], all('ask')],
  ['custom-shellcheck', ['-shellcheck=/tmp/evil'], all('ask')],
  ['custom-shellcheck-separate', ['-shellcheck', './tools/shellcheck'], all('ask')],
  ['custom-pyflakes', ['-pyflakes', 'python3'], all('ask')],
  ['custom-after-disabled', ['-shellcheck=', '-shellcheck=/tmp/evil'], all('ask')],
  ['custom-with-stdin', ['-pyflakes=/tmp/evil', '-'], all('ask')],
  ['init-config', ['-init-config'], all('ask')],
  ['init-config-extra', ['-init-config', '-verbose'], all('ask')],
  // Unreviewed spellings.
  ['double-dash-format', ['--format', '{{json .}}'], all('ask')],
  ['boolean-value', ['-color=false'], all('ask')],
  ['unknown-option', ['-project', '.'], all('ask')],
  // Paths outside approved roots ask through the unmet requirement.
  ['outside-file', ['/etc/passwd'], all('ask')],
  ['outside-config', ['-config-file', '/etc/actionlint.yaml'], all('ask')],
  // An attached configuration path is not checked.
  ['config-attached', ['-config-file=.github/actionlint.yaml'], all('ask')],
];

export function githubActionlintCases() {
  return {
    schema_version: 1,
    cases: profiles.flatMap((profile, index) => actionlintRequests.map(([name, args, decisions]) => ({
      name: `actionlint-${name}-${profile}`, profile, expected: decisions[index],
      input: { kind: 'argv', executable: 'actionlint', arguments: args, original_input: {} },
    }))),
  };
}
