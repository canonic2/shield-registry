// Settings the language packs share, so one onboarding answer covers adding,
// installing, running and publishing packages in all of them. Each pack
// declares only the ones it has rules for. Change them in every pack together.
import {actionSetting} from './action-settings.mjs';

export const packageSettings = {
  package_additions: actionSetting('Let the agent add third-party packages to a project without asking?',
    'Whether adding a package that the project does not declare yet asks first. Packages can run code when they are installed or used. Installing the dependencies a project already declares does not ask with either value.'),
  tool_installs: actionSetting('Let the agent install command-line tools for your user account without asking?',
    'Whether installing or upgrading programs outside the project asks first.'),
  package_execution: actionSetting('Let the agent download and run packages it has not installed without asking?',
    'Whether running a package straight from a registry asks first. Shield does not check what the package does.'),
  package_publishing: actionSetting('Let the agent publish packages to a registry without asking?',
    'Whether publishing a package version asks first. A published version usually cannot be replaced. Dry runs do not ask with either value.'),
};

/** The named shared settings, in the order given. */
export const pickSettings = (...names) => Object.fromEntries(names.map(name => {
  if (!Object.hasOwn(packageSettings, name)) throw Error(`No shared setting ${name}`);
  return [name, packageSettings[name]];
}));
