// Opt-in reads of repositories outside the GitHub repository setting
// (canonic issue #329): `read_repositories` lists owners and repositories that
// gh api may read, and `read_all_repositories` opens every read.
//
// Each scope gate keeps its checks while neither setting is used. A gate that
// refers to an unset setting is inactive, so the list needs its own copy of a
// gate instead of one more branch in it.

// A repository root needs two branches per entry, beside the 8 of the
// repository setting, and Shield accepts 16 in one gate.
const MAX_ENTRIES = 4;
const entry = {setting: 'read_repositories'};
const listUnset = {...entry, set: false};
const listSet = {...entry, set: true};
const readAll = value => ({setting: 'read_all_repositories', equals: value});
const askWhen = [{setting: 'repository', set: true}];

export const settings = {
  read_repositories: {
    type: 'list',
    description: 'With the repository setting, owners (OWNER) or repositories (OWNER/REPO) outside it that gh api may read without asking, in any letter case: a plain GET on github.com, or a GraphQL query when the owner is listed. An owner covers all its repositories, including private ones the signed-in account can open. Writes and other gh commands stay limited to the repository setting.',
    items: {type: 'string', match: {regex: '[A-Za-z0-9][A-Za-z0-9-]{0,38}(?:/\\.*[A-Za-z0-9_-][A-Za-z0-9_.-]*)?'}, max_length: 140},
    max_items: MAX_ENTRIES,
    setup: {question: 'Let gh api read other owners or repositories without asking?', unset: 'No others',
      value: 'These owners or repositories', placeholder: 'example-org, example/tools', ask_when: askWhen},
  },
  read_all_repositories: {
    type: 'boolean',
    default: false,
    description: 'With the repository setting, let gh api read any repository without asking, including every private repository the signed-in account can open: plain GETs on github.com, account-wide reads and GraphQL queries. Writes and other gh commands stay limited to the repository setting.',
    setup: {question: 'Let gh api read every repository your account can open, private ones included?',
      unset: 'Only the listed repositories', ask_when: askWhen},
  },
};

const ignoreCase = match => ({ignore_case: match});
const ownerOrPath = base => ignoreCase({prefix: [base, entry, '/']});
// The operands a listed entry adds to each REST gate. An owner entry matches
// up to the slash after it, and so does a repository entry before a deeper path.
const listedOperands = {
  'cli-api-target': [ownerOrPath('repos/')],
  'cli-api-target-unlisted-read': [ownerOrPath('repos/')],
  'cli-api-target-slash': [ownerOrPath('/repos/')],
  'cli-api-repository': [ownerOrPath('repos/'), ignoreCase({exact: ['repos/', entry]})],
  'cli-api-repository-unlisted-read': [ownerOrPath('repos/'), ignoreCase({exact: ['repos/', entry]})],
  'cli-api-repository-slash': [ownerOrPath('/repos/'), ignoreCase({exact: ['/repos/', entry]})],
  'cli-api-target-query': [ownerOrPath('repos/'), ignoreCase({prefix: ['repos/', entry, '?']})],
};
// With both unlisted_reads and the list, each of these passes a plain GET on to
// the gate beside it, which asks unless the target is listed. It must pass only
// the operands that gate matches: any other would be allowed unasked.
const reviewedForms = {
  'cli-api-target-unlisted-form': 'cli-api-target-unlisted-read',
  'cli-api-repository-unlisted-form': 'cli-api-repository-unlisted-read',
};
const refusals = ['cli-api-target', 'cli-api-repository', 'cli-api-target-query', 'cli-api-target-slash', 'cli-api-repository-slash'];
// Reads that name no single repository.
const wideReads = ['cli-graphql-other-root', 'cli-api-account-read'];
const setting = "the project's GitHub repository setting";
const approve = 'the user can approve this one request or add the repository to that setting';
const plain = 'a plain GET, with parameters in the endpoint and without fields, a body or custom headers';
const messages = {
  list: `This gh api request names a repository outside ${setting}. read_repositories allows only ${plain}, of the owners and repositories it lists. Otherwise, ${approve}.`,
  all: `This gh api request names a repository outside ${setting}. read_all_repositories allows only ${plain}. Otherwise, ${approve}.`,
  graphql: `This GraphQL query names a repository outside ${setting}. Another repository needs its owner listed as OWNER in read_repositories: an OWNER/REPO entry covers only REST endpoints. Name one repository per query. Otherwise, ${approve}.`,
};
const anyRepository = {regex: '/?repos/.+'};

/** Adds both settings and their gates to `pack`. */
export function addUnlistedReadAccess(pack) {
  const gate = id => {
    const found = pack.preconditions.find(item => item.id === id);
    if (!found) throw Error(`GitHub pack has no ${id}`);
    return found;
  };
  const rule = pack.rules.find(({id}) => id === 'repository-rest-read-0');
  if (!rule) throw Error('GitHub pack has no repository-rest-read-0');
  // A plain GET, as the read rule defines it, with another operand.
  const plainRead = match => ({arguments: {...rule.conditions.arguments, operands: {match, min: 1, max: 1}}});
  const added = [];
  const add = (id, suffix, when, branches, {conditions, message} = {}) => {
    const source = structuredClone(gate(id));
    added.push({...source, id: `${id}-${suffix}`, when, requires_any: [...source.requires_any, ...branches],
      conditions: conditions ?? source.conditions, on_unmet: {...source.on_unmet, ...message && {message}}});
  };

  for (const [id, operands] of Object.entries(listedOperands)) {
    const {conditions, when} = gate(id);
    // Asks for every plain GET that `reviewedForms` lets through.
    const changes = id.endsWith('-unlisted-read')
      ? {conditions: {...conditions, ...plainRead(conditions.arguments.operands.match)}} : {message: messages.list};
    add(id, 'read-list', [...when, listSet, readAll(false)], operands.map(plainRead), changes);
  }
  for (const [id, review] of Object.entries(reviewedForms))
    add(id, 'read-list', [...gate(id).when, listSet, readAll(false)],
      [plainRead(gate(review).conditions.arguments.operands.match)], {message: messages.list});
  for (const id of refusals)
    add(id, 'read-all', [...askWhen, readAll(true)], [plainRead(anyRepository)], {message: messages.all});

  // GraphQL names the owner and the repository separately, and an owner entry
  // has no repository part to compare, so only owner entries match here.
  const scope = gate('cli-graphql-scope');
  const listedOwner = {graphql: structuredClone(scope.conditions.graphql)};
  listedOwner.graphql.selection.states.query.fields.repository.arguments.owner.match = {text: ignoreCase(entry)};
  add('cli-graphql-scope', 'read-list', [...scope.when, listSet, readAll(false)], [listedOwner], {message: messages.graphql});

  for (const id of [...Object.keys(listedOperands), ...Object.keys(reviewedForms), 'cli-graphql-scope']) gate(id).when.push(listUnset, readAll(false));
  for (const id of wideReads) gate(id).when.push(readAll(false));
  pack.preconditions.push(...added);
  Object.assign(pack.settings, structuredClone(settings));
}
