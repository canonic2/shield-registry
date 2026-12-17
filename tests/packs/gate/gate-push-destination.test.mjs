// Pack format 1: these releases are checked without Shield, which reads only format 2.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, writeFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {currentDirectory} from '../../../src/packs/shared/build-current-tool-packs.mjs';
import {currentToolCases} from '../../../src/packs/shared/current-tool-cases.mjs';

const destination = row => row.name.startsWith('current-cli-push-destination')
  || row.name.startsWith('current-mcp-push-destination');

// Published packs keep the destination decisions of 0.2.13's signed fixtures,
// where MCP publication relied on Gate's own confirmation. The candidate asks
// for MCP publication itself, as its independent fixtures state.
test('published and candidate Gate packs preserve destination and lease decisions',
  {skip:!process.env.SHIELD_BINARY}, async () => {
    const published = ['cases.json','cases-2.json'].flatMap(file => JSON.parse(readFileSync(
      new URL(file,currentDirectory('gate','0.2.13')))).cases).filter(destination);
    const {cases} = await currentToolCases('gate');
    const candidate = cases.filter(destination);
    for (const selected of [published, candidate])
      assert.equal(selected.length,36,'all destination forms across all profiles');
    const directory = mkdtempSync(join(tmpdir(),'gate-push-destination-'));
    try {
      for (const [version, selected] of [['0.2.6',published],['0.2.13',published],[undefined,candidate]]) {
        const fixture = join(directory,`${version ?? 'candidate'}.json`);
        writeFileSync(fixture,JSON.stringify({schema_version:1,cases:selected}));
        const pack = new URL('pack.yml',currentDirectory('gate',version));
        const result = spawnSync(process.env.SHIELD_BINARY,
          ['__internal','test-pack','--pack',pack.pathname,'--cases',fixture],
          {encoding:'utf8',timeout:120000,maxBuffer:8*1024*1024});
        assert.equal(result.status,0,result.stdout+result.stderr);
        const report = JSON.parse(result.stdout);
        assert.equal(report.passed,true);
        assert.equal(report.cases.length,selected.length);
      }
    } finally {
      rmSync(directory,{recursive:true,force:true});
    }
  });
