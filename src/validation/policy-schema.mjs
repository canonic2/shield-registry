import { readFileSync } from 'node:fs';
// Structural publication contract. Rust admission remains authoritative for
// pattern syntax/budgets, native paths, option relationships and resource limits.
const ref = name => ({ $ref: `#/$defs/${name}` });
const text = (minLength = 0, maxLength = 4096) => ({ type: 'string', minLength, maxLength, pattern: '^[^\\u0000]*$' });
const object = (properties, required = Object.keys(properties)) => ({ type: 'object', additionalProperties: false, properties, required });
const array = (items, minItems = 0, uniqueItems = false, maxItems = 256) => ({ type: 'array', items, minItems, maxItems, ...(uniqueItems ? { uniqueItems: true } : {}) });
const one = schemas => ({ oneOf: schemas });
const any = schemas => ({ anyOf: schemas });
const enumeration = values => ({ enum: values });
const selector = nonempty => one([text(nonempty ? 1 : 0),
  ...['exact', 'prefix', 'glob', 'regex'].map(key => object({ [key]: text(nonempty || key === 'prefix' ? 1 : 0) })),
  object({ one_of: array(text(nonempty ? 1 : 0), 1, true) }),
  // Literal text compared without the case of ASCII letters.
  object({ ignore_case: one([text(nonempty ? 1 : 0), object({ exact: text(nonempty ? 1 : 0) }), object({ prefix: text(1) }),
    object({ one_of: array(text(nonempty ? 1 : 0), 1, true) })]) }),
  // A present value the inner selector does not match; Rust refuses nesting.
  object({ not: ref(nonempty ? 'identitySelector' : 'textSelector') })]);
const enumSelector = values => one([enumeration(values), object({ one_of: array(enumeration(values), 1, true) })]);
const methodName = { ...text(1), pattern: '^[A-Z-]+$' };
const decisions = ['allow', 'ask', 'deny'];
const optionName = { ...text(2, 128), pattern: '^(-[A-Za-z0-9]|--[A-Za-z0-9-]+)$' };
const longOption = { ...optionName, pattern: '^--[A-Za-z0-9-]+$' };
const declaration = name => one([name, object({ name, match: ref('textSelector'), repeat: enumeration(['all', 'forbid', 'last']) }, ['name'])]);
const count = { type: 'integer', minimum: 0, maximum: 256 };
const counts = { min: count, max: count };
const syntax = { short_clusters: { type: 'boolean' }, short_attached: { type: 'boolean' }, long_equals: { type: 'boolean' }, long_abbreviations: { type: 'boolean' } };
const grammar = { flags: array(optionName, 0, true), values: array(declaration(optionName), 0, true),
  optional_values: array(declaration(longOption), 0, true), ...syntax };
// A leading phase can also be parsed between prefix words.
const leadingGrammar = { ...grammar, interleaved: { type: 'boolean' } };
const nullable = schema => one([schema, { type: 'null' }]);
const prefixToken = one([text(1), array(text(1), 1, false, 32)]);
const agentOutputs = object({ codex: object({
  prefixes: array(array(prefixToken, 2, false, 32), 1, false, 16),
  trust_project_node_tests: { type: 'boolean' },
}, ['prefixes']) });
const jsonObject = { type: 'object' };
const stringMap = { type: 'object', maxProperties: 256, propertyNames: text(1), additionalProperties: text() };
const guidance = { message: text(1, 512), alternatives: array(text(1, 256), 1, false, 3) };
const quantified = one([object({ all: ref('pathPredicate') }), object({ any: ref('pathPredicate') })]);
const target = one(['all', 'any'].map(key => object({ action: enumeration(['read', 'write', 'remove']), [key]: ref('pathPredicate') })));
const fields = { type: 'object', minProperties: 1, maxProperties: 256,
  propertyNames: { ...text(0, 1024), pattern: '^(|/(?:[^~]|~[01])*)$' },
  additionalProperties: one([object({ exact: {} }), object({ text: ref('textSelector') }), object({ not: object({exact: {}}) })]) };
const common = { cwd: ref('pathPredicate'), environment: ref('environment') };
const fieldPath = {path: ref('pathPredicate'), recursive: {type: 'boolean'}, absolute: {type: 'boolean'}, relative_to: {enum:['cwd','project']}, each: fields.propertyNames};
const predicates = {
  argv: { arguments: ref('arguments'), targets: ref('targets'), possible_effects: array(enumeration(['repository-write', 'worktree-write', 'data-removal', 'history-rewrite', 'network', 'code-execution', 'daemon-write', 'image-build', 'host-exposure', 'privileged-runtime', 'configuration']), 1, true) },
  shell: { source: ref('textSelector'), dialect_version: one([text(1), object({ exact: text(1) })]) },
  file: { sources: quantified, destination: ref('pathPredicate'), recursive: { type: 'boolean' }, targets: ref('targets') },
  web: { url: ref('url'), query: ref('textSelector'), method: one([methodName, object({ exact: methodName }), object({ one_of: array(methodName, 1, true) })]), request_fields: fields },
  mcp: { arguments: jsonObject, fields, connection: fields,
    field_paths: {type: 'object', minProperties: 1, maxProperties: 256,
      propertyNames: fields.propertyNames,
      // Only Gate's project argument can name a verified main checkout.
      properties: {'/project': {...object({...fieldPath, accept: {const: 'verified_main_checkout'}}, ['path']),
        if: {required: ['accept']}, then: {not: {anyOf: [{required: ['each']}, {required: ['recursive'], properties: {recursive: {const: true}}}]}}}},
      additionalProperties: object(fieldPath, ['path'])} },
};
predicates.argv.argument_paths = ref('argumentPaths');
predicates.argv.graphql = ref('graphql');
const identities = {
  argv: { executable: any([ref('identitySelector'), ref('pathReference')]) },
  shell: { source: ref('textSelector'), dialect: enumSelector(['bash', 'posix', 'powershell', 'cmd']) },
  file: { action: enumSelector(['read', 'write', 'copy', 'move', 'remove']) },
  web: { action: enumeration(['search', 'fetch']) },
  mcp: { server: ref('identitySelector'), tool: ref('identitySelector') },
};
const has = key => ({ required: [key] });
const at = (path, value = {}) => {
  if (!path.length) return value;
  const [key, ...rest] = path;
  if (key === '*') return { type: 'array', contains: at(rest, value) };
  if (key === '@') return { type: 'object', not: { additionalProperties: { not: at(rest, value) } } };
  return { type: 'object', required: [key], properties: { [key]: at(rest, value) } };
};
const eitherPredicate = (path, value = {}) => any(['conditions', 'requirements'].map(key => at([key, ...path], value)));
const allows = at(['decision'], { const: 'allow' });
const identityFields = (domain, pack) => Object.fromEntries(Object.entries(identities[domain]).map(([key, value]) =>
  [key, pack && ['action', 'dialect'].includes(key) ? any([value, ref('settingReference')]) : value]));
