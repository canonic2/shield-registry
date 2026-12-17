// Pack format 1: these releases are checked without Shield, which reads only format 2.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, mkdtempSync, writeFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {currentDirectory, currentToolPack} from '../../../src/packs/shared/build-current-tool-packs.mjs';
import {currentToolCases} from '../../../src/packs/shared/current-tool-cases.mjs';
import {caseFileNames, splitCaseFiles} from '../../../src/validation/fixture-files.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {digest} from '../../../src/registry/registry-release.mjs';
import {publishedCatalog} from '../../../test-support/published-catalog.mjs';

// Independent source inventory: catalog.rs and its mobile, browser, build,
// project, diagnostic and bundled-documentation schema owners, Testrun 0.21.0.
const current = [
  'target_list','doctor','developer_mode_reveal','developer_support_install','connect','act','observe','status','disconnect',
  'control_status','control_acquire','control_release','app_install','app_uninstall','app_list','clipboard_read',
  'ui_snapshot','ui_find','ui_read','wait','preview_start','preview_stop','preview_status',
  'recording_start','recording_stop','recording_status','media_status','media_send','volume_get','volume_set','audio_probe','network_set',
  'browser_list','browser_doctor','browser_connect','browser_status','browser_send','browser_cancel','browser_disconnect',
  'config_init','config_check','config_show','config_schema','build_start','build_status','build_cancel','build_log',
  'project_list','project_show','project_start','project_status','project_open','project_discover','project_init','project_init_preview',
  'diagnostics_open','diagnostics_start','diagnostics_status','diagnostics_read','diagnostics_stop','diagnostics_close',
  'diagnostics_remove','diagnostics_analyze','diagnostics_analysis_status','diagnostics_analysis_cancel','diagnostics_query',
  'diagnostics_compare','diagnostics_capabilities','diagnostics_plan','diagnostics_prepare','diagnostics_project','diagnostics_export',
  'cancel','docs_list','docs_search','docs_read',
];
const retained = ['testrun_docs_list','testrun_docs_search','testrun_docs_read'];
// Testrun 0.22.0 adds these after `cancel`; canonic/testrun 0.2.20 reviews them.
const installed = current.flatMap(name => name === 'cancel' ? [name,'suite_run','snapshot_accept'] : [name]);
const directory = currentDirectory('testrun');
const binding = {testrun:{transport:{type:'defaults',pack:'canonic/testrun',integration:'testrun'},
  agents:{codex:'testrun'},packs:{'canonic/testrun':'testrun'}}};

function evaluate(cases, pack = new URL('pack.yml', directory).pathname) {
  assert.ok(process.env.SHIELD_BINARY, 'Pass --shield PATH for evaluator validation');
  return spawnSync(process.env.SHIELD_BINARY, ['__internal','test-pack','--pack',pack,'--cases',cases],
    {encoding:'utf8',timeout:120000,maxBuffer:32*1024*1024});
}

test('Testrun candidate reproduces admitted policy, inventory and every fixture', async () => {
  const pack = await currentToolPack('testrun');
  const fixtures = splitCaseFiles(await currentToolCases('testrun'));
  const validate = schemaValidator(schema);
  assert.deepEqual(await caseFileNames(directory), fixtures.map(([name]) => name));
  for (const [file,document] of [['pack.yml',pack],...fixtures]) {
    const bytes = readFileSync(new URL(file,directory));
    assert.ok(bytes.length <= 1_048_576, file);
    assert.deepEqual(JSON.parse(bytes),document,file);
    assert.equal(validate(document),true,JSON.stringify(validate.errors));
  }
  assert.deepEqual(JSON.parse(readFileSync(new URL('commands.json',directory))),
    {schema_version:1,commands:[{name:'testrun',rule_ids:pack.rules
      .filter(rule=>rule.conditions.domain==='argv').map(rule=>rule.id)}]});
});

