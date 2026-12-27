# canonic/aws 0.4.1

Downloading one S3 object with `aws s3 cp s3://bucket/key build/out.txt` or
reading it with `aws s3 cp s3://bucket/key -` follows `data_reads` (default
`allow`). Choose `ask` to review those reads even
if you allow resource changes. If you set `read_only_profiles`, the command must
name a listed profile for automatic approval. A download can overwrite a local
file. Destinations outside approved write folders and protected paths still ask.

Uploads, S3-to-S3 copies, recursive transfers, sync and other copy options
retain their [0.4.0](../0.4.0/README.md) checks under `resource_changes`
(default `ask`). Custom endpoints and transport overrides keep their checks.

Regenerate with `npm run build:pack -- aws`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/aws/aws-s3-downloads.test.mjs`.
