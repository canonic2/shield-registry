// Reviewed Workbench 0.25 CLI and MCP surfaces.
export const version = '0.4.0';
export const shieldEngine = '>=0.55.0, <1.0.0';
export const imageFileTools = ['image_inspect','image_edit'];
const allow = {loose: 'allow', recommended: 'allow', strict: 'allow'};
const present = {not: {exact: null}};
const home = '[A-Za-z0-9_][A-Za-z0-9_. -]*';
const unixHome = `/(?:Users|home)/${home}`;
const windowsHome = String.raw`[A-Za-z]:[\\/]Users[\\/]${home}`;
const extension = String.raw`canonic\.canonic-workbench-[0-9]+\.[0-9]+\.[0-9]+`;
const unixTarget = '(?:darwin|linux)-(?:arm64|x64)';
const windowsTarget = 'win32-(?:arm64|x64)';
const launcher = `^(?:${[
  String.raw`workbench(?:\.(?:cmd|exe))?`,
  '/(?:usr/bin|usr/local/bin|opt/homebrew/bin)/workbench',
  String.raw`${unixHome}/\.local/bin/workbench`,
  String.raw`${unixHome}/\.vscode/extensions/${extension}(?:-${unixTarget})?/server/bin/${unixTarget}/workbench`,
  String.raw`${windowsHome}[\\/]\.local[\\/]bin[\\/]workbench\.cmd`,
  String.raw`${windowsHome}[\\/]\.vscode[\\/]extensions[\\/]${extension}(?:-${windowsTarget})?[\\/]server[\\/]bin[\\/]${windowsTarget}[\\/]workbench\.exe`,
].join('|')})$`;

// These declarations identify arguments that consume a value. Workbench owns
// command validation. Unlisted formatting switches do not need permission rules.
export const cliValues = [
  '--project', '--config', '--out', '--capture-storage', '--product', '--binary', '--browser-runtime',
  '--log-limit', '--export-retention-ms', '--export-max-archive-bytes', '--view-stale-ms', '--idle-grace-ms',
  '--build-version', '--space', '--scenario', '--artboard', '--iteration', '--lens', '--size', '--width',
  '--height', '--page', '--handle', '--color-scheme', '--timeout', '--cursor', '--limit', '--path',
  '--clip', '--device-scale-factor', '--levels', '--after', '--root', '--depth', '--checks', '--sizes',
  '--selector', '--role', '--name', '--properties', '--a', '--b', '--steps', '--densities', '--outputs',
  '--agent', '--scope', '--ports', '--space-dir', '--space-key',
];
const pathWithin = root => ({path: {within: {root}}});

function cliCheck(id, prefix, message, {paths, requireAnyFlag = [], ...options}) {
  const grammar = {kind: 'options', prefix, flags: ['--check', ...requireAnyFlag], values: cliValues,
    operands: true, unknown_options: 'skip', ...options, ...(requireAnyFlag.length ? {require_any: requireAnyFlag} : {})};
  const requirements = paths ? {argument_paths: {grammar, ...paths}} : {arguments: grammar};
  return {id: `cli-${id}`, conditions: {domain: 'argv', executable: {regex: launcher},
    arguments: prefix.length ? {kind: 'prefix', values: prefix} : {kind: 'any'}},
    requires_any: [requirements], on_unmet: {decision: 'ask', message}};
}

function cliChecks() {
  const read = pathWithin('read');
  const write = pathWithin('write');
  const readPaths = 'Keep command inputs inside Shield-approved read folders.';
  const writePaths = 'Keep project writes inside Shield-approved write folders.';
  const imageDocumentSelectors = {
    '--steps': {not: {regex: String.raw`(?s)(?:@.*|.*(?:"mask"\s*:|\\u).*)`}},
    '--outputs': {not: {prefix: '@'}},
  };
  return [
    cliCheck('explicit-paths', [], 'Keep command inputs and outputs inside the corresponding Shield-approved folders.', {
      paths: {options: {'--project': read, '--config': read, '--out': write, '--capture-storage': write}},
    }),
    cliCheck('runtime-overrides', [], 'Review overrides to the Workbench product, executable or manager build identity.', {
      forbid: ['--product', '--binary', '--browser-runtime', '--build-version'],
    }),
    cliCheck('init-paths', ['init'], writePaths, {paths: {options: {'--project': write, '--config': write}}}),
    cliCheck('build-paths', ['build'], writePaths, {paths: {options: {'--project': write}}}),
    cliCheck('start-folders', ['start'], writePaths, {paths: {operands: write}}),
    cliCheck('spaces-folders', ['spaces'], readPaths, {paths: {operands: read}}),
    cliCheck('resolve-folder', ['config', 'resolve'], readPaths, {paths: {operands: read}}),
    cliCheck('image-file', ['image', {one_of: ['inspect', 'edit']}], readPaths, {paths: {operands: read}}),
    cliCheck('image-documents', ['image', 'edit'], 'Review image recipe files and inline mask paths, or use image_edit over MCP for path checks.', {
      values: cliValues.map(name => imageDocumentSelectors[name] ? {name, match: imageDocumentSelectors[name]} : name),
    }),
    cliCheck('agent-setup', ['mcp', 'setup'], 'Review Workbench changes to agent registrations, hooks and tool permissions.', {
      requireAnyFlag: ['--dry-run', '--help', '-h'],
    }),
    cliCheck('internal-input', [{one_of: ['host', 'index']}], 'Review internal Workbench commands whose requests arrive over standard input.', {
      requireAnyFlag: ['--help', '-h'],
    }),
  ];
}

