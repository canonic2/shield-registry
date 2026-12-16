// Independent decisions for find walks that follow links, decided in a folder
// that holds no protected path or outside link: a walk with no start folder
// covers the working folder, so its decision depends on what that holds. The
// test also checks those boundaries in its own project.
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
