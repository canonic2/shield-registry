// Copy skills from .hub-agents/skills into .claude/skills and .agents/skills.
// A marker lets us prune generated copies when their source skills are removed.
import {cp, mkdir, readdir, rm, stat, writeFile} from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const source = new URL('.hub-agents/skills/', root);
const targets = ['.claude/skills/', '.agents/skills/'].map(path => new URL(path, root));
const marker = '.hub-skill';

const directories = async url => {
  try {
    return (await readdir(url, {withFileTypes: true})).filter(entry => entry.isDirectory()).map(entry => entry.name);
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
};
const exists = async url => stat(url).then(() => true, () => false);

const skills = await directories(source);
for (const target of targets) {
  await mkdir(target, {recursive: true});
  for (const name of await directories(target)) {
    if (!skills.includes(name) && await exists(new URL(`${name}/${marker}`, target)))
      await rm(new URL(`${name}/`, target), {recursive: true});
  }
  for (const name of skills) {
    const destination = new URL(`${name}/`, target);
    await rm(destination, {recursive: true, force: true});
    await cp(new URL(`${name}/`, source), destination, {recursive: true});
    await writeFile(new URL(marker, destination), 'Generated from .hub-agents/skills by scripts/sync-skills.mjs.\n');
  }
  console.log(`${target.pathname.slice(root.pathname.length)}: ${skills.join(', ') || '(none)'}`);
}
