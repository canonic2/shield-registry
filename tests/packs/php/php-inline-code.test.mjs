import * as builder from '../../../src/packs/php/build-inline-code.mjs';
import {testActionSettings} from '../../../test-support/action-settings.mjs';

testActionSettings({
  ...builder,
  changedGates: [],
  addedGates: [],
});
