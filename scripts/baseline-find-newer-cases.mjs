export function findNewerCases() {
  const invocations = [
    ['mtime', ['docs', '-name', '*.md', '-mtime', '-1'], 'allow'],
    ['newer', ['docs', '-name', '*.md', '-newer', 'package.json'], 'deny'],
    ['anewer', ['docs', '-anewer', 'package.json'], 'deny'],
    ['cnewer', ['docs', '-cnewer', 'package.json'], 'deny'],
    ['newermm', ['docs', '-newermm', 'package.json'], 'deny'],
    ['outside-reference', ['docs', '-newer', '../outside.json'], 'deny'],
    ['protected-reference', ['docs', '-newer', '.ssh/key'], 'deny'],
    ['missing-argument', ['docs', '-newer'], 'deny'],
  ];
  return ['loose', 'recommended', 'strict'].flatMap(profile =>
    invocations.map(([name, args, expected]) =>
      ({name: `find-${name}-${profile}`, profile, argv: ['find', ...args], expected})));
}