function rule(pack, domain) {
  const decision = enumeration(decisions);
  const unmet = enumeration(['ask', 'deny']);
  const rulePredicates = domain === 'argv'
    ? { ...predicates.argv, executable_location: ref('executableLocation') }
    : predicates[domain];
  const condition = domain === 'exact_request'
    ? object({ domain: { const: domain }, input: ref('input'), context: object({ cwd: text(1), environment: nullable(stringMap) }), executable: nullable(text(1)) })
    : object({ domain: { const: domain }, ...common, ...rulePredicates, ...identityFields(domain, pack) }, ['domain', ...Object.keys(identities[domain])]);
  const props = { id: { ...text(1, 128), pattern: '^[A-Za-z0-9][A-Za-z0-9._:-]*$' }, decision, conditions: condition,
    reason: text(1), guidance: { ...object(guidance, []), minProperties: 1 },
    ...(pack ? { when: array(ref('settingTest'), 1, false, 16), fallback: { const: true }, ...(domain === 'argv' ? { invocation: ref('bindingName'), command_set: ref('bindingName') } : {}) } : {}),
    ...(!pack ? { expires_at: { ...text(1), pattern: '^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(?:\\.\\d{1,9})?Z$' } } : {}) };
  const checks = [];
  if (pack && domain === 'exact_request') checks.push({not: at(['conditions','input','kind'], {const:'mcp'})});
  if (pack && domain === 'argv') checks.push(
    { if: has('command_set'), then: has('invocation') },
    { if: has('invocation'), then: { allOf: [at(['conditions','executable'],one([text(1),object({exact:text(1)})])),at(['conditions'],has('arguments')),{not:at(['conditions','arguments'],has('leading'))}] } },
  );
  if (domain !== 'exact_request') {
    const argvRequirements = domain === 'argv' ? {
      command_environment: {
        type: 'object', minProperties: 1, maxProperties: 256,
        propertyNames: { type: 'string', pattern: '^[A-Za-z_][A-Za-z0-9_]*$', maxLength: 256 },
        additionalProperties: one([object({ exact: text() }),
          object({ within: object({ root: { const: 'read' } }) })]),
      },
      git_fast_import_pipeline: object({
        producer: { const: 'local_git_fast_export' },
        destination: object({
          within: ref('pathReference'),
          exclude: array(ref('pathReference')),
          match: ref('textSelector'),
        }, ['within']),
      }),
    } : {};
    props.requirements = { ...object({ ...common, ...rulePredicates, ...argvRequirements }, []), minProperties: 1 };
    props.on_unmet = object({ decision: unmet, ...guidance }, ['decision']);
    checks.push({ if: has('requirements'), then: has('on_unmet'), else: { not: has('on_unmet') } });
  }
  if (domain === 'argv') checks.push(eitherPredicate(['arguments']));
  if (domain === 'argv') {
    props.agents = agentOutputs;
    props.trust_execution = { const: true };
    props.trust_inline_code = { const: true };
    checks.push({ if: has('trust_execution'), then: { allOf: [allows, { not: has('fallback') }] } });
    checks.push({ if: has('trust_inline_code'), then: { allOf: [allows, { not: has('fallback') }, { not: has('trust_execution') }] } });
    checks.push({ if: eitherPredicate(['executable_location']), then: { not: allows } });
  }
  if (domain === 'web') for (const [action, field] of [['fetch', 'url'], ['search', 'query']])
    checks.push({ if: at(['conditions', 'action'], { const: action }), then: eitherPredicate([field]) });
  if (domain === 'mcp') for (const key of ['conditions', 'requirements'])
    checks.push({ not: at([key], { required: ['arguments', 'fields'] }) });
  if (domain === 'argv') checks.push({ if: eitherPredicate(['arguments', 'kind'], { const: 'risk_tokens' }), then: { not: allows } });
  if (domain === 'shell') checks.push({ if: allows, then: { allOf: [
    eitherPredicate(['cwd', 'exact']), eitherPredicate(['environment', 'exact']),
    ...['conditions', 'requirements'].map(key => ({ if: at([key, 'source']), then: at([key, 'source'], one([text(), object({ exact: text() }), ...(pack ? [ref('settingReference')] : [])])) })),
  ] } });
  if (domain === 'file' || domain === 'argv') checks.push({ if: allows, then: { allOf: ['conditions', 'requirements'].flatMap(key => [
    { not: at([key, 'sources', 'any']) },
    { not: at([key, 'targets', 'any']) },
    { not: at([key, 'targets', '*', 'any']) },
  ]) } });
  const result = { ...object(props, ['id', 'decision', 'conditions']), ...(checks.length ? { allOf: checks } : {}) };
  return pack ? withSettings(result) : result;
}

