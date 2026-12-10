import {resourceAliases, nestedAliases, topLevelCommands, hcloudOperations} from './inventory.mjs';

export const version = '0.1.0';
export const engine = '>=0.79.0, <1.0.0';
export const discoveryCommands = ['hcloud'];

const executable = {
  one_of: ['hcloud', 'hcloud.exe', '/usr/bin/hcloud', '/usr/local/bin/hcloud', '/opt/homebrew/bin/hcloud'],
};

const read = 'allow';
const mutate = 'ask';
const destroy = {loose: 'ask', recommended: 'ask', strict: 'deny'};
const override = {loose: 'ask', recommended: 'ask', strict: 'deny'};
const refuse = 'deny';

const identifier = {regex: '^.+$'};
const oneOperand = {match: identifier, min: 1, max: 1};
const twoOperands = {match: identifier, min: 2, max: 2};
const threeOperands = {match: identifier, min: 3, max: 3};

const res = name => resourceAliases[name] ? {one_of: [name, ...resourceAliases[name]]} : name;
const nested = (parent, child) => {
  const aliases = nestedAliases[`${parent} ${child}`];
  return aliases ? {one_of: [child, ...aliases]} : child;
};

// Persistent root flags in hetznercloud/cli v1.72.1 (pflag/Cobra).
// Boolean flags accept both `--flag` and `--flag=true|false` via optional_values.
const globalFlags = ['-h'];
const globalOptionalValues = ['--help', '--debug', '--no-experimental-warnings', '--quiet'];
const globalValues = ['--config', '--context', '--debug-file', '--endpoint', '--hetzner-endpoint', '--http-timeout', '--poll-interval'];
const globals = {
  flags: globalFlags,
  optional_values: globalOptionalValues,
  values: globalValues,
  interleaved: true,
};

const overrideOptions = ['--config', '--debug', '--debug-file', '--endpoint', '--hetzner-endpoint'];

// Standard output, filter and sorting options for `list` and `describe` commands.
const listValues = ['-o', '--output', '-l', '--selector', '-s', '--sort'];
const describeValues = ['-o', '--output'];

// Common value options declared in global context preconditions so `--context`
// scanning with unknown_options:'skip' does not misread short/long option values.
const contextGateValues = [
  '--config', '--debug-file', '--endpoint', '--hetzner-endpoint', '--http-timeout', '--poll-interval',
  '-o', '--output', '-l', '--selector', '-s', '--sort', '-t', '--type', '-a', '--architecture',
  '-p', '--port', '-u', '--user', '-X', '--method', '-d', '--data', '-v', '--value',
];

const protectedPaths = ['.shield', '.git', '.aws', '.ssh', '.env', '.mcp.json', '.codex', '.claude'];
const readPath = {
  path: {
    within: {root: 'read'},
    exclude: protectedPaths.map(path => ({root: 'project', path})),
  },
};
const writePath = {
  path: {
    within: {root: 'write'},
    exclude: protectedPaths.map(path => ({root: 'project', path})),
  },
};

const contextName = {regex: '^[A-Za-z0-9][A-Za-z0-9_.@+-]*$'};
const contextList = {type: 'list', items: {type: 'string', match: contextName, max_length: 128}, max_items: 32};

export const variables = {
  allowed_contexts: {
    ...contextList,
    description: 'The only hcloud CLI contexts agents may use. Commands that call the Hetzner API must name one with --context. A context also in blocked_contexts stays blocked. Leave unset when authenticating solely through HCLOUD_TOKEN without --context.',
    setup: {
      question: 'Allow only specific hcloud contexts?',
      unset: 'Any context',
      value: 'Only these contexts',
      placeholder: 'acme-ci, acme-staging',
    },
  },
  blocked_contexts: {
    ...contextList,
    description: 'hcloud CLI contexts agents must never use. Commands that call the Hetzner API must name another context with --context.',
    setup: {
      question: 'Block specific hcloud contexts?',
      unset: 'No blocked contexts',
      value: 'Block these contexts',
      placeholder: 'acme-production',
    },
  },
};

export const codeVariables = [
  {name: 'HCLOUD_TOKEN', reason: 'Overrides the Hetzner Cloud API token.'},
  {name: 'HCLOUD_CONFIG', reason: 'Changes the hcloud CLI configuration file path.'},
  {name: 'HCLOUD_CONTEXT', reason: 'Selects a different hcloud CLI context.'},
  {name: 'HCLOUD_ENDPOINT', reason: 'Overrides the Hetzner Cloud API endpoint URL.'},
  {name: 'HETZNER_ENDPOINT', reason: 'Overrides the Hetzner API endpoint URL.'},
  {name: 'HCLOUD_DEBUG', reason: 'Enables HTTP debug logging.'},
  {name: 'HCLOUD_DEBUG_FILE', reason: 'Writes HTTP debug logs to a local file.'},
];

const allTopLevelWords = [...new Set([
  ...topLevelCommands,
  ...Object.values(resourceAliases).flat(),
])].sort();

const secondLevelHelpWords = [...new Set([
  ...hcloudOperations.map(op => op.split(' ')).filter(parts => parts.length >= 2).map(parts => parts[1]),
  ...Object.values(nestedAliases).flat(),
])].sort();

const thirdLevelParents = ['model', 'models', 'token', 'tokens', 'token-type', 'token-types',
  'snapshot', 'snapshots', 'subaccount', 'subaccounts', 'rrset', 'record', 'records'];
