const deny = 'deny';
const anyArguments = {kind: 'any'};
const executables = names => ({one_of: names.flatMap(name => [name, `/bin/${name}`, `/usr/bin/${name}`])});

function refuse(rule, message) {
  rule.decision = deny;
  rule.fallback = true;
  rule.reason = 'The pack could not establish this form’s effects.';
  rule.guidance = {message};
}

// Only options that affect operand parsing or introduce an effect belong here.
const readerOptions = {
  cat: {},
  head: {values: ['-c', '-n', '--bytes', '--lines']},
  tail: {
    values: ['-b', '-c', '-n', '--blocks', '--bytes', '--lines', '--pid', '--sleep-interval', '--max-unchanged-stats'],
    flags: ['-F', '--retry'], optional_values: ['--follow'],
    forbid: ['-F', '--retry', '--follow'],
  },
  // GNU wc's file list can name files that are absent from the argument list.
  wc: {values: ['--total', '--files0-from'], forbid: ['--files0-from']},
  cut: {values: ['-b', '-c', '-d', '-f', '--bytes', '--characters', '--delimiter', '--fields', '--output-delimiter']},
  sort: {
    values: ['-k', '-t', '-S', '--key', '--field-separator', '--buffer-size', '--batch-size', '--parallel', '--sort',
      '-o', '-T', '--output', '--temporary-directory', '--random-source', '--compress-program', '--files0-from'],
    optional_values: ['--check'],
    forbid: ['-o', '-T', '--output', '--temporary-directory', '--random-source', '--compress-program', '--files0-from'],
  },
};

function checkReaderOperands(rules) {
  for (const [name, options] of Object.entries(readerOptions)) {
    const read = rules.get(`read-${name}`);
    const path = read.requirements.targets.all;
    const grammar = {
      kind: 'options', prefix: [], flags: [], values: [], operands: true, unknown_options: 'skip', ...options,
    };
    // Retain the existing rules for portable forms, including a literal `-`
    // stream operand. A failed supplemental grammar must not shadow them.
    const extra = {
      id: `read-${name}-checked-operands`,
      conditions: {domain: 'argv', executable: read.conditions.executable, arguments: grammar,
        argument_paths: {grammar, operands: {path}}},
      decision: 'allow',
    };
    rules.set(extra.id, extra);
  }
}

function checkArtifactReaders(rules) {
  const path = rules.get('read-cat').requirements.targets.all;
  const file = {match: {regex: '^[^-].*$'}};
  const number = {regex: '^[+-]?(?:[0-9]+|0[xX][0-9a-fA-F]+)$'};
  const numeric = name => ({name, match: number});
  const readers = [
    ['shasum', {
      flags: ['-b', '-p', '-t', '-U', '-0', '--binary', '--portable', '--text', '--UNIVERSAL', '--BITS', '--tag'],
      values: ['-a', '--algorithm'].map(name => ({name, match: {regex: '^[0-9]+(?:[/][0-9]+)?$'}})),
      operands: file,
    }, ['PERL5OPT', 'PERL5LIB', 'PERLLIB', 'PERL_USE_UNSAFE_INC'],
    'Hash explicit approved files or standard input.'],
    // xxd stops parsing options at the first file and treats a second
    // operand as an output file, even when its name looks like a flag.
    ['xxd', {
      flags: ['-a', '-b', '-E', '-e', '-i', '-p', '-u'],
      values: ['-c', '-g', '-l', '-s'].map(numeric), parse: 'stop_at_operand', short_clusters: false,
      operands: {...file, max: 1},
    }, [], 'Render standard input or one explicit approved file as a hex dump on stdout.'],
  ];
  for (const [name, options, environment, reason] of readers) {
    const grammar = {kind: 'options', prefix: [], ...options};
    const id = `read-${name}-artifact`;
    rules.set(id, {
      id, decision: 'allow', reason,
      conditions: {
        domain: 'argv', executable: executables([name]), arguments: grammar,
        argument_paths: {grammar, operands: {path, kind: 'file'}},
        ...(environment.length ? {environment: {unset_or_empty: environment}} : {}),
      },
    });
  }
}

// Shield 0.64 models `ls -R` as a read of the listed trees: visible descendants,
// or every existing one with -a/-A. Protected entries below an operand block it.
function allowRecursiveListing(rules) {
  const {flags} = rules.get('read-ls').requirements.arguments;
  if (!flags.includes('-R')) flags.splice(flags.indexOf('-r') + 1, 0, '-R');
}

