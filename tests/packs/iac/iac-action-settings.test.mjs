import {createBuilder} from '../../../src/packs/iac/build-action-settings.mjs';
import {testActionSettings} from '../../../test-support/action-settings.mjs';

for (const name of ['terraform', 'opentofu']) testActionSettings(await createBuilder(name));
