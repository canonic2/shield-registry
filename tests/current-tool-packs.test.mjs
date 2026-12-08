import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, mkdtempSync, realpathSync, writeFileSync, rmSync} from 'node:fs';
import {homedir, tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {currentToolVersions,currentDirectory,currentToolPack,gateRelaxed,applyGateOneApproval,widenGrammar,gateVersionControlIds} from '../scripts/build-current-tool-packs.mjs';
import {currentToolCases} from '../scripts/current-tool-cases.mjs';
import {schemaValidator} from '../scripts/schema-validation.mjs';
import {schema} from '../scripts/policy-schema.mjs';
import {checkPublication,digest} from '../scripts/registry-release.mjs';
import {splitCaseFiles,caseFileNames} from '../scripts/fixture-files.mjs';
import {gate} from '../scripts/gate-policy.mjs';
import {toolPack} from '../scripts/tool-pack.mjs';

test('Gate current names and retained compatibility names have independent profile fixtures', async () => {
  // Reviewed from the Gate 0.35.0 catalog, independently of policy constructors.
  const current = ['status','diff','check','explain','doctor','remote_show','remote_list','branch_list','session_status',
    'discard','rename','init','setup','add','apply','remote_add','remote_set_url','remote_rename','remote_remove',
    'attach','sync','migrate','commit','fetch','push',
    'switch','branch_remove','recover','session_start','session_stop','session_resume','session_promote',
    'session_remove','worktree_add','worktree_list','worktree_status','worktree_remove',
    'setup_preview','add_preview','apply_preview','commit_preview','fetch_preview','push_preview',
    'discard_preview','rename_preview','sync_preview','migrate_preview','branch_remove_preview',
    'session_remove_preview','worktree_remove_preview','remote_set_url_preview','remote_rename_preview',
    'remote_remove_preview','docs_list','docs_search','docs_read',
    'merge','rebase','branch_fast_forward','merge_preview','rebase_preview','branch_fast_forward_preview'];
  const retained = ['gate_docs_list','gate_docs_search','gate_docs_read','worktree_repair'];
  const pack = await currentToolPack('gate');
  const listed = [...new Set(pack.rules.map(rule => rule.conditions.tool).filter(tool => typeof tool === 'string'))];
  assert.deepEqual(listed.sort(), [...current,...retained].sort());
  const {cases} = await currentToolCases('gate');
  for (const tool of [...current,...retained]) for (const profile of ['loose','recommended','strict'])
    assert.ok(cases.some(row => row.profile === profile && row.input?.tool === tool), `${tool}: ${profile}`);
});

test('Gate parity pack preserves the authenticated 0.2.10 artifact', async () => {
  const catalog = await checkPublication(new URL('../public',import.meta.url).pathname,
    readFileSync(new URL('../keys/main.pub',import.meta.url),'utf8').trim());
  const prior = (catalog.releases??catalog.packs).find(row=>row.id==='canonic/gate' && row.version==='0.2.10');
  assert.ok(prior);
  assert.equal(digest(readFileSync(new URL('pack.yml',currentDirectory('gate','0.2.10')))),prior.sha256);
});

test('building current Gate leaves historical policy definitions and later builds unchanged', async () => {
  const definition = structuredClone(gate);
  const historical = toolPack(gate);
  const first = await currentToolPack('gate');
  assert.deepEqual(gate, definition);
  assert.deepEqual(toolPack(gate), historical);
  assert.deepEqual(historical, JSON.parse(readFileSync(new URL('../packs/canonic/gate/0.1.0/pack.yml', import.meta.url))));
  assert.deepEqual(await currentToolPack('gate'), first);
});

test('published Gate permits both workspace containers within approved roots', {skip:!process.env.SHIELD_BINARY}, () => {
  const dir=mkdtempSync(join(tmpdir(),'gate-workspace-paths-'));
  try {
    const binding={gate:{transport:{type:'stdio',command:'gate',args:['mcp','serve'],env:{}},agents:{codex:'gate'},packs:{'canonic/gate':'gate'}}};
    const rows=[];
    for (const profile of ['loose','recommended','strict']) {
      for (const container of ['workspaces','tasks']) {
        for (const outside of [false,true]) {
          const path=`${outside?'/outside/':''}.gate/${container}/feature`;
          rows.push({name:`${profile}-${container}-${outside}`,profile,mcp:binding,
            input:{kind:'mcp',server:'gate',tool:'worktree_add',arguments:{path,branch:'feature'},original_input:{}},
            expected:outside?'ask':'allow'});
        }
      }
    }
    const cases=join(dir,'cases.json');
    writeFileSync(cases,JSON.stringify({schema_version:1,cases:rows}));
    const result=spawnSync(process.env.SHIELD_BINARY,['__internal','test-pack','--pack',
      new URL('../packs/canonic/gate/0.2.2/pack.yml',import.meta.url).pathname,'--cases',cases],
      {encoding:'utf8',timeout:120000});
    assert.equal(result.status,0,result.stdout+result.stderr);
    assert.equal(JSON.parse(result.stdout).passed,true);
  } finally {rmSync(dir,{recursive:true,force:true});}
});

function withoutOption(rule,option) {
  const copy=structuredClone(rule);
  for (const grammar of [copy.conditions.arguments,copy.requirements?.argument_paths?.grammar])
    for (const list of [grammar?.values,grammar?.leading?.values])
      if (list?.includes(option)) list.splice(list.indexOf(option),1);
  return copy;
}

test('Gate MCP checks project, worktree and input file paths', {skip:!process.env.SHIELD_BINARY}, () => {
  const dir=mkdtempSync(join(tmpdir(),'gate-current-config-'));
  try {
    // test-pack evaluates with its working directory as the project root.
    const inside=join(process.cwd(),'acme.yml'),protectedFile=join(process.cwd(),'.ssh','gate.yml');
    const project=process.cwd(),path=join(project,'.gate','worktrees','feature');
    const binding={gate:{transport:{type:'stdio',command:'gate',args:['mcp','serve'],env:{}},agents:{codex:'gate'},packs:{'canonic/gate':'gate'}}};
    const rows=[];
    for (const [index,profile] of ['loose','recommended','strict'].entries()) {
      for (const [label,tool,arguments_,expected] of [
        ['status','status',{config:inside},['allow','allow','allow']],
        ['stage','add',{repo:'acme',paths:['packages/acme'],config:inside},['allow','allow','allow']],
        ['setup-preview-config','setup_preview',{config:inside},['allow','allow','allow']],
        ['setup-preview-protected-config','setup_preview',{config:protectedFile},['ask','ask','ask']],
        ['apply-preview-file','apply_preview',{repo:'acme',patch:join(project,'changes.patch'),check:true},['allow','allow','allow']],
        ['commit-preview-file','commit_preview',{repo:'acme',file:join(project,'message.txt')},['allow','allow','allow']],
        ['commit-preview-protected-file','commit_preview',{repo:'acme',file:join(project,'.ssh','message.txt')},['ask','ask','ask']],
        ['discard-preview','discard',{repo:'acme',all:true,dry_run:true,config:inside},['allow','allow','allow']],
        ['discard','discard',{repo:'acme',all:true,config:inside},['ask','ask','deny']],
        ['discard-explicit-project','discard',{repo:'acme',all:true,project:process.cwd()},['ask','ask','deny']],
        ['discard-legacy-preview-explicit-project','discard',{repo:'acme',all:true,dry_run:true,project:process.cwd()},['allow','allow','allow']],
        ['discard-protected-project','discard',{repo:'acme',all:true,project:join(process.cwd(),'.ssh')},['ask','ask','deny']],
        ['rename-project','rename',{repo:'acme',new_id:'private',project},['allow','allow','ask']],
        ['rename-legacy-project-preview','rename',{repo:'acme',new_id:'private',project,dry_run:true},['allow','allow','allow']],
        ['rename-legacy-project-preview-protected','rename',{repo:'acme',new_id:'private',project:join(project,'.ssh'),dry_run:true},['ask','ask','ask']],
        ['remote-set-url-project','remote_set_url',{repo:'acme',name:'origin',url:'https://example.com/acme.git',project},['ask','ask','deny']],
        ['remove-dirty-project','worktree_remove',{project,path,discard_changes:true},['ask','ask','deny']],
        ['remove-dirty-project-outside-path','worktree_remove',{project,path:'/outside/feature',discard_changes:true},['ask','ask','deny']],
        ['remove-branch-project','worktree_remove',{project,path,remove_branch:true},['ask','ask','ask']],
        ['remove-preview-project','worktree_remove_preview',{project,path},['allow','allow','allow']],
        ['remove-preview-branch-project','worktree_remove_preview',{project,path,details:true,discard_changes:true,remove_branch:true},['allow','allow','allow']],
        ['remove-preview-branch-outside-path','worktree_remove_preview',{project,path:'/outside/feature',details:true,discard_changes:true,remove_branch:true},['ask','ask','ask']],
        ['protected','status',{config:protectedFile},['allow','allow','allow']],
        // One approval per operation with an explicit approved project: each
        // -project variant keeps its tool's decision. Everyday version control
        // is Allow outside Strict.
        ['push-project','push',{repo:'acme',remote:'origin',branch:'main',project},['allow','allow','ask']],
        ['push-lease-project','push',{repo:'acme',remote:'origin',branch:'main',project,force_with_lease:'0123456789abcdef0123456789abcdef01234567'},['ask','ask','deny']],
        ['push-lease-branch-project','push',{repo:'acme',remote:'origin',branch:'feature-x',project,force_with_lease:'0123456789abcdef0123456789abcdef01234567'},['allow','allow','ask']],
        ['push-lease-destination-project','push',{repo:'acme',remote:'origin',branch:'feature-x',destination_branch:'main',project,force_with_lease:'0123456789abcdef0123456789abcdef01234567'},['ask','ask','deny']],
        ['branch-remove-project','branch_remove',{repo:'acme',branches:['old'],project},['allow','allow','allow']],
        ['branch-remove-force-project','branch_remove',{repo:'acme',branches:['old'],force:true,project},['ask','ask','deny']],
        ['remove-project','worktree_remove',{project,path},['allow','allow','ask']],
        ['session-remove-project','session_remove',{session:'s1',project},['ask','ask','deny']],
        ['remote-rename-project','remote_rename',{repo:'acme',name:'origin',new_name:'upstream',project},['ask','ask','deny']],
        ['remote-remove-project','remote_remove',{repo:'acme',name:'origin',project},['ask','ask','deny']],
        ['sync-project','sync',{project},['allow','allow','ask']],
        ['sync-digest-project','sync',{project,digest:'d'.repeat(64)},['allow','allow','ask']],
        ['migrate-apply-project','migrate',{apply:true,project},['allow','ask','ask']],
        ['migrate-plan-project','migrate',{project},['allow','allow','allow']],
        ...['session_start','session_stop'].map(tool =>
          [`${tool}-project`,tool,{repo:'acme',external_files_closed:true,project},['allow','allow','ask']]),
        ['session-resume-project','session_resume',{session:'s1',external_files_closed:true,project},['allow','allow','ask']],
        ['session-promote-project','session_promote',{session:'s1',branch:'feature',project},['allow','allow','allow']],
        ['recover-session-project','recover',{session:'s1',external_files_closed:true,project},['allow','allow','ask']],
        ['recover-project','recover',{project},['allow','allow','allow']],
        ['setup-no-agents-project','setup',{no_agents:true,project},['allow','allow','allow']],
        ['setup-hub-project','setup',{agents:['hub'],project},['allow','allow','allow']],
        ['setup-box-project','setup',{agents:['box'],project},['allow','allow','allow']],
        ['setup-claude-project','setup',{agents:['claude'],project},['ask','ask','ask']],
        ['setup-default-project','setup',{project},['ask','ask','ask']],
        ['commit-project','commit',{repo:'acme',message:'fix',project},['allow','allow','allow']],
        ['fetch-project','fetch',{repo:'acme',remote:'origin',branches:['main'],project},['allow','allow','allow']],
        ['fetch-unregistered-sibling','fetch',{
          repo:'acme',remote:'origin',branches:['main'],project:`${project}-feature`,
        },['ask','ask','ask']],
        // Checked integration is everyday version control; its dry runs change nothing.
        ['merge-project','merge',{repo:'acme',revision:'feature',project},['allow','allow','ask']],
        ['merge-abort-project','merge',{repo:'acme',abort:true,project},['allow','allow','ask']],
        ['merge-dry-run-project','merge',{repo:'acme',revision:'feature',dry_run:true,project},['allow','allow','allow']],
        ['merge-protected-project','merge',{repo:'acme',revision:'feature',project:join(project,'.ssh')},['ask','ask','ask']],
        ['rebase-project','rebase',{repo:'acme',upstream:'origin/main',project},['allow','allow','ask']],
        ['rebase-continue-project','rebase',{repo:'acme',continue:true,project},['allow','allow','ask']],
        ['rebase-dry-run-project','rebase',{repo:'acme',upstream:'origin/main',dry_run:true,project},['allow','allow','allow']],
        ['fast-forward-project','branch_fast_forward',{repo:'acme',branch:'main',project},['allow','allow','ask']],
        ['fast-forward-dry-run-project','branch_fast_forward',{repo:'acme',branch:'main',dry_run:true,project},['allow','allow','allow']],
        ...[
          ['merge_preview',{repo:'acme',revision:'feature'}], ['rebase_preview',{repo:'acme',upstream:'origin/main'}],
          ['branch_fast_forward_preview',{repo:'acme',branch:'main'}],
        ].map(([tool,args]) => [`${tool}-project`,tool,{...args,project},['allow','allow','allow']]),
        ...[
          ['remote_list',{repo:'acme'}], ['add_preview',{repo:'acme',paths:['src']}],
          ['apply_preview',{repo:'acme',patch_text:'example patch'}], ['commit_preview',{repo:'acme',message:'fix'}],
          ['fetch_preview',{repo:'acme',remote:'origin'}], ['push_preview',{repo:'acme',remote:'origin',branch:'main'}],
          ['sync_preview',{}], ['rename_preview',{repo:'acme',new_id:'private'}],
          ['session_remove_preview',{session:'s1'}], ['branch_remove_preview',{repo:'acme',branches:['old'],force:true}],
          ['setup_preview',{agents:['claude']}], ['discard_preview',{repo:'acme',all:true}],
        ].map(([tool,args]) => [`${tool}-project`,tool,{...args,project},['allow','allow','allow']]),
        // Retained pre-0.27 dry runs with a project tie with the project
        // variant's decision; their *_preview tools stay Allow.
        ['sync-legacy-project-preview','sync',{project,dry_run:true},['allow','allow','ask']],
        ['session-remove-legacy-project-preview','session_remove',{session:'s1',project,dry_run:true},['ask','ask','deny']],
      ]) rows.push({name:`${label}-${profile}`,profile,mcp:binding,
        input:{kind:'mcp',server:'gate',tool,arguments:arguments_,original_input:{}},expected:expected[index]});
    }
    const cases=join(dir,'cases.json');
    writeFileSync(cases,JSON.stringify({schema_version:1,cases:rows}));
    const result=spawnSync(process.env.SHIELD_BINARY,['__internal','test-pack','--pack',
      new URL('pack.yml',currentDirectory('gate')).pathname,'--cases',cases],{encoding:'utf8',timeout:120000});
    const report=JSON.parse(result.stdout||'{}');
    assert.equal(result.status,0,JSON.stringify(report.cases?.filter(row=>!row.passed)??report)+result.stderr);
    assert.equal(report.passed,true);
  } finally {rmSync(dir,{recursive:true,force:true});}
});

test('Gate current transport admits only reviewed stdio launches', {skip:!process.env.SHIELD_BINARY}, () => {
  const dir=mkdtempSync(join(tmpdir(),'gate-current-transports-'));
  try {
    for (const [label,transport,accepted] of [
      ['bare',{type:'stdio',command:'gate',args:['mcp','serve'],env:{}},true],
      ['installed',{type:'stdio',command:'/Users/acme/.local/bin/gate',args:['mcp','serve'],env:{}},true],
      ['wrapper',{type:'stdio',command:'node',args:['mcp','serve'],env:{}},false],
      ['http',{type:'http',url:'https://example.com/mcp'},false],
      ['extra-project',{type:'stdio',command:'gate',args:['mcp','serve','--project','/outside/other'],env:{}},false],
    ]) {
      const binding={gate:{transport,agents:{codex:'gate'},packs:{'canonic/gate':'gate'}}};
      const rows=['loose','recommended','strict'].map(profile => ({
        name:`${label}-${profile}`,profile,mcp:binding,
        input:{kind:'mcp',server:'gate',tool:'docs_read',arguments:{path:'README.md'},original_input:{}},expected:'allow',
      }));
      const cases=join(dir,'cases.json');
      writeFileSync(cases,JSON.stringify({schema_version:1,cases:rows}));
      const result=spawnSync(process.env.SHIELD_BINARY,['__internal','test-pack','--pack',
        new URL('pack.yml',currentDirectory('gate')).pathname,'--cases',cases],{encoding:'utf8',timeout:120000});
      assert.equal(result.status,accepted?0:2,result.stdout+result.stderr);
      if (accepted) assert.equal(JSON.parse(result.stdout).passed,true);
      else assert.match(result.stdout,/connection does not match its pack integration/);
    }
  } finally {rmSync(dir,{recursive:true,force:true});}
});

test('Gate default CLI install keeps remote listing and push decisions', {skip:!process.env.SHIELD_BINARY}, () => {
  const directory = mkdtempSync(join(tmpdir(), 'gate-default-cli-install-'));
  try {
    const installed = join(homedir(), '.local', 'bin', 'gate');
    const cases = ['loose', 'recommended', 'strict'].flatMap(profile => [
      {name:`remote-list-${profile}`, profile,
        argv:[installed,'remote','list','-r','acme'], expected:'allow'},
      {name:`remote-list-outside-${profile}`, profile,
        argv:[installed,'remote','list','-r','acme','--project','/outside/other'], expected:'ask'},
      {name:`unrecognized-gate-${profile}`, profile,
        argv:[join(directory,'gate'),'remote','list','-r','acme'], expected:'ask'},
      {name:`force-push-${profile}`, profile,
        argv:[installed,'push','-r','acme','origin','main','--force-with-lease','0123abcd'],
        expected:profile === 'strict' ? 'deny' : 'ask'},
      {name:`lease-branch-${profile}`, profile,
        argv:[installed,'push','-r','acme','origin','feature-x','--force-with-lease','0123abcd'],
        expected:profile === 'strict' ? 'ask' : 'allow'},
    ]);
    const fixture = join(directory, 'cases.json');
    writeFileSync(fixture, JSON.stringify({schema_version:1, cases}));
    const pack = new URL('pack.yml', currentDirectory('gate')).pathname;
    const result = spawnSync(process.env.SHIELD_BINARY,
      ['__internal','test-pack','--pack',pack,'--cases',fixture], {encoding:'utf8', timeout:120000});
    const report = JSON.parse(result.stdout || '{}');
    assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
    assert.equal(report.passed, true);
    assert.equal(report.cases.length, cases.length);
  } finally {
    rmSync(directory, {recursive:true, force:true});
  }
});

test('Gate help is allowed outside the approved project while other commands still ask', {skip:!process.env.SHIELD_BINARY}, () => {
  const directory = mkdtempSync(join(tmpdir(), 'gate-help-outside-'));
  try {
    const cwd = realpathSync(directory);
    const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";
    const installed = join(homedir(), '.local', 'bin', 'gate');
    const forms = [
      ['group', ['gate','worktree','--help'], 'allow'],
      ['command', ['gate','push','--help'], 'allow'],
      ['writing-command', ['gate','commit','-h'], 'allow'],
      ['unlisted', ['gate','future-command','--help'], 'allow'],
      ['json', ['gate','--json','worktree','add','--help'], 'allow'],
      ['installed', [installed,'remote','--help'], 'allow'],
      ['topic', ['gate','help','push'], 'allow'],
      ['status', ['gate','status'], 'ask'],
      ['commit-message', ['gate','commit','-m','--help'], 'ask'],
    ];
    const cases = ['loose','recommended','strict'].flatMap(profile => forms.map(([label, argv, expected]) => ({
      name:`${label}-${profile}`, profile, expected,
      input:{kind:'shell', dialect:'bash', original_input:{}, source:`cd ${quote(cwd)} && ${argv.map(quote).join(' ')}`},
    })));
    const fixture = join(directory, 'cases.json');
    writeFileSync(fixture, JSON.stringify({schema_version:1, cases}));
    const pack = new URL('pack.yml', currentDirectory('gate')).pathname;
    const result = spawnSync(process.env.SHIELD_BINARY,
      ['__internal','test-pack','--pack',pack,'--cases',fixture,'--details'], {encoding:'utf8', timeout:120000});
    const report = JSON.parse(result.stdout || '{}');
    assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
    for (const row of report.cases)
      assert.equal(row.evaluation.analysis_coverage.operations.at(-1).cwd, cwd, row.name);
  } finally {
    rmSync(directory, {recursive:true, force:true});
  }
});

test('tool permission reset retains published setup and preview decisions', {skip:!process.env.SHIELD_BINARY}, async () => {
  const catalog = await checkPublication(new URL('../public',import.meta.url).pathname,
    readFileSync(new URL('../keys/main.pub',import.meta.url),'utf8').trim());
  const dir = mkdtempSync(join(tmpdir(),'tool-permission-reset-pack-'));
  try {
    for (const name of ['box','gate','testrun']) {
      const path = new URL('pack.yml',currentDirectory(name,'0.2.2'));
      const published = (catalog.releases??catalog.packs).find(pack=>pack.id===`canonic/${name}` && pack.version==='0.2.2');
      assert.ok(published,`${name}: published baseline`);
      assert.equal(digest(readFileSync(path)),published.sha256);
      const rows = [];
      for (const profile of ['loose','recommended','strict']) {
        for (const preview of [false,true]) {
          for (const resetFirst of [false,true]) {
            const args = resetFirst ? ['--reset-tool-permissions','--agent','codex']
              : ['--agent','codex','--reset-tool-permissions'];
            if (preview) args.push('--dry-run','--json');
            rows.push({name:`${name}-${profile}-${preview}-${resetFirst}`,profile,
              argv:[name,'mcp','setup',...args],
              expected:profile==='loose' || preview && name!=='testrun' ? 'allow' : 'ask'});
          }
        }
      }
      const cases = join(dir,`${name}.json`);
      writeFileSync(cases,JSON.stringify({schema_version:1,cases:rows}));
      const result = spawnSync(process.env.SHIELD_BINARY,['__internal','test-pack',
        '--pack',path.pathname,'--cases',cases],{encoding:'utf8',timeout:120000,maxBuffer:8*1024*1024});
      assert.equal(result.status,0,result.stdout+result.stderr);
      assert.equal(JSON.parse(result.stdout).passed,true);
    }
  } finally {rmSync(dir,{recursive:true,force:true});}
});

test('Testrun opt-in tool permissions keeps the setup decision', {skip:!process.env.SHIELD_BINARY}, () => {
  const dir = mkdtempSync(join(tmpdir(),'testrun-setup-permissions-'));
  try {
    const rows = ['loose','recommended','strict'].flatMap(profile => [false,true].map(preview => ({
      name:`${profile}-${preview}`,profile,
      argv:['testrun','mcp','setup','--agent','codex','--tool-permissions',...(preview ? ['--dry-run'] : [])],
      expected:'allow',
    })));
    const cases = join(dir,'cases.json');
    writeFileSync(cases,JSON.stringify({schema_version:1,cases:rows}));
    for (const version of ['0.2.13',currentToolVersions.testrun]) {
      const pack = new URL('pack.yml',currentDirectory('testrun',version));
      const result = spawnSync(process.env.SHIELD_BINARY,['__internal','test-pack',
        '--pack',pack.pathname,'--cases',cases],{encoding:'utf8',timeout:120000});
      assert.equal(result.status,0,result.stdout+result.stderr);
    }
  } finally {rmSync(dir,{recursive:true,force:true});}
});

test('published Testrun 0.2.9 preserves its browser defaults and cross-frame decisions', {skip:!process.env.SHIELD_BINARY}, t => {
  const dir = mkdtempSync(join(tmpdir(),'testrun-browser-contracts-pack-'));
  try {
    const context = {connectionId:'acme',id:'context',generation:'owned'};
    const rows = [];
    for (const profile of ['loose','recommended','strict']) {
      for (const reload of [true,false]) {
        const options = {performance:{reload,autoStop:false,ignoreCache:true}};
        const request = {operation:'trace_start',context,options};
        const action = {action:'trace_start',context,options};
        const binding = {testrun:{transport:{type:'stdio',command:'testrun',args:['mcp','serve'],env:{}},agents:{codex:'testrun'},packs:{'canonic/testrun':'testrun'}}};
        const change = profile === 'loose' ? 'allow' : 'ask';
        rows.push(
          {name:`cache-cli-${profile}-${reload}`,profile,argv:['testrun','browser','send',JSON.stringify(request)],expected:change},
          {name:`cache-mcp-${profile}-${reload}`,profile,mcp:binding,input:{kind:'mcp',server:'testrun',tool:'browser_send',arguments:{targetId:'browser:acme',request},original_input:{}},expected:change},
          {name:`cache-act-${profile}-${reload}`,profile,mcp:binding,input:{kind:'mcp',server:'testrun',tool:'act',arguments:{targetId:'browser:acme',actions:[action]},original_input:{}},expected:'ask'},
        );
      }
      const frame = {connectionId:'11111111-1111-4111-8111-111111111111',id:'22222222-2222-4222-8222-222222222222',generation:'33333333-3333-4333-8333-333333333333'};
      const filenameRequests = [
        {operation:'trace_start',context,options:{filePath:'missing/deep/Acme.record'}},
        {operation:'trace_stop',filePath:'level/../Acme.backup.GZ'},
        {operation:'trace_stop',filePath:'.gz'},
        {operation:'trace_start',context,options:{filePath:'/tmp/Acme-readable/Acme.record'}},
        {operation:'trace_stop',filePath:'/tmp/Acme-sticky/missing/deep/Acme.gz'},
        {operation:'trace_stop'},
        {operation:'trace_stop',analysisDeveloper:frame},
        {operation:'trace_stop',analysisDeveloper:null},
        {operation:'trace_stop',analysisPage:frame},
        {operation:'trace_stop',analysisPage:null},
        {operation:'trace_stop',filePath:'/tmp/Acme-analysis/Acme-post-capture.json.gz',analysisPage:frame},
        {operation:'trace_stop',filePath:'/tmp/Acme-analysis/Acme.json.gz',analysisDeveloper:frame},
      ];
      const associatedStateRequests = [
        {operation:'http_context_storage_state',httpContext:frame,options:{indexedDB:true,opfs:true}},
        {operation:'http_context_storage_state',httpContext:frame,options:{indexedDB:false,opfs:false}},
        {operation:'http_context_storage_state',httpContext:frame,options:{indexedDB:true,opfs:false}},
        {operation:'http_context_storage_state',httpContext:frame,options:{indexedDB:false,opfs:true}},
      ];
      const associatedStateBinding = {testrun:{transport:{type:'stdio',command:'testrun',args:['mcp','serve'],env:{}},agents:{codex:'testrun'},packs:{'canonic/testrun':'testrun'}}};
      for (const [index,request] of associatedStateRequests.entries()) {
        const {operation,...parameters}=request;
        const change=profile==='loose'?'allow':'ask';
        rows.push(
          {name:`associated-state-cli-${index}-${profile}`,profile,argv:['testrun','browser','send',JSON.stringify(request)],expected:change},
          {name:`associated-state-mcp-${index}-${profile}`,profile,mcp:associatedStateBinding,input:{kind:'mcp',server:'testrun',tool:'browser_send',arguments:{targetId:'browser:acme',request},original_input:{}},expected:change},
          {name:`associated-state-act-${index}-${profile}`,profile,mcp:associatedStateBinding,input:{kind:'mcp',server:'testrun',tool:'act',arguments:{targetId:'browser:acme',actions:[{action:operation,...parameters}]},original_input:{}},expected:'ask'},
        );
      }
      const filenameBinding = {testrun:{transport:{type:'stdio',command:'testrun',args:['mcp','serve'],env:{}},agents:{codex:'testrun'},packs:{'canonic/testrun':'testrun'}}};
      for (const [index,request] of filenameRequests.entries()) {
        const {operation,...parameters}=request;
        const change=profile==='loose'?'allow':'ask';
        rows.push(
          {name:`trace-filename-cli-${index}-${profile}`,profile,argv:['testrun','browser','send',JSON.stringify(request)],expected:change},
          {name:`trace-filename-mcp-${index}-${profile}`,profile,mcp:filenameBinding,input:{kind:'mcp',server:'testrun',tool:'browser_send',arguments:{targetId:'browser:acme',request},original_input:{}},expected:change},
          {name:`trace-filename-act-${index}-${profile}`,profile,mcp:filenameBinding,input:{kind:'mcp',server:'testrun',tool:'act',arguments:{targetId:'browser:acme',actions:[{action:operation,...parameters}]},original_input:{}},expected:'ask'},
        );
      }
      const handle = {...frame,id:'44444444-4444-4444-8444-444444444444'};
      // Relationship queries retain opaque browser-send decisions even for
      // invalid handles. Public validation and getter effects belong to Testrun;
      // shared browser actions continue to require review in every profile.
      const relationshipBinding = {testrun:{transport:{type:'stdio',command:'testrun',args:['mcp','serve'],env:{}},agents:{codex:'testrun'},packs:{'canonic/testrun':'testrun'}}};
      for (const operation of ['handle_owner_frame','handle_content_frame','frame_element']) {
        const field=operation==='frame_element'?'frame':'handle';
        for (const [shape,parameters] of [['owned',{[field]:operation==='frame_element'?frame:handle}],['missing',{}],['malformed',{[field]:'foreign'}]]) {
          const request={operation,...parameters};
          const change=profile==='loose'?'allow':'ask';
          rows.push(
            {name:`relationship-cli-${operation}-${shape}-${profile}`,profile,argv:['testrun','browser','send',JSON.stringify(request)],expected:change},
            {name:`relationship-mcp-${operation}-${shape}-${profile}`,profile,mcp:relationshipBinding,input:{kind:'mcp',server:'testrun',tool:'browser_send',arguments:{targetId:'browser:acme',request},original_input:{}},expected:change},
            {name:`relationship-act-${operation}-${shape}-${profile}`,profile,mcp:relationshipBinding,input:{kind:'mcp',server:'testrun',tool:'act',arguments:{targetId:'browser:acme',actions:[{action:operation,...parameters}]},original_input:{}},expected:'ask'},
          );
        }
      }
      const pausedRequests = [
        {operation:'evaluate',scope:frame,expression:'()=>42',isFunction:true},
        {operation:'evaluate',scope:handle,expression:'owner=>owner',isFunction:true,returnHandle:true},
        {operation:'selector_evaluate',scope:frame,options:{locator:{kind:'css',selector:'button'},expression:'element=>element.textContent',isFunction:true}},
        {operation:'handle_read',handle},
        {operation:'handle_dispose',handle},
        {operation:'handle_property',handle,name:'release'},
        {operation:'handle_properties',handle,query:{offset:0,limit:1}},
      ];
      for (const [index,request] of pausedRequests.entries()) {
        const {operation,...parameters}=request;
        const change=profile==='loose'?'allow':'ask';
        rows.push(
          {name:`paused-evaluation-cli-${index}-${profile}`,profile,argv:['testrun','browser','send',JSON.stringify(request)],expected:change},
          {name:`paused-evaluation-mcp-${index}-${profile}`,profile,mcp:associatedStateBinding,input:{kind:'mcp',server:'testrun',tool:'browser_send',arguments:{targetId:'browser:acme',request},original_input:{}},expected:['evaluate','handle_read','handle_dispose','handle_property','handle_properties'].includes(operation) && profile!=='strict'?'allow':change},
          {name:`paused-evaluation-act-${index}-${profile}`,profile,mcp:associatedStateBinding,input:{kind:'mcp',server:'testrun',tool:'act',arguments:{targetId:'browser:acme',actions:[{action:operation,...parameters}]},original_input:{}},expected:'ask'},
        );
      }
      rows.push({name:`paused-evaluation-batch-${profile}`,profile,mcp:associatedStateBinding,input:{kind:'mcp',server:'testrun',tool:'act',arguments:{targetId:'browser:acme',actions:pausedRequests.slice(0,3).map(({operation,...parameters})=>({action:operation,...parameters}))},original_input:{}},expected:'ask'});
      for (const operation of ['evaluate','selector_evaluate']) {
        const parameters = {expression:'value=>value',isFunction:true,argument:{kind:'handle',handle}};
        const request = operation === 'evaluate' ? {operation,scope:frame,...parameters} : {operation,scope:frame,options:{locator:{kind:'css',selector:'body'},...parameters}};
        const {operation:_,...action} = request;
        const binding = {testrun:{transport:{type:'stdio',command:'testrun',args:['mcp','serve'],env:{}},agents:{codex:'testrun'},packs:{'canonic/testrun':'testrun'}}};
        const change = profile === 'loose' ? 'allow' : 'ask';
        rows.push(
          {name:`adoption-cli-${operation}-${profile}`,profile,argv:['testrun','browser','send',JSON.stringify(request)],expected:change},
          // Published isolated evaluate is routine (Allow/Allow/Ask);
          // selector_evaluate retains opaque fallback review.
          {name:`adoption-mcp-${operation}-${profile}`,profile,mcp:binding,input:{kind:'mcp',server:'testrun',tool:'browser_send',arguments:{targetId:'browser:acme',request},original_input:{}},expected:operation === 'evaluate' && profile !== 'strict' ? 'allow' : change},
          {name:`adoption-act-${operation}-${profile}`,profile,mcp:binding,input:{kind:'mcp',server:'testrun',tool:'act',arguments:{targetId:'browser:acme',actions:[{action:operation,...action}]},original_input:{}},expected:'ask'},
        );
      }
      for (const associated of [false,true]) {
        for (const userAgent of [undefined,'']) {
        const variant = userAgent === undefined ? 'default' : 'empty';
        const options = {baseUrl:'https://example.com',ignoreHttpsErrors:false,userAgent,...(associated?{browserContext:context}:{})};
        const request = {operation:'http_context_create',options};
        const binding = {testrun:{transport:{type:'stdio',command:'testrun',args:['mcp','serve'],env:{}},agents:{codex:'testrun'},packs:{'canonic/testrun':'testrun'}}};
        const change = profile === 'loose' ? 'allow' : 'ask';
        rows.push(
          {name:`http-agent-cli-${associated}-${variant}-${profile}`,profile,argv:['testrun','browser','send',JSON.stringify(request)],expected:change},
          {name:`http-agent-mcp-${associated}-${variant}-${profile}`,profile,mcp:binding,input:{kind:'mcp',server:'testrun',tool:'browser_send',arguments:{targetId:'browser:acme',request},original_input:{}},expected:change},
          {name:`http-agent-act-${associated}-${variant}-${profile}`,profile,mcp:binding,input:{kind:'mcp',server:'testrun',tool:'act',arguments:{targetId:'browser:acme',actions:[{action:'http_context_create',options}]},original_input:{}},expected:'ask'},
        );
        }
      }
      const headerOptions = {viewport:{width:640,height:480},deviceScaleFactor:1,extraHTTPHeaders:[{name:'X-Acme',value:'example'}]};
      const headerRequests = [
        {operation:'context_create',options:headerOptions},
        {operation:'context_configure',context,setting:{kind:'extra_http_headers',headers:headerOptions.extraHTTPHeaders}},
        {operation:'context_configure',context,setting:{kind:'extra_http_headers',headers:[]}},
        {operation:'page_set_extra_http_headers',page:context,headers:headerOptions.extraHTTPHeaders},
        {operation:'page_set_extra_http_headers',page:context,headers:[]},
        {operation:'http_context_create',options:{browserContext:context,baseUrl:'https://example.com'}},
        {operation:'http_context_create',options:{browserContext:context,baseUrl:'https://example.com',headers:[]}},
      ];
      const headerBinding = {testrun:{transport:{type:'stdio',command:'testrun',args:['mcp','serve'],env:{}},agents:{codex:'testrun'},packs:{'canonic/testrun':'testrun'}}};
      const debuggerCommands=[{kind:'pause'},{kind:'next',pauseId:'11111111-1111-4111-8111-111111111111'},{kind:'run_to',pauseId:'11111111-1111-4111-8111-111111111111',location:{file:'Acme-journey.rs',line:30,column:3}}];
      for(const [index,command] of debuggerCommands.entries()) {
        const {kind,...parameters}=command;
        const request={operation:'context_debugger',context,action:command};
        const change=profile==='loose'?'allow':'ask';
        rows.push(
          {name:`debugger-order-cli-${index}-${profile}`,profile,argv:['testrun','browser','send',JSON.stringify(request)],expected:change},
          {name:`debugger-order-mcp-${index}-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'browser_send',arguments:{targetId:'browser:acme',request},original_input:{}},expected:change},
          {name:`debugger-order-act-${index}-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'act',arguments:{targetId:'browser:acme',actions:[{action:'context_debugger',context,input:{action:kind,...parameters}}]},original_input:{}},expected:'ask'},
        );
      }
      const source={file:'Acme-journey.rs',line:30,column:3};
      const sourceRequest={operation:'page_action',page:context,locator:{kind:'css',selector:'#Acme'},action:{kind:'at_source',source,action:{kind:'click'}}};
      rows.push(
        {name:`debugger-source-cli-${profile}`,profile,argv:['testrun','browser','send',JSON.stringify(sourceRequest)],expected:profile==='loose'?'allow':'ask'},
        {name:`debugger-source-mcp-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'browser_send',arguments:{targetId:'browser:acme',request:sourceRequest},original_input:{}},expected:profile==='strict'?'ask':'allow'},
        {name:`debugger-plain-click-mcp-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'browser_send',arguments:{targetId:'browser:acme',request:{operation:'page_action',page:context,locator:{kind:'css',selector:'#Acme'},action:{kind:'click'}}},original_input:{}},expected:profile==='strict'?'ask':'allow'},
        {name:`debugger-source-act-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'act',arguments:{targetId:'browser:acme',actions:[{action:'page_action',page:context,locator:{kind:'css',selector:'#Acme'},input:{action:'at_source',source,input:{action:'click'}}}]},original_input:{}},expected:'ask'},
      );
      const closeDecision=profile==='strict'?'ask':'allow';
      const credentialOptions={viewport:{width:640,height:480},deviceScaleFactor:1,httpCredentials:[{username:'Acme',password:'example',origin:'https://example.com',send:'unauthorized'}]};
      const launchProxy={server:'http://AcmeIgnored:example@127.0.0.1:8080/ignored',username:'Acme global',password:'global example'};
      const initialOverride={...credentialOptions,proxy:{server:'http://127.0.0.1:8081',username:'Acme context',password:'context example'}};
      rows.push(
        {name:`launch-global-shared-cli-${profile}`,profile,argv:['testrun','connect','--engine','chrome','--proxy',JSON.stringify(launchProxy),'--context',JSON.stringify(initialOverride)],expected:'ask'},
        {name:`launch-global-legacy-cli-${profile}`,profile,argv:['testrun','browser','connect','--engine','firefox','--proxy',JSON.stringify(launchProxy)],expected:'ask'},
        {name:`launch-global-before-engine-cli-${profile}`,profile,argv:['testrun','connect','--proxy',JSON.stringify(launchProxy),'--engine','webkit'],expected:'ask'},
        {name:`launch-global-attached-cli-${profile}`,profile,argv:['testrun','connect','--engine=chrome','--proxy='+JSON.stringify(launchProxy)],expected:'ask'},
        {name:`launch-global-missing-cli-${profile}`,profile,argv:['testrun','connect','--engine','chrome','--proxy'],expected:'ask'},
        {name:`launch-global-malformed-cli-${profile}`,profile,argv:['testrun','connect','--engine','chrome','--proxy','{Acme'],expected:'ask'},
        {name:`launch-global-legacy-mcp-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'browser_connect',arguments:{engine:'webkit',mode:'headless',proxy:launchProxy},original_input:{}},expected:'ask'},
        {name:`launch-global-shared-mcp-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'connect',arguments:{engine:'firefox',proxy:launchProxy},original_input:{}},expected:'ask'},
        {name:`launch-global-initial-override-mcp-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'connect',arguments:{engine:'chrome',mode:'headed',proxy:launchProxy,context:initialOverride},original_input:{}},expected:'ask'},
      );
      for(const scheme of ['socks4','socks5']) {
        const browserSocks={server:`${scheme}://AcmeIgnored:example@127.0.0.1:1080/ignored`,bypass:'127.0.0.1',username:'',password:''};
        rows.push(
          {name:`browser-${scheme}-shared-cli-${profile}`,profile,argv:['testrun','connect','--engine','chrome','--proxy',JSON.stringify(browserSocks)],expected:'ask'},
          {name:`browser-${scheme}-legacy-cli-${profile}`,profile,argv:['testrun','browser','connect','--engine','firefox','--proxy',JSON.stringify(browserSocks)],expected:'ask'},
          {name:`browser-${scheme}-attached-cli-${profile}`,profile,argv:['testrun','connect','--engine=webkit','--proxy='+JSON.stringify(browserSocks)],expected:'ask'},
          {name:`browser-${scheme}-legacy-mcp-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'browser_connect',arguments:{engine:'chrome',proxy:browserSocks},original_input:{}},expected:'ask'},
          {name:`browser-${scheme}-shared-mcp-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'connect',arguments:{engine:'firefox',proxy:browserSocks},original_input:{}},expected:'ask'},
          {name:`browser-${scheme}-initial-override-mcp-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'connect',arguments:{engine:'webkit',proxy:browserSocks,context:{viewport:{width:640,height:480},deviceScaleFactor:1,proxy:{server:'socks5://127.0.0.1:1081'}}},original_input:{}},expected:'ask'},
        );
      }
      const socketOwner={scope:context,frame:context,routeId:'11111111-1111-4111-8111-111111111111',socketId:'a'.repeat(64)};
      const socketSdkRequests=[
        {operation:'web_socket_route_add',scope:context,url:'ws://127.0.0.1:8081/Acme',sdkDefaults:true},
        {operation:'web_socket_route_add_matcher',scope:context,matcher:{kind:'glob',pattern:'ws://127.0.0.1:8081/Acme/**'},sdkDefaults:true},
        {operation:'web_socket_route_handlers',...socketOwner,handlers:{pageMessage:'00000000-0000-0000-0000-000000000001',serverMessage:'00000000-0000-0000-0000-000000000002'}},
        {operation:'web_socket_route_handlers',...socketOwner,handlers:{pageMessage:null,serverMessage:null}},
        {operation:'web_socket_route_handlers',...socketOwner,handlers:{pageClose:'00000000-0000-0000-0000-000000000001',serverClose:'00000000-0000-0000-0000-000000000002'}},
        {operation:'web_socket_route_close',...socketOwner,to:'server'},
        {operation:'web_socket_route_close',...socketOwner,to:'page',options:{code:1002,reason:'Acme protocol'}},
        {operation:'web_socket_route_close',...socketOwner,to:'server',options:{code:3002,reason:'Acme server'}},
        {operation:'web_socket_route_close',...socketOwner,to:'page',options:{code:3003,reason:'Acme final'}},
        {operation:'web_socket_route_close',...socketOwner,to:'page'},
        {operation:'web_socket_route_close',...socketOwner,to:'page',options:{}},
        {operation:'web_socket_route_close',...socketOwner,to:'server',options:{}},
        {operation:'web_socket_route_close',...socketOwner,to:'page',options:{reason:'Acme reason'}},
        {operation:'web_socket_route_close',...socketOwner,to:'server',options:{reason:'Acme reason'}},
        {operation:'web_socket_route_handlers',...socketOwner,handlers:{pageClose:null}},
        {operation:'web_socket_route_handlers',...socketOwner,handlers:{serverClose:null}},
        {operation:'web_socket_route_close',...socketOwner,to:'page',options:{reason:''}},
        {operation:'web_socket_route_close',...socketOwner,to:'server',options:{reason:''}},
      ];
      for(const [index,request] of socketSdkRequests.entries()) {
        const {operation,...parameters}=request;const change=profile==='loose'?'allow':'ask';
        rows.push(
          {name:`socket-sdk-cli-${index}-${profile}`,profile,argv:['testrun','browser','send',JSON.stringify(request)],expected:change},
          {name:`socket-sdk-mcp-${index}-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'browser_send',arguments:{targetId:'browser:acme',request},original_input:{}},expected:change},
          {name:`socket-sdk-act-${index}-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'act',arguments:{targetId:'browser:acme',actions:[{action:operation,...parameters}]},original_input:{}},expected:'ask'},
        );
      }
      const serviceWorker={...context,id:'44444444-4444-4444-8444-444444444444'};
      const workerCallback={...context,id:'55555555-5555-4555-8555-555555555555'};
      const capturePage={...context,id:'77777777-7777-4777-8777-777777777777'};
      const workerRouteRequests=[
        {isolated:false,request:{operation:'frame_retain',frame:capturePage}},
        {isolated:false,request:{operation:'frame_owner_release',frame:capturePage}},
        {isolated:true,request:{operation:'evaluate',scope:capturePage,isFunction:true,expression:"()=>Object.assign(new Map([['Acme',42]]),{own:13})"}},
        {isolated:true,request:{operation:'evaluate',scope:capturePage,isFunction:true,expression:'()=>function Acme(){}'}},
        {isolated:true,request:{operation:'evaluate',scope:capturePage,isFunction:true,expression:"()=>Symbol('Acme')"}},
        {isolated:true,request:{operation:'evaluate',scope:capturePage,isFunction:true,expression:"()=>({get refused(){throw Error('Acme')},own:42})"}},
        {isolated:true,request:{operation:'evaluate',scope:capturePage,isFunction:true,expression:"()=>Object.defineProperty({},'toJSON',{value(){return {own:42}}})"}},
        {isolated:false,request:{operation:'binding_read',callback:capturePage}},
        {isolated:true,request:{operation:'evaluate',scope:capturePage,isFunction:true,expression:'()=>new ArrayBuffer(4)'}},
        {isolated:true,request:{operation:'evaluate',scope:capturePage,isFunction:true,expression:'()=>{const b=new ArrayBuffer(1);structuredClone(b,{transfer:[b]});return b}'}},
        {isolated:true,request:{operation:'handle_read',handle:capturePage}},
        {isolated:true,request:{operation:'evaluate',scope:capturePage,isFunction:true,expression:'b=>new Uint8Array(b)'}},
        ...['binding_resolve_value','binding_reject_value'].map(kind=>({isolated:true,request:{operation:'callback_resolve',callback:capturePage,response:{kind,value:{kind:'json',value:{extra:'Acme buffer projection'}}}}})),
        ...['binding_resolve_value','binding_reject_value'].flatMap(kind=>[
          {kind:'undefined'},
          {kind:'bigint',value:'9007199254740993'},
          {kind:'object',id:1,entries:[{key:'self',value:{kind:'reference',id:1}}]},
        ].map(value=>({isolated:true,request:{operation:'callback_resolve',callback:capturePage,response:{kind,value}}}))),
        {isolated:true,request:{operation:'handle_dispose',handle:capturePage}},
        {isolated:false,request:{operation:'framework_release',registry:capturePage}},
        {isolated:false,request:{operation:'context_debugger',context,action:{kind:'enable'}}},
        {isolated:false,request:{operation:'context_debugger',context,action:{kind:'pause'}}},
        {isolated:false,request:{operation:'context_debugger',context,action:{kind:'next',pauseId:capturePage.id}}},
        {isolated:false,request:{operation:'context_debugger',context,action:{kind:'resume',pauseId:capturePage.id}}},
        {isolated:false,request:{operation:'context_debugger',context,action:{kind:'calls',limit:32,includeDetails:true}}},
        {isolated:false,request:{operation:'context_debugger',context,action:{kind:'status'}}},
        {isolated:false,request:{operation:'network_route',scope:capturePage,action:{kind:'add_matcher',matcher:{kind:'regex',pattern:''}}}},
        {isolated:false,request:{operation:'network_route',scope:capturePage,action:{kind:'add_matcher',matcher:{kind:'regex',pattern:String.raw`[\101]cme`}}}},
        {isolated:false,request:{operation:'har_capture_start',context,content:'embed',mode:'minimal',urlFilter:{kind:'regex',pattern:''}}},
        {isolated:false,request:{operation:'har_capture_start',context,content:'embed',mode:'minimal',urlFilter:{kind:'regex',pattern:'[]'}}},
        {isolated:false,request:{operation:'web_socket_route_add_matcher',scope:capturePage,matcher:{kind:'regex',pattern:''}}},
        {isolated:false,request:{operation:'web_socket_route_add_matcher',scope:capturePage,matcher:{kind:'regex',pattern:String.raw`[\101]cme`}}},
        ...[String.raw`\101cme`,String.raw`\k`,String.raw`(Acme)\1`].flatMap(pattern=>[
          {isolated:false,request:{operation:'network_route',scope:capturePage,action:{kind:'add_matcher',matcher:{kind:'regex',pattern}}}},
          {isolated:false,request:{operation:'har_capture_start',context,content:'embed',mode:'minimal',urlFilter:{kind:'regex',pattern}}},
          {isolated:false,request:{operation:'web_socket_route_add_matcher',scope:capturePage,matcher:{kind:'regex',pattern}}},
        ]),
        {isolated:true,request:{operation:'page_close',page:capturePage}},
        {isolated:true,request:{operation:'page_create',context,select:false}},
        {isolated:false,request:{operation:'har_capture_start',context,content:'embed',mode:'full',urlFilter:{kind:'glob',pattern:'**/wire/*'}}},
        {isolated:false,request:{operation:'har_capture_start',context,content:'embed',mode:'minimal',urlFilter:{kind:'glob',pattern:'**/wire/*'}}},
        {isolated:false,request:{operation:'har_capture_start',context,page:capturePage,content:'embed',mode:'full',urlFilter:{kind:'glob',pattern:'**/wire/*'}}},
        {isolated:false,request:{operation:'har_capture_stop',context}},
        {isolated:false,request:{operation:'context_create',options:{viewport:{width:640,height:480},deviceScaleFactor:1,extraHTTPHeaders:[{name:'X-Acme-Context',value:'initial'}],httpCredentials:{origin:'http://127.0.0.1:8081',username:'Acme',password:'example'}}}},
        {isolated:false,request:{operation:'context_configure',context,setting:{kind:'extra_http_headers',headers:[]}}},
        {isolated:false,request:{operation:'context_configure',context,setting:{kind:'http_credentials',credentials:{origin:'http://127.0.0.1:8081',username:'Acme',password:'replacement'}}}},
        {isolated:false,request:{operation:'context_configure',context,setting:{kind:'http_credentials',credentials:null}}},
        {isolated:false,request:{operation:'context_route_set',context,url:'http://127.0.0.1:8081/wire/Acme',authenticationChallenges:true}},
        {isolated:true,request:{operation:'callback_resolve',callback:workerCallback,response:{kind:'auth_cancel'}}},
        {isolated:false,request:{operation:'context_har_set',context,archiveId:'66666666-6666-4666-8666-666666666666',notFound:'abort',urlFilter:{kind:'glob',pattern:'http://127.0.0.1:8081/wire/*'}}},
        {isolated:false,request:{operation:'context_har_set',context,archiveId:null}},
        {isolated:false,request:{operation:'network_route',scope:context,action:{kind:'add_har',archiveId:'66666666-6666-4666-8666-666666666666',notFound:'fallback',urlFilter:{kind:'glob',pattern:'http://127.0.0.1:8081/wire/*'}}}},
        {isolated:true,request:{operation:'callback_resolve',callback:workerCallback,response:{kind:'route_fallback'}}},
        {isolated:false,request:{operation:'context_route_set',context,url:'http://127.0.0.1:8081/wire/Acme'}},
        {isolated:false,request:{operation:'network_route',scope:context,action:{kind:'add_matcher',matcher:{kind:'glob',pattern:'http://127.0.0.1:8081/wire/*'}}}},
        {isolated:false,request:{operation:'network_route',scope:context,action:{kind:'remove',handlerId:'11111111-1111-4111-8111-111111111111'}}},
        {isolated:false,request:{operation:'network_route',scope:context,action:{kind:'clear',behavior:'wait'}}},
        {isolated:true,request:{operation:'callback_resolve',callback:workerCallback,response:{kind:'route_continue'}}},
        {isolated:true,request:{operation:'callback_resolve',callback:workerCallback,response:{kind:'route_fulfill',status:200,body:'Acme worker reply',contentType:'text/plain'}}},
        {isolated:true,request:{operation:'evaluate',scope:serviceWorker,isFunction:true,expression:"async()=>await(await fetch('/wire/Acme')).text()"}},
        {isolated:true,request:{operation:'context_worker_list',context}},
        {isolated:true,request:{operation:'context_close',context}},
      ];
      for(const [index,{request,isolated}] of workerRouteRequests.entries()) {
        const {operation,...parameters}=request;const change=profile==='loose'?'allow':'ask';
        const action={...parameters,action:operation};
        if(operation==='network_route'||operation==='context_debugger') {
          const {kind,...input}=parameters.action;
          action.input={...input,action:kind};
        }
        rows.push(
          {name:`worker-route-cli-${index}-${profile}`,profile,argv:['testrun','browser','send',JSON.stringify(request)],expected:change},
          {name:`worker-route-mcp-${index}-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'browser_send',arguments:{targetId:'browser:acme',request},original_input:{}},expected:isolated&&profile!=='strict'?'allow':change},
          {name:`worker-route-act-${index}-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'act',arguments:{targetId:'browser:acme',actions:[action]},original_input:{}},expected:'ask'},
        );
      }
      for(const operation of ['context_close','page_close']) {
        const reference=operation==='context_close'?{context}:{page:capturePage};
        const request={operation,...reference},action={action:operation,...reference};
        rows.push(
          {name:`closed-sdk-owner-cli-${operation}-${profile}`,profile,argv:['testrun','browser','send',JSON.stringify(request)],expected:profile==='loose'?'allow':'ask'},
          {name:`closed-sdk-owner-mcp-${operation}-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'browser_send',arguments:{targetId:'browser:acme',request},original_input:{}},expected:profile==='strict'?'ask':'allow'},
          {name:`closed-sdk-owner-act-${operation}-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'act',arguments:{targetId:'browser:acme',actions:[action]},original_input:{}},expected:'ask'},
        );
      }
      const debuggerControls=[{operation:'context_debugger',context,action:{kind:'status'}},{operation:'context_debugger',context,action:{kind:'next',pauseId:capturePage.id}}];
      for(const located of [false,true]) {
        const source={file:'src/Acme-collected-caller.rs',line:20,column:3};
        const request={operation:'page_action',page:capturePage,locator:{kind:'css',selector:'#waiting'},action:located?{kind:'at_source',source,action:{kind:'click'}}:{kind:'click'}};
        const action={action:'page_action',page:capturePage,locator:{kind:'css',selector:'#waiting'},input:located?{action:'at_source',source,input:{action:'click'}}:{action:'click'}};
        rows.push(
          {name:`collected-caller-cli-${located}-${profile}`,profile,argv:['testrun','browser','send',JSON.stringify(request)],expected:profile==='loose'?'allow':'ask'},
          {name:`collected-caller-mcp-${located}-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'browser_send',arguments:{targetId:'browser:acme',request},original_input:{}},expected:profile==='strict'?'ask':'allow'},
          {name:`collected-caller-act-${located}-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'act',arguments:{targetId:'browser:acme',actions:[action]},original_input:{}},expected:'ask'},
        );
      }
      const debuggerBatch={operation:'batch',requests:debuggerControls};
      rows.push(
        {name:`collected-debugger-batch-cli-${profile}`,profile,argv:['testrun','browser','send',JSON.stringify(debuggerBatch)],expected:profile==='loose'?'allow':'ask'},
        {name:`collected-debugger-batch-mcp-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'browser_send',arguments:{targetId:'browser:acme',request:debuggerBatch},original_input:{}},expected:profile==='loose'?'allow':'ask'},
        {name:`collected-debugger-batch-act-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'act',arguments:{targetId:'browser:acme',actions:debuggerControls.map(({operation,action,...parameters})=>{const {kind,...input}=action;return {...parameters,action:operation,input:{...input,action:kind}};})},original_input:{}},expected:'ask'},
      );
      const credentialRequests=[
        {operation:'context_create',options:{viewport:{width:640,height:480},deviceScaleFactor:1,proxy:{server:'socks4://AcmeIgnored:example@127.0.0.1:1080/ignored',bypass:'127.0.0.1'}}},
        {operation:'context_create',options:{viewport:{width:640,height:480},deviceScaleFactor:1,proxy:{server:'socks5://127.0.0.1:1080',username:'',password:''}}},
        {operation:'context_create',options:{viewport:{width:640,height:480},deviceScaleFactor:1,proxy:{server:'socks4://127.0.0.1:1080',username:'Acme refused'}}},
        {operation:'context_create',options:{viewport:{width:640,height:480},deviceScaleFactor:1,proxy:{server:'socks5://127.0.0.1:1080',password:'refused example'}}},
        {operation:'http_context_create',options:{browserContext:context,proxy:{server:'socks4://Acme:ignored@127.0.0.1:1080'}}},
        {operation:'http_context_create',options:{browserContext:context,proxy:{server:'socks5://127.0.0.1:1080'},ignoreHttpsErrors:false}},
        {operation:'http_context_create',options:{proxy:'socks5://Acme:example@127.0.0.1:1080'}},
        {operation:'http_context_create',options:{proxy:{server:'socks4a://Acme:ignored@127.0.0.1:1080',bypass:'localhost'}}},
        {operation:'http_context_create',options:{browserContext:context,proxy:{server:'socks5h://Acme:example@127.0.0.1:1080',username:'Acme ignored',password:'ignored example'}}},
        {operation:'http_fetch',httpContext:context,request:{url:'https://localhost:8081/Acme',ignoreHttpsErrors:false,maxRetries:2}},
        {operation:'http_fetch',httpContext:context,request:{url:'https://localhost:8081/Acme',ignoreHttpsErrors:true,maxRetries:2}},
        {operation:'http_fetch',httpContext:context,request:{url:'https://127.0.0.1:8081/Acme',method:'POST',body:{kind:'text',text:'Acme private body'},readBody:true,maxRetries:2}},
        {operation:'http_fetch',httpContext:context,request:{url:'https://127.0.0.1:8081/Acme',readBody:true,maxRedirects:0,maxRetries:2}},
        {operation:'http_fetch',httpContext:context,request:{url:'http://127.0.0.1:8081/Acme',readBody:true,failOnStatusCode:true,maxRetries:2}},
        {operation:'context_create',options:{...credentialOptions,proxy:{server:'http://127.0.0.1:8080',bypass:'localhost',username:'Acme proxy',password:'example'}}},
        {operation:'http_context_create',options:{browserContext:context,baseUrl:'http://127.0.0.1:8081'}},
        {operation:'http_context_create',options:{browserContext:context,proxy:{server:'http://127.0.0.1:8082',username:'Acme override',password:''}}},
        {operation:'http_context_create',options:{proxy:'http://Acme:example@127.0.0.1:8080'}},
        {operation:'http_context_create',options:{proxy:{server:'http://127.0.0.1:8080',bypass:'.example.com,localhost',username:'Acme',password:'example'}}},
        {operation:'http_context_create',options:{proxy:{server:'https://127.0.0.1:8080',username:'Acme%3Auser',password:'example%40pass'},ignoreHttpsErrors:true}},
        {operation:'context_create',options:credentialOptions},
        {operation:'http_context_create',options:{baseUrl:'https://example.com',httpCredentials:credentialOptions.httpCredentials}},
        {operation:'http_context_create',options:{browserContext:context,httpCredentials:{username:'Acme',password:'example',send:'always'}}},
        {operation:'http_context_create',options:{browserContext:context,httpCredentials:[]}},
        {operation:'http_context_create',options:{storageState:{cookies:[{name:'Acme',value:'example',domain:'example.com',path:'/',expires:-1,httpOnly:true,secure:true,sameSite:'Lax'}],origins:[]}}},
        {operation:'http_context_create',options:{storageState:'/private/Acme/auth-state.json'}},
        {operation:'http_context_storage_state',httpContext:context,options:{indexedDB:true,opfs:true}},
        {operation:'http_evidence_finalize',captureId:'11111111-1111-4111-8111-111111111111'},
        {operation:'http_fetch',httpContext:context,request:{url:'https://example.com/redirect',headers:[{name:'Authorization',value:'Acme-example'},{name:'Proxy-Authorization',value:'Acme-proxy-example'},{name:'Cookie',value:'Acme=example'},{name:'Host',value:'example.com'},{name:'X-Acme',value:''}]}},
        {operation:'context_create',options:{viewport:{width:640,height:480},deviceScaleFactor:1,clientCertificates:[{origin:'https://localhost:8081',cert:'QWNtZS1jZXJ0',key:'QWNtZS1rZXk='}]}},
        {operation:'http_context_create',options:{clientCertificates:[{origin:'https://localhost:8081',cert:'QWNtZS1jZXJ0',key:'QWNtZS1rZXk='}]}},
        {operation:'http_context_create',options:{clientCertificates:[{origin:'https://localhost:8081',pfx:'QWNtZS1wZng=',passphrase:'Acme example'}]}},
        {operation:'http_context_create',options:{clientCertificates:[{origin:'https://localhost:8081',cert:'QWNtZS1jZXJ0',key:'QWNtZS1lbmNyeXB0ZWQ=',passphrase:'Acme example'}]}},
        {operation:'context_create',options:{viewport:{width:640,height:480},deviceScaleFactor:1,clientCertificates:[{origin:'https://localhost:8081',pfx:'QWNtZS1wZng=',passphrase:'Acme example'}]}},
        {operation:'http_context_create',options:{clientCertificates:[{origin:'https://localhost:8081',pfx:'QWNtZS1wZng=',cert:'QWNtZS1jZXJ0',key:'QWNtZS1rZXk='}]}},
        {operation:'http_context_create',options:{browserContext:context,clientCertificates:[]}},
        {operation:'http_context_create',options:{browserContext:context,clientCertificates:null}},
        {operation:'http_context_create',options:{clientCertificates:[{origin:'https://localhost:8081',certPath:'Acme certificate.pem',keyPath:'Acme key.pem'}]}},
        {operation:'http_context_create',options:{clientCertificates:[{origin:'https://localhost:8081',pfxPath:'/private/tmp/Acme archive.pfx',passphrase:'Acme example'}]}},
        {operation:'context_create',options:{viewport:{width:640,height:480},deviceScaleFactor:1,clientCertificates:[{origin:'https://localhost:8081',certPath:'Acme certificate.pem',keyPath:'Acme encrypted.pem',passphrase:'Acme example'}]}},
        {operation:'http_context_create',options:{clientCertificates:[{origin:'https://localhost:8081',cert:'',certPath:'Acme fallback.pem',keyPath:'Acme key.pem'}]}},
        {operation:'http_response_read',requestId:'11111111-1111-4111-8111-111111111111',maxBytes:65536},
        {operation:'http_response_read',requestId:'11111111-1111-4111-8111-111111111111',maxBytes:1},
        {operation:'http_response_remove',requestId:'11111111-1111-4111-8111-111111111111'},
        {operation:'http_context_create',options:{headers:[{name:'X-Acme',value:'global'}],timeoutMs:0}},
        {operation:'http_context_create',options:{browserContext:context,timeoutMs:0}},
        {operation:'http_fetch',httpContext:context,request:{url:'http://127.0.0.1:8081/Acme',timeoutMs:0}},
        {operation:'route_fetch',httpContext:context,callback:context,timeoutMs:0},
        {operation:'http_context_cookies_add',httpContext:context,cookies:[{name:'Acme',value:'example',url:'https://example.com/acme/page'}]},
        {operation:'http_context_cookies_add',httpContext:context,cookies:[{name:'Acme',value:'example',domain:'example.com',path:'/',expires:0}]},
        {operation:'http_context_cookies_read',httpContext:context},
        {operation:'http_context_cookies_read',httpContext:context,urls:'https://example.com/acme'},
        {operation:'http_context_cookies_read',httpContext:context,urls:['https://example.com/','http://localhost/']},
        {operation:'http_context_cookies_clear',httpContext:context,options:{name:'Acme',domain:'example.com',path:'/'}},
        {operation:'http_context_cookies_clear',httpContext:context,options:{name:{regex:'(?<=Acme)42$',flags:'i'}}},
        {operation:'http_context_cookies_clear',httpContext:context,options:{name:{regex:'^(a+)b\\1$',flags:'g'}}},
        {operation:'http_context_cookies_clear',httpContext:context,options:{name:{regex:'^[\\p{ASCII}&&\\p{Letter}]+$',flags:'v'}}},
        {operation:'http_context_cookies_clear',httpContext:context,options:{name:{regex:'[',flags:'uv'}}},
        {operation:'http_context_cookies_clear',httpContext:context,options:{name:null}},
        {operation:'http_context_dispose',httpContext:context},
        {operation:'http_context_dispose',httpContext:context,options:{reason:'Acme request context closed'}},
        {operation:'http_context_dispose',httpContext:context,options:{}},
        {operation:'http_context_read',httpContext:context,includeReason:true,maxBytes:65536},
        {operation:'http_context_read',httpContext:context,includeReason:false,maxBytes:1},
        {operation:'http_response_body_read',requestId:'11111111-1111-4111-8111-111111111111',format:'text',maxBytes:65536},
        {operation:'http_response_body_read',requestId:'11111111-1111-4111-8111-111111111111',format:'json',maxBytes:1},
        {operation:'http_response_dispose',requestId:'11111111-1111-4111-8111-111111111111'},
        {operation:'http_context_dispose',options:{reason:'Acme missing owner'}},
        {operation:'http_context_dispose',httpContext:context,options:{reason:{Acme:'invalid reason shape'}}},
        {operation:'http_response_body_read',requestId:'11111111-1111-4111-8111-111111111111',format:'invalid'},
        {operation:'http_context_read',includeReason:true},
        {operation:'http_response_read',requestId:'11111111-1111-4111-8111-111111111111',includeHeadersObject:true},
        {operation:'http_response_read',requestId:'11111111-1111-4111-8111-111111111111',includeHeadersObject:false,maxBytes:1},
        {operation:'http_response_read',requestId:'11111111-1111-4111-8111-111111111111',includeHeadersObject:'invalid'},
        {operation:'http_response_body_read',requestId:'11111111-1111-4111-8111-111111111111',format:'json_value'},
        {operation:'http_evidence_read',evidenceId:'11111111-1111-4111-8111-111111111111',format:'json_value',maxBytes:65536},
        {operation:'http_evidence_read',format:'json_value',maxBytes:0},
        {operation:'http_fetch',httpContext:context,request:{url:'https://Acme:example@example.com/Acme#fragment'}},
        {operation:'http_fetch',httpContext:context,request:{url:'\t https://example.com/Acme path?q=one two \r\n'}},
        {operation:'http_fetch',httpContext:context,request:{url:'https://example.com/Acme',headers:[{name:'X-Latin',value:'ÿ'}]}},
        {operation:'http_fetch',httpContext:context,request:{url:'https://example.com/Acme',headers:[{name:'X-Acme',value:'💩'}]}},
        {operation:'http_fetch',httpContext:context,request:{url:'https://Acme:%ff@example.com/Acme'}},
        {operation:'http_context_create',options:{baseUrl:'https://Acme:example@example.com/Acme#fragment',headers:[{name:'X-Latin',value:'ÿ'}]}},
        {operation:'http_context_create',options:{clientCertificates:[{origin:'https://localhost:8081/Acme',cert:'QWNtZS1jZXJ0LUE=',key:'QWNtZS1rZXk='},{origin:'https://localhost:8081',cert:'QWNtZS1jZXJ0LUI=',key:'QWNtZS1rZXk='}]}},
        {operation:'http_context_create',options:{clientCertificates:[{origin:'https://localhost:8081',pfx:'QWNtZS1wZng=',passphrase:'Acme example'},{origin:'https://localhost:8081',cert:'QWNtZS1jZXJ0',key:'QWNtZS1rZXk='}]}},
        {operation:'context_create',options:{viewport:{width:640,height:480},deviceScaleFactor:1,clientCertificates:[{origin:'https://localhost:8081',cert:'QWNtZS1jZXJ0LUE=',key:'QWNtZS1rZXk='},{origin:'https://localhost:8081',cert:'QWNtZS1jZXJ0LUI=',key:'QWNtZS1rZXk='}]}},
        {operation:'http_context_create',options:{browserContext:context,clientCertificates:[{origin:'https://localhost:8081',cert:'QWNtZS1jZXJ0LUE=',key:'QWNtZS1rZXk='},{origin:'https://localhost:8081',cert:'QWNtZS1jZXJ0LUI=',key:'QWNtZS1rZXk='}]}},
      ];
      for(const [index,request] of credentialRequests.entries()) {
        const {operation,...parameters}=request;
        const change=profile==='loose'?'allow':'ask';
        rows.push(
          {name:`credentials-cli-${index}-${profile}`,profile,argv:['testrun','browser','send',JSON.stringify(request)],expected:change},
          {name:`credentials-mcp-${index}-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'browser_send',arguments:{targetId:'browser:acme',request},original_input:{}},expected:change},
          {name:`credentials-act-${index}-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'act',arguments:{targetId:'browser:acme',actions:[{action:operation,...parameters}]},original_input:{}},expected:'ask'},
        );
      }
      for(const [index,setting] of [
        {kind:'http_credentials',credentials:credentialOptions.httpCredentials},
        {kind:'http_credentials',credentials:null},
        {kind:'http_credentials',credentials:[]},
        {kind:'http_credentials'},
      ].entries()) {
        const request={operation:'context_configure',context,setting};
        const change=profile==='loose'?'allow':'ask';
        rows.push(
          {name:`credential-setting-cli-${index}-${profile}`,profile,argv:['testrun','browser','send',JSON.stringify(request)],expected:change},
          {name:`credential-setting-mcp-${index}-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'browser_send',arguments:{targetId:'browser:acme',request},original_input:{}},expected:change},
          {name:`credential-setting-act-${index}-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'act',arguments:{targetId:'browser:acme',actions:[{action:'context_configure',context,setting}]},original_input:{}},expected:'ask'},
        );
      }
      for(const [format,material] of [
        ['pfx',{pfx:'QWNtZS1wZng=',passphrase:'Acme example'}],
        ['encrypted-pem',{cert:'QWNtZS1jZXJ0',key:'QWNtZS1lbmNyeXB0ZWQ=',passphrase:'Acme example'}],
        ['pfx-path',{pfxPath:'Acme archive.pfx',passphrase:'Acme example'}],
        ['pem-path',{certPath:'Acme certificate.pem',keyPath:'Acme key.pem'}],
      ]) {
        const context={viewport:{width:640,height:480},deviceScaleFactor:1,clientCertificates:[{origin:'https://localhost:8081',...material}]};
        rows.push(
          {name:`certificate-${format}-initial-cli-${profile}`,profile,argv:['testrun','browser','connect','--engine','firefox','--context',JSON.stringify(context)],expected:'ask'},
          {name:`certificate-${format}-initial-mcp-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'browser_connect',arguments:{engine:'firefox',mode:'headless',context},original_input:{}},expected:'ask'},
          {name:`certificate-${format}-initial-shared-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'connect',arguments:{engine:'webkit',mode:'headed',context},original_input:{}},expected:'ask'},
          {name:`certificate-${format}-native-initial-cli-${profile}`,profile,argv:['testrun','browser','connect','--engine','chrome','--context',JSON.stringify(context)],expected:'ask'},
          {name:`certificate-${format}-native-initial-mcp-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'browser_connect',arguments:{engine:'chrome',mode:'headless',context},original_input:{}},expected:'ask'},
          {name:`certificate-${format}-native-initial-shared-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'connect',arguments:{engine:'chrome',mode:'headed',context},original_input:{}},expected:'ask'},
        );
      }
      rows.push(
        {name:`proxy-launch-cli-${profile}`,profile,argv:['testrun','connect','--engine','chrome','--context',JSON.stringify({...credentialOptions,proxy:{server:'http://127.0.0.1:8080',username:'Acme proxy',password:'example'}})],expected:'ask'},
        {name:`proxy-launch-mcp-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'browser_connect',arguments:{engine:'firefox',mode:'headless',context:{proxy:{server:'http://127.0.0.1:8080',bypass:'localhost'}}},original_input:{}},expected:'ask'},
        {name:`proxy-launch-shared-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'connect',arguments:{engine:'webkit',mode:'headed',context:{proxy:{server:'http://127.0.0.1:8080',username:'Acme proxy',password:''}}},original_input:{}},expected:'ask'},
        {name:`client-certificate-launch-cli-${profile}`,profile,argv:['testrun','connect','--engine','firefox','--context',JSON.stringify({viewport:{width:640,height:480},deviceScaleFactor:1,clientCertificates:[{origin:'https://localhost:8081',cert:'QWNtZS1jZXJ0',key:'QWNtZS1rZXk='}]})],expected:'ask'},
        {name:`client-certificate-launch-mcp-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'browser_connect',arguments:{engine:'firefox',mode:'headless',context:{viewport:{width:640,height:480},deviceScaleFactor:1,clientCertificates:[{origin:'https://localhost:8081',cert:'QWNtZS1jZXJ0',key:'QWNtZS1rZXk='}]}},original_input:{}},expected:'ask'},
        {name:`client-certificate-launch-shared-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'connect',arguments:{engine:'webkit',mode:'headed',context:{viewport:{width:640,height:480},deviceScaleFactor:1,clientCertificates:[{origin:'https://localhost:8081',cert:'QWNtZS1jZXJ0',key:'QWNtZS1rZXk='}]}},original_input:{}},expected:'ask'},
        {name:`credentials-launch-cli-${profile}`,profile,argv:['testrun','connect','--engine','firefox','--context',JSON.stringify(credentialOptions)],expected:'ask'},
        {name:`credentials-launch-mcp-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'browser_connect',arguments:{engine:'firefox',mode:'headless',context:credentialOptions},original_input:{}},expected:'ask'},
        {name:`credentials-launch-shared-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'connect',arguments:{engine:'firefox',mode:'headless',context:credentialOptions},original_input:{}},expected:'ask'},
        {name:`credentials-native-launch-cli-${profile}`,profile,argv:['testrun','connect','--engine','chrome','--context',JSON.stringify(credentialOptions)],expected:'ask'},
        {name:`credentials-native-launch-mcp-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'browser_connect',arguments:{engine:'chrome',mode:'headless',context:credentialOptions},original_input:{}},expected:'ask'},
        {name:`credentials-native-launch-shared-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'connect',arguments:{engine:'chrome',mode:'headed',context:credentialOptions},original_input:{}},expected:'ask'},
      );
      const lifecycleTarget='browser:11111111-1111-4111-8111-111111111111';
      rows.push(
        {name:`lifecycle-cli-${profile}`,profile,argv:['testrun','browser','disconnect','--target',lifecycleTarget],expected:closeDecision},
        {name:`lifecycle-legacy-mcp-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'browser_disconnect',arguments:{targetId:lifecycleTarget},original_input:{}},expected:closeDecision},
        {name:`lifecycle-shared-mcp-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'disconnect',arguments:{targetId:lifecycleTarget},original_input:{}},expected:closeDecision},
      );
      for (const [index,request] of headerRequests.entries()) {
        const {operation,...parameters} = request;
        const change = profile === 'loose' ? 'allow' : 'ask';
        rows.push(
          {name:`headers-cli-${index}-${profile}`,profile,argv:['testrun','browser','send',JSON.stringify(request)],expected:change},
          {name:`headers-mcp-${index}-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'browser_send',arguments:{targetId:'browser:acme',request},original_input:{}},expected:change},
          {name:`headers-act-${index}-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'act',arguments:{targetId:'browser:acme',actions:[{action:operation,...parameters}]},original_input:{}},expected:'ask'},
        );
      }
      for (const [index,request] of [
        {operation:'http_request_inputs_set',context,enabled:true},
        {operation:'http_request_inputs_set',context,enabled:false},
        {operation:'http_fetch_request',httpContext:context,sourceRequestId:'11111111-1111-4111-8111-111111111111'},
        {operation:'http_fetch_request',httpContext:context,sourceRequestId:'11111111-1111-4111-8111-111111111111',options:{method:'',headers:[],body:{kind:'base64',data:'AP+A'}}},
        {operation:'http_request_input_remove',sourceRequestId:'11111111-1111-4111-8111-111111111111'},
        {operation:'http_fetch_request',sourceRequestId:'malformed'},
        {operation:'callback_resolve',callback:context,response:{kind:'route_continue_with',overrides:{url:'http://127.0.0.1:8080/Acme',method:'PUT',headers:[{name:'Cookie',value:'AcmeFallback=private'}],bodyBase64:'AP+A'}}},
        {operation:'callback_resolve',callback:context,response:{kind:'route_fallback_with',overrides:{headers:[],bodyBase64:''}}},
        {operation:'callback_resolve',callback:context,response:{kind:'route_fallback_with',overrides:{headers:[{name:'X-Acme',value:'first'},{name:'x-acme',value:'last'},{name:'Cookie',value:'AcmeLayer=private'},{name:'__proto__',value:'Acme literal'}]}}},
        {operation:'diagnostics_start',context},
        {operation:'diagnostics_stop',context},
        {operation:'network_read',context,requestId:'11111111-1111-4111-8111-111111111111',options:{body:'request'}},
        {operation:'http_fetch',httpContext:context,request:{url:'http://127.0.0.1:8080/Acme',method:'POST',headers:[{name:'Content-Type',value:'application/json'},{name:'content-type',value:'text/plain'}],body:{kind:'text',text:'Acme invalid\nline'}}},
        {operation:'http_fetch',httpContext:context,request:{url:'http://127.0.0.1:8080/Acme',headers:[{name:'Content-Type',value:'application/json'}],body:{kind:'base64',data:'AP+A'}}},
        {operation:'http_fetch_request',httpContext:context,sourceRequestId:'11111111-1111-4111-8111-111111111111',options:{headers:[{name:'Content-Type',value:'application/json'}],body:{kind:'text',text:''}}},
        {operation:'context_create',options:{viewport:{width:640,height:480},deviceScaleFactor:1,clientCertificates:[],ignoreHTTPSErrors:false}},
        {operation:'context_create',options:{viewport:{width:640,height:480},deviceScaleFactor:1,proxy:{server:'https://localhost:8080',username:'Acme proxy',password:'Acme example'},clientCertificates:[{origin:'https://localhost:8081',cert:'QWNtZS1jZXJ0',key:'QWNtZS1rZXk='},{origin:'https://localhost:8081',pfx:'QWNtZS1wZng=',passphrase:'Acme example'}]}},
      ].entries()) {
        const {operation,...parameters}=request;
        const change=profile==='loose'?'allow':'ask';
        rows.push(
          {name:`owned-request-cli-${index}-${profile}`,profile,argv:['testrun','browser','send',JSON.stringify(request)],expected:change},
          {name:`owned-request-mcp-${index}-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'browser_send',arguments:{targetId:'browser:acme',request},original_input:{}},expected:['callback_resolve','diagnostics_start','diagnostics_stop'].includes(operation)&&profile!=='strict'?'allow':change},
          {name:`owned-request-act-${index}-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'act',arguments:{targetId:'browser:acme',actions:[{action:operation,...parameters}]},original_input:{}},expected:'ask'},
        );
      }
      rows.push(
        {name:`headers-launch-shared-cli-${profile}`,profile,argv:['testrun','connect','--engine','chrome','--mode','headless','--context',JSON.stringify(headerOptions)],expected:'ask'},
        {name:`headers-launch-mcp-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'browser_connect',arguments:{engine:'chrome',mode:'headless',context:headerOptions},original_input:{}},expected:'ask'},
        {name:`headers-launch-shared-${profile}`,profile,mcp:headerBinding,input:{kind:'mcp',server:'testrun',tool:'connect',arguments:{engine:'chrome',mode:'headless',context:headerOptions},original_input:{}},expected:'ask'},
      );
    }
    // The evaluator accepts at most 1024 cases per fixture; preserve every case.
    for (let offset=0;offset<rows.length;offset+=1024) {
      const selected=rows.slice(offset,offset+1024),cases=join(dir,`cases-${offset}.json`);
      writeFileSync(cases,JSON.stringify({schema_version:1,cases:selected}));
      const result=spawnSync(process.env.SHIELD_BINARY,['__internal','test-pack','--pack',new URL('pack.yml',currentDirectory('testrun','0.2.9')).pathname,'--cases',cases],{encoding:'utf8',timeout:120000,maxBuffer:8*1024*1024});
      const report=JSON.parse(result.stdout||'{}');
      assert.equal(result.status,0,JSON.stringify(report.cases?.filter(row=>!row.passed)??report)+result.stderr);
      assert.equal(report.passed,true);
      assert.equal(report.cases.length,selected.length);
    }
    t.diagnostic(`Evaluated all ${rows.length} independent profile cases in ${Math.ceil(rows.length/1024)} bounded fixtures.`);
  } finally {rmSync(dir,{recursive:true,force:true});}
});

