// Independent expectations for shell syntax checks (#67). `-n` (noexec) makes bash,
// sh and zsh read and parse a script without running it. Verified on bash 3.2 and
// 5.3, zsh 5.9 and dash: with `-n`, neither the script nor BASH_ENV, ENV,
// ZDOTDIR/.zshenv or a login profile ran, while the same runs without `-n` ran both.
// Only bash's `-o posix` and `-O extglob` change what parses. Anything that could
// clear noexec (`+n`, `-i`), run inline code (`-c`) or read the script from stdin
// keeps its previous decision, as do paths outside the read roots.
//
// Paths are relative to a test-owned project containing scripts/setup.sh,
// .ssh/hook.sh and a sibling ../outside.sh.
const profiles = ['loose', 'recommended', 'strict'];
const script = 'scripts/setup.sh';

const allowed = [
  ['bash', ['bash', '-n', script], 'shell-syntax-check'],
  ['sh', ['sh', '-n', script], 'shell-syntax-check'],
  ['zsh', ['zsh', '-n', script], 'shell-syntax-check'],
  ['bin-bash', ['/bin/bash', '-n', script], 'shell-syntax-check'],
  ['usr-bin-bash', ['/usr/bin/bash', '-n', script], 'shell-syntax-check'],
  ['bin-sh', ['/bin/sh', '-n', script], 'shell-syntax-check'],
  ['bin-zsh', ['/bin/zsh', '-n', script], 'shell-syntax-check'],
  ['dot-relative', ['bash', '-n', `./${script}`], 'shell-syntax-check'],
  ['bash-posix', ['bash', '-n', '-o', 'posix', script], 'bash-syntax-check-options'],
  ['bash-extglob', ['bash', '-n', '-O', 'extglob', script], 'bash-syntax-check-options'],
  ['bash-posix-extglob', ['bash', '-n', '-o', 'posix', '-O', 'extglob', script], 'bash-syntax-check-options'],
];

// Previous decision: the interpreter review asks; anything else is unclassified.
const unchanged = [
  ['bash-runs-script', ['bash', script], 'ask'],
  ['sh-runs-script', ['sh', script], 'ask'],
  ['bash-inline', ['bash', '-c', 'echo hi'], 'ask'],
  ['bash-stdin', ['bash'], 'ask'],
  ['bash-n-inline', ['bash', '-n', '-c', 'echo hi'], 'deny'],
  ['bash-n-stdin', ['bash', '-n'], 'deny'],
  ['bash-n-dash-stdin', ['bash', '-n', '-'], 'deny'],
  ['bash-n-clears-noexec', ['bash', '-n', '+n'], 'deny'],
  ['bash-n-clears-noexec-before-script', ['bash', '-n', '+n', script], 'deny'],
  ['bash-n-plus-option', ['bash', '-n', '+O', 'extglob', script], 'deny'],
  ['bash-n-interactive', ['bash', '-n', '-i', script], 'deny'],
  ['bash-n-login', ['bash', '-n', '-l', script], 'deny'],
  ['bash-n-verbose', ['bash', '-nv', script], 'deny'],
  ['bash-n-trailing-arguments', ['bash', '-n', script, 'extra'], 'deny'],
  ['bash-n-two-scripts', ['bash', '-n', script, script], 'deny'],
  ['bash-n-unlisted-option-name', ['bash', '-n', '-o', 'errexit', script], 'deny'],
  ['bash-n-unlisted-shopt', ['bash', '-n', '-O', 'globstar', script], 'deny'],
  ['sh-n-posix', ['sh', '-n', '-o', 'posix', script], 'deny'],
  ['zsh-n-extglob', ['zsh', '-n', '-O', 'extglob', script], 'deny'],
  ['bash-n-outside-project', ['bash', '-n', '../outside.sh'], 'deny'],
  ['bash-n-protected-folder', ['bash', '-n', '.ssh/hook.sh'], 'deny'],
  ['bash-n-absolute-system', ['bash', '-n', '/etc/profile'], 'deny'],
  ['dash-n', ['dash', '-n', script], 'deny'],
];

export function shellSyntaxCheckCases() {
  return {schema_version: 1, cases: profiles.flatMap(profile => [
    ...allowed.map(([name, argv]) => ({name: `shell-syntax-${name}-${profile}`, profile, argv, expected: 'allow'})),
    ...unchanged.map(([name, argv, expected]) => ({name: `shell-syntax-${name}-${profile}`, profile, argv, expected})),
  ])};
}

// The rule each allowed case applies, by case name without the profile suffix.
export const appliedRule = Object.fromEntries(allowed.map(([name, , rule]) => [`shell-syntax-${name}`, rule]));