// Pack selectors resolve before evaluation; custom documents keep literal schemas.
const dynamicDefs = new Set(['textSelector', 'identitySelector', 'pathReference', 'pathPredicate', 'targets', 'environment', 'url', 'arguments', 'argumentPaths', 'graphql', 'graphqlArgument']);
const packName = name => `pack${name[0].toUpperCase()}${name.slice(1)}`;
function withSettings(value) {
  if (Array.isArray(value)) return value.map(withSettings);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, child]) => {
    const name = key === '$ref' && child.startsWith('#/$defs/') ? child.slice(8) : undefined;
    return [key, name && dynamicDefs.has(name) ? `#/$defs/${packName(name)}` : withSettings(child)];
  }));
}
const defs = {
  bindingName: { ...text(1,64), pattern:'^[A-Za-z0-9._:-]+$' },
  invocation: object({ id_prefix:{...text(1,64),pattern:'^[A-Za-z0-9][A-Za-z0-9._:]*$'},segments:array(array(array(text()),1,true),1,false,16) }),
  commandSet: { type:'object',minProperties:1,maxProperties:500000,propertyNames:text(1),additionalProperties:{...text(1,128),pattern:'^[A-Za-z0-9][A-Za-z0-9._:-]*$'} },
  textSelector: selector(false), identitySelector: selector(true),
  pathReference: one([object({ root: { enum: ['project','read','write','session_temp'] }, path: { ...text(1), pattern: '^(?!/)(?!.*(?:^|/)\\.\\.(?:/|$)).*$' } }, ['root']),
    object({ root: { const: 'absolute' }, path: { ...text(1), pattern: '^(?:/|[A-Za-z]:[\\\\/]|\\\\\\\\)' } })]),
  pathPredicate: one([object({ exact: ref('pathReference') }), object({ outside: ref('pathReference') }),
    object({ reaches: ref('pathReference') }),
    object({ within: ref('pathReference'), exclude: array(ref('pathReference')), match: ref('textSelector') }, ['within'])]),
  executableLocation: object({
    path: object({ within: object({ root: enumeration(['project', 'read', 'write']) }),
      exclude: array(ref('pathReference')), match: ref('textSelector') }, ['within']),
    marker: object({ file: { ...text(1), pattern: '^[^/\\\\:\\u0000-\\u001f\\u007f-\\u009f]*[^/\\\\:. \\u0000-\\u001f\\u007f-\\u009f]$' },
      levels_above: { type: 'integer', minimum: 1, maximum: 16 } }),
  }, ['path']),
  targets: one([target, array(target, 1)]),
  environment: one([object({ exact: stringMap }), object({ fields: { type: 'object', minProperties: 1, maxProperties: 256, propertyNames: text(1), additionalProperties: ref('textSelector') } }),
    object({ unset_or_empty: array({ ...text(1, 256), pattern: '^[A-Za-z0-9_]+$' }, 1) })]),
  url: object({ schemes: array(enumeration(['http', 'https']), 1, true), hosts: array({ ...text(1), pattern: '^[^A-Z/@?#\\s]+$' }, 1, true),
    ports: array({ type: 'integer', minimum: 1, maximum: 65535 }, 0, true), path: ref('textSelector'), subdomains: { type: 'boolean' } }, ['schemes', 'hosts']),
  arguments: one([
    object({ kind: { const: 'any' } }),
    object({ kind: { const: 'exact' }, values: array(text()) }),
    object({ kind: { const: 'prefix' }, values: array(ref('textSelector'), 1), leading: object(leadingGrammar, ['flags', 'values']) }, ['kind', 'values']),
    object({ kind: { const: 'sequence' }, prefix: array(ref('textSelector')), rest: one([
      object({ kind: { const: 'none' } }), object({ kind: { const: 'any' } }),
      object({ kind: { const: 'each' }, match: ref('textSelector'), ...counts }, ['kind', 'match']),
    ]) }),
    object({ kind: { const: 'risk_tokens' }, prefix: array(ref('textSelector')), any_of: array(ref('textSelector'), 1),
      except_options: array({allOf: [ref('arguments'), at(['kind'], {const: 'options'}), {not: at(['unknown_options'], {const: 'skip'})}]}, 1, false, 8),
    }, ['kind', 'prefix', 'any_of']),
    object({ kind: { const: 'options' }, prefix: array(ref('textSelector')), ...grammar,
      leading: object(leadingGrammar, ['flags', 'values']), operands: one([{ type: 'boolean' }, object({ match: ref('textSelector'), ...counts }, ['match'])]),
      parse: enumeration(['intermixed', 'stop_at_operand']), unknown_options: enumeration(['refuse', 'skip']), require_all: array(optionName, 0, true),
      require_any: array(optionName, 0, true), forbid: array(optionName, 0, true),
    }, ['kind', 'prefix', 'flags', 'values', 'operands']),
  ]),
};
const input = (kind, properties) => object({ kind: { const: kind }, ...properties, original_input: jsonObject });
const argumentPath = object({path: ref('pathPredicate'), recursive: {type: 'boolean'}, kind: {const: 'file'},
  accept: enumeration(['verified_main_checkout', 'verified_session_temp'])}, ['path']);
