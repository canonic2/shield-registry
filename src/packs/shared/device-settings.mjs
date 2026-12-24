// Settings for app development. Apple and Android share `device_changes`; change it
// in both together. Only Apple has a command that uploads builds.
import {actionSetting} from './action-settings.mjs';

export const deviceSettings = {
  device_changes: actionSetting('Let the agent install, run and change apps on connected devices without asking?',
    'Whether installing or launching an app on a physical device, copying files to it, or restarting it asks first. Simulators and emulators do not ask with either value.'),
  app_uploads: actionSetting('Let the agent upload app builds without asking?',
    'Whether sending a build to an app store or to its notarization service asks first.'),
};
