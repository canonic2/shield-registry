// Expected decisions for `sort -o FILE`, written from the reported requests and
// sort's documented options rather than from the rule.

/** Retained rows whose approved output file no longer asks. */
export const changedDecisions = {
  'effect-sort-approved-output-recommended': 'allow',
  'unknown-options-sort-output-recommended': 'allow',
};

const rows = [
  ['short', ['sort', '-o', 'result.txt', 'README.md'], 'allow'],
  ['attached', ['sort', '-oresult.txt', 'README.md'], 'allow'],
  ['long', ['sort', '--output=result.txt', 'README.md'], 'allow'],
  ['unique', ['sort', '-u', '-o', 'result.txt', 'README.md'], 'allow'],
  ['outside', ['sort', '-o', '/outside/result.txt', 'README.md'], 'ask'],
  ['parent', ['sort', '-o', '../outside.txt', 'README.md'], 'ask'],
  ['outside-input', ['sort', '-o', 'result.txt', '/outside/input.txt'], 'ask'],
  ['git', ['sort', '-o', '.git/config', 'README.md'], 'ask'],
  ['shield', ['sort', '-o', '.shield/config.yml', 'README.md'], 'ask'],
  ['credentials', ['sort', '-o', 'result.txt', '.aws/credentials'], 'ask'],
  ['temporary-folder', ['sort', '-T', '/outside', '-o', 'result.txt', 'README.md'], 'ask'],
  ['compress-program', ['sort', '--compress-program=acme', '-o', 'result.txt', 'README.md'], 'ask'],
];

export const sortOutputCases = {schema_version: 2,
  cases: rows.map(([name, argv, expected]) => ({name: `sort-output-${name}`, argv, expected}))};

/** Commands and their decisions through the hook, with `scratch` in the agent's temporary folder. */
export const hookRows = ({scratch, outside}) => [
  [`sort -o ${scratch}/out.txt ${scratch}/in.txt`, 'allow'],
  [`sort ${scratch}/in.txt > ${scratch}/out.txt`, 'allow'],
  [`sed -n '/x/w ${scratch}/out.txt' ${scratch}/in.txt`, 'allow'],
  [`sort -o ${outside} ${scratch}/in.txt`, 'ask'],
  [`sort -o ${scratch}/out.txt ${outside}`, 'ask'],
];