// A Git directory selection names one repository: never a walk or a plain file.
// A session-temp selection extends a bare project containment check.
argumentPath.allOf = [
  {if: has('kind'), then: {not: at(['recursive'], {const: true})}},
  {if: at(['accept'], {const: 'verified_main_checkout'}), then: {not: {anyOf: [has('kind'), at(['recursive'], {const: true})]}}},
  {if: at(['accept'], {const: 'verified_session_temp'}), then: at(['path', 'within'], {allOf: [at(['root'], {const: 'project'}), {not: has('path')}]})},
];
defs.argumentPaths = object({
  grammar: {allOf: [ref('arguments'), at(['kind'], {const: 'options'})]},
  options: {type: 'object', maxProperties: 256, propertyNames: optionName,
    additionalProperties: argumentPath},
  operands: argumentPath,
  operand_indices: array({type: 'integer', minimum: 0, maximum: 255}, 1, true),
}, ['grammar']);
defs.argumentPaths.anyOf = [at(['options'], {minProperties: 1}), has('operands')];
defs.argumentPaths.dependentRequired = {operand_indices: ['operands']};
defs.input = one([
  input('argv', { executable: text(1), arguments: array(text()) }),
  input('shell', { source: text(0, 65536), dialect: enumeration(['posix', 'bash', 'powershell', 'cmd']), dialect_version: nullable(text()) }),
  input('file', { action: enumeration(['read', 'write', 'copy', 'move', 'remove']), sources: array(text(1)), destination: nullable(text(1)), recursive: { type: 'boolean' } }),
  input('web', { action: enumeration(['search', 'fetch']), query: nullable(text()), url: nullable(text(1)), method: nullable(text(1)), conditions: jsonObject }),
  input('mcp', { server: text(1), tool: text(1), arguments: jsonObject }),
  input('unknown', { host_tool: text(1) }),
]);
// graphql-mutations-v1 adds object matchers for mutation input objects; Rust
// admits them only in models rooted at Mutation, at most four levels deep.
defs.graphqlArgument = object({match: one([
  object({text:ref('textSelector')}), object({exact:{type:['string','number','boolean']}}),
  object({scalar:enumeration(['string','integer','number','boolean','enum'])}),
  object({object:{type:'object',minProperties:1,maxProperties:64,additionalProperties:ref('graphqlArgument')}}),
]), required:{type:'boolean'},nullable:{type:'boolean'},cursor:{type:'boolean'}}, ['match']);
const graphqlField = object({select:text(1,64),leaf:{const:true},subtree:{const:true},arguments:{type:'object',maxProperties:64,additionalProperties:ref('graphqlArgument')}}, []);
graphqlField.oneOf = ['select','leaf','subtree'].map(key => ({required:[key],not:{anyOf:['select','leaf','subtree'].filter(other => other !== key).map(other => ({required:[other]}))}}));
defs.graphql = {...object({carrier:{const:'gh-api'},operation:enumeration(['query','mutation']),
  root_fields:array({...text(1,64),pattern:'^[_A-Za-z][_0-9A-Za-z]*$'},1,true,256),
  selection:object({root:text(1,64),states:{
  type:'object',minProperties:1,maxProperties:256,additionalProperties:object({types:array(text(1),1,true,64),fields:{type:'object',minProperties:1,maxProperties:256,additionalProperties:graphqlField}}),
}})}, ['carrier','operation']),
  if:{properties:{operation:{const:'mutation'}}},then:{required:['selection','root_fields']},else:{not:{required:['root_fields']}}};
const caps = ['structured-rules-v1', 'argument-rules-v1', 'graphql-v1', 'glob-v1', 'regex-v1', 'location-v1', 'requirements-v1', 'possible-effects-v1', 'dependencies-v1', 'access-paths-v1', 'fallback-rules-v1', 'invocation-groups-v1', 'command-sets-v1', 'mcp-integrations-v1', 'mcp-connection-facts-v1', 'mcp-command-fields-v1', 'mcp-effective-fields-v1', 'agent-outputs-v1', 'project-node-tests-v1', 'command-environment-v1'];
caps.push('argument-paths-v1', 'argument-path-indices-v1', 'argument-path-file-kind-v1', 'argument-path-git-file-v1', 'environment-unset-or-empty-v1', 'trust-execution-v1', 'codex-executable-prefixes-v2');
caps.push('field-paths-v1');
caps.push('field-path-arrays-v1', 'field-path-main-checkout-v1');
caps.push('prefix-leading-v1');
caps.push('directory-options-v1');
caps.push('unknown-options-v1', 'option-abbreviations-v1', 'negated-selectors-v1');
caps.push('interleaved-leading-v1');
caps.push('field-negation-v1');
caps.push('risk-token-exceptions-v1');
caps.push('graphql-mutations-v1');
caps.push('graphql-subtree-v1');
caps.push('url-subdomains-v1');
caps.push('executable-location-v1', 'path-reaches-v1');
caps.push('claude-mcp-permissions-v1', 'mcp-tool-permissions-v1');
caps.push('ignore-case-selectors-v1');
caps.push('trust-inline-code-v1', 'git-fast-import-pipeline-v1', 'session-temp-root-v1');
// An option that only chooses the folder a tool works in, such as `npm --prefix`.
// A file value names the files the tool finds in that folder by default.
// A selector, such as `git --git-dir`, is dropped while each value names an
// existing folder inside the working folder; it takes one directory value.
defs.directoryOption = {
  allOf: [{if: at(['paths'], {const: 'selector'}), then: {
    properties: {value: {const: 'directory'}, repeat: {const: 'refuse'}}}}],
  ...object({
    executable: one([text(1, 4096), object({one_of: array(text(1, 4096), 1, true, 256)})]),
    option: {...text(2, 128), pattern: '^-[^=\\s]+$', not: {const: '--'}},
    forms: array(enumeration(['separate', 'equals', 'attached']), 1, true, 3),
    position: enumeration(['leading', 'anywhere']),
    value: enumeration(['directory', 'file']),
    files: array({...text(1, 255), pattern: '^[^/\\\\\\u0000]+$', not: {enum: ['.', '..']}}, 1, true, 16),
    repeat: enumeration(['refuse', 'last', 'chain']),
    paths: enumeration(['follow', 'unchanged', 'selector']),
  }, ['executable', 'option', 'paths']),
  if: {properties: {value: {const: 'file'}}, required: ['value']},
  then: {required: ['files']},
  else: {not: {required: ['files']}},
};
const settingName = {...text(1, 64), pattern: '^[a-z][a-z0-9_]*$'};
const scalarValue = one([text(1, 1024), {type: 'boolean'}, array(text(1, 1024), 1, true)]);
defs.settingReference = one([object({setting: settingName}), object({setting: settingName,
  split: object({separator: text(1,16), index: {type:'integer',minimum:0,maximum:15}})})]);