function reviewEffects(rules, id, executable, argumentsRule, reason) {
  rules.set(id, {
    id, conditions: {domain: 'argv', executable, arguments: argumentsRule}, decision: 'ask', fallback: true, reason,
  });
}

const prefix = (...values) => ({kind: 'prefix', values});
const risk = (...any_of) => ({kind: 'risk_tokens', prefix: [], any_of});

function blockReaderEffects(rules) {
  for (const [name, selector, message] of [
    ['wc', {regex: '--libxo(?:[:=].*)?'}, 'Use wc’s ordinary count options. libxo can load an encoder before normal option parsing.'],
    ['tail', {regex: '[+-][0-9]+[lbc]?F'}, 'Use a one-time read or follow an open descriptor. Rotating log names can resolve to new paths.'],
  ]) {
    const id = `block-${name}-indirect-effect`;
    rules.set(id, {id, conditions: {domain: 'argv', executable: executables([name]), arguments: risk(selector)},
      decision: deny, guidance: {message}});
  }
  const read = rules.get('read-sort-checked-operands');
  const grammar = {...read.conditions.arguments, require_any: ['-o', '--output'],
    forbid: read.conditions.arguments.forbid.filter(flag => !['-o', '--output'].includes(flag))};
  const outputPath = rules.get('write-tee').requirements.targets.all;
  const id = 'review-sort-output';
  rules.set(id, {id, conditions: {...read.conditions, arguments: grammar,
    argument_paths: {...read.conditions.argument_paths, grammar,
      options: {'-o': {path: outputPath}, '--output': {path: outputPath}}}},
    decision: 'ask', reason: 'Sort can overwrite the specified output file.'});
}

// tar options that run a program, contact a host, follow links out of the
// checked trees, read an unchecked file list or write or delete other files.
// GNU `-H FORMAT` is bsdtar's link-following `-H`, so both spellings stay out.
// A forbidden option is still declared with its arity so the rest parses.
const tarEffectValues = ['-I', '--use-compress-program', '--to-command', '--checkpoint-action', '--rsh-command',
  '--rmt-command', '-F', '--info-script', '--new-volume-script', '-g', '--listed-incremental', '--index-file',
  '--volno-file', '-T', '--files-from', '-X', '--exclude-from', '-C', '--directory'];
const tarEffectFlags = ['--remove-files', '-M', '--multi-volume', '-P', '--absolute-names', '-h', '-L', '-H',
  '--dereference'];
const tarModes = ['-c', '--create', '-t', '--list', '-x', '--extract', '--get', '-r', '--append', '-u', '--update',
  '-A', '--catenate', '--concatenate', '--delete', '-d', '--diff', '--compare'];

// Digest tools read the named files, or standard input, and print a digest.
// Output and algorithm options need no listing; only those taking a value are
// declared so their values are not read as files. A check list names files the
// arguments do not, so --check is refused.
const digestTools = ['sha1sum', 'sha224sum', 'sha256sum', 'sha384sum', 'sha512sum', 'md5sum', 'b2sum', 'cksum', 'md5'];
function addDigestReaders(rules) {
  const path = rules.get('read-cat').requirements.targets.all;
  const grammar = {kind: 'options', prefix: [], flags: ['-c', '--check'],
    values: ['-a', '--algorithm', '-l', '--length', '-s'], operands: true, unknown_options: 'skip', forbid: ['-c', '--check']};
  rules.set('read-digest', {id: 'read-digest', decision: 'allow', reason: 'Print digests of explicit approved files or standard input.',
    conditions: {domain: 'argv', executable: executables(digestTools), arguments: grammar,
      argument_paths: {grammar, operands: {path, kind: 'file'}}}});
}

// BSD `ls -T` prints full timestamps and `-D FORMAT` formats them. Shield 0.66
// models `-D FORMAT` only when FORMAT names no existing path, since GNU `ls -D`
// takes no value and would list that path instead.
function allowListingTimestamps(rules) {
  const listing = rules.get('read-ls').requirements.arguments;
  if (!listing.flags.includes('-T')) listing.flags.splice(listing.flags.indexOf('-t') + 1, 0, '-T');
  if (!listing.values.includes('-D')) listing.values.push('-D');
}

