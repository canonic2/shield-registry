// Independent expected decisions for Cloudflare's `cf` CLI, in the order
// loose, recommended, strict.
const inspect = ['allow', 'allow', 'allow'];
const review = ['ask', 'ask', 'deny'];
const destroy = ['ask', 'deny', 'deny'];

const commands = [
  [['dev'], review], [['build'], review], [['init'], review],
  [['deploy'], review], [['deploy', '--force'], review], [['deploy', '--dry-run'], review],
  [['deploy', '--secrets-file', '/outside/secrets.json'], review],
  [['previews', 'deploy', '--preview-name', 'my-feature'], review],
  [['auth', 'login'], review], [['auth', 'whoami'], review],
  [['zones', 'list'], review], [['dns', 'records', 'list', '--zone', 'example.com'], review],
  [['d1', 'query', 'acme', '--command', 'SELECT 1'], review], [['d1', 'migrations', 'apply', 'acme'], review],
  [['workers', 'secrets', 'update', '--worker', 'acme'], review], [['workers', 'secrets', 'get', 'TOKEN'], review],
  [['stream', 'videos', 'copy', '--input', 'https://example.com/video.mp4'], review],
  [['future-product', 'future-command'], review], [['--future-option'], review], [[], review],
  [['dns', 'records', 'delete', 'example-record', '--zone', 'example.com'], destroy],
  [['dns', 'records', 'delete', 'example-record', '--force'], destroy],
  [['--profile', 'acme', 'dns', 'records', 'delete', 'example-record'], destroy],
  [['dns', '--zone=example.com', 'records', 'delete', 'example-record'], destroy],
  [['workers', 'delete', 'acme', '--delete-with-references'], destroy],
  [['workers', 'secrets', 'delete', 'TOKEN'], destroy], [['containers', 'snapshots', 'delete', 'example'], destroy],
  [['kv', 'keys', 'bulk-delete', '--local'], destroy], [['r2', 'objects', 'delete', 'acme/file', '--local'], destroy],
  [['flagship', 'apps', 'flags', 'delete', 'example'], destroy], [['cache', 'purge', '--zone', 'example.com'], destroy],
  [['auth', 'delete', 'acme'], destroy],
];
const local = [
  [['--version'], inspect], [['--help'], inspect], [['dns', '--help'], inspect], [['d1', 'migrations', 'apply', '--help'], inspect],
  [['dns', 'records', 'delete', '--help'], inspect], [['cache', 'purge', '--help'], inspect],
  [['cli', 'search', 'purge cached files for a URL'], inspect],
  [['--version', 'deploy'], review],
];
const cloudFoundry = [[['push', 'acme'], review], [['apps'], review], [['delete', 'acme', '-f'], destroy],
  [['delete-space', 'acme'], destroy]];
const runners = [['npx', 'cf'], ['npx', '-y', 'cf@latest'], ['npm', 'exec', 'cf'], ['npm', 'exec', '--', 'cf'], ['pnpm', 'cf'],
  ['pnpm', 'exec', 'cf'], ['pnpm', 'dlx', 'cf'], ['yarn', 'cf'], ['yarn', 'exec', 'cf'], ['yarn', 'dlx', 'cf'], ['bunx', 'cf'],
  ['bun', 'x', 'cf']];
const carried = [[['deploy', '--prebuilt'], review], [['--version'], review], [['dns', 'records', 'delete', 'example-record'], destroy]];

const rows = [
  ...['cf', 'cloudflare'].flatMap(name => [...commands, ...local].map(([args, expected]) => [[name, ...args], expected])),
  ...cloudFoundry.map(([args, expected]) => [['cf', ...args], expected]),
  ...runners.flatMap(prefix => carried.map(([args, expected]) => [[...prefix, ...args], expected])),
  [['/opt/homebrew/bin/cf', 'workers', 'delete', 'acme'], destroy], [['/usr/local/bin/cloudflare', '--version'], inspect],
  // Wrangler keeps its own decisions beside the new routes.
  [['npx', 'wrangler', 'd1', 'delete', 'acme'], destroy], [['wrangler', '--version'], inspect],
  // Other packages and programs are not Cloudflare's.
  [['npx', 'cfonts', 'delete'], ['ask', 'ask', 'ask']], [['cf-unrelated', 'workers', 'delete', 'acme'], ['ask', 'ask', 'ask']],
];

export const cfCases = {schema_version: 1, cases: ['loose', 'recommended', 'strict'].flatMap((profile, index) =>
  rows.map(([argv, expected], row) => ({name: `cloudflare-cf-${row}-${profile}`, profile, argv, expected: expected[index]})))};