defs.settingTest = one([
  object({setting: settingName, set: {type: 'boolean'}}),
  object({setting: settingName, equals: one([text(1, 1024), {type: 'boolean'}])}),
  ...['in', 'not_in'].map(key => object({setting: settingName, [key]: array(text(1, 1024), 1, true)})),
  object({setting: settingName, contains: text(1, 1024)}),
]);
const tests = array(ref('settingTest'), 1, false, 16);
const setup = object({question: text(1, 256), unset: text(1, 64), value: text(1, 64), placeholder: text(1, 128), ask_when: tests}, []);
const stringConstraints = {match: ref('textSelector'), max_length: {type: 'integer', minimum: 1, maximum: 1024}};
const choices = array(text(1, 1024), 1, true);
const fileDiscovery = [object({home: text(1, 1024)}), object({env: {...text(1, 64), pattern: '^[A-Z0-9_]+$'}, path: text(1, 1024)})];
const pathDiscovery = object({path_search: {...text(1, 128), pattern: '^[A-Za-z0-9][A-Za-z0-9._-]*$'}});
defs.settingDeclaration = one(['choice', 'string', 'list', 'boolean', 'path'].map(type => {
  const value = type === 'boolean' ? {type: 'boolean'} : type === 'list' ? array(text(1, 1024), 1, true) : text(1, type === 'path' ? 4096 : 1024);
  // A group is a short heading that gathers related settings in setup and inspection.
  const common = {type: {const: type}, description: text(1, 512),
    group: {...text(1, 64), pattern: '^(?=.*\\S)[^\\u0000\\n]*$'}, default: value, required: {type: 'boolean'},
    layer: enumeration(['project', 'local']), setup,
    suggest: array(object({file: text(1), value}), 0, false, 16)};
  const specific = type === 'choice' ? {values: choices} : type === 'string' ? {...stringConstraints,
    discover: array(one(fileDiscovery), 1, false, 16)}
    : type === 'path' ? {within: enumeration(['project', 'anywhere'])} : type === 'list' ? {
      items: one([object({type: {const: 'choice'}, values: choices}), object({type: {const: 'string'}, ...stringConstraints}, ['type'])]),
      min_items: {type: 'integer', minimum: 1, maximum: 256}, max_items: {type: 'integer', minimum: 1, maximum: 256},
      discover: array(one([...fileDiscovery, pathDiscovery]), 1, false, 16),
    } : {};
  return {...object({...common, ...specific}, ['type', 'description', ...(type === 'choice' ? ['values'] : type === 'list' ? ['items'] : [])]), allOf: [
    ...(['string', 'list'].includes(type) ? [{if: has('discover'), then: {required: ['layer'], properties: {layer: {const: 'local'}}}}] : []),
    ...(type === 'list' ? [{if: has('discover'), then: {allOf: [at(['items', 'type'], {const: 'string'}), {not: any([has('default'), has('suggest')])}]}}] : []),
    ...(['choice', 'boolean'].includes(type) ? [{not: any([at(['setup'], has('value')), at(['setup'], has('placeholder'))])}] : []),
    {if: {allOf: [at(['required'], {const: true}), {not: has('default')}]}, then: {not: any([at(['setup'], has('unset')), at(['setup'], has('ask_when'))])}},
  ]};
}));
for (const name of dynamicDefs) defs[packName(name)] = withSettings(defs[name]);
for (const name of ['textSelector', 'identitySelector', 'pathReference']) {
  defs[packName(name)].oneOf.push(ref('settingReference'));
}
// setting-prefixes-v1 and setting-exact-parts-v1: literal text and setting parts
// joined into one literal prefix or exact value. Without a setting part, Rust
// keeps an exact array as a typed literal.
const joined = key => object({[key]: {
  ...array(one([text(0), ref('settingReference')]), 1, false, 16), contains: ref('settingReference')}});
const joinedParts = ['prefix', 'exact'].map(joined);
// A regex can embed escaped settings but cannot be wrapped in ignore_case.
defs[packName('textSelector')].oneOf.push(...joinedParts, joined('regex'),
  object({ignore_case: one([ref('settingReference'), ...joinedParts])}));
defs[packName('identitySelector')].oneOf.push(object({ignore_case: ref('settingReference')}));
// Optional setting matches and conditional presence items are limited to options.
const packOptions = defs.packArguments.oneOf.find(branch => branch.properties.kind.const === 'options');
for (const phase of [packOptions.properties, packOptions.properties.leading.properties]) {
  for (const key of ['values', 'optional_values']) {
    const match = phase[key].items.oneOf[1].properties.match;
    phase[key].items.oneOf[1].properties.match = one([match, object({setting: settingName, unset: {const: 'any'}})]);
  }
}
for (const key of ['require_all', 'require_any', 'forbid']) {
  packOptions.properties[key].items = one([optionName, object({name: optionName, when: tests})]);
}
const domains = [...Object.keys(predicates), 'exact_request'];
defs.packRule = one(domains.map(domain => rule(true, domain)));
defs.customRule = one(domains.map(domain => rule(false, domain)));
defs.precondition = one(Object.keys(predicates).map(domain => withSettings(object({
  id: {...text(1, 128), pattern: '^[A-Za-z0-9][A-Za-z0-9._:-]*$'}, when: tests, reason: text(1),
  conditions: object({domain: {const: domain}, ...common, ...predicates[domain], ...identityFields(domain, true)}, ['domain', ...Object.keys(identities[domain])]),
  requires_any: array({...object({...common, ...predicates[domain], ...identityFields(domain, true)}, []), minProperties: 1}, 1, false, 16),
  on_unmet: object({decision: enumeration(['ask', 'deny']), ...guidance}, ['decision']),
}, ['id', 'conditions', 'requires_any', 'on_unmet']))));
defs.dependency = object({ pack: { ...text(1, 128), pattern: '^[a-z0-9-]{1,64}/[a-z0-9-]{1,64}$' }, requirement: text(1),
  registry: text(1) }, ['pack', 'requirement']);
// Feature detection traverses only predicate positions, never exact typed JSON.
const directText = ['executable', 'source', 'query', 'server', 'tool'];
const argumentText = [['values', '*'], ['prefix', '*'], ['any_of', '*'], ['rest', 'match'], ['operands', 'match'],
  ...['values', 'optional_values'].flatMap(key => [[key, '*', 'match'], ['leading', key, '*', 'match']])];