test('Testrun current names and retained aliases have separate complete inventories', async () => {
  const pack = await currentToolPack('testrun');
  const names = [...new Set(pack.rules.filter(rule=>rule.conditions.domain==='mcp' && typeof rule.conditions.tool==='string')
    .map(rule=>rule.conditions.tool))].sort();
  assert.deepEqual(names,[...current,...retained].sort());
  const cases = (await currentToolCases('testrun')).cases;
  for (const name of [...current,...retained]) for (const profile of ['loose','recommended','strict'])
    assert.ok(cases.some(row=>row.profile===profile && row.input?.tool===name),`${name} ${profile}`);
});

test('installed Testrun agrees with the reviewed current catalog when available', t => {
  const binary = process.env.TESTRUN_BINARY || 'testrun';
  const result = spawnSync(binary,['mcp','serve','--check','--json'],
    {encoding:'utf8',timeout:10000,maxBuffer:8*1024*1024});
  if (result.error?.code==='ENOENT' && !process.env.TESTRUN_BINARY) {
    t.skip('Testrun is not installed; set TESTRUN_BINARY to validate a selected build');
    return;
  }
  assert.equal(result.status,0,result.stderr);
  const tools = JSON.parse(result.stdout).tools;
  assert.deepEqual(tools.map(tool=>tool.name),installed);
  for (const name of ['docs_list','docs_search','project_list','project_discover','build_log']) {
    const properties = tools.find(tool=>tool.name===name).inputSchema.properties;
    assert.ok(properties.cursor && properties.limit,name);
    assert.equal(properties.offset,undefined,name);
  }
  const docsRead = tools.find(tool=>tool.name==='docs_read').inputSchema;
  assert.deepEqual(docsRead.required,['path']);
  assert.ok(docsRead.properties.cursor && docsRead.properties.limit);
  const {type,minimum,maximum} = docsRead.properties.offset;
  assert.deepEqual({type,minimum,maximum},{type:'integer',minimum:0,maximum:1048576});
  assert.equal(docsRead.properties.start_line,undefined);
  const docsPage = spawnSync(binary,['docs','read','mcp.md','--offset','2','--limit','1','--json'],
    {encoding:'utf8',timeout:10000});
  assert.equal(docsPage.status,0,docsPage.stderr);
  assert.equal(JSON.parse(docsPage.stdout).start_line,3);

  const browserSend = tools.find(tool=>tool.name==='browser_send').inputSchema;
  const fixture = browserSend.$defs.browserRequest.oneOf
    .find(schema=>schema.properties?.operation?.const==='fixture_register').properties.fixture;
  assert.deepEqual(fixture.required,['name','mimeType','dataBase64','provenance','cleared']);
  assert.equal(fixture.properties.dataBase64.maxLength,5592408); // 4 MiB encoded as base64
  assert.equal(fixture.properties.path,undefined);
  // Creation requires the preview's plan digest as its authorization input.
  const init = tools.find(tool=>tool.name==='project_init').inputSchema;
  assert.deepEqual(init.required,['root','planDigest']);
  const preview = tools.find(tool=>tool.name==='project_init_preview').inputSchema;
  assert.deepEqual(preview.required,['root']);
  assert.equal(preview.properties.planDigest,undefined);
  assert.equal(init.properties.dryRun,undefined);
  assert.equal(preview.properties.dryRun,undefined);

  const browserStatus = tools.find(tool=>tool.name==='browser_status').inputSchema;
  const statusVariants = tools.find(tool=>tool.name==='status').inputSchema.anyOf;
  const sharedBrowserStatus = statusVariants.find(schema=>schema.properties.includeDetails);
  for (const {properties} of [browserStatus,sharedBrowserStatus]) {
    assert.equal(properties.includeDetails.type,'boolean');
    assert.equal(properties.includeDetails.default,false);
    assert.equal(properties.waitMs.maximum,30000);
  }
  // Testrun 0.22 adds a program-target status with no retained operation history.
  const programStatus = statusVariants.filter(schema=>!schema.properties.history);
  assert.deepEqual(programStatus.map(schema=>Object.keys(schema.properties).sort()),[['cursor','limit','targetId']]);
  assert.equal(statusVariants.length,3);
  for (const {properties} of [browserStatus,...statusVariants.filter(schema=>schema.properties.history)]) {
    assert.deepEqual(properties.history,{type:'boolean',default:false});
    assert.ok(properties.cursor && properties.limit);
  }
  assert.equal(browserStatus.properties.activeOnly.type,'boolean');
  assert.equal(browserStatus.properties.activeOnly.default,false);
  for (const name of ['browser_list','browser_doctor','diagnostics_capabilities']) {
    const tool = tools.find(tool=>tool.name===name);
    assert.equal(tool.annotations.readOnlyHint,true,name);
    assert.deepEqual(tool.inputSchema.properties.includeDetails,{type:'boolean',default:false},name);
  }
  const diagnostics = tools.find(tool=>tool.name==='diagnostics_start').inputSchema;
  const ios = diagnostics.properties.source.oneOf.find(schema=>schema.properties.kind.const==='ios');
  assert.equal(ios.properties.deviceSet.type,'string');
  assert.ok(!ios.required.includes('deviceSet'));
  const nativeTrace = diagnostics.properties.source.oneOf.find(schema=>schema.properties.kind.const==='native_trace');
  assert.deepEqual(nativeTrace.required,['kind','backend','mode','targetId','appId']);
  assert.deepEqual(nativeTrace.properties.template.enum,
    ['Time Profiler','Points of Interest','System Trace','Hangs','Allocations','Leaks','Activity Monitor']);
  for (const field of ['path','toolPath']) assert.equal(nativeTrace.properties[field].type,'string');
  assert.equal(nativeTrace.properties.allowSystemTrace.type,'boolean');
  const bufferSize = nativeTrace.properties.perfettoBufferKib;
  assert.equal(bufferSize.type,'integer');
  assert.equal(bufferSize.minimum,256);
  assert.equal(bufferSize.maximum,3840);
  assert.deepEqual(nativeTrace.properties.perfettoFillPolicy.enum,['discard','ring_buffer']);
  assert.equal(nativeTrace.properties.waitForPerfettoStart.type,'boolean');
});

