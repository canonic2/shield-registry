# canonic/aws 0.4.2

To check a deployment without reading the full task configuration, select
metadata with a literal query.

```sh
aws ecs describe-tasks --cluster app --tasks example --query 'tasks[].{Arn:taskArn,Status:lastStatus}'
aws ecs describe-task-definition --task-definition app:3 --query 'taskDefinition.containerDefinitions[].image'
```

These reads follow `data_reads` (default `allow`). The pack recognizes task
identifiers, status and timing fields, failures, and selected container
fields such as image digests. It also recognizes task definition names,
revisions, status, CPU, memory and container names and images. Select a
field or a set of named fields after `[]` or a numeric index.

Whole tasks, environment values, wildcards, unrecognized expressions and
`--debug` still require review by default. Profile and region restrictions
apply. If you set `read_only_profiles`, the existing broader permission
for those profiles still applies. See [0.4.1](../0.4.1/README.md).

Regenerate with `npm run build:pack -- aws`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/aws/aws-ecs-metadata.test.mjs`.