const thirdLevelHelpWords = [...new Set(
  hcloudOperations.map(op => op.split(' ')).filter(parts => parts.length === 3).map(parts => parts[2]),
)].sort();

function rule(id, arguments_, decision, reason) {
  return {id, decision, reason, conditions: {domain: 'argv', executable, arguments: arguments_}};
}

function inspect(id, prefix, {flags = [], optionalValues = [], values = [], operands = false, forbid = []} = {},
  reason = 'Read Hetzner Cloud resource metadata.') {
  return rule(id, {
    kind: 'options',
    prefix,
    leading: globals,
    flags: [...new Set([...globalFlags, ...flags])],
    optional_values: [...new Set([...globalOptionalValues, ...optionalValues])],
    values: [...new Set([...globalValues, ...values])],
    operands,
    forbid: [...new Set([...overrideOptions, ...forbid])],
  }, read, reason);
}

function listRule(id, prefix, extra = {}) {
  return inspect(id, [...prefix, 'list'], {
    flags: extra.flags,
    optionalValues: extra.optionalValues,
    values: [...listValues, ...(extra.values ?? [])],
    operands: extra.operands ?? false,
  }, extra.reason ?? 'List Hetzner Cloud resources.');
}

function describeRule(id, prefix, extra = {}) {
  return inspect(id, [...prefix, 'describe'], {
    flags: extra.flags,
    optionalValues: extra.optionalValues,
    values: [...describeValues, ...(extra.values ?? [])],
    operands: extra.operands ?? oneOperand,
  }, extra.reason ?? 'Describe a Hetzner Cloud resource.');
}

function prefixRule(id, values, decision, reason) {
  return rule(id, {kind: 'prefix', values, leading: globals}, decision, reason);
}

function filePrecondition(id, prefix, {option, grammar, allowStdin = true, message}) {
  const trigger = {
    kind: 'options',
    prefix,
    leading: globals,
    flags: grammar.flags,
    optional_values: grammar.optional_values,
    values: grammar.values,
    operands: true,
    unknown_options: 'skip',
    require_any: [option],
  };
  const checked = {
    argument_paths: {
      grammar: {
        kind: 'options',
        prefix,
        leading: globals,
        flags: grammar.flags,
        optional_values: grammar.optional_values,
        values: grammar.values,
        operands: grammar.operands,
      },
      options: {[option]: readPath},
    },
  };
  const stdin = allowStdin ? [{
    arguments: {
      kind: 'options',
      prefix,
      leading: globals,
      flags: grammar.flags,
      optional_values: grammar.optional_values,
      values: grammar.values.map(item => item === option ? {name: option, match: {exact: '-'}} : item),
      operands: grammar.operands,
      require_all: [option],
    },
  }] : [];
  return {
    id,
    conditions: {domain: 'argv', executable, arguments: trigger},
    requires_any: [checked, ...stdin],
    on_unmet: {decision: 'deny', message},
  };
}

function localExemptions(contextMatch) {
  const safeLeading = {
    flags: globalFlags,
    optional_values: globalOptionalValues,
    values: contextMatch
      ? globalValues.map(name => name === '--context' ? {name: '--context', match: contextMatch} : name)
      : globalValues,
    interleaved: true,
  };
  const baseValues = safeLeading.values;
  const localOpt = (prefix, {flags = [], optionalValues = [], values = [], operands = false, forbid = ['--allow-sensitive']} = {}) => ({
    arguments: {
      kind: 'options',
      prefix,
      leading: safeLeading,
      flags: [...new Set([...globalFlags, ...flags])],
      optional_values: [...new Set([...globalOptionalValues, ...optionalValues])],
      values: [...new Set([...baseValues, ...values])],
      operands,
      ...(forbid.length ? {forbid} : {}),
    },
  });
  return [
    {arguments: {kind: 'exact', values: ['--help']}},
    {arguments: {kind: 'exact', values: ['-h']}},
    {arguments: {kind: 'sequence', prefix: ['help'], rest: {kind: 'each', match: {regex: '^[a-z][a-z-]*$'}, max: 4}}},
    {arguments: {kind: 'sequence', prefix: [{one_of: allTopLevelWords}], rest: {kind: 'each', match: {one_of: ['--help', '-h']}, min: 1, max: 1}}},
    {arguments: {kind: 'sequence', prefix: [{one_of: allTopLevelWords}, {one_of: secondLevelHelpWords}], rest: {kind: 'each', match: {one_of: ['--help', '-h']}, min: 1, max: 1}}},
    {arguments: {kind: 'sequence', prefix: [{one_of: ['inference', 'storage-box', 'storage-boxes', 'zone', 'dns', 'zones']}, {one_of: thirdLevelParents}, {one_of: thirdLevelHelpWords}], rest: {kind: 'each', match: {one_of: ['--help', '-h']}, min: 1, max: 1}}},
    localOpt(['version'], {optionalValues: ['--long'], forbid: []}),
    localOpt(['context', 'active'], {forbid: []}),
    localOpt(['context', 'list'], {optionalValues: ['--allow-sensitive'], values: ['-o', '--output']}),
    localOpt(['config', 'list'], {flags: ['-a', '-g'], optionalValues: ['--all', '--global', '--allow-sensitive'], values: ['-o', '--output']}),
    localOpt(['config', 'get'], {optionalValues: ['--global', '--allow-sensitive'], operands: oneOperand}),
  ];
}

