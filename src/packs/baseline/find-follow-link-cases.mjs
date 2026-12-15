// Independent decisions for find walks that follow links. They hold in any
// project folder; the test also checks an outside link in its own project.
export function findFollowLinkCases() {
  const invocations = [
    ['follow', ['docs', '-maxdepth', '4', '-name', '*.pro', '-follow'], 'allow'],
    ['logical', ['-L', 'docs', '-name', '*.md'], 'allow'],
    ['command-line-links', ['-H', 'docs', '-type', 'f'], 'allow'],
    ['logical-cwd', ['-L', '-maxdepth', '2', '-name', '*.md'], 'allow'],
    ['outside-start', ['-L', '../outside', '-name', '*.md'], 'deny'],
    ['credentials', ['-L', '.ssh', '-name', 'id_*'], 'deny'],
    ['delete', ['-L', 'docs', '-name', '*.tmp', '-delete'], 'ask'],
    ['exec', ['docs', '-follow', '-type', 'f', '-exec', 'cat', '{}', ';'], 'ask'],
    ['output-file', ['-L', 'docs', '-fprint', 'list.txt'], 'ask'],
    ['newer', ['-L', 'docs', '-newer', 'package.json'], 'deny'],
  ];
  return ['loose', 'recommended', 'strict'].flatMap(profile =>
    invocations.map(([name, args, expected]) =>
      ({name: `find-links-${name}-${profile}`, profile, argv: ['find', ...args], expected})));
}