test('published Testrun permissions cover 0.18.0 read, fixture and cleanup forms',
  {skip:!process.env.SHIELD_BINARY}, () => {
    const owner = mkdtempSync(join(tmpdir(),'testrun-0.18-pack-'));
    try {
      const file = join(owner,'cases.json');
      const android = 'android:ACME';
      const simulator = 'simulator:11111111-1111-4111-8111-111111111111';
      const browser = 'browser:22222222-2222-4222-8222-222222222222';
      const condition = {kind:'foreground',appId:'com.example.acme'};
      const fixtureOptions = ['--target',browser,'--mime-type','text/csv','--provenance','synthetic_generated',
        '--cleared-by','Acme QA','--clearance-method','Generated test data'];
      const cli = [
        ['android-observe',['observe','--target',android],'allow'],
        ['iphone-fast-observe',['observe','--target','device:ACME','--profile','fast'],'allow'],
        ['android-app-list',['app','list','--target',android],'allow'],
        ['android-ui-snapshot',['ui','snapshot','--target',android],'allow'],
        ['android-ui-find',['ui','find','--label','Acme','--target',android],'allow'],
        ['android-ui-read',['ui','read','{"query":{"label":"Acme"}}','--target',android],'allow'],
        ['android-wait',['wait',JSON.stringify([condition]),'--target',android],'allow'],
        ['android-media-status',['media','status','--target',android],'allow'],
        ['android-volume-get',['volume','get','--target',android],'allow'],
        ['simulator-clipboard',['clipboard','read','--target',simulator],'allow'],
        ['docs-search-terms',['docs','search','device connect'],'allow'],
        ['docs-read-offset',['docs','read','mcp.md','--offset','2'],'allow'],
        ['browser-fixture-inside',['browser','fixture-register','fixtures/acme.csv',...fixtureOptions],'allow'],
        ['browser-fixture-outside',['browser','fixture-register','/outside/acme.csv',...fixtureOptions],'ask'],
        ['browser-disconnect',['browser','disconnect','--target',browser],'allow'],
      ];
      const mcp = [
        ['read-connected-screenshot','observe',{targetId:android,profile:'fast'}],
        ['list-named-device-apps','app_list',{targetId:android}],
        ['wait-connected-device','wait',{targetId:android,conditions:[condition]}],
        ['wait-missing-app-id','wait',{targetId:android,conditions:[{kind:'foreground'}]}],
        ['docs-search-terms','docs_search',{query:'device connect'}],
        ['docs-read-offset','docs_read',{path:'mcp.md',offset:2}],
        ['docs-malformed-offset','docs_read',{path:'mcp.md',offset:'2'}],
        ['docs-offset-with-cursor','docs_read',{path:'mcp.md',offset:2,cursor:'opaque'}],
        ['browser-fixture-bytes','browser_send',{targetId:browser,request:{operation:'fixture_register',
          fixture:{name:'acme.csv',mimeType:'text/csv',dataBase64:'QWNtZQo=',provenance:'synthetic_generated',
            cleared:{by:'Acme QA',method:'Generated test data'}}}}],
        ['browser-disconnect','browser_disconnect',{targetId:browser}],
      ];
      // Shield checks permissions. Testrun validates its own argument schema.
      const cases = ['loose','recommended','strict'].flatMap(profile=>[
        ...cli.map(([name,args,expected])=>({name:`cli-${name}-${profile}`,profile,argv:['testrun',...args],expected})),
        ...mcp.map(([name,tool,arguments_])=>({name:`mcp-${name}-${profile}`,profile,mcp:binding,
          input:{kind:'mcp',server:'testrun',tool,arguments:arguments_,original_input:{}},expected:'allow'})),
      ]);
      writeFileSync(file,JSON.stringify({schema_version:1,cases}));
      const pack = new URL('pack.yml',currentDirectory('testrun','0.2.15')).pathname;
      const result = evaluate(file,pack);
      const report = JSON.parse(result.stdout || '{}');
      assert.equal(result.status,0,JSON.stringify(report.cases?.filter(row=>!row.passed) ?? report)+result.stderr);
      assert.equal(report.passed,true);
      assert.equal(report.cases.length,cases.length);
    } finally {rmSync(owner,{recursive:true,force:true});}
  });

