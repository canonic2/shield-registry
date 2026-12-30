// The fixture runner approves only its project. The agent hook also approves
// the agent's temporary folders, so requests that use them go through it.
import {execFileSync} from 'node:child_process';
import {copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';

/**
 * A project with `packs`, given as [name, release folder, version], beside a
 * scratch folder. `decide(command)` returns the hook's decision for a shell
 * command that Claude Code runs from the project, with its `reason` for the
 * person and its `context` for the agent. Use request(name, input) for
 * other host tools. readFolders adds read-only roots outside the project.
 */
export function scratchpad(t, packs, {readFolders = []} = {}) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'shield-scratchpad-')));
  // Shield approves no temporary folder that contains the home folder.
  const home = mkdtempSync(fileURLToPath(new URL('../node_modules/.shield-home-', import.meta.url)));
  t.after(() => [root, home].forEach(folder => rmSync(folder, {recursive: true, force: true})));
  const [project, scratch] = ['project', 'scratch'].map(name => join(root, name));
  for (const folder of [join(project, '.shield'), scratch]) mkdirSync(folder, {recursive: true});
  for (const [name, directory] of packs) copyFileSync(new URL('pack.yml', directory), join(project, `.shield/${name}.yml`));
  writeFileSync(join(project, '.shield/config.yml'), JSON.stringify({schema_version: 2,
    ...(readFolders.length ? {access_paths: {read: readFolders}} : {}),
    packs: packs.map(([name, , version]) => ({id: `canonic/${name}`, version, path: `${name}.yml`}))}));

  const env = {...process.env, HOME: home, XDG_CACHE_HOME: join(home, 'cache')};
  delete env.NODE_OPTIONS;
  const shield = (args, input) => execFileSync(process.env.SHIELD_BINARY, args, {encoding: 'utf8', env, input, timeout: 60_000});
  shield(['init', '--project', project, '--no-setup', '--no-baseline', '--cache-dir', join(project, '.shield/cache'), '--json']);
  const request = (tool_name, tool_input) => {
    const reply = JSON.parse(shield(['__internal', 'native-hook', '--project', project, '--agent', 'claude', '--event', 'PreToolUse'],
      JSON.stringify({hook_event_name: 'PreToolUse', tool_name, cwd: project, session_id: 'acme-scratchpad',
        tool_use_id: 'acme-command', tool_input})));
    const {permissionDecision = 'allow', permissionDecisionReason, additionalContext = ''} = reply.hookSpecificOutput ?? {};
    return {decision: permissionDecision, reason: permissionDecisionReason, context: additionalContext};
  };
  return {project, scratch, home, request, decide: command => request('Bash', {command})};
}