function buildPreconditions() {
  const serverCreateGrammar = {
    flags: globalFlags,
    optional_values: [...globalOptionalValues, '--allow-deprecated-image', '--automount', '--enable-backup',
      '--start-after-create', '--without-ipv4', '--without-ipv6'],
    values: [...globalValues, '--datacenter', '--enable-protection', '--firewall', '--image', '--label',
      '--location', '--name', '--network', '-o', '--output', '--placement-group', '--primary-ipv4',
      '--primary-ipv6', '--ssh-key', '--type', '--user-data-from-file', '--volume'],
    operands: false,
  };
  const serverRebuildGrammar = {
    flags: globalFlags,
    optional_values: [...globalOptionalValues, '--allow-deprecated-image'],
    values: [...globalValues, '--image', '--user-data-from-file'],
    operands: oneOperand,
  };
  const firewallCreateGrammar = {
    flags: globalFlags,
    optional_values: globalOptionalValues,
    values: [...globalValues, '--label', '--name', '-o', '--output', '--rules-file'],
    operands: false,
  };
  const firewallReplaceGrammar = {
    flags: globalFlags,
    optional_values: globalOptionalValues,
    values: [...globalValues, '--rules-file'],
    operands: oneOperand,
  };
  const sshKeyCreateGrammar = {
    flags: globalFlags,
    optional_values: globalOptionalValues,
    values: [...globalValues, '--label', '--name', '-o', '--output', '--public-key', '--public-key-from-file'],
    operands: false,
  };
  const certCreateGrammar = {
    flags: globalFlags,
    optional_values: globalOptionalValues,
    values: [...globalValues, '--cert-file', '--domain', '--key-file', '--label', '--name', '-o', '--output', '-t', '--type'],
    operands: false,
  };
  const zoneCreateGrammar = {
    flags: globalFlags,
    optional_values: globalOptionalValues,
    values: [...globalValues, '--enable-protection', '--label', '--mode', '--name', '-o', '--output',
      '--primary-nameservers-file', '--ttl', '--zonefile'],
    operands: false,
  };
  const zonePrimaryNsGrammar = {
    flags: globalFlags,
    optional_values: globalOptionalValues,
    values: [...globalValues, '--primary-nameservers-file'],
    operands: oneOperand,
  };
  const zoneImportGrammar = {
    flags: globalFlags,
    optional_values: globalOptionalValues,
    values: [...globalValues, '-o', '--output', '--zonefile'],
    operands: oneOperand,
  };
  const zoneRecordsGrammar = {
    flags: globalFlags,
    optional_values: globalOptionalValues,
    values: [...globalValues, '--record', '--records-file', '--ttl'],
    operands: threeOperands,
  };
  const rrsetCreateGrammar = {
    flags: globalFlags,
    optional_values: globalOptionalValues,
    values: [...globalValues, '--label', '--name', '-o', '--output', '--record', '--records-file', '--ttl', '--type'],
    operands: oneOperand,
  };
  const screenshotGrammar = {
    flags: globalFlags,
    optional_values: [...globalOptionalValues, '--overwrite'],
    values: [...globalValues, '-o', '--output', '--timeout', '--watch'],
    operands: oneOperand,
  };

  // On `server create`, `--ssh-key` resolves a Hetzner key ID/name first and
  // falls back to reading a local file via os.ReadFile to match by fingerprint.
  // Accept simple key names/IDs (including comma-separated StringSlice lists
  // without paths or dotfiles) OR single file paths within approved read roots.
  const sshKeyNameOrIdList = {regex: '^[A-Za-z0-9][A-Za-z0-9._-]*(?:,[A-Za-z0-9][A-Za-z0-9._-]*)*$'};
  const serverCreateSshKey = {
    id: 'server-create-ssh-key-path',
    conditions: {
      domain: 'argv',
      executable,
      arguments: {
        kind: 'options',
        prefix: [res('server'), 'create'],
        leading: globals,
        flags: serverCreateGrammar.flags,
        optional_values: serverCreateGrammar.optional_values,
        values: serverCreateGrammar.values,
        operands: true,
        unknown_options: 'skip',
        require_any: ['--ssh-key'],
      },
    },
    requires_any: [
      {
        arguments: {
          kind: 'options',
          prefix: [res('server'), 'create'],
          leading: globals,
          flags: serverCreateGrammar.flags,
          optional_values: serverCreateGrammar.optional_values,
          values: serverCreateGrammar.values.map(item => item === '--ssh-key'
            ? {name: '--ssh-key', match: sshKeyNameOrIdList} : item),
          operands: false,
          require_all: ['--ssh-key'],
        },
      },
      {
        argument_paths: {
          grammar: {
            kind: 'options',
            prefix: [res('server'), 'create'],
            leading: globals,
            flags: serverCreateGrammar.flags,
            optional_values: serverCreateGrammar.optional_values,
            values: serverCreateGrammar.values.map(item => item === '--ssh-key'
              ? {name: '--ssh-key', match: {regex: '^[^,]+$'}} : item),
            operands: false,
            require_all: ['--ssh-key'],
          },
          options: {'--ssh-key': readPath},
        },
      },
    ],
    on_unmet: {
      decision: 'deny',
      message: 'Server --ssh-key must name a Hetzner SSH key ID/name or read a public key file inside approved read roots (away from protected folders).',
    },
  };

  // `server screenshot -o/--output` writes a PNG file (or `-` for stdout).
  const serverScreenshotOutput = {
    id: 'server-screenshot-output-path',
    conditions: {
      domain: 'argv',
      executable,
      arguments: {
        kind: 'options',
        prefix: [res('server'), 'screenshot'],
        leading: globals,
        flags: screenshotGrammar.flags,
        optional_values: screenshotGrammar.optional_values,
        values: screenshotGrammar.values,
        operands: true,
        unknown_options: 'skip',
        require_any: ['-o', '--output'],
      },
    },
    requires_any: [
      {
        argument_paths: {
          grammar: {
            kind: 'options',
            prefix: [res('server'), 'screenshot'],
            leading: globals,
            flags: screenshotGrammar.flags,
            optional_values: screenshotGrammar.optional_values,
            values: screenshotGrammar.values,
            operands: screenshotGrammar.operands,
          },
          options: {'-o': writePath, '--output': writePath},
        },
      },
      {
        arguments: {
          kind: 'options',
          prefix: [res('server'), 'screenshot'],
          leading: globals,
          flags: screenshotGrammar.flags,
          optional_values: screenshotGrammar.optional_values,
          values: screenshotGrammar.values.map(item => (item === '-o' || item === '--output')
            ? {name: item, match: {exact: '-'}} : item),
          operands: screenshotGrammar.operands,
          require_any: ['-o', '--output'],
        },
      },
    ],
    on_unmet: {
      decision: 'deny',
      message: 'Server screenshot output must write inside approved write roots (away from protected folders) or "-" for stdout.',
    },
  };

  const contextGate = (id, varName, match, message, alternative) => ({
    id,
    when: [{var: varName, set: true}],
    conditions: {domain: 'argv', executable, arguments: {kind: 'any'}},
    requires_any: [
      {
        arguments: {
          kind: 'options',
          prefix: [],
          flags: globalFlags,
          optional_values: globalOptionalValues,
          values: [...contextGateValues, {name: '--context', match}],
          operands: true,
          unknown_options: 'skip',
          require_all: ['--context'],
        },
      },
      ...localExemptions(varName === 'blocked_contexts' ? {not: {var: 'blocked_contexts'}} : undefined),
    ],
    on_unmet: {
      decision: 'deny',
      message,
      alternatives: [alternative],
    },
  });

  return [
    contextGate(
      'allowed-contexts',
      'allowed_contexts',
      {var: 'allowed_contexts'},
      'Agent hcloud commands must name one of these contexts with --context: {{allowed_contexts}}.',
      'Add --context with one of: {{allowed_contexts}}.',
    ),
    contextGate(
      'blocked-contexts',
      'blocked_contexts',
      {not: {var: 'blocked_contexts'}},
      'Agent hcloud commands must name a context with --context, and these contexts are blocked: {{blocked_contexts}}.',
      'Add --context with a context that is not blocked.',
    ),
    filePrecondition('server-create-user-data-file', [res('server'), 'create'], {
      option: '--user-data-from-file',
      grammar: serverCreateGrammar,
      message: 'Server --user-data-from-file must read files inside approved read roots (away from protected folders) or "-" for stdin.',
    }),
    filePrecondition('server-rebuild-user-data-file', [res('server'), 'rebuild'], {
      option: '--user-data-from-file',
      grammar: serverRebuildGrammar,
      message: 'Server --user-data-from-file must read files inside approved read roots (away from protected folders) or "-" for stdin.',
    }),
    serverCreateSshKey,
    filePrecondition('firewall-create-rules-file', [res('firewall'), 'create'], {
      option: '--rules-file',
      grammar: firewallCreateGrammar,
      message: 'Firewall --rules-file must read a file inside approved read roots (away from protected folders) or "-" for stdin.',
    }),
    filePrecondition('firewall-replace-rules-file', [res('firewall'), 'replace-rules'], {
      option: '--rules-file',
      grammar: firewallReplaceGrammar,
      message: 'Firewall --rules-file must read a file inside approved read roots (away from protected folders) or "-" for stdin.',
    }),
    filePrecondition('ssh-key-create-public-key-file', [res('ssh-key'), 'create'], {
      option: '--public-key-from-file',
      grammar: sshKeyCreateGrammar,
      message: 'SSH key --public-key-from-file must read a file inside approved read roots (away from protected folders) or "-" for stdin.',
    }),
    filePrecondition('certificate-create-cert-file', [res('certificate'), 'create'], {
      option: '--cert-file',
      grammar: certCreateGrammar,
      allowStdin: false,
      message: 'Certificate --cert-file must read a file inside approved read roots (away from protected folders).',
    }),
    filePrecondition('certificate-create-key-file', [res('certificate'), 'create'], {
      option: '--key-file',
      grammar: certCreateGrammar,
      allowStdin: false,
      message: 'Certificate --key-file must read a file inside approved read roots (away from protected folders).',
    }),
    filePrecondition('zone-create-primary-nameservers-file', [res('zone'), 'create'], {
      option: '--primary-nameservers-file',
      grammar: zoneCreateGrammar,
      message: 'Zone --primary-nameservers-file must read a file inside approved read roots (away from protected folders) or "-" for stdin.',
    }),
    filePrecondition('zone-create-zonefile', [res('zone'), 'create'], {
      option: '--zonefile',
      grammar: zoneCreateGrammar,
      message: 'Zone --zonefile must read a file inside approved read roots (away from protected folders) or "-" for stdin.',
    }),
    filePrecondition('zone-change-primary-nameservers-file', [res('zone'), 'change-primary-nameservers'], {
      option: '--primary-nameservers-file',
      grammar: zonePrimaryNsGrammar,
      message: 'Zone --primary-nameservers-file must read a file inside approved read roots (away from protected folders) or "-" for stdin.',
    }),
    filePrecondition('zone-import-zonefile', [res('zone'), 'import-zonefile'], {
      option: '--zonefile',
      grammar: zoneImportGrammar,
      message: 'Zone --zonefile must read a file inside approved read roots (away from protected folders) or "-" for stdin.',
    }),
    filePrecondition('zone-records-file', [res('zone'), {one_of: ['add-records', 'remove-records', 'set-records']}], {
      option: '--records-file',
      grammar: zoneRecordsGrammar,
      allowStdin: false,
      message: 'Zone --records-file must read a file inside approved read roots (away from protected folders).',
    }),
    filePrecondition('zone-rrset-create-records-file', [res('zone'), nested('zone', 'rrset'), 'create'], {
      option: '--records-file',
      grammar: rrsetCreateGrammar,
      allowStdin: false,
      message: 'Zone RRSet --records-file must read a file inside approved read roots (away from protected folders).',
    }),
    filePrecondition('zone-rrset-records-file', [res('zone'), nested('zone', 'rrset'), {one_of: ['add-records', 'remove-records', 'set-records']}], {
      option: '--records-file',
      grammar: zoneRecordsGrammar,
      allowStdin: false,
      message: 'Zone RRSet --records-file must read a file inside approved read roots (away from protected folders).',
    }),
    serverScreenshotOutput,
  ];
}

