import {shell} from '../shared/allow-by-default.mjs';

const play = ['-i', 'inventory.yml', 'status.yml'];
const option = '--ssh-extra-args';
const pair = '-o StrictHostKeyChecking=yes -o KexAlgorithms=sntrup761x25519-sha512@openssh.com';
const extra = [option, pair];
const rows = [
  ['plain', play, 'allow'],
  ['reported', [...play, ...extra], 'allow'],
  ['attached', [...play, `${option}=${pair}`], 'allow'],
  ['first', [...extra, ...play], 'allow'],
  ['default-inventory', ['status.yml', ...extra], 'allow'],
  ['repeated', [...play, ...extra, ...extra]],
  ['second', [...play, ...extra, option, '-L 8080:localhost:80']],
  ['first-unsafe', [...play, `${option}=-A`, ...extra]],
  ['disabled', [...play, option, pair.replace('yes', 'no')]],
  ['different-algorithm', [...play, option, pair.replace('sntrup761', 'other')]],
  ['proxy', [...play, option, `${pair} -o ProxyCommand=example`]],
  ['forwarding', [...play, option, `${pair} -A`]],
  ['identity', [...play, option, `${pair} -i keys/deploy`]],
  ['common', [...play, ...extra, '--ssh-common-args=-A']],
  ['key', [...play, '--private-key', 'keys/deploy', ...extra]],
  ['prompt', [...play, '-K', ...extra]],
  ['password', [...play, ...extra, '--vault-password-file', 'vault-pass']],
  ['variables', [...play, ...extra, '-e', '@/outside/vars.yml']],
  ['outside-inventory', ['-i', '/outside/inventory.yml', 'status.yml', ...extra]],
  ['outside-playbook', ['-i', 'inventory.yml', '../status.yml', ...extra]],
  ['repeated-inventory', [...play, '-i', 'second.yml', ...extra]],
  ['after-separator', [...play, '--', ...extra]],
];

export const cases = {schema_version: 2, cases: rows.flatMap(([name, args, allowed = 'ask']) => {
  const argv = ['ansible-playbook', ...args];
  const source = argv.map(word => word.includes(' ') ? `'${word}'` : word).join(' ');
  return [{argv}, shell(source)].flatMap((request, index) => {
    const id = `verification-${name}-${index ? 'shell' : 'argv'}`;
    return [
      {name: id, ...request, expected: 'ask'},
      {name: `${id}-enabled`, ...request, settings: {resource_changes: 'allow'}, expected: allowed},
    ];
  });
})};