const pathSelections = [['cwd'], ['destination'], ...['all', 'any'].flatMap(key => [
  ['sources', key], ['targets', key], ['targets', '*', key],
]), ['argument_paths', 'options', '@', 'path'], ['argument_paths', 'operands', 'path'], ['field_paths', '@', 'path'],
['git_fast_import_pipeline', 'destination']];
const textPaths = [
  ['graphql','selection','states','@','fields','@','arguments','@','match','text'],
  ...directText.map(key => [key]), ['url', 'path'], ['environment', 'fields', '@'],
  ['fields', '@', 'text'], ['request_fields', '@', 'text'], ...pathSelections.map(path => [...path, 'match']),
];
textPaths.push(['executable_location', 'path', 'match']);
const feature = {
  'executable-location-v1': eitherPredicate(['executable_location']),
  'path-reaches-v1': any(pathSelections.map(path => eitherPredicate([...path, 'reaches']))),
  'graphql-v1': eitherPredicate(['graphql']),
  'graphql-mutations-v1': eitherPredicate(['graphql', 'operation'], {const: 'mutation'}),
  'graphql-subtree-v1': eitherPredicate(['graphql', 'selection', 'states', '@', 'fields', '@', 'subtree'], {const: true}),
  'prefix-leading-v1': eitherPredicate(['arguments'], {allOf: [at(['kind'], {const: 'prefix'}), has('leading')]}),
  'argument-paths-v1': eitherPredicate(['argument_paths']),
  'argument-path-indices-v1': eitherPredicate(['argument_paths', 'operand_indices']),
  'argument-path-file-kind-v1': any([
    eitherPredicate(['argument_paths', 'operands', 'kind']),
    eitherPredicate(['argument_paths', 'options', '@', 'kind']),
  ]),
  'argument-path-git-file-v1': any([
    eitherPredicate(['argument_paths', 'operands', 'accept'], {const: 'verified_main_checkout'}),
    eitherPredicate(['argument_paths', 'options', '@', 'accept'], {const: 'verified_main_checkout'}),
  ]),
  'session-temp-root-v1': any([
    at(['conditions', 'executable', 'root'], {const: 'session_temp'}),
    ...pathSelections.flatMap(path => [
      ...['exact', 'within', 'outside', 'reaches'].map(operator => eitherPredicate([...path, operator, 'root'], {const: 'session_temp'})),
      eitherPredicate([...path, 'exclude', '*', 'root'], {const: 'session_temp'}),
    ]),
    eitherPredicate(['argument_paths', 'operands', 'accept'], {const: 'verified_session_temp'}),
    eitherPredicate(['argument_paths', 'options', '@', 'accept'], {const: 'verified_session_temp'}),
  ]),
  'environment-unset-or-empty-v1': eitherPredicate(['environment', 'unset_or_empty']),
  'field-paths-v1': eitherPredicate(['field_paths']),
  'field-path-arrays-v1': eitherPredicate(['field_paths', '@', 'each']),
  'invocation-groups-v1': has('invocation'),
  'command-sets-v1': has('command_set'),
  'access-paths-v1': any([
    at(['conditions','executable','root'], { enum:['read','write'] }),
    ...pathSelections.flatMap(path => [
      ...['exact', 'within', 'outside', 'reaches'].map(operator => eitherPredicate([...path, operator, 'root'], {enum: ['read', 'write']})),
      eitherPredicate([...path, 'exclude', '*', 'root'], {enum: ['read', 'write']}),
    ]),
  ]),
  'argument-rules-v1': { allOf: [at(['conditions', 'domain'], { const: 'argv' }), eitherPredicate(['arguments'])] },
  'location-v1': any([at(['conditions', 'domain'], { const: 'file' }), at(['conditions', 'executable', 'root']),
    ...['cwd', 'destination', 'sources', 'targets'].map(key => eitherPredicate([key]))]),
  'requirements-v1': has('requirements'),
  'command-environment-v1': at(['requirements', 'command_environment']),
  'git-fast-import-pipeline-v1': at(['requirements', 'git_fast_import_pipeline']),
  'agent-outputs-v1': has('agents'),
  'project-node-tests-v1': at(['agents', 'codex', 'trust_project_node_tests'], { const: true }),
  'trust-execution-v1': at(['trust_execution'], { const: true }),
  'trust-inline-code-v1': at(['trust_inline_code'], { const: true }),
  'possible-effects-v1': eitherPredicate(['possible_effects']),
  'fallback-rules-v1': has('fallback'),
  'url-subdomains-v1': eitherPredicate(['url', 'subdomains']),
};
feature['location-v1'] = any([feature['location-v1'], eitherPredicate(['argument_paths']), eitherPredicate(['field_paths']),
  feature['executable-location-v1'], at(['requirements', 'git_fast_import_pipeline'])]);
feature['access-paths-v1'].anyOf.push(
  eitherPredicate(['executable_location', 'path', 'within', 'root'], {enum: ['read', 'write']}),
  eitherPredicate(['executable_location', 'path', 'exclude', '*', 'root'], {enum: ['read', 'write']}),
);
feature['interleaved-leading-v1'] = eitherPredicate(['arguments', 'leading', 'interleaved'], {const: true});
feature['unknown-options-v1'] =eitherPredicate(['arguments'], {allOf: [at(['kind'], {const: 'options'}), at(['unknown_options'], {const: 'skip'})]});
feature['risk-token-exceptions-v1'] = eitherPredicate(['arguments', 'except_options']);
feature['option-abbreviations-v1'] = any([
  eitherPredicate(['arguments', 'long_abbreviations'], {const: true}),
  eitherPredicate(['arguments', 'leading', 'long_abbreviations'], {const: true}),
]);
// A pattern inside a negation still needs its own capability.
const negated = shape => any([shape, object({ not: shape })]);
const ignoresCase = negated(object({ ignore_case: {} }));
for (const [name, shape] of [
  ...['glob', 'regex'].map(operator => [`${operator}-v1`, negated(object({ [operator]: text() }))]),
  ['negated-selectors-v1', object({ not: {} })],
  ['ignore-case-selectors-v1', ignoresCase],
]) {
  feature[name] = any([
    ...textPaths.map(path => eitherPredicate(path, shape)),
    ...argumentText.map(path => ({ allOf: [at(['conditions', 'domain'], { const: 'argv' }), eitherPredicate(['arguments', ...path], shape)] })),
    ...argumentText.map(path => eitherPredicate(['arguments', 'except_options', '*', ...path], shape)),
    ...argumentText.map(path => eitherPredicate(['argument_paths', 'grammar', ...path], shape)),
  ]);
}
const fieldNegation = any(['fields', 'request_fields', 'connection'].map(key =>
  eitherPredicate([key, '@'], object({not: object({exact: {}})}))));