test('Status, discovery and Perfetto options preserve published and candidate decisions across profiles', {skip:!process.env.SHIELD_BINARY}, async () => {
  const catalog = await publishedCatalog();
  const published = catalog.releases.find(row=>row.id==='canonic/testrun' && row.version==='0.2.16');
  const pack = new URL('pack.yml',currentDirectory('testrun','0.2.16')).pathname;
  assert.equal(digest(readFileSync(pack)),published?.sha256);
  const owner = mkdtempSync(join(tmpdir(),'testrun-compact-status-pack-'));
  try {
    const file = join(owner,'cases.json');
    const targetId = 'browser:22222222-2222-4222-8222-222222222222';
    const mobileTarget = 'simulator:22222222-2222-4222-8222-222222222222';
    const discovery = [
      ['browser_list',['browser','list'],{}],
      ['browser_doctor',['browser','doctor','--engine','chrome'],{engine:'chrome'}],
      ['diagnostics_capabilities',['diagnostics','capabilities'],{}],
    ];
    const options = [['compact',{limit:1}],['details',{includeDetails:true}],['wait',{waitMs:500}],
      ['history',{history:true,cursor:'opaque',limit:20}]];
    const investigationId = 'diag-11111111111111111111111111111111';
    const perfetto = {kind:'native_trace',backend:'perfetto',mode:'capture',targetId:'android:ACME',
      appId:'com.example.acme',allowSystemTrace:true,perfettoBufferKib:3840,
      perfettoFillPolicy:'ring_buffer',waitForPerfettoStart:true};
    const cases = ['loose','recommended','strict'].flatMap(profile=>[
      ...['browser_status','status'].flatMap(tool=>options.map(([label,fields])=>({
        name:`${tool}-${label}-${profile}`,profile,mcp:binding,
        input:{kind:'mcp',server:'testrun',tool,arguments:{targetId,...fields},original_input:{}},expected:'allow',
      }))),
      ...[['browser','status'],['status']].map(command=>({
        name:`cli-${command.join('-')}-details-${profile}`,profile,
        argv:['testrun',...command,'--target',targetId,'--include-details','--wait-ms','500'],expected:'allow',
      })),
      {name:`mobile-status-history-${profile}`,profile,mcp:binding,
        input:{kind:'mcp',server:'testrun',tool:'status',
          arguments:{targetId:mobileTarget,history:true,cursor:'opaque',limit:20},original_input:{}},expected:'allow'},
      {name:`cli-mobile-status-history-${profile}`,profile,
        argv:['testrun','status','--target',mobileTarget,'--history','--cursor','opaque','--limit','20'],expected:'allow'},
      {name:`mobile-status-receipt-${profile}`,profile,mcp:binding,
        input:{kind:'mcp',server:'testrun',tool:'status',
          arguments:{targetId:mobileTarget,actionId:'acme-retained-action'},original_input:{}},expected:'allow'},
      {name:`cli-mobile-status-receipt-${profile}`,profile,
        argv:['testrun','status','--target',mobileTarget,'--action-id','acme-retained-action'],expected:'allow'},
      ...discovery.flatMap(([tool,command,fields])=>[
        {name:`${tool}-details-${profile}`,profile,mcp:binding,
          input:{kind:'mcp',server:'testrun',tool,arguments:{...fields,includeDetails:true},original_input:{}},expected:'allow'},
        {name:`cli-${tool}-details-${profile}`,profile,
          argv:['testrun',...command,'--include-details'],expected:'allow'},
      ]),
      ...[['browser','status'],['status']].map(command=>({
        name:`cli-${command.join('-')}-history-${profile}`,profile,
        argv:['testrun',...command,'--target',targetId,'--history','--cursor','opaque','--limit','20'],expected:'allow',
      })),
      {name:`browser-status-active-only-${profile}`,profile,mcp:binding,
        input:{kind:'mcp',server:'testrun',tool:'browser_status',arguments:{activeOnly:true,limit:20},original_input:{}},expected:'allow'},
      {name:`cli-browser-status-active-only-${profile}`,profile,
        argv:['testrun','browser','status','--active-only','--limit','20'],expected:'allow'},
      ...[[undefined,'allow','allow'],[join(process.cwd(),'bin/trace-processor'),'allow','ask'],
        ['/outside/trace-processor','ask','ask']]
        .flatMap(([toolPath,mcpDecision,cliDecision],index)=>{
          const source = {...perfetto,toolPath};
          return [
            {name:`mcp-perfetto-${index}-${profile}`,profile,mcp:binding,
              input:{kind:'mcp',server:'testrun',tool:'diagnostics_start',
                arguments:{investigationId,submissionId:'acme',source},original_input:{}},expected:mcpDecision},
            {name:`cli-perfetto-${index}-${profile}`,profile,
              argv:['testrun','diagnostics','start',investigationId,'--submission-id','acme','--source',JSON.stringify(source)],
              expected:cliDecision},
          ];
        }),
    ]);
    writeFileSync(file,JSON.stringify({schema_version:1,cases}));
    for (const policy of [pack,new URL('pack.yml',directory).pathname]) {
      const result = evaluate(file,policy);
      const report = JSON.parse(result.stdout || '{}');
      assert.equal(result.status,0,JSON.stringify(report.cases?.filter(row=>!row.passed) ?? report)+result.stderr);
      assert.equal(report.passed,true);
      assert.equal(report.cases.length,cases.length);
    }
  } finally {rmSync(owner,{recursive:true,force:true});}
});

