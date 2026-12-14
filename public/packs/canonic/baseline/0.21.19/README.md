# Baseline permissions 0.21.19

## Codex CLI requests

Codex hands `tar`, `gtar` and `bsdtar` requests to Shield. This removes Codex's separate prompt for
commands Shield already allows. All policy rules and decisions are unchanged.

The same handoff covers the other declared Baseline CLI tools, including file
readers, archive/compression tools, process inspection and reviewed command
runners. The extended prefix format includes literal names such as `:` and `[`.

These are basename prefixes. Explicit `/bin/` and `/usr/bin/` spellings retain
their existing Codex host approval behavior.

Creating an archive still checks every input against approved read folders and
the archive against approved write folders. For example, this can run when
the named paths are approved:

```sh
tar -czf /private/tmp/acme-tests.tgz --exclude '.env*' tests/first.rs tests/second.rs
```

Extraction still asks. Program-execution options, remote archives and paths
outside the approved roots retain their existing decisions. Exclude patterns
do not waive checks on a selected input tree.

Shield publishes the Codex executable prefixes `["curl"]`, `["env"]`, `["shield"]`, `["tar"]`, `["gtar"]`, `["bsdtar"]`, `[":"]`, `["["]`, `["arch"]`, `["awk"]`, `["aws"]`, `["az"]`, `["b2sum"]`, `["base64"]`, `["basename"]`, `["bash"]`, `["bc"]`, `["biome"]`, `["black"]`, `["bun"]`, `["cargo"]`, `["cat"]`, `["cd"]`, `["chmod"]`, `["chown"]`, `["cksum"]`, `["claude"]`, `["cmp"]`, `["column"]`, `["comm"]`, `["command"]`, `["cp"]`, `["cut"]`, `["date"]`, `["dd"]`, `["df"]`, `["diff"]`, `["dirname"]`, `["diskutil"]`, `["doas"]`, `["docker"]`, `["du"]`, `["echo"]`, `["eslint"]`, `["expr"]`, `["false"]`, `["fdisk"]`, `["file"]`, `["find"]`, `["gcloud"]`, `["gh"]`, `["git"]`, `["go"]`, `["gofmt"]`, `["grep"]`, `["groups"]`, `["gunzip"]`, `["gzcat"]`, `["gzip"]`, `["halt"]`, `["head"]`, `["hostname"]`, `["id"]`, `["ipconfig"]`, `["jest"]`, `["jq"]`, `["kubectl"]`, `["less"]`, `["ln"]`, `["locale"]`, `["ls"]`, `["lsof"]`, `["make"]`, `["md5"]`, `["md5sum"]`, `["mkdir"]`, `["mkfs"]`, `["mktemp"]`, `["more"]`, `["mount"]`, `["mv"]`, `["mypy"]`, `["nl"]`, `["node"]`, `["npm"]`, `["nproc"]`, `["npx"]`, `["paste"]`, `["pg_isready"]`, `["pgrep"]`, `["pnpm"]`, `["poweroff"]`, `["prettier"]`, `["printenv"]`, `["printf"]`, `["ps"]`, `["pwd"]`, `["pytest"]`, `["python"]`, `["python3"]`, `["readlink"]`, `["realpath"]`, `["reboot"]`, `["rg"]`, `["rm"]`, `["rmdir"]`, `["rsync"]`, `["rsync.exe"]`, `["ruff"]`, `["rustc"]`, `["rustfmt"]`, `["scp"]`, `["security"]`, `["sed"]`, `["seq"]`, `["sh"]`, `["sha1sum"]`, `["sha224sum"]`, `["sha256sum"]`, `["sha384sum"]`, `["sha512sum"]`, `["shasum"]`, `["shield.exe"]`, `["shred"]`, `["shutdown"]`, `["sleep"]`, `["sort"]`, `["ssh"]`, `["stat"]`, `["su"]`, `["sudo"]`, `["sw_vers"]`, `["tail"]`, `["tee"]`, `["terraform"]`, `["test"]`, `["tofu"]`, `["touch"]`, `["tr"]`, `["tree"]`, `["true"]`, `["tsc"]`, `["tty"]`, `["type"]`, `["ulimit"]`, `["umount"]`, `["uname"]`, `["uniq"]`, `["uptime"]`, `["uuidgen"]`, `["uv"]`, `["vitest"]`, `["wc"]`, `["wget"]`, `["which"]`, `["whoami"]`, `["xxd"]`, `["yarn"]`, `["zcat"]`, `["zsh"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

Requires Shield `>=0.85.0, <1.0.0` with `codex-executable-prefixes-v2`.
Other behavior follows [0.21.18](../0.21.18/README.md).

Regenerate with `npm run build:pack -- baseline`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-tar-prefixes.test.mjs`.