// Baseline 0.21.4: archives, digest readers and listing timestamps.
export function applyEffects0214(pack) {
  applyArchivePolicy(pack);
  const rules = new Map(pack.rules.map(rule => [rule.id, rule]));
  addDigestReaders(rules);
  allowListingTimestamps(rules);
  pack.rules = [...rules.values()];
  pack.engines.shield = '>=0.66.0, <1.0.0';
  return pack;
}

// Archive creation reads each member tree and writes the archive; a listing
// reads the archive. Extraction writes members into the working folder.
export function applyArchivePolicy(pack) {
  const rules = new Map(pack.rules.map(rule => [rule.id, rule]));
  const readPath = rules.get('read-cat').requirements.targets.all;
  const writePath = rules.get('write-tee').requirements.targets.all;
  // GNU tar reads `host:path` as a remote archive reached through rsh.
  const archive = {name: '-f', match: {regex: '^[^:]+$'}};
  const tar = executables(['tar', 'gtar', 'bsdtar']);
  const grammar = mode => ({
    kind: 'options', prefix: [], unknown_options: 'skip',
    flags: ['-v', '-z', '-j', '-J', '-a', '-p', '-k', '-m', '-O', '-S', '-W', ...tarModes, ...tarEffectFlags],
    values: [archive, '-b', '-s', '--format', '--exclude', '--transform', '--strip-components', '--mtime',
      '--owner', '--group', '--mode', '--options', '-V', '--label', '--blocking-factor', ...tarEffectValues],
    // A bsdtar `@ARCHIVE` operand is checked as the archive it reads.
    operands: true,
    require_any: mode, require_all: ['-f'],
    forbid: [...tarEffectValues, ...tarEffectFlags, ...tarModes.filter(name => !mode.includes(name))],
  });
  const create = grammar(['-c', '--create']);
  rules.set('archive-tar-create', {
    id: 'archive-tar-create', decision: 'allow',
    reason: 'Archive approved readable files and folders into an approved writable archive.',
    conditions: {domain: 'argv', executable: tar, arguments: create,
      argument_paths: {grammar: create, operands: {path: readPath, recursive: true}, options: {'-f': {path: writePath}}}},
  });
  const list = grammar(['-t', '--list']);
  rules.set('archive-tar-list', {
    id: 'archive-tar-list', decision: 'allow', reason: 'List the members of an approved readable archive.',
    conditions: {domain: 'argv', executable: tar, arguments: list,
      argument_paths: {grammar: list, options: {'-f': {path: readPath, kind: 'file'}}}},
  });
  // Extraction review names file replacement, not program execution.
  rules.set('block-tar-program', {
    id: 'block-tar-program', decision: deny,
    conditions: {domain: 'argv', executable: tar, arguments: risk('-I', '--use-compress-program', '--to-command',
      '--checkpoint-action', '--rsh-command', '--rmt-command', '-F', '--info-script', '--new-volume-script',
      {regex: '-I.+|--(?:use-compress-program|to-command|checkpoint-action|rsh-command|rmt-command|info-script|new-volume-script)=.*'})},
    guidance: {message: 'Use tar’s built-in compression and plain extraction. Options that run another program need a scoped project rule.'},
  });
  reviewEffects(rules, 'archive-tar-extract', tar,
    risk('--extract', '--get', {regex: '-[A-Za-z]*x[A-Za-z]*'}),
    'Extracts archive members into the working folder or the -C folder and can replace existing files.');
  pack.rules = [...rules.values()];
  return pack;
}