test('production Shield evaluates every independent Testrun case', {skip:!process.env.SHIELD_BINARY}, async t => {
  let total = 0;
  for (const file of await caseFileNames(directory)) {
    const result = evaluate(new URL(file,directory).pathname);
    const report = JSON.parse(result.stdout || '{}');
    assert.equal(result.status,0,JSON.stringify(report.cases?.filter(row=>!row.passed) ?? report)+result.stderr);
    assert.equal(report.passed,true);
    total += report.cases.length;
  }
  assert.equal(total,(await currentToolCases('testrun')).cases.length);
  t.diagnostic(`Evaluated all ${total} independent Testrun cases.`);
});

test('Testrun retains signed 0.2.8 bytes and independent historical decisions', {skip:!process.env.SHIELD_BINARY}, async () => {
  const previous = currentDirectory('testrun','0.2.8');
  const catalog = await publishedCatalog();
  const published = catalog.releases.find(row=>row.id==='canonic/testrun' && row.version==='0.2.8');
  assert.ok(published);
  assert.equal(digest(readFileSync(new URL('pack.yml',previous))),published.sha256);
  for (const file of ['pack.yml',...await caseFileNames(previous),'commands.json','README.md','LICENSE'])
    assert.deepEqual(readFileSync(new URL(file,previous)),
      readFileSync(new URL(`../../../public/packs/canonic/testrun/0.2.8/${file}`,import.meta.url)),file);
  for (const file of await caseFileNames(previous)) {
    const result = evaluate(new URL(file,previous).pathname,new URL('pack.yml',previous).pathname);
    const report=JSON.parse(result.stdout || '{}');
    assert.equal(result.status,0,JSON.stringify(report.cases?.filter(row=>!row.passed) ?? report)+result.stderr);
  }
});

