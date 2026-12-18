// Tests execute database code regardless of target or path spelling.
export const compatibilityCases = () => ({schema_version: 2, cases: [
  ['plain', ['test', 'db']], ['file', ['test', 'db', 'supabase/tests/example.sql']],
  ['remote', ['test', 'db', '--db-url', 'postgresql://db.example.com/postgres']],
  ['outside-workdir', ['--workdir', '/outside', 'test', 'db']],
  ['local', ['test', 'db', '--local']], ['unknown', ['test', 'db', '--future']],
].map(([name, args]) => ({name: `database-code-${name}`, argv: ['supabase', ...args], expected: 'ask'}))});
