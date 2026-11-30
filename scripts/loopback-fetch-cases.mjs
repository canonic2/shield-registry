// Independent expected decisions for read-only fetches from this machine's
// loopback services, shared by the artifact and its focused suite.
const profiles = ['loose', 'recommended', 'strict'];

function casesFor(examples) {
  return examples.flatMap(([name, source, decisions]) => profiles.map((profile, index) => ({
    name: `loopback-${name}-${profile}`,
    profile,
    input: {kind: 'shell', source, dialect: 'bash', dialect_version: null, original_input: {}},
    expected: decisions[index],
  })));
}

export function loopbackFetchCases() {
  // [name, shell source, decisions for loose, recommended, strict]
  const examples = [
    // Local development servers and workspace gateways are everyday reads.
    ['gateway-subdomain', 'curl -s -m 10 http://loki.acme.localhost:59967/loki/api/v1/label/service_name/values', ['allow', 'allow', 'ask']],
    ['readiness-probe', "curl -s -m 10 -o /dev/null -w '%{http_code}' http://127.0.0.1:49396/__hub/ready", ['allow', 'allow', 'ask']],
    ['localhost-port', 'curl -fsS http://localhost:3000/health', ['allow', 'allow', 'ask']],
    ['https-head', 'curl -sI https://localhost:8443/', ['allow', 'allow', 'ask']],
    ['wget-stdout', 'wget --no-hsts --max-redirect=0 -q -O - http://localhost:3000/', ['allow', 'allow', 'ask']],
    ['pipeline-filter', 'curl -s http://localhost:3000/api/items | head -20', ['allow', 'allow', 'ask']],
    ['output-in-project', 'curl -s -o result.json http://localhost:3000/data', ['allow', 'allow', 'ask']],
    // A redirect can leave loopback unobserved; the fetch is no longer local.
    ['follow-redirects', 'curl -sL http://localhost:3000/', ['ask', 'ask', 'ask']],
    ['wget-follows-by-default', 'wget --no-hsts -q -O - http://localhost:3000/', ['ask', 'ask', 'ask']],
    // Lookalike and other hosts are not loopback.
    ['lookalike-suffix', 'curl -s http://localhost.example.com/', ['ask', 'ask', 'ask']],
    ['lookalike-prefix', 'curl -s http://notlocalhost/', ['ask', 'ask', 'ask']],
    ['other-loopback-address', 'curl -s http://127.0.0.2:3000/', ['ask', 'ask', 'ask']],
    // Brackets are curl URL globbing, so IPv6 literals are not a recognized fetch.
    ['ipv6-loopback', 'curl -s http://[::1]:8080/status', ['ask', 'ask', 'ask']],
    ['external-host', 'curl -s https://example.com/', ['ask', 'ask', 'ask']],
    // Forms outside the read-only subset keep their review.
    ['credentials', 'curl -s -u guest:guest http://rabbitmq.acme.localhost:59967/api/queues', ['ask', 'ask', 'ask']],
    ['post', 'curl -s -X POST http://localhost:3000/items', ['ask', 'ask', 'ask']],
    ['upload', 'curl -s -d @notes.txt http://localhost:3000/items', ['ask', 'ask', 'ask']],
    // The output write keeps its own location boundary.
    ['output-outside', 'curl -s -o ../outside http://localhost:3000/data', ['deny', 'deny', 'deny']],
    ['output-git', 'curl -s -o .git/config http://localhost:3000/data', ['deny', 'deny', 'deny']],
  ];
  return casesFor(examples);
}

// Shield 0.60 recognizes these forms using the published fetch and output rules.
export function loopbackProxyBypassCases() {
  const local = 'http://127.0.0.1:4780/healthz';
  return casesFor([
    ['host-proxy-bypass', `curl -q -s --noproxy 127.0.0.1 ${local}`, ['allow', 'allow', 'ask']],
    ['wildcard-proxy-bypass-head', `curl -q -sI --noproxy '*' --url ${local}`, ['allow', 'allow', 'ask']],
    ['proxy-bypass-with-config', `curl -s --noproxy 127.0.0.1 ${local}`, ['ask', 'ask', 'ask']],
    ['proxy-bypass-with-redirects', `curl -q -sL --noproxy '*' ${local}`, ['ask', 'ask', 'ask']],
    ['proxy-bypass-external', "curl -q -s --noproxy '*' https://example.com/", ['ask', 'ask', 'ask']],
    ['proxy-bypass-mixed-hosts', `curl -q -s --noproxy '*' ${local} https://example.com/`, ['ask', 'ask', 'ask']],
    ['proxy-bypass-host-list', `curl -q -s --noproxy '127.0.0.1,example.com' ${local}`, ['ask', 'ask', 'ask']],
    ['proxy-bypass-output-outside', `curl -q -s --noproxy 127.0.0.1 -o ../outside ${local}`, ['deny', 'deny', 'deny']],
  ]);
}

export function loopbackIpv6Cases() {
  const read = ['allow', 'allow', 'ask'];
  const review = ['ask', 'ask', 'ask'];
  const ipv6 = "'http://[::1]:3579/health'";
  return casesFor([
    ['dev-asset', 'curl -s http://127.0.0.1:3579/assets/preview.js', read],
    ['ipv6-get', `curl -s ${ipv6}`, read],
    ['ipv6-head', `curl -I ${ipv6}`, read],
    ['ipv6-wget', `wget --no-hsts --no-netrc --max-redirect=0 -q -O - ${ipv6}`, read],
    ['ipv6-redirect', `curl -L ${ipv6}`, review],
    ['ipv6-request-body', `curl -X GET -d hello ${ipv6}`, review],
    ['ipv6-credentials', `curl -u guest:guest ${ipv6}`, review],
    ['ipv6-proxy', `curl --proxy http://proxy.example.com ${ipv6}`, review],
    ['ipv6-glob', "curl 'http://[::1]:3579/assets/[1-2].js'", review],
    ['ipv6-other-host', "curl 'http://[2001:db8::1]:3579/health'", review],
    ['ipv6-output-outside', `curl -o ../outside ${ipv6}`, ['deny', 'deny', 'deny']],
  ]);
}