export function applyEffectPolicy(pack) {
  const rules = new Map(pack.rules.map(rule => [rule.id, rule]));
  checkReaderOperands(rules);
  checkArtifactReaders(rules);
  blockReaderEffects(rules);
  allowRecursiveListing(rules);

  refuse(rules.get('shared-unsupported-cat'), 'Use explicit approved files. Expand file lists first and use a one-time read for rotating logs.');
  refuse(rules.get('review-sort'), 'Use explicit approved input files and stdout. Use checked shell redirection for an output file.');
  refuse(rules.get('review-uniq'), 'Use stdin or one approved input file. Use checked shell redirection for an output file.');
  refuse(rules.get('review-cut'), 'Use explicit approved input files or a checked stdin source.');
  refuse(rules.get('shared-review-rg'), 'Use an approved path and a form that exposes its inputs and outputs.');
  refuse(rules.get('review-awk'), 'Use a supported inline awk program with explicit approved file operands.');
  refuse(rules.get('review-sed'), 'Use a supported inline sed expression and explicit approved files.');
  refuse(rules.get('shared-review-npm'), 'Use a supported package operation or add a scoped project rule for the command.');
  refuse(rules.get('shared-review-uv'), 'Use a supported build or package operation or add a scoped project rule.');
  refuse(rules.get('review-make'), 'Use the project makefile and a checked working directory or add a scoped project rule.');
  refuse(rules.get('shared-review-chmod'), 'Name the permission or ownership change and explicit approved files.');

  // Keep the stock curl rule identity for checked container fetches.
  rules.get('shared-review-curl').conditions.arguments = risk('-K', '--config', '--url', '--proxy', '-x',
    {regex: '-[Kx].+|--(?:config|url|proxy)=.+|[^-].*(?:://|\\.[A-Za-z]{2,}|localhost|127\\.0\\.0\\.1).*|(?:localhost|127\\.0\\.0\\.1)(?::.*)?'});
  rules.get('shared-review-ssh').conditions.arguments = risk('--daemon',
    {regex: '[^-].*|--(?:files-from|rsync-path|password-file|log-file|filter)=.+|-[eF].+'});
  rules.get('review-gh').conditions.arguments = prefix({one_of: [
    'api', 'auth', 'pr', 'issue', 'repo', 'release', 'run', 'workflow', 'secret', 'variable', 'gist', 'extension', 'codespace',
  ]});
  const interpreters = rules.get('shared-review-node');
  interpreters.conditions.arguments = prefix({regex: '-|[^-].*|-[cempr].*|--(?:eval|print|require|import)(?:=.+)?'});
  reviewEffects(rules, 'interpreter-stdin', interpreters.conditions.executable, {kind: 'exact', values: []},
    'Runs a program read from standard input or starts an interactive interpreter.');
  rules.get('review-npx').conditions.arguments = risk('-p', '--package', '-c', '--call',
    {regex: '[^-].*|-[pc].+|--(?:package|call)=.+'});

  rules.get('process-review').conditions.arguments = prefix({regex: '-[AaeopuxgUt].*|[auxefl]+|[0-9]+'});
  reviewEffects(rules, 'process-default-columns', executables(['ps']), {kind: 'exact', values: []},
    'Default process columns can expose command arguments.');
  rules.get('review-privilege').conditions.arguments = risk('-i', '-s', '--login', '--shell', {regex: '[^-].*'});
  reviewEffects(rules, 'su-default-shell', executables(['su']), {kind: 'exact', values: []},
    'Starts a shell as another user.');
  refuse(rules.get('shared-review-docker'), 'Use an identified container or cloud operation and a reviewed target, or select the tool’s permission pack.');
  reviewEffects(rules, 'docker-operation', executables(['docker']),
    prefix({one_of: ['attach', 'build', 'compose', 'container', 'context', 'create', 'exec', 'image', 'info', 'inspect',
      'kill', 'login', 'logout', 'logs', 'network', 'ps', 'pull', 'push', 'restart', 'rm', 'rmi', 'run', 'start', 'stop', 'system', 'volume']}),
    'Accesses Docker resources or runs container code.');
  // Explicit daemon selection stays reviewable even when it precedes a verb.
  reviewEffects(rules, 'docker-daemon-selection', executables(['docker']), risk('-H', '--host', '--context',
    {regex: '-H.+|--(?:host|context)=.+'}), 'Selects a Docker daemon outside the default context.');
  reviewEffects(rules, 'kubectl-operation', executables(['kubectl']),
    prefix({one_of: ['apply', 'create', 'delete', 'edit', 'exec', 'patch', 'port-forward', 'rollout', 'scale']}),
    'Changes or connects to workloads on a Kubernetes cluster.');
  reviewEffects(rules, 'terraform-operation', executables(['terraform', 'tofu']),
    prefix({one_of: ['apply', 'import', 'init', 'plan', 'refresh', 'state']}),
    'Accesses infrastructure state or provider programs and may change remote resources.');

  reviewEffects(rules, 'package-manager-publish-or-execute', executables(['npm', 'pnpm', 'yarn']),
    prefix({one_of: ['install', 'i', 'add', 'ci', 'update', 'upgrade', 'rebuild', 'exec', 'dlx', 'publish', 'unpublish', 'run', 'run-script', 'create']}),
    'Installs or runs package code, or changes published packages.');
  reviewEffects(rules, 'uv-execute-or-install', executables(['uv']),
    prefix({one_of: ['run', 'sync', 'add', 'remove', 'pip', 'tool', 'publish']}),
    'Resolves, installs, publishes or executes package code.');
  reviewEffects(rules, 'cargo-publish-or-install', executables(['cargo']),
    prefix({one_of: ['install', 'uninstall', 'publish', 'yank', 'run']}),
    'Runs package code or changes installed or published packages.');
  reviewEffects(rules, 'go-install-or-update', executables(['go']), prefix({one_of: ['install', 'get']}),
    'Downloads dependencies or updates installed binaries.');
  reviewEffects(rules, 'make-load-file', executables(['make']), risk('-f', '--file', '--makefile', '--eval',
    {regex: '-[fE].+|--(?:file|makefile|eval)=.+'}), 'Loads or evaluates an explicit makefile or make expression.');
  reviewEffects(rules, 'awk-load-program', executables(['awk']), risk('-f', '--file', '-i', '--include', '-l', '--load',
    {regex: '-[fil].+|--(?:file|include|load)=.+'}), 'Loads an awk program or extension from another file.');
  reviewEffects(rules, 'sed-load-program', executables(['sed']), risk('-f', '--file', {regex: '-f.+|--file=.+'}),
    'Executes a sed script from another file.');
  reviewEffects(rules, 'sed-execute-program', executables(['sed']), risk(
    {regex: '(?s)(?:^|.*[;\\n]|.*/)[ \\t]*e(?:[ \\t].*|$)|(?s).*s/[^/]+/[^/]*/[0-9gpiImM]*e[0-9gpiImM]*'}),
    'The sed expression can execute a shell command.');
  reviewEffects(rules, 'jq-load-or-read-environment', executables(['jq']), risk(
    '-f', '--from-file', '-L', '--rawfile', '--slurpfile', {regex: '(?s).*(?:\\$ENV\\b|\\benv\\b|^\\s*(?:import|include)\\s).*'}),
    'The jq operation can read environment variables or load files outside its explicit input.');

  // These operations previously reached the engine's unmatched Ask even when
  // the argument was malformed. Give the real effects their own review rules.
  reviewEffects(rules, 'date-change-clock', executables(['date']),
    prefix({regex: '-s.*|--set(?:=.+)?|[0-9]{8,12}(?:\\.[0-9]{2})?'}),
    'Changes the system clock.');
  reviewEffects(rules, 'pgrep-read-extra-process-data', executables(['pgrep']),
    risk('-a', '--list-full', '-F', '--pidfile', {regex: '-F.+|--pidfile=.+'}), 'Reads full process arguments or loads an explicit PID file.');
  reviewEffects(rules, 'ipconfig-change-interface', {one_of: ['ipconfig', '/usr/sbin/ipconfig']},
    prefix({one_of: ['set', 'setverbose', '/release', '/release6', '/renew', '/renew6', '/flushdns', '/registerdns']}),
    'Changes network interface or DNS state.');

  // Same-rank pack decisions prefer Deny. Exclude rules whose deliberate
  // identity-wide decision must still apply, including read/write models with
  // possibly empty arguments. More specific rules override this fallback.
  const identityWide = [...rules.values()].filter(rule =>
    rule.conditions.domain === 'argv' && !rule.requirements &&
    (!rule.conditions.arguments || rule.conditions.arguments.kind === 'any') &&
    (typeof rule.decision === 'object' || rule.decision !== deny));
  const names = identityWide.flatMap(({conditions: {executable}}) => executable.one_of ??
    (typeof executable === 'string' ? [executable] : []));
  rules.set('unclassified-argv', {
    id: 'unclassified-argv',
    conditions: {domain: 'argv', executable: {not: {one_of: [...new Set(names)].sort()}}, arguments: anyArguments},
    decision: deny, fallback: true,
    reason: 'No installed baseline rule established the effects of this command form.',
    guidance: {message: 'Use a supported form, select the tool’s permission pack, or define a scoped project rule.'},
  });

  pack.rules = [...rules.values()];
  pack.capabilities = [...new Set([...pack.capabilities, 'argument-paths-v1', 'argument-path-file-kind-v1',
    'environment-unset-or-empty-v1', 'unknown-options-v1'])].sort();
  return pack;
}
