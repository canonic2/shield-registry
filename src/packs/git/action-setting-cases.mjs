// Independent expected decisions for Git's settings. The operations Gate also
// has are in ../shared/version-control-setting-cases.mjs.
import {settingCases} from '../shared/action-settings.mjs';
import {versionControlRows} from '../shared/version-control-setting-cases.mjs';

const git = (...argv) => ({argv: ['git', ...argv]});
const shared = versionControlRows('git');

export const actionSettingCases = settingCases('setting',
  ['force_pushes', 'remote_branch_deletion', 'remote_changes', 'hook_bypass'], {
    follows: [
      ...shared.follows,
      ['force', git('push', '--force', 'origin', 'feature-x'), 'force_pushes'],
      ['force-short', git('push', '-f', 'origin', 'feature-x'), 'force_pushes'],
      ['force-refspec', git('push', 'origin', '+feature-x'), 'force_pushes'],
      ['force-refspec-destination', git('push', 'origin', '+HEAD:feature-x'), 'force_pushes'],
      ['force-editor', git('-c', 'core.editor=true', 'push', '--force', 'origin', 'feature-x'), 'force_pushes'],
      ['force-upstream', git('push', '--force', '-u', 'origin', 'feature-x'), 'force_pushes'],
      ['delete-short', git('push', '-d', 'origin', 'old'), 'remote_branch_deletion'],
      ['delete-refspec', git('push', 'origin', ':old'), 'remote_branch_deletion'],
      ['commit-no-verify', git('commit', '--no-verify', '-m', 'Fix'), 'hook_bypass'],
      ['commit-short', git('commit', '-n', '-m', 'Fix'), 'hook_bypass'],
      ['commit-amend', git('commit', '--amend', '--no-verify', '--no-edit'), 'hook_bypass'],
      ['rebase-no-verify', git('rebase', '--no-verify', 'main'), 'hook_bypass'],
      ['push-no-verify', git('push', '--no-verify', 'origin', 'feature-x'), 'hook_bypass'],
      ['merge-no-verify', git('merge', '--no-verify', 'feature-x'), 'hook_bypass'],
    ],
    always: [
      ...shared.always,
      ['force-main', git('push', '--force', 'origin', 'main'), 'ask'],
      ['force-refspec-main', git('push', 'origin', '+main'), 'ask'],
      ['force-refspec-onto-master', git('push', 'origin', '+feature-x:refs/heads/master'), 'ask'],
      ['force-with-main', git('push', '-f', 'origin', 'feature-x', 'main'), 'ask'],
      ['force-unnamed', git('push', '--force'), 'ask'],
      ['force-unnamed-branch', git('push', '--force', 'origin'), 'ask'],
      ['force-head', git('push', '--force', 'origin', 'HEAD'), 'ask'],
      ['force-all', git('push', '--force', '--all', 'origin'), 'ask'],
      ['force-tags', git('push', '--force', '--tags', 'origin', 'feature-x'), 'ask'],
      ['force-every-branch', git('push', 'origin', '+refs/heads/*:refs/heads/*'), 'ask'],
      ['force-matching', git('push', 'origin', '+:'), 'ask'],
      ['force-abbreviated', git('push', '--forc', 'origin', 'feature-x'), 'ask'],
      ['force-mirror', git('push', '--force', '--mirror', 'origin'), 'ask'],
      ['force-remote-program', git('push', '--force', '--receive-pack=/tmp/helper', 'origin', 'feature-x'), 'ask'],
      ['mirror', git('push', '--mirror', 'origin'), 'ask'],
      ['prune', git('push', '--prune', 'origin', 'refs/heads/*'), 'ask'],
      ['delete-refspec-main', git('push', 'origin', ':main'), 'ask'],
      ['delete-refspec-with-main', git('push', 'origin', ':old', ':refs/heads/main'), 'ask'],
      ['rebase-exec', git('rebase', '--no-verify', '--exec', 'make', 'main'), 'ask'],
      ['commit', git('commit', '-m', 'Fix'), 'allow'],
    ],
  });

/** Retained fixtures whose review now follows a setting. */
export const nowAllowed = [
  'everyday-commit-hook-bypass-cluster-recommended',
  ...['amend-hook-bypass', 'amend-hook-bypass-short', 'delete', 'delete-refspec', 'force', 'force-short', 'lease-and-force', 'lease-plus']
    .map(name => `version-control-${name}-recommended`),
];
