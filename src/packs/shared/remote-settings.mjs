// Settings for remote infrastructure and data. They default to `ask`, the
// exception in "Settings default to loose" in CLAUDE.md. Packs share the names;
// change them in every pack together.
import {actionSetting} from './action-settings.mjs';

export const remoteSettings = {
  resource_changes: {
    ...actionSetting('Let the agent create and change remote infrastructure without asking?',
      'Whether creating or changing resources in a remote environment asks first. A change can also replace or delete resources, interrupt a service or cost money. Commands whose purpose is to destroy resources ask or are refused with either value.'),
    default: 'ask',
  },
  // Reading stays allowed by default.
  data_reads: actionSetting('Let the agent read records and logs from remote systems without asking?',
    'Whether reading stored records, query results and logs from a remote environment asks first. They can hold customer data. Commands that show secrets ask or are refused with either value.'),
};
