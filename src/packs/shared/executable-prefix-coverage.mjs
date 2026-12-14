// CLI names are distinct from a subcommand catalog (for example Git's).
export const legacyBasenamePrefix = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/;
export function executableBasename(name) {
  return typeof name === 'string' && name.length > 0 && Buffer.byteLength(name) <= 128
    && (name === ':' || !name.startsWith('.') && !name.startsWith('~')
      && !/[/\\:\s\x00-\x1f\x7f-\x9f]/u.test(name));
}

function literalNames(selector) {
  if (typeof selector === 'string') return [selector];
  if (selector?.one_of) return selector.one_of;
  if (typeof selector?.exact === 'string') return [selector.exact];
  return [];
}

export function declaredExecutables(pack, inventory) {
  const argv = pack.rules.filter(rule => rule.conditions.domain === 'argv');
  const names = new Set(argv.flatMap(rule => literalNames(rule.conditions.executable))
    .filter(name => !/[\\/]/.test(name)));
  // A rule_ids association identifies a CLI inventory; Git's command catalog
  // has categories instead and describes words after `git`, not executables.
  const commands = inventory.commands.filter(command => Array.isArray(command.rule_ids)).map(command => command.name);
  for (const name of commands) if (!/[\\/]/.test(name)) names.add(name);
  // Regex-owned Windows launcher aliases may not have separate inventory rows.
  // This recognizes declarations only; Rust remains the policy evaluator.
  for (const rule of argv) if (!rule.fallback && rule.conditions.executable?.regex) {
    let pattern;
    try { pattern = new RegExp(`^(?:${rule.conditions.executable.regex})$`); } catch { continue; }
    for (const name of commands.filter(name => legacyBasenamePrefix.test(name))) for (const suffix of ['.exe', '.cmd', '.bat']) {
      if (!rule.conditions.executable.regex.replaceAll('\\.', '.').includes(name)) continue;
      if (pattern.test(name + suffix)) names.add(name + suffix);
    }
  }
  return [...names].sort();
}

export function prefixCoverage(pack, inventory) {
  const commands = declaredExecutables(pack, inventory);
  const prefixes = pack.codex_executable_prefixes?.map(([name]) => name) ?? [];
  return {commands, prefixes,
    missing: commands.filter(name => executableBasename(name) && !prefixes.includes(name)),
    unsupported: commands.filter(name => !executableBasename(name))};
}

export function completeExecutablePrefixes(pack, inventory) {
  const {missing, unsupported} = prefixCoverage(pack, inventory);
  for (const name of unsupported)
    throw Error(`${pack.id}: executable ${JSON.stringify(name)} needs an explicit prefix-format decision`);
  pack.codex_executable_prefixes = [...pack.codex_executable_prefixes ?? [], ...missing.map(name => [name])];
  if (!pack.codex_executable_prefixes.length) return pack;
  const capabilities = new Set(pack.capabilities);
  capabilities.add('codex-executable-prefixes-v1');
  const extended = pack.codex_executable_prefixes.length > 16
    || pack.codex_executable_prefixes.some(([name]) => !legacyBasenamePrefix.test(name) && !name.startsWith('~/'));
  if (extended) capabilities.add('codex-executable-prefixes-v2');
  const home = pack.codex_executable_prefixes.some(([name]) => name.startsWith('~/'));
  if (home) capabilities.add('codex-home-executable-prefixes-v1');
  pack.capabilities = [...capabilities].sort();
  const minimum = extended ? 85 : home ? 81 : 79;
  const range = pack.engines.shield;
  const current = /^>=(\d+)\.(\d+)\.(\d+)(?:-[A-Za-z0-9.-]+)?, <1\.0\.0$/.exec(range);
  if (!current) throw Error(`${pack.id}: review Shield range before adding executable prefixes: ${range}`);
  if (Number(current[1]) === 0 && Number(current[2]) < minimum)
    pack.engines.shield = `>=0.${minimum}.0, <1.0.0`;
  return pack;
}
