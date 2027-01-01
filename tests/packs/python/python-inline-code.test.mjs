import * as builder from '../../../src/packs/python/build-inline-code.mjs';
import {testActionSettings} from '../../../test-support/action-settings.mjs';

testActionSettings({
  ...builder,
  changedGates: [],
  addedGates: [],
});
