// Starting a GitHub Actions workflow follows the `workflow_runs` setting, Allow
// by default. `workflow_runs: ask` restores the 0.11.28 review.
//
// Enabling or disabling a workflow keeps its review with either value, and so
// does a run that sends a local file: `gh workflow run -F name=@path` puts the
// file's content in the workflow's inputs.
export const setting = 'workflow_runs';
export const settingDeclaration = {
  type: 'choice',
  values: ['allow', 'ask'],
  default: 'allow',
  description: 'Whether gh workflow run asks first. A started workflow can publish or deploy, whatever its name. Enabling or disabling a workflow, and sending a local file as an input, ask with either value.',
  setup: {question: 'Let the agent start GitHub Actions workflows, including ones that deploy, without asking?'},
};
export const switchRule = 'review-workflow-switches';
export const fileGate = 'cli-workflow-run-file';

/** Puts the review of `gh workflow run` behind the setting. */
export function addWorkflowRuns(pack) {
  const index = pack.rules.findIndex(({id}) => id === 'review-workflows');
  if (index < 0) throw Error('GitHub pack has no review-workflows');
  const switches = structuredClone(pack.rules[index]);
  const run = structuredClone(switches);
  run.when = [{setting, equals: 'ask'}];
  run.conditions.arguments.values = ['workflow', 'run'];
  run.reason = 'Review starting a workflow, which can deploy.';
  switches.id = switchRule;
  switches.conditions.arguments.values = ['workflow', {one_of: ['enable', 'disable']}];
  switches.reason = 'Review enabling or disabling a workflow.';
  pack.rules.splice(index, 1, run, switches);
  pack.preconditions.push({id: fileGate, conditions: structuredClone(run.conditions),
    requires_any: [{arguments: {kind: 'sequence', prefix: [], rest: {kind: 'each', match: {not: {regex: '(?s:.*=@.*)'}}}}}],
    on_unmet: {decision: 'ask', message: 'An input written as name=@path sends the content of a local file to the workflow. Pass the value itself with -f name=value to start the workflow without this review.'}});
  pack.settings[setting] = structuredClone(settingDeclaration);
}

/** The command index with the added rule listed under gh. */
export function workflowRunsInventory(inventory) {
  const gh = inventory.commands.find(({name}) => name === 'gh');
  if (!gh) throw Error('GitHub command index has no gh');
  gh.rule_ids.push(switchRule);
  return inventory;
}