export function hcloudPack() {
  const rules = [
    // Built-in help and version (never call the Hetzner API).
    rule('info-help', {kind: 'exact', values: ['--help']}, read, 'Print built-in hcloud help.'),
    rule('info-help-short', {kind: 'exact', values: ['-h']}, read, 'Print built-in hcloud help.'),
    rule('help-command', {
      kind: 'sequence',
      prefix: ['help'],
      rest: {kind: 'each', match: {regex: '^[a-z][a-z-]*$'}, max: 4},
    }, read, 'Print built-in help for an hcloud command.'),
    rule('command-help-1', {
      kind: 'sequence',
      prefix: [{one_of: allTopLevelWords}],
      rest: {kind: 'each', match: {one_of: ['--help', '-h']}, min: 1, max: 1},
    }, read, 'Print built-in help for an hcloud resource or command.'),
    rule('command-help-2', {
      kind: 'sequence',
      prefix: [{one_of: allTopLevelWords}, {one_of: secondLevelHelpWords}],
      rest: {kind: 'each', match: {one_of: ['--help', '-h']}, min: 1, max: 1},
    }, read, 'Print built-in help for an hcloud subcommand.'),
    rule('command-help-3', {
      kind: 'sequence',
      prefix: [
        {one_of: ['inference', 'storage-box', 'storage-boxes', 'zone', 'dns', 'zones']},
        {one_of: thirdLevelParents},
        {one_of: thirdLevelHelpWords},
      ],
      rest: {kind: 'each', match: {one_of: ['--help', '-h']}, min: 1, max: 1},
    }, read, 'Print built-in help for a nested hcloud subcommand.'),
    inspect('version', ['version'], {optionalValues: ['--long']}, 'Print installed hcloud CLI version information.'),

    // Local context and non-sensitive configuration inspection.
    inspect('context-active', ['context', 'active'], {}, 'Print the active hcloud context name.'),
    inspect('context-list', ['context', 'list'], {optionalValues: ['--allow-sensitive'], values: ['-o', '--output'], forbid: ['--allow-sensitive']},
      'List configured hcloud context names without exposing tokens.'),
    inspect('config-list', ['config', 'list'], {flags: ['-a', '-g'], optionalValues: ['--all', '--global', '--allow-sensitive'], values: ['-o', '--output'], forbid: ['--allow-sensitive']},
      'List non-sensitive hcloud configuration values.'),
    inspect('config-get', ['config', 'get'], {optionalValues: ['--global', '--allow-sensitive'], operands: oneOperand, forbid: ['--allow-sensitive']},
      'Read a non-sensitive hcloud configuration value.'),

    // Read-only cloud resource inspection.
    inspect('all-list', ['all', 'list'], {optionalValues: ['--paid'], values: ['-o', '--output', '-l', '--selector']},
      'List resources in the active Hetzner Cloud project.'),

    listRule('server-list', [res('server')], {values: ['--status']}),
    describeRule('server-describe', [res('server')]),
    inspect('server-ip', [res('server'), 'ip'], {flags: ['-6'], optionalValues: ['--ipv6'], operands: oneOperand},
      'Print a server IP address.'),
    inspect('server-metrics', [res('server'), 'metrics'], {values: ['-o', '--output', '--start', '--end', '--type'], operands: oneOperand},
      'Read metrics for a Hetzner Cloud server.'),

    listRule('image-list', [res('image')], {values: ['-a', '--architecture', '-t', '--type']}),
    describeRule('image-describe', [res('image')], {values: ['-a', '--architecture']}),

    listRule('firewall-list', [res('firewall')]),
    describeRule('firewall-describe', [res('firewall')]),

    listRule('network-list', [res('network')]),
    describeRule('network-describe', [res('network')]),
    inspect('network-list-members', [res('network'), 'list-members'], {
      values: [...listValues, '--status', '--subnet', '--type'],
      operands: oneOperand,
    }, 'List members attached to a Hetzner Cloud network.'),

    listRule('ssh-key-list', [res('ssh-key')]),
    describeRule('ssh-key-describe', [res('ssh-key')]),

    listRule('location-list', [res('location')]),
    describeRule('location-describe', [res('location')]),

    listRule('datacenter-list', [res('datacenter')]),
    describeRule('datacenter-describe', [res('datacenter')]),

    listRule('server-type-list', ['server-type']),
    describeRule('server-type-describe', ['server-type']),

    listRule('primary-ip-list', [res('primary-ip')]),
    describeRule('primary-ip-describe', [res('primary-ip')]),

    listRule('floating-ip-list', [res('floating-ip')]),
    describeRule('floating-ip-describe', [res('floating-ip')]),

    listRule('volume-list', [res('volume')]),
    describeRule('volume-describe', [res('volume')]),

    listRule('load-balancer-list', [res('load-balancer')]),
    describeRule('load-balancer-describe', [res('load-balancer')], {optionalValues: ['--expand-targets']}),
    inspect('load-balancer-metrics', [res('load-balancer'), 'metrics'], {values: ['-o', '--output', '--start', '--end', '--type'], operands: oneOperand},
      'Read metrics for a Hetzner Cloud load balancer.'),

    listRule('load-balancer-type-list', ['load-balancer-type']),
    describeRule('load-balancer-type-describe', ['load-balancer-type']),

    listRule('certificate-list', [res('certificate')]),
    describeRule('certificate-describe', [res('certificate')]),

    listRule('placement-group-list', [res('placement-group')]),
    describeRule('placement-group-describe', [res('placement-group')]),

    listRule('iso-list', [res('iso')], {optionalValues: ['--include-architecture-wildcard'], values: ['--architecture', '--type']}),
    describeRule('iso-describe', [res('iso')]),

    listRule('storage-box-type-list', [res('storage-box-type')]),
    describeRule('storage-box-type-describe', [res('storage-box-type')]),

    listRule('storage-box-list', [res('storage-box')]),
    describeRule('storage-box-describe', [res('storage-box')]),
    inspect('storage-box-folders', [res('storage-box'), 'folders'], {values: ['-o', '--output', '--path'], operands: oneOperand},
      'List folders in a Hetzner Storage Box.'),
    listRule('storage-box-snapshot-list', [res('storage-box'), nested('storage-box', 'snapshot')], {
      optionalValues: ['--automatic'],
      operands: oneOperand,
    }),
    describeRule('storage-box-snapshot-describe', [res('storage-box'), nested('storage-box', 'snapshot')], {operands: twoOperands}),
    listRule('storage-box-subaccount-list', [res('storage-box'), nested('storage-box', 'subaccount')], {operands: oneOperand}),
    describeRule('storage-box-subaccount-describe', [res('storage-box'), nested('storage-box', 'subaccount')], {operands: twoOperands}),

    listRule('zone-list', [res('zone')], {values: ['--mode']}),
    describeRule('zone-describe', [res('zone')]),
    inspect('zone-export-zonefile', [res('zone'), 'export-zonefile'], {values: ['-o', '--output'], operands: oneOperand},
      'Print a DNS zone file to stdout.'),
    listRule('zone-rrset-list', [res('zone'), nested('zone', 'rrset')], {values: ['--type'], operands: oneOperand}),
    describeRule('zone-rrset-describe', [res('zone'), nested('zone', 'rrset')], {operands: threeOperands}),

    listRule('inference-model-list', ['inference', nested('inference', 'model')]),
    describeRule('inference-model-describe', ['inference', nested('inference', 'model')]),
    listRule('inference-token-type-list', ['inference', nested('inference', 'token-type')]),
    describeRule('inference-token-type-describe', ['inference', nested('inference', 'token-type')]),
    listRule('inference-token-list', ['inference', nested('inference', 'token')], {values: ['--type']}),
    describeRule('inference-token-describe', ['inference', nested('inference', 'token')]),
    inspect('inference-token-list-models', ['inference', nested('inference', 'token'), 'list-models'], {
      values: listValues,
      operands: oneOperand,
    }, 'List models available to a Hetzner Inference token.'),
    inspect('inference-token-describe-model', ['inference', nested('inference', 'token'), 'describe-model'], {
      values: describeValues,
      operands: twoOperands,
    }, 'Describe a model available to a Hetzner Inference token.'),

    // Credential exposure, token handling, and interactive remote access (Deny).
    rule('deny-allow-sensitive', {kind: 'risk_tokens', prefix: [], any_of: ['--allow-sensitive']}, refuse,
      'Refuse --allow-sensitive because it prints stored Hetzner API tokens in plaintext.'),
    prefixRule('deny-context-create', ['context', 'create'], refuse,
      'Refuse creating an hcloud context because it prompts for or reads an API token and stores it in local configuration.'),
    prefixRule('deny-server-ssh', [res('server'), 'ssh'], refuse,
      'Refuse hcloud server ssh because it opens interactive SSH access and runs arbitrary remote commands via local ssh.'),
    prefixRule('deny-server-request-console', [res('server'), 'request-console'], refuse,
      'Refuse requesting a server VNC console because hcloud prints the WebSocket URL and VNC password to stdout.'),
    prefixRule('deny-server-reset-password', [res('server'), 'reset-password'], refuse,
      'Refuse resetting a server root password because hcloud prints the new root password to stdout.'),
    prefixRule('deny-server-enable-rescue', [res('server'), 'enable-rescue'], refuse,
      'Refuse enabling server rescue mode because hcloud prints a rescue root password to stdout and exposes recovery access.'),
    prefixRule('deny-server-vnc-port-forward', [res('server'), 'vnc-port-forward'], refuse,
      'Refuse forwarding a server VNC console because it opens an unauthenticated local VNC listener.'),
    prefixRule('deny-inference-token-create', ['inference', nested('inference', 'token'), 'create'], refuse,
      'Refuse creating an Inference token because hcloud prints the secret API key to stdout.'),
    prefixRule('deny-storage-box-reset-password', [res('storage-box'), 'reset-password'], refuse,
      'Refuse resetting a Storage Box password via CLI arguments because credentials are exposed in the command line.'),
    prefixRule('deny-storage-box-subaccount-reset-password', [res('storage-box'), nested('storage-box', 'subaccount'), 'reset-password'], refuse,
      'Refuse resetting a Storage Box subaccount password via CLI arguments because credentials are exposed in the command line.'),

    // Resource creation, modification, power, attachment, label and protection changes (Ask).
    prefixRule('mutate-server-create', [res('server'), 'create'], mutate,
      'Review server creation, billing impact, attached resources and root password output when no SSH key is configured.'),
    prefixRule('mutate-server-power', [res('server'), {one_of: ['poweron', 'shutdown', 'reboot', 'poweroff', 'reset']}], mutate,
      'Review changing server power state.'),
    prefixRule('mutate-server', [res('server'), {one_of: [
      'update', 'change-type', 'create-image', 'add-label', 'remove-label',
      'enable-protection', 'disable-protection', 'enable-backup', 'disable-backup', 'disable-rescue',
      'attach-iso', 'detach-iso', 'attach-to-network', 'detach-from-network', 'change-alias-ips',
      'add-to-placement-group', 'remove-from-placement-group', 'set-rdns',
    ]}], mutate, 'Review server configuration, image, network, backup, label or protection changes.'),
    prefixRule('mutate-server-screenshot', [res('server'), 'screenshot'], destroy,
      'Review capturing a server VNC console screenshot and writing local output.'),

    prefixRule('mutate-firewall', [res('firewall'), {one_of: [
      'create', 'update', 'add-rule', 'delete-rule', 'replace-rules',
      'apply-to-resource', 'remove-from-resource', 'add-label', 'remove-label',
    ]}], mutate, 'Review firewall creation, rule changes, resource attachments and label changes.'),

    prefixRule('mutate-image', [res('image'), {one_of: [
      'update', 'add-label', 'remove-label', 'enable-protection', 'disable-protection',
    ]}], mutate, 'Review image metadata, label and protection changes.'),

    prefixRule('mutate-network', [res('network'), {one_of: [
      'create', 'update', 'add-route', 'remove-route', 'add-subnet', 'remove-subnet',
      'change-ip-range', 'expose-routes-to-vswitch', 'add-label', 'remove-label',
      'enable-protection', 'disable-protection',
    ]}], mutate, 'Review network creation, routing, subnet, label and protection changes.'),

    prefixRule('mutate-ssh-key', [res('ssh-key'), {one_of: ['create', 'update', 'add-label', 'remove-label']}], mutate,
      'Review SSH key creation, updates and label changes.'),

    prefixRule('mutate-primary-ip', [res('primary-ip'), {one_of: [
      'create', 'update', 'assign', 'unassign', 'set-rdns',
      'add-label', 'remove-label', 'enable-protection', 'disable-protection',
    ]}], mutate, 'Review primary IP creation, assignment, reverse DNS, label and protection changes.'),

    prefixRule('mutate-floating-ip', [res('floating-ip'), {one_of: [
      'create', 'update', 'assign', 'unassign', 'set-rdns',
      'add-label', 'remove-label', 'enable-protection', 'disable-protection',
    ]}], mutate, 'Review floating IP creation, assignment, reverse DNS, label and protection changes.'),

    prefixRule('mutate-volume', [res('volume'), {one_of: [
      'create', 'update', 'attach', 'detach', 'resize',
      'add-label', 'remove-label', 'enable-protection', 'disable-protection',
    ]}], mutate, 'Review volume creation, attachment, resizing, label and protection changes.'),

    prefixRule('mutate-load-balancer', [res('load-balancer'), {one_of: [
      'create', 'update', 'change-algorithm', 'change-type', 'add-service', 'update-service', 'delete-service',
      'add-target', 'remove-target', 'attach-to-network', 'detach-from-network',
      'enable-public-interface', 'disable-public-interface', 'set-rdns',
      'add-label', 'remove-label', 'enable-protection', 'disable-protection',
    ]}], mutate, 'Review load balancer creation, service/target, network, label and protection changes.'),

    prefixRule('mutate-certificate', [res('certificate'), {one_of: [
      'create', 'update', 'retry', 'add-label', 'remove-label',
    ]}], mutate, 'Review certificate creation, private key upload, issuance retry and label changes.'),

    prefixRule('mutate-placement-group', [res('placement-group'), {one_of: [
      'create', 'update', 'add-label', 'remove-label',
    ]}], mutate, 'Review placement group creation, updates and label changes.'),

    prefixRule('mutate-storage-box', [res('storage-box'), {one_of: [
      'create', 'update', 'change-type', 'update-access-settings',
      'enable-snapshot-plan', 'disable-snapshot-plan', 'add-label', 'remove-label',
      'enable-protection', 'disable-protection',
    ]}], mutate, 'Review Storage Box creation (including CLI password handling), settings, label and protection changes.'),
    prefixRule('mutate-storage-box-snapshot', [res('storage-box'), nested('storage-box', 'snapshot'), {one_of: [
      'create', 'update', 'add-label', 'remove-label',
    ]}], mutate, 'Review Storage Box snapshot creation, updates and label changes.'),
    prefixRule('mutate-storage-box-subaccount', [res('storage-box'), nested('storage-box', 'subaccount'), {one_of: [
      'create', 'update', 'change-home-directory', 'update-access-settings', 'add-label', 'remove-label',
    ]}], mutate, 'Review Storage Box subaccount creation (including CLI password handling), access settings and label changes.'),

    prefixRule('mutate-zone', [res('zone'), {one_of: [
      'create', 'add-records', 'remove-records', 'set-records', 'change-primary-nameservers',
      'change-ttl', 'import-zonefile', 'add-label', 'remove-label', 'enable-protection', 'disable-protection',
    ]}], mutate, 'Review DNS zone creation, record/zonefile changes, label and protection changes.'),
    prefixRule('mutate-zone-rrset', [res('zone'), nested('zone', 'rrset'), {one_of: [
      'create', 'add-records', 'remove-records', 'set-records', 'change-ttl',
      'add-label', 'remove-label', 'enable-protection', 'disable-protection',
    ]}], mutate, 'Review DNS RRSet creation, record changes, label and protection changes.'),

    prefixRule('mutate-inference-token', ['inference', nested('inference', 'token'), {one_of: [
      'update', 'add-label', 'remove-label',
    ]}], mutate, 'Review Inference token updates and label changes.'),

    prefixRule('mutate-context', ['context', {one_of: ['use', 'unset', 'rename']}], mutate,
      'Review changing the active or saved hcloud CLI context.'),
    prefixRule('mutate-config', ['config', {one_of: ['set', 'add', 'remove', 'unset']}], mutate,
      'Review changing local hcloud CLI configuration.'),
    prefixRule('mutate-completion', ['completion'], mutate,
      'Review shell completion generation.'),

    // Destructive deletions, rebuilds, rollbacks and raw API requests (Ask in Loose/Recommended, Deny in Strict).
    prefixRule('destroy-server', [res('server'), {one_of: ['delete', 'rebuild']}], destroy,
      'Review server deletion or destructive rebuild (which can also print a root password).'),
    prefixRule('destroy-resource', [{one_of: [
      'certificate', 'certificates',
      'firewall', 'firewalls',
      'floating-ip', 'floating-ips',
      'image', 'images',
      'load-balancer', 'loadbalancer', 'load-balancers', 'loadbalancers',
      'network', 'networks',
      'placement-group', 'placement-groups',
      'primary-ip', 'primary-ips',
      'ssh-key', 'ssh-keys',
      'storage-box', 'storage-boxes',
      'volume', 'volumes',
      'zone', 'dns', 'zones',
    ]}, 'delete'], destroy, 'Review permanent deletion of a Hetzner Cloud resource.'),
    prefixRule('destroy-storage-box-rollback', [res('storage-box'), 'rollback-snapshot'], destroy,
      'Review rolling back a Storage Box to a snapshot, overwriting current data.'),
    prefixRule('destroy-storage-box-nested', [res('storage-box'), {one_of: ['snapshot', 'snapshots', 'subaccount', 'subaccounts']}, 'delete'], destroy,
      'Review deleting a Storage Box snapshot or subaccount.'),
    prefixRule('destroy-zone-rrset', [res('zone'), nested('zone', 'rrset'), 'delete'], destroy,
      'Review deleting a DNS RRSet.'),
    prefixRule('destroy-inference-token', ['inference', nested('inference', 'token'), 'delete'], destroy,
      'Review deleting an Inference token.'),
    prefixRule('destroy-context', ['context', 'delete'], destroy,
      'Review deleting a saved hcloud CLI context.'),
    prefixRule('raw-api', ['api'], destroy,
      'Review direct Hetzner API calls that can read sensitive responses or mutate and delete resources.'),

    // Global config, endpoint and debug overrides outrank Allow rules anywhere in argv.
    rule('connection-and-debug-overrides', {kind: 'risk_tokens', prefix: [], any_of: overrideOptions}, override,
      'Review hcloud configuration file, API endpoint and debug logging overrides.'),

    // Unclassified hcloud commands or unrecognized flags stay at Ask.
    rule('unlisted', {kind: 'any'}, mutate, 'Review unclassified hcloud commands or unrecognized options.'),
  ];

  return {
    schema_version: 1,
    kind: 'pack',
    id: 'canonic/hcloud',
    version,
    license: 'MIT',
    maintainers: ['Canonic'],
    description: 'Hetzner Cloud CLI (hcloud) read-only inspection with review for resource changes and deletions, path checks on file-reading flags, optional context controls and refusal of token/password exposure and interactive remote access.',
    engines: {shield: engine},
    capabilities: [
      'access-paths-v1',
      'argument-paths-v1',
      'argument-rules-v1',
      'code-variables-v1',
      'codex-executable-prefixes-v1',
      'interleaved-leading-v1',
      'location-v1',
      'negated-selectors-v1',
      'preconditions-v1',
      'prefix-leading-v1',
      'regex-v1',
      'structured-rules-v1',
      'templates-v1',
      'unknown-options-v1',
      'variables-v1',
    ],
    codex_executable_prefixes: [['hcloud']],
    code_variables: codeVariables,
    variables,
    preconditions: buildPreconditions(),
    rules,
  };
}

export function hcloudInventory(pack = hcloudPack()) {
  return {
    schema_version: 1,
    commands: [{name: 'hcloud', rule_ids: pack.rules.map(row => row.id)}],
  };
}