function imagePath(pointer, root, each) {
  const selection = {absolute: true, ...pathWithin(root), ...(each ? {each} : {})};
  return {
    requirements: {field_paths: {[pointer]: selection}},
    on_unmet: {decision: 'ask', message: `Use an absolute image path inside a Shield-approved ${root} folder.`},
  };
}

export const tools = {
  view_show: 'Read the current canvas and its artboard targets.',
  view_set: 'Change the selected artboard in the last-used canvas.',
  annotation_list: 'Read the user’s annotations from the canvas.',
  config_show: 'List configured spaces, pages, scenarios, sizes and lenses.',
  page_screenshot: 'Capture a private page and optionally save the PNG in the project’s handoff folder.',
  page_console: 'Read a private page’s console entries.',
  page_snapshot: 'Read a private page’s structure and text.',
  page_check: 'Check builds, console errors and layout at selected sizes.',
  page_inspect: 'Inspect matching elements, boxes and computed styles.',
  page_sheet: 'Capture one page at several sizes.',
  page_compare: 'Compare two private targets or open page handles.',
  page_start: 'Start a private browser page that stays open for its MCP connection.',
  page_list: 'List the MCP connection’s private page handles.',
  page_interact: 'Interact with a private page and run its project behavior.',
  page_stop: 'Close a private page handle.',
  image_inspect: 'Read an image file’s format, size, transparency, padding and colours.',
  image_list: 'Render a page privately and list how its images fit their displayed sizes.',
  image_edit: 'Edit and encode an image, with optional mask files and a save destination.',
  docs_list: 'List the bundled Workbench documentation.',
  docs_search: 'Search the bundled Workbench documentation.',
  docs_read: 'Read a bundled Workbench documentation page.',
};

export function workbenchPack() {
  const names = Object.keys(tools);
  const serveArgs = ['mcp', 'serve'];
  return {
    schema_version: 1, kind: 'pack', id: 'canonic/workbench', version,
    description: 'Allow routine Workbench CLI commands and verified MCP tools, with review for unchecked host paths, runtime overrides and agent registration changes.',
    license: 'MIT', maintainers: ['Canonic'], engines: {shield: shieldEngine},
    capabilities: ['access-paths-v1','argument-paths-v1','argument-rules-v1','fallback-rules-v1','field-negation-v1',
      'field-path-arrays-v1','field-paths-v1','location-v1','mcp-integrations-v1','negated-selectors-v1','regex-v1',
      'preconditions-v1','requirements-v1','structured-rules-v1','unknown-options-v1'],
    mcp_integrations: {
      workbench: {
        transport: 'stdio',
        fields: {
          '/command': {text: {regex: launcher}},
          '/args': {exact: serveArgs},
        },
        defaults: {type: 'stdio', command: 'workbench', args: serveArgs, env: {}},
      },
    },
    preconditions: cliChecks(),
    rules: [
      {id: 'cli-workbench', conditions: {domain: 'argv', executable: {regex: launcher}, arguments: {kind: 'any'}},
        decision: allow, reason: 'Allow routine Workbench development commands.'},
      ...Object.entries(tools).map(([tool, reason]) => ({
        id: `mcp-${tool}`, conditions: {domain: 'mcp', server: 'workbench', tool},
        decision: allow, reason,
        ...(imageFileTools.includes(tool) ? imagePath('/file', 'read') : {}),
      })),
      {id: 'mcp-image-edit-masks', conditions: {domain: 'mcp', server: 'workbench', tool: 'image_edit', fields: {'/steps': present}},
        decision: allow, ...imagePath('/steps', 'read', '/mask/file'), reason: 'Check the image file named by every mask step.'},
      {id: 'mcp-image-edit-output', conditions: {domain: 'mcp', server: 'workbench', tool: 'image_edit', fields: {'/out': present}},
        decision: allow, ...imagePath('/out', 'write'), reason: 'Check where Workbench saves the edited images.'},
      {id: 'mcp-unlisted', fallback: true,
        conditions: {domain: 'mcp', server: 'workbench', tool: {not: {one_of: names}}},
        decision: 'allow', reason: 'Allow other tools from the verified Workbench server, such as tools added in later releases.'},
    ],
  };
}
