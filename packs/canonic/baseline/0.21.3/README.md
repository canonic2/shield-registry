# Baseline permissions 0.21.3

The loopback fetch rule covers HTTP and HTTPS GET and HEAD requests to
`localhost`, names ending in `.localhost`, `127.0.0.1`, and `[::1]` on any
port. Loose and Recommended allow recognized shell fetches without redirects.
Strict asks. Quote IPv6 URLs in shell commands, for example
`curl -I 'http://[::1]:3000/health'`.

Redirects, uploads, credentials, and explicit proxies retain their existing
review. The Shield client still checks written output and can require review
when native client configuration or proxy environment changes the request.
This candidate requires Shield 0.65.1 or later for its checked shell forms.

All profiles allow Shield 0.63.0's `policy_propose` with `command_checks`
on the matching Shield MCP connection. Shield checks the samples while
preparing the proposal. Applying it still requires human review.

Baseline checks ordinary reader inputs without requiring an inventory of output
flags. For example, `wc -L README.md` is allowed and an unsupported `wc -r`
with approved operands can reach the utility's own diagnostics. Indirect input
lists, rotating log names, extensions and unverified reader paths are refused.
Unclassified shell commands are refused with a rewrite or scoped policy route.
Regular rules in other selected packs take precedence over Baseline’s fallback.
Use the reviewed Shield MCP workflow for policy and setup operations.
Approval is used for identified operations such as package installation,
overwriting a sorted output file, changing the system clock and running external
script code.

All profiles allow Shield's built-in help: `shield --help`, `-h` after
command words, and `shield help <command>`, from any folder.

All profiles allow recursive listing with `ls -R` in approved readable paths.
Shield checks the listed trees: plain `-R` skips hidden names, while `-a` or
`-A` reaches every existing entry, so an excluded folder such as `.ssh`
inside the tree blocks the listing. `-L` link following stays unsupported.

All profiles allow `shasum` and `xxd` to read approved files or stdin. Shield
checks explicit file paths. Checksum manifests, Perl environment overrides and
explicit hex dump output paths require a separate rule.

Other rules and requirements match [Baseline 0.21.2](../0.21.2/README.md).

Generate with `node scripts/build-baseline-loopback.mjs 0.21.3`. Validate
with `npm test -- --shield /absolute/path/to/shield scripts/baseline-loopback-ipv6.test.mjs scripts/baseline-shield.test.mjs`.

Licensed under MIT.
