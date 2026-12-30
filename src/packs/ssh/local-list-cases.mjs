import {bothForms} from '../shared/allow-by-default.mjs';

export const nowAllowed = ['hosts-always-rsync-local-files-from', 'hosts-always-unset-rsync-local-files-from']
  .flatMap(name => [name, `${name}-shell`]);

const rows = [
  ['reported', 'rsync -anc --itemize-changes --files-from=files.txt source/ destination/', 'allow'],
  ['copy', 'rsync -ac --files-from=files.txt source/ destination/', 'allow'],
  ['separate', 'rsync --archive --files-from files.txt --dry-run source/ destination/', 'allow'],
  ['absolute-tool', '/usr/bin/rsync -n --files-from=files.txt source/ destination/', 'allow'],
  ['ordinary', 'rsync -a source/ destination/', 'allow'],
  ['preview', 'rsync -an source/ destination/', 'allow'],
  ['source', 'rsync -an --files-from=files.txt /outside/src/ destination/', 'ask'],
  ['destination', 'rsync -an --files-from=files.txt source/ /outside/dest/', 'ask'],
  ['climbing', 'rsync -a --files-from=files.txt ../source/ destination/', 'ask'],
  ['outside', 'rsync -an --files-from=/outside/list source/ destination/', 'ask'],
  ['protected', 'rsync -a --files-from .ssh/list source/ destination/', 'ask'],
  ['protected-tree', 'rsync -an --files-from=files.txt . destination/', 'ask'],
  ['protected-destination', 'rsync -a --files-from=files.txt source/ .git/', 'ask'],
  ['repeated', 'rsync -an --files-from=/outside/list --files-from=files.txt source/ destination/', 'ask'],
  ['stdin', 'rsync -an --files-from=- source/ destination/', 'ask'],
  ['remote-list', 'rsync -an --files-from=host:list source/ destination/', 'ask'],
  ['remote-list-short', 'rsync -an --files-from :list source/ destination/', 'ask'],
  ['upload', 'rsync -an --files-from=list source/ host:path', 'ask'],
  ['download', 'rsync -an --files-from=list user@host:path destination/', 'ask'],
  ['module', 'rsync -an --files-from=list host::module destination/', 'ask'],
  ['url', 'rsync -an --files-from=list rsync://host/module destination/', 'ask'],
  ['shell', 'rsync -an -e ssh --files-from=list source/ destination/', 'ask'],
  ['helper', 'rsync -an --rsh=ssh --files-from=list source/ destination/', 'ask'],
  ['delete', 'rsync -a --delete --files-from=list source/ destination/', 'ask'],
  ['follow', 'rsync -aL --files-from=list source/ destination/', 'ask'],
  ['log', 'rsync -an --log-file=/outside/log --files-from=list source/ destination/', 'ask'],
];
export const cases = {schema_version: 2, cases: bothForms(rows)
  .map(([name, request, expected]) => ({name: `local-list-${name}`, ...request, expected}))};
