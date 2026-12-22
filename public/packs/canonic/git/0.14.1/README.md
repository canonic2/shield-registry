# Git permissions 0.14.1

Requires Shield `>=0.87.0, <1.0.0`.

Git's built-in help is Allow. In 0.14.0 a help request took the decision of the
command it describes, so help for commands that ask also asked.

| Request | 0.14.0 | 0.14.1 |
| --- | --- | --- |
| `git --help`, `git -h` | Ask | Allow |
| `git COMMAND --help`, such as `git clean --help` | The command's decision | Allow |
| `git GROUP SUBCOMMAND --help` or `-h`, such as `git reflog show --help` | The command's decision | Allow |
| `git COMMAND -h` for a reviewed command, such as `git gc -h` | Ask | Allow |
| `git help`, `git help reflog`, `git help --all` | Ask | Allow |
| `git help --web`, which opens a browser | Ask | Ask |
| `git reflog show expire`, which reads a ref named like a subcommand | Ask | Allow |
| `git reflog delete`, `drop` and `expire` | Ask | Ask |

The help flag must come right after the command or subcommand and end the
request. Anything else keeps the command's decision, because the flag can belong
to another program: `git submodule foreach ls --help` runs `ls` in every
submodule, and `git bisect run make --help` runs `make`. Both still ask.

`GROUP` is one of `bundle`, `commit-graph`, `config`, `hook`, `maintenance`, `multi-pack-index`, `notes`, `reflog`, `refs`, `remote`, `rerere`, `sparse-checkout`, `stash`, `submodule`, `worktree`.

Everything else carries forward from [0.14.0](../0.14.0/README.md).

Regenerate with `npm run build:pack -- git`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/git/git-help.test.mjs`.
