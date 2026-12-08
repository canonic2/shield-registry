// Records how long each test file took, for balancing parallel workers.
// Emits one JSON object mapping repository-relative files to milliseconds.
import { relative, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');

export default async function* timingReporter(source) {
  const durations = {};
  for await (const event of source) {
    if (event.type !== 'test:pass' && event.type !== 'test:fail') continue;
    const {file, nesting, details} = event.data;
    if (!file || nesting !== 0 || typeof details?.duration_ms !== 'number') continue;
    const name = relative(root, file);
    durations[name] = (durations[name] ?? 0) + details.duration_ms;
  }
  yield JSON.stringify(durations);
}
