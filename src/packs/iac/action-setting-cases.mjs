// Independent expected decisions for Terraform 0.3.0 and OpenTofu 0.3.0.
import {settingCases} from '../shared/action-settings.mjs';
import {bothForms, shell} from '../shared/allow-by-default.mjs';

/** Retained cases that are now allowed. Every other one still asks. */
export const retainedAllows = tool => [
  'fmt-recursive', 'fmt-recursive-implicit', 'fmt-recursive-numeric', 'fmt-recursive-capital', 'fmt-recursive-short-bool',
  'init', 'get', 'validate', 'plan', 'plan-destroy', 'plan-no-refresh', 'plan-invoke', 'providers', 'providers-schema', 'metadata', 'state-list', 'state-show',
  'workspace-list', 'workspace-show', 'workspace-select', tool === 'tofu' ? 'tofu-var' : 'modules',
].map(name => `${name}-recommended`);

export const actionSettingCases = tool => settingCases('settings', ['resource_changes'], {fallback: 'ask',
  follows: bothForms([
    ['apply', `${tool} apply -auto-approve`, 'resource_changes'],
    ['apply-plan', `${tool} apply build/saved.plan`, 'resource_changes'],
    ['apply-chdir', `${tool} -chdir=infra apply -auto-approve -input=false`, 'resource_changes'],
    ['apply-target', `${tool} apply -target=module.web -auto-approve`, 'resource_changes'],
    ['import', `${tool} import aws_instance.web i-example`, 'resource_changes'],
    ['refresh', `${tool} refresh`, 'resource_changes'],
    ['taint', `${tool} taint aws_instance.web`, 'resource_changes'],
    ['test', `${tool} test`, 'resource_changes'],
    ['state-move', `${tool} state mv aws_instance.old aws_instance.web`, 'resource_changes'],
  ]),
  always: [...bothForms([
    ['init', `${tool} init -input=false`, 'allow'],
    ['init-upgrade', `${tool} init -upgrade`, 'allow'],
    ['validate', `${tool} validate`, 'allow'],
    ['plan', `${tool} plan -out=build/saved.plan -var-file=staging.tfvars`, 'allow'],
    ['plan-chdir', `${tool} -chdir=infra plan -no-color`, 'allow'],
    ['format', `${tool} fmt -recursive -check`, 'allow'],
    ['format-root', `${tool} fmt -recursive .`, 'allow'],
    ['format-outside', `${tool} fmt -recursive /outside`, 'ask'],
    ['format-protected', `${tool} fmt .shield`, 'ask'],
    ['show', `${tool} show build/saved.plan`, 'allow'],
    ['output', `${tool} output -no-color`, 'allow'],
    ['state-list', `${tool} -chdir=infra state list`, 'allow'],
    ['workspace', `${tool} workspace select staging`, 'allow'],
    ['graph', `${tool} graph`, 'allow'],
    // Destroying, and changes to state that a plan does not show.
    ['apply-destroy', `${tool} apply -destroy -auto-approve`, 'ask'],
    ['apply-destroy-double', `${tool} apply --destroy=true`, 'ask'],
    ['state-remove', `${tool} state rm aws_instance.web`, 'ask'],
    ['state-push', `${tool} state push build/state`, 'ask'],
    ['unlock', `${tool} force-unlock example-lock`, 'ask'],
    ['workspace-delete', `${tool} workspace delete staging`, 'ask'],
    ['init-migrate', `${tool} init -migrate-state -force-copy`, 'ask'],
    ['init-module', `${tool} init -from-module=example/acme`, 'ask'],
    // Values that can hold secrets.
    ['output-json', `${tool} output -json`, 'ask'],
    ['output-raw', `${tool} output -raw db_password`, 'ask'],
    ['output-name', `${tool} output db_password`, 'ask'],
    ['show-json', `${tool} show -json build/saved.plan`, 'ask'],
    ['show-sensitive', `${tool} show -show-sensitive`, 'ask'],
    ['state-pull', `${tool} state pull`, 'ask'],
    ['console', `${tool} console`, 'ask'],
    // Files elsewhere.
    ['plan-outside', `${tool} plan -out=/outside/plan`, 'ask'],
    ['plan-vars-outside', `${tool} plan -var-file=/outside/prod.tfvars`, 'ask'],
    ['plan-vars-separate', `${tool} plan -var-file /outside/prod.tfvars`, 'ask'],
    ['apply-outside', `${tool} apply /outside/plan`, 'ask'],
    ['apply-state-outside', `${tool} apply -state=/outside/state -auto-approve`, 'ask'],
    ['chdir-outside', `${tool} -chdir=/outside plan`, 'ask'],
    ['chdir-outside-apply', `${tool} -chdir=/outside apply`, 'ask'],
    ['chdir-parent', `${tool} -chdir=../infra apply`, 'ask'],
    // Accounts and unknown commands.
    ['login', `${tool} login`, 'ask'],
    ['unknown', `${tool} future-operation`, 'ask'],
  ]),
  ['options-variable', shell(`TF_CLI_ARGS_apply=-destroy ${tool} apply`), 'ask'],
  ['options-variable-plan', shell(`TF_CLI_ARGS=-out=/outside/plan ${tool} plan`), 'ask'],
  ['cwd-outside', shell(`cd / && ${tool} plan`), 'ask'],
  ]});