for (const name of Object.keys(currentToolVersions)) {
  test(`${name} current surface reproduces from frozen sources and independent fixtures`,async()=>{
    const pack = await currentToolPack(name);
    const cases = await currentToolCases(name);
    const validate = schemaValidator(schema);
    const fixtures = splitCaseFiles(cases);
    assert.deepEqual(await caseFileNames(currentDirectory(name)),fixtures.map(([file]) => file));
    for (const [file,document] of [['pack.yml',pack],...fixtures]) {
      const bytes = readFileSync(new URL(file,currentDirectory(name)));
      assert.ok(bytes.length <= 1_048_576,`${name} ${file}: artifact limit`);
      assert.deepEqual(JSON.parse(bytes),document);
      assert.equal(validate(document),true,JSON.stringify(validate.errors));
    }
    const previous = JSON.parse(readFileSync(new URL('pack.yml',currentDirectory(name,'0.2.1'))));
    // Testrun's operator-selected universal trust supersedes its old per-effect
    // rules; the dedicated trusted-pack suite checks that contract and identity.
    for (const old of name==='testrun' ? [] : previous.rules) {
      const next = pack.rules.find(row=>row.id===old.id);
      if (name === 'box' && old.id === 'logs-follow') {
        const expected = structuredClone(old);
        expected.conditions.arguments.values = [...new Set([...expected.conditions.arguments.values,
          '--cursor','--limit','--max-bytes','--workspace','--operation','--service','--stream'])];
        expected.conditions.arguments.flags.push('--from-start');
        assert.deepEqual(next, expected);
        continue;
      }
      if (name==='box' && ['box_docs_list','box_docs_search','box_docs_read'].includes(old.conditions.tool)) {
        assert.equal(next,undefined,old.id);
        continue;
      }
      if (name==='box' && old.conditions.domain==='mcp' && old.conditions.fields?.['/project']) {
        assert.equal(next,undefined,old.id);
        const gate=pack.preconditions.find(row=>row.id===old.id);
        assert.ok(gate,old.id);
        assert.deepEqual(gate.on_unmet.decision,old.decision,old.id);
        continue;
      }
      assert.ok(next,old.id);
      if (old.id==='mcp-unlisted' && name!=='gate' || name==='testrun' && ['mcp-act','mcp-browser_connect','browser-connect'].includes(old.id)) continue;
      if (name==='testrun' && ['config','project'].includes(
        (old.conditions.arguments?.prefix ?? old.conditions.arguments?.values)?.[0])) {
        const expected = structuredClone(old);
        for (const grammar of [expected.conditions.arguments,expected.requirements?.argument_paths?.grammar]) {
          if (grammar?.leading) grammar.leading = {...grammar.leading,interleaved:true,
            values:[...new Set([...grammar.leading.values,'--config'])]};
        }
        assert.deepEqual(next,expected,old.id);
        continue;
      }
      // Gate declares its global --config beside --project, skips undeclared
      // options in path checks and relaxes only the listed decisions.
      if (name==='gate') {
        const expected=structuredClone(old);
        Object.assign(expected.decision,gateRelaxed[old.id]?.decision);
        if (gateRelaxed[old.id]?.reason) expected.reason=gateRelaxed[old.id].reason;
        // Shield carries the single approval Gate's MCP tools no longer ask for.
        applyGateOneApproval(expected);
        // Everyday version control is Allow outside Strict. Leased rewrites
        // gain the branch requirement the decision fixtures exercise.
        if (gateVersionControlIds.includes(old.id)) {
          expected.decision={loose:'allow',recommended:'allow',strict:'ask'};
          if (old.id.endsWith('push-force-with-lease')) {
            assert.deepEqual(next.on_unmet.decision,{loose:'ask',recommended:'ask',strict:'deny'},old.id);
          }
        }
        if (expected.conditions.executable?.one_of?.includes('gate')) {
          expected.conditions.executable.one_of.push('~/.local/bin/gate');
        }
        // New MCP tools join the unknown-tool exclusion list.
        if (old.id==='mcp-unlisted') expected.conditions.tool.not.one_of=next.conditions.tool.not.one_of;
        const grammar=expected.requirements?.argument_paths?.grammar;
        if (grammar?.kind==='options' && grammar.operands===true) widenGrammar(grammar);
        if (['worktree-add', 'worktree-add-folder'].includes(old.id)) {
          grammar.values.push('--resume');
          if (expected.conditions.arguments.kind === 'options') {
            expected.conditions.arguments.values.push('--resume');
          }
        }
        const actual = old.conditions.domain==='argv' ? withoutOption(next,'--config') : next;
        if (old.id.endsWith('push-force-with-lease'))
          for (const key of ['reason','requirements','on_unmet']) expected[key]=structuredClone(actual[key]);
        if (['worktree-remove','worktree-remove-confirm'].includes(old.id)) {
          const operands = actual.requirements.argument_paths.operands;
          assert.equal(operands.path.within.root, old.id === 'worktree-remove' ? 'read' : 'write');
          assert.ok(operands.path.exclude.some(path => path.root === 'project' && path.path === '.git'));
          delete actual.requirements.argument_paths.operands;
        }
        assert.deepEqual(actual,expected,old.id);
        continue;
      }
      assert.deepEqual(next,old,old.id);
    }
    const ids = pack.rules.map(row=>row.id);
    assert.equal(new Set(ids).size,ids.length);
    assert.deepEqual(pack.mcp_integrations[name].fields['/args'],{exact:['mcp','serve']});
  });
  test(`${name} new and retained decisions use the production evaluator`,{skip:!process.env.SHIELD_BINARY},async t=>{
    let total = 0;
    for (const file of await caseFileNames(currentDirectory(name))) {
      const result = spawnSync(process.env.SHIELD_BINARY,['__internal','test-pack',
        '--pack',new URL('pack.yml',currentDirectory(name)).pathname,
        '--cases',new URL(file,currentDirectory(name)).pathname],
      {encoding:'utf8',timeout:120000,maxBuffer:32*1024*1024});
      const report = JSON.parse(result.stdout||'{}');
      assert.equal(result.status,0,JSON.stringify(report.cases?.filter(row=>!row.passed)??report)+result.stderr);
      assert.equal(report.passed,true);
      assert.equal(report.cases.length,JSON.parse(readFileSync(new URL(file,currentDirectory(name)))).cases.length);
      total += report.cases.length;
    }
    assert.equal(total,(await currentToolCases(name)).cases.length);
    t.diagnostic(`Evaluated all ${total} independent ${name} cases.`);
  });
  test(`${name} a launch with extra project arguments cannot gain this pack`,{skip:!process.env.SHIELD_BINARY},()=>{
    const dir = mkdtempSync(join(tmpdir(),'current-pack-launch-'));
    try {
      const binding = {[name]:{transport:{type:'stdio',command:name,args:['mcp','serve','--project','/outside/other'],env:{}},
        agents:{codex:name},packs:{[`canonic/${name}`]:name}}};
      const cases = join(dir,'cases.json');
      writeFileSync(cases,JSON.stringify({schema_version:1,cases:[{name:'other-project',profile:'recommended',mcp:binding,
        input:{kind:'mcp',server:name,tool:'docs_read',arguments:{path:'README.md'},original_input:{}},expected:'allow'}]}));
      const result = spawnSync(process.env.SHIELD_BINARY,['__internal','test-pack',
        '--pack',new URL('pack.yml',currentDirectory(name)).pathname,'--cases',cases],{encoding:'utf8',timeout:120000});
      assert.equal(result.status,2,result.stdout+result.stderr);
      assert.match(result.stdout,/connection does not match its pack integration/);
    } finally {rmSync(dir,{recursive:true,force:true});}
  });
}