feature['field-negation-v1'] = fieldNegation;
feature['negated-selectors-v1'] = any([feature['negated-selectors-v1'], fieldNegation]);
const capabilityChecks = Object.entries(feature).map(([name, shape]) => ({
  if: any([at(['rules', '*'], shape),
    ...(name === 'argument-rules-v1' ? [at(['preconditions', '*', 'conditions', 'domain'], {const: 'argv'})] : []),
    ...(name === 'location-v1' ? [at(['preconditions', '*', 'conditions', 'domain'], {const: 'file'})] : []),
    ...(name === 'path-reaches-v1' ? pathSelections.flatMap(path => [
      at(['preconditions', '*', 'conditions', ...path, 'reaches']),
      at(['preconditions', '*', 'requires_any', '*', ...path, 'reaches']),
    ]) : []),
    ...(name === 'session-temp-root-v1' ? [
      ...pathSelections.flatMap(path => [
        ...['exact', 'within', 'outside', 'reaches'].flatMap(operator => [
          at(['preconditions', '*', 'conditions', ...path, operator, 'root'], {const: 'session_temp'}),
          at(['preconditions', '*', 'requires_any', '*', ...path, operator, 'root'], {const: 'session_temp'}),
        ]),
        at(['preconditions', '*', 'conditions', ...path, 'exclude', '*', 'root'], {const: 'session_temp'}),
        at(['preconditions', '*', 'requires_any', '*', ...path, 'exclude', '*', 'root'], {const: 'session_temp'}),
      ]),
      at(['preconditions', '*', 'conditions', 'argument_paths', 'operands', 'accept'], {const: 'verified_session_temp'}),
      at(['preconditions', '*', 'conditions', 'argument_paths', 'options', '@', 'accept'], {const: 'verified_session_temp'}),
      at(['preconditions', '*', 'requires_any', '*', 'argument_paths', 'operands', 'accept'], {const: 'verified_session_temp'}),
      at(['preconditions', '*', 'requires_any', '*', 'argument_paths', 'options', '@', 'accept'], {const: 'verified_session_temp'}),
    ] : []),
    ...(['regex-v1', 'glob-v1'].includes(name) ? ['match', 'items'].map(key => at(['settings', '@', ...(key === 'items' ? ['items'] : []), 'match'], negated(object({[name.split('-')[0]]: text()})))) : []),
    ...(['regex-v1', 'glob-v1'].includes(name) ? [at(['mcp_integrations', '@', 'fields', '@', 'text'], negated(object({[name.split('-')[0]]: text()})))] : []),
    ...(name === 'negated-selectors-v1' ? [at(['settings', '@', 'match'], object({not: {}})), at(['settings', '@', 'items', 'match'], object({not: {}}))] : []),
    ...(name === 'ignore-case-selectors-v1' ? [at(['settings', '@', 'match'], ignoresCase), at(['settings', '@', 'items', 'match'], ignoresCase),
      at(['mcp_integrations', '@', 'fields', '@', 'text'], ignoresCase)] : []),
    ...(['field-negation-v1', 'negated-selectors-v1'].includes(name)
      ? [at(['mcp_integrations', '@', 'fields', '@'], object({not: object({exact: {}})}))] : []),
  ]),
  then: at(['capabilities'], { contains: { const: name } }),
  // Dynamic source features are counted on Rust's sample-resolved policy,
  // including setting paths and precondition alternatives. Keep exact static
  // inventories here and leave resolved feature equality to Rust admission.
  else: {if: {not: any([at(['settings'], {minProperties: 1}), at(['preconditions'], {minItems: 1})])},
    then: at(['capabilities'], { not: { contains: { const: name } } })},
}));
defs.documentCapabilities = { allOf: [...capabilityChecks, {
  if: has('dependencies'), then: at(['capabilities'], { contains: { const: 'dependencies-v1' } }),
  else: at(['capabilities'], { not: { contains: { const: 'dependencies-v1' } } }),
}] };
defs.mcpCommandField = object({executable: text(1,128), pointer: text(1,1024), encoding: enumeration(['argv-v1','posix-literal-v1'])});
// Whole-tool decisions: agent-neutral `permissions` (Shield 0.81) or the
// Claude-only `agents.claude.permissions` that earlier packs declare, never both.
const mcpToolPermissions = {
  type: 'object', minProperties: 1, maxProperties: 2048,
  propertyNames: {...text(1, 128), pattern: '^(?!.*__)[A-Za-z0-9_-]+$'},
  additionalProperties: enumeration(decisions),
};
defs.mcpIntegration = {...object({transport: enumeration(['stdio','http']), fields,
  defaults: {type:'object'}, command_fields: {type:'object',maxProperties:64,additionalProperties:ref('mcpCommandField')},
  effective_fields: {type:'object',maxProperties:64,additionalProperties:object({argument:text(1,1024),default:text(1,1024)})},
  permissions: mcpToolPermissions,
  agents: object({claude: object({permissions: mcpToolPermissions})})}, ['transport','fields']),
  not: {required: ['permissions', 'agents']}};
