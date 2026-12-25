# SSH permissions 0.3.0

Requires Shield `>=0.87.0, <1.0.0`.

## Hosts

Copying to or from a host asks until `ssh_hosts` names it. List each one as
commands write it: `staging.example.com`, a name from your SSH configuration,
or `deploy@app.example.com`. A listed `host` does not cover
`root@host`. With a host listed, these run without asking:

```sh
scp dist/acme.tar.gz staging.example.com:/srv/acme/
rsync -avz --exclude node_modules dist/ staging.example.com:/srv/acme/
rsync -a staging.example.com:/srv/acme/logs/ build/logs/
```

An upload can replace files on the host, and Shield does not check which.
Uploading a folder sends everything in it, including a file such as `.env`
that would ask if named itself.

## Allowed without a setting

Copies between project folders with `scp` and `rsync`, the latter from any
number of sources and with any number of the options above, key fingerprints,
known-host lookups, and listing the keys an agent holds.

## Always asks

- `ssh`, for any host and command: Shield cannot inspect what runs there;
- other options, such as `-e`, `-i`, `-F` and `-o`. Put a host's key and
  proxy in your SSH configuration instead;
- files outside the approved folders, or a protected one such as `.env`;
- `rsync --delete` and `--remove-source-files`, and following symbolic links;
- `sftp`, creating or changing keys, and changing the agent's keys.

Regenerate with `npm run build:pack -- ssh`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/ssh/ssh-action-settings.test.mjs`.