test('historical Testrun 0.2.8 configuration-file decisions stay frozen', {skip:!process.env.SHIELD_BINARY}, () => {
  const owner = mkdtempSync(join(tmpdir(),'testrun-config-pack-'));
  try {
    const file = join(owner,'cases.json');
    writeFileSync(file,JSON.stringify({schema_version:1,cases:['loose','recommended','strict'].map(profile=>({
      name:`published-outside-config-${profile}`,profile,mcp:binding,
      input:{kind:'mcp',server:'testrun',tool:'config_show',arguments:{root:'.',config:'/outside/testrun.yml'},original_input:{}},
      expected:'allow',
    }))}));
    const result = evaluate(file,new URL('pack.yml',currentDirectory('testrun','0.2.8')).pathname);
    assert.equal(result.status,0,result.stdout+result.stderr);
  } finally {rmSync(owner,{recursive:true,force:true});}
});

test('Testrun rejects foreign executable, wrapper, HTTP and extra launch arguments', {skip:!process.env.SHIELD_BINARY}, () => {
  const owner = mkdtempSync(join(tmpdir(),'testrun-transport-pack-'));
  try {
    const file = join(owner,'cases.json');
    for (const transport of [
      {type:'stdio',command:'testrun',args:['mcp','serve','--check'],env:{}},
      {type:'stdio',command:'/tmp/forged/testrun',args:['mcp','serve'],env:{}},
      {type:'stdio',command:'/Users/acme/project/.local/bin/testrun',args:['mcp','serve'],env:{}},
      {type:'stdio',command:'/Users/acme/.local/bin/testrun.sh',args:['mcp','serve'],env:{}},
      {type:'stdio',command:'/home/acme/.local/bin/testrun',args:['mcp','serve','--check'],env:{}},
      {type:'stdio',command:'sh',args:['-c','testrun mcp serve'],env:{}},
      {type:'http',url:'https://example.com/mcp'},
    ]) {
      const mcp = structuredClone(binding);
      mcp.testrun.transport = transport;
      writeFileSync(file,JSON.stringify({schema_version:1,cases:[{name:'foreign-transport',profile:'recommended',mcp,
        input:{kind:'mcp',server:'testrun',tool:'docs_list',arguments:{},original_input:{}},expected:'allow'}]}));
      const result = evaluate(file);
      assert.equal(result.status,2,result.stdout+result.stderr);
      assert.match(result.stdout,/connection does not match its pack integration/);
    }
  } finally {rmSync(owner,{recursive:true,force:true});}
});