for (const [name, shape] of Object.entries({
  'mcp-integrations-v1': at(['mcp_integrations'], {minProperties:1}),
  'mcp-command-fields-v1': at(['mcp_integrations','@','command_fields'], {minProperties:1}),
  'mcp-effective-fields-v1': at(['mcp_integrations','@','effective_fields'], {minProperties:1}),
  'claude-mcp-permissions-v1': at(['mcp_integrations','@'], has('agents')),
  'mcp-tool-permissions-v1': at(['mcp_integrations','@'], has('permissions')),
  'codex-executable-prefixes-v1': at(['codex_executable_prefixes'], {minItems:1}),
  'codex-executable-prefixes-v2': any([
    at(['codex_executable_prefixes'], {minItems: 17}),
    at(['codex_executable_prefixes', '*', '*'], {type: 'string', not: {pattern: '^(?:[A-Za-z0-9][A-Za-z0-9_.-]*|~/.*)$'}}),
  ]),
  'codex-home-executable-prefixes-v1': at(['codex_executable_prefixes','*','*'], {type:'string', pattern:'^~/'}),
  'mcp-connection-facts-v1': any([at(['rules','*'],eitherPredicate(['connection'])),at(['preconditions','*','requires_any','*','connection'])]),
  'settings-v1': at(['settings'], {minProperties: 1}),
  'executable-discovery-v1': at(['settings','@','discover'], {minItems: 1}),
  'executable-path-lists-v1': at(['settings','@'], {allOf: [at(['type'], {const: 'list'}), has('discover')]}),
  'field-path-main-checkout-v1': any([at(['rules', '*'], eitherPredicate(['field_paths', '/project', 'accept'])),
    at(['preconditions', '*', 'conditions', 'field_paths', '/project', 'accept']),
    at(['preconditions', '*', 'requires_any', '*', 'field_paths', '/project', 'accept'])]),
  'preconditions-v1': at(['preconditions'], {minItems: 1}),
  'directory-options-v1': at(['directory_options'], {minItems: 1}),
  'code-variables-v1': at(['code_variables'], {minItems: 1}),
})) defs.documentCapabilities.allOf.push({if: shape, then: at(['capabilities'], {contains: {const: name}}), else: at(['capabilities'], {not: {contains: {const: name}}})});
// Without templates-v1, double braces are ordinary literal text.
defs.documentCapabilities.allOf.push({if: at(['capabilities'], {contains: {const: 'templates-v1'}}), then:
  any(['rules', 'preconditions'].flatMap(key => ['reason', 'guidance', 'on_unmet'].flatMap(field => field === 'reason'
    ? [at([key, '*', field], {type: 'string', pattern: '\\{\\{'})]
    : [at([key, '*', field, 'message'], {type: 'string', pattern: '\\{\\{'}), at([key, '*', field, 'alternatives', '*'], {type: 'string', pattern: '\\{\\{'})])))});
const document = pack => {
  const allowedCaps = pack ? [...caps, 'settings-v1', 'executable-discovery-v1', 'executable-path-lists-v1', 'setting-parts-v1', 'setting-prefixes-v1', 'setting-exact-parts-v1', 'setting-regex-parts-v1', 'setting-list-branches-v1', 'preconditions-v1', 'templates-v1', 'code-variables-v1', 'codex-executable-prefixes-v1', 'codex-home-executable-prefixes-v1'] : caps;
  // Packs are in format 2; custom rule documents keep schema version 1.
  const base = { schema_version: { const: pack ? 2 : 1 }, kind: { const: pack ? 'pack' : 'custom' },
    capabilities: { ...array(enumeration(allowedCaps), 1, true, allowedCaps.length), contains: { const: 'structured-rules-v1' } },
    rules: array(ref(pack ? 'packRule' : 'customRule'), 0, false, 500000),
    directory_options: array(ref('directoryOption'), 0, false, 1024) };
  const extra = pack ? { id: { ...text(1, 128), pattern: '^[a-z0-9-]{1,64}/[a-z0-9-]{1,64}$' }, version: text(1, 128),
    description: text(1), license: text(1), maintainers: array(text(1, 128), 1, true),
    // The Shield versions the pack supports; Shield can check no other program.
    engines: object({ shield: text(1, 1024) }),
    dependencies: array(ref('dependency'), 0, false, 256),
    code_variables: array(object({
      name: {...text(1, 256), pattern: '^[A-Za-z_](?:[A-Za-z0-9_]|\\*(?!\\*))*$'},
      reason: {...text(1, 512), pattern: '^[^\\u0000]+$'},
    }, ['name']), 0, true, 256),
    settings: {type: 'object', maxProperties: 64, propertyNames: settingName, additionalProperties: ref('settingDeclaration')},
    preconditions: array(ref('precondition'), 0, false, 256),
    mcp_integrations: {type:'object',maxProperties:64,propertyNames:ref('bindingName'),additionalProperties:ref('mcpIntegration')},
    // A basename, or (Shield 0.81) a `~/` path of slash-separated components
    // with no empty, `.` or `..` segment, backslash, colon or control character.
    codex_executable_prefixes: array(array({...text(1, 128),
      pattern:'^(?::|(?![.~])[^/\\\\:\\s\\u0000-\\u001f\\u007f-\\u009f]+|~(?:/(?!\\.\\.?(?:/|$))[^/\\\\:\\u0000-\\u001f\\u007f]+)+)$'}, 1, true, 1), 0, true, 256),
    invocations:{type:'object',maxProperties:64,propertyNames:ref('bindingName'),additionalProperties:ref('invocation')},
    command_sets:{type:'object',maxProperties:500000,propertyNames:ref('bindingName'),additionalProperties:ref('commandSet')} } : {};
  return { ...object({ ...base, ...extra }, [...Object.keys(base).filter(key => key !== 'directory_options'), ...Object.keys(extra).filter(key => !['dependencies','invocations','command_sets','settings','preconditions','mcp_integrations','code_variables','codex_executable_prefixes'].includes(key))]),
    allOf: [ref('documentCapabilities')] };
};
defs.pack = document(true); defs.custom = document(false);
const fixture = { name: text(1), expected: enumeration(decisions),
  mcp: {type:'object',maxProperties:64,additionalProperties:{type:'object'}},
  settings: {type: 'object', maxProperties: 64, propertyNames: settingName, additionalProperties: scalarValue} };
defs.cases = object({ schema_version: { const: 2 }, cases: array(one([
  object({ ...fixture, argv: array(text(), 1) }, ['name', 'expected', 'argv']),
  object({ ...fixture, input: ref('input') }, ['name', 'expected', 'input']),
]), 1, false, 1024) });
// Pack format 1 is frozen: its releases and their tests read the schema that
// was current when they were published.
export const formatOneSchema = JSON.parse(readFileSync(new URL('../../schemas/policy-format-1.schema.json', import.meta.url)));

export const schema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema', $id: 'urn:shield:structured-policy-v2',
  title: 'Shield pack format 2 and structured v1 custom policy documents', $comment: 'Structural source admission. Validate every new publication with the current Rust core for semantic and resource acceptance.',
  oneOf: [ref('pack'), ref('custom'), ref('cases')], $defs: defs,
};
