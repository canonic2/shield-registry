import {bothForms} from '../shared/allow-by-default.mjs';

export const nowAllowed = ['download-all-unconfigured-recommended', 'run-download-no-allowlist-recommended'];

const download = 'gh run download 123 -R acme/web';
const valid = `${download} -D evidence`;
const listed = {repository: ['Acme/Web']};
export const cases = {schema_version: 2, cases: bothForms([
  ['all', valid, 'allow'],
  ['named', `${valid} --name report`, 'allow'],
  ['leading', 'gh --repo acme/web run download 123 --dir evidence', 'allow'],
  ['listed', valid, 'allow', listed],
  ['other', valid, 'deny', {repository: ['other/project']}],
  ['read-list', valid, 'deny', {repository: ['other/project'], read_all_repositories: true}],
  ['host', 'gh run download 123 -R other.example/acme/web -D evidence', 'deny'],
  ['leading-host', 'gh -R other.example/acme/web run download 123 -D evidence', 'deny'],
  ['implicit', 'gh run download 123 -D evidence', 'deny'],
  ['repeat', `${valid} --repo extra/project`, 'deny'],
  ['pattern', `${valid} --pattern report`, 'deny'],
  ['no-id', 'gh run download -R acme/web -D evidence', 'deny'],
  ['outside', `${download} --dir ../other`, 'deny'],
  ['root', `${download} --dir .`, 'deny'],
  ['default-root', download, 'deny'],
  ['protected', `${download} --dir .git`, 'deny'],
  ['agent', `${download} --name report --dir .codex`, 'deny'],
]).map(([name, request, expected, settings]) =>
  ({name: `artifact-${name}`, ...request, expected, ...(settings && {settings})}))};
