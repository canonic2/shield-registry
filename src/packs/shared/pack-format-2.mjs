// Pack format 2 (Shield 0.87.0) has no protection profiles and calls variables
// settings. A format 2 release decides every request as the Recommended profile
// of the format 1 document it comes from, and keeps everything else, including
// rule order, IDs and text, so Shield's content fingerprints of reviewed
// Baseline rules still match.
//
// Both conversions are idempotent: a builder that extends a format 2 release
// with format 1 helpers can convert its whole output once more at the end.

export const PACK_FORMAT = 2;
export const SHIELD_RANGE = '>=0.87.0, <1.0.0';
const profiles = ['loose', 'recommended', 'strict'];

const capabilities = {
  'variables-v1': 'settings-v1',
  'variable-parts-v1': 'setting-parts-v1',
  'variable-prefixes-v1': 'setting-prefixes-v1',
  'variable-exact-parts-v1': 'setting-exact-parts-v1',
  'variable-list-branches-v1': 'setting-list-branches-v1',
};

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const isProfileMap = value => isObject(value) && Object.keys(value).length > 0
  && Object.keys(value).every(key => profiles.includes(key));

/** The Recommended value of a format 1 profile map; any other value is returned as is. */
export function recommended(value, where = 'decision') {
  if (!isProfileMap(value)) return value;
  if (!Object.hasOwn(value, 'recommended')) throw Error(`${where} has no Recommended value`);
  return value.recommended;
}

/** A copy of `object` with key `from` renamed to `to` in the same position. */
function renameKey(object, from, to) {
  if (!Object.hasOwn(object, from)) return object;
  return Object.fromEntries(Object.entries(object).map(([key, value]) => [key === from ? to : key, value]));
}

// Setting references and tests: `{var: NAME}` with an optional split, and the
// `set`, `equals`, `in`, `not_in`, `contains` and `unset` forms.
const referenceKeys = new Set(['var', 'split', 'set', 'equals', 'in', 'not_in', 'contains', 'unset']);
const isReference = value => isObject(value) && typeof value.var === 'string'
  && Object.keys(value).every(key => referenceKeys.has(key));

function settingReferences(value) {
  if (Array.isArray(value)) return value.map(settingReferences);
  if (!isObject(value)) return value;
  const object = isReference(value) ? renameKey(value, 'var', 'setting') : value;
  return Object.fromEntries(Object.entries(object).map(([key, item]) => [key, settingReferences(item)]));
}

function unmet(owner, where) {
  if (!owner.on_unmet) return owner;
  const decision = recommended(owner.on_unmet.decision, `${where} on_unmet`);
  if (decision === 'allow') throw Error(`${where}: an unmet branch cannot allow`);
  return {...owner, on_unmet: {...owner.on_unmet, decision}};
}

function toolPermissions(permissions, where) {
  if (permissions === undefined) return undefined;
  const map = isProfileMap(permissions) ? recommended(permissions, where) : permissions;
  return Object.fromEntries(Object.entries(map).map(([tool, decision]) => [tool, recommended(decision, `${where} ${tool}`)]));
}

function integration(value, name) {
  const result = {...value};
  if (result.permissions !== undefined) result.permissions = toolPermissions(result.permissions, `MCP ${name} permissions`);
  if (result.agents?.claude?.permissions !== undefined) result.agents = {...result.agents,
    claude: {...result.agents.claude, permissions: toolPermissions(result.agents.claude.permissions, `MCP ${name} Claude permissions`)}};
  return result;
}

function assertNoProfiles(value, path = '') {
  if (Array.isArray(value)) return value.forEach((item, index) => assertNoProfiles(item, `${path}[${index}]`));
  if (!isObject(value)) return;
  if (isProfileMap(value)) throw Error(`Profile map remains at ${path}`);
  if (isReference(value)) throw Error(`Variable reference remains at ${path}`);
  for (const [key, item] of Object.entries(value)) assertNoProfiles(item, `${path}.${key}`);
}

/**
 * The format 2 form of a pack document. `version` sets a new release version;
 * the Shield range is always the format 2 one.
 */
export function format2Pack(source, {version} = {}) {
  let pack = renameKey(structuredClone(source), 'variables', 'settings');
  pack.schema_version = PACK_FORMAT;
  if (version) pack.version = version;
  pack.engines = {...pack.engines, shield: SHIELD_RANGE};
  pack.capabilities = pack.capabilities.map(name => capabilities[name] ?? name);
  pack.rules = pack.rules.map(rule => unmet({...rule, decision: recommended(rule.decision, `rule ${rule.id}`)}, `rule ${rule.id}`));
  if (pack.preconditions) pack.preconditions = pack.preconditions.map(item => unmet(item, `precondition ${item.id}`));
  if (pack.mcp_integrations) pack.mcp_integrations = Object.fromEntries(Object.entries(pack.mcp_integrations)
    .map(([name, value]) => [name, integration(value, name)]));
  if (pack.dependencies) pack.dependencies = pack.dependencies.map(({profiles: _, ...dependency}) => dependency);
  pack = settingReferences(pack);
  assertNoProfiles(pack);
  return pack;
}

/** The format 2 form of one fixture document, or undefined when it has no Recommended case. */
export function format2Cases(source) {
  const cases = source.cases
    .filter(row => row.profile === undefined || row.profile === 'recommended')
    .map(({profile: _, ...row}) => renameKey(row, 'variables', 'settings'));
  return cases.length ? {...source, schema_version: PACK_FORMAT, cases} : undefined;
}

export const caseFileName = index => index === 0 ? 'cases.json' : `cases-${index + 1}.json`;

/**
 * Convert fixture documents in order, dropping those left without a case and
 * numbering the rest consecutively. Each file keeps its own cases, so names
 * stay unique within a file.
 */
export function format2CaseFiles(documents) {
  return documents.map(format2Cases).filter(Boolean).map((cases, index) => [caseFileName(index), cases]);
}

export const serializePack = pack => JSON.stringify(pack) + '\n';
export const serializeCases = cases => JSON.stringify(cases, null, 2) + '\n';
