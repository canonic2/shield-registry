// `curl -s http://[::1]:8080/status`, without quotes. Its fixture expected Ask
// because Shield couldn't tell what the shell makes of the brackets. Bash reads
// them as a pattern and, when no folder matches, passes the URL unchanged; curl
// takes a bracketed IPv6 address as the host. So it is the same read from this
// machine as the quoted URL, which `loopback-ipv6-get` has always allowed.
// Shield 0.91.0 resolves wildcards in folder names and establishes this. Earlier
// versions still ask.
export const resolvedUrlCase = 'loopback-ipv6-loopback-recommended';
export const resolvedUrlDecision = 'allow';

/** Fixture documents with the new decision for that one case. */
export function withResolvedUrl(documents) {
  const changed = structuredClone(documents);
  const rows = changed.flatMap(({cases}) => cases).filter(({name}) => name === resolvedUrlCase);
  if (rows.length !== 1 || rows[0].expected !== 'ask' || rows[0].input.source !== 'curl -s http://[::1]:8080/status')
    throw Error(`Baseline fixtures have no single Ask case ${resolvedUrlCase}`);
  rows[0].expected = resolvedUrlDecision;
  return changed;
}
