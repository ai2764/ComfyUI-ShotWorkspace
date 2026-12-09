const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=path.join(root,'artifacts/action-sequence-ui');fs.mkdirSync(out,{recursive:true});
(async()=>{
 const browser=await chromium.launch({headless:true});const page=await browser.newPage({viewport:{width:1440,height:1400}}),errors=[],calls=[];
 page.on('pageerror',e=>errors.push(e.message));
 try{
 await page.route('http://ui.test/**',async route=>{
  const u=new URL(route.request().url());
  if(u.pathname==='/scripts/app.js')return route.fulfill({contentType:'text/javascript',body:'export const app=window.testApp;'});
  if(u.pathname==='/scripts/api.js')return route.fulfill({contentType:'text/javascript',body:'export const api={apiURL:p=>p,fetchApi:(p,o)=>fetch(p,o)};'});
  if(u.pathname==='/extensions/shot/workspace.js')return route.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,'web/workspace.js'),'utf8')});
  if(u.pathname==='/extensions/shot/planning.js')return route.fulfill({contentType:'text/javascript',body:fs.readFileSync(path.join(root,'web/planning.js'),'utf8')});
  if(u.pathname==='/extensions/shot/workspace.css')return route.fulfill({contentType:'text/css',body:fs.readFileSync(path.join(root,'web/workspace.css'),'utf8')});
  if(u.pathname==='/view')return route.fulfill({contentType:'image/png',body:fs.readFileSync(path.join(root,'examples/inputs/shot-workspace-example-1.png'))});
  if(u.pathname==='/shot-workspace/llm/sequence'){
   const body=route.request().postDataJSON();calls.push({operation:'sequence',body});return route.fulfill({json:{action_plan:{ending_state:'Red continues forward, blue receives.',starting_state:'Blue left, red right; red receives the incoming punch.',beats:['Red: Redirects blue’s punch and yields half a step.','Blue: Kicks once, then lands in close range.','Red: Counters with a short palm; blue gives ground.']},timing:{stage:'action_sequence',llm_ms:12}}});
  }
  if(u.pathname==='/shot-workspace/llm/refine'){
   const body=route.request().postDataJSON();calls.push({operation:'refine',body});return route.fulfill({json:{description:'Two people have a quiet conversation by the courtyard gate.',dialogue:'',timing:{stage:'description_refine',llm_ms:10}}});
  }
  if(u.pathname==='/shot-workspace/llm/write'){
   const body=route.request().postDataJSON();calls.push({operation:'write',body});
   const basis=JSON.parse(require('node:child_process').execFileSync(process.env.PYTHON||'python',['-c','import sys,json;from contract import make_shot;print(json.dumps(make_shot(sys.stdin.read())["inputs"]))'],{cwd:root,input:JSON.stringify(body.workspace),encoding:'utf8',env:{...process.env,PYTHONIOENCODING:'utf-8',PYTHONUTF8:'1'}}));
   return route.fulfill({json:{prompt_sections:{subject_definitions:'Blue <Picture 1>',summary:'A continuous exchange.',retention_analysis:'Keep <Picture 1> stable.',detailed_description:'The current shot.',overall_soundscape:'Footsteps.',non_diegetic_music:'None'},prompt_basis:basis,timing:{stage:'prompt_write',llm_ms:15}}});
  }
  if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<html><body style="margin:0;background:#14171c"><div id="host" style="width:1400px;height:1360px;margin:20px"></div></body></html>'});
  throw Error('Unexpected request '+u.pathname);
 });
 await page.goto('http://ui.test/');
 await page.evaluate(async()=>{
  window.testApp={graphToPrompt:async()=>({output:{}}),registerExtension:e=>window.testExtension=e};
  await import('/extensions/shot/workspace.js');await window.testExtension.setup();
  const state={version:1,assets:[{id:'blue',name:'Blue workman',image:'indigo.png',description:'One blue workman, identity and wardrobe only.'}],shots:[{id:'s1',title:'Courtyard exchange',brief:'One kick, then close-range counter. Keep it continuous.',action_plan_required:true,duration_s:8,width:1280,height:704,refs:[{asset_id:'blue',role:'identity',notes:'One person, not the sheet layout.'}]}],active_shot_id:'s1'};
  class Node{constructor(){this.widgets=[{name:'workspace_json',value:JSON.stringify(state)}];this.size=[1400,1550];this.outputs=[{links:[]}];this.graph={_nodes:[{id:50,type:'LoadVideo',title:'Source clip',widgets:[{name:'file',value:'previous.mp4'}]}],setDirtyCanvas(){}};}setSize(s){}addDOMWidget(n,t,el){document.querySelector('#host').append(el);return{};}}
  await window.testExtension.beforeRegisterNodeDef(Node,{name:'ShotWorkspace'});window.testNode=new Node();window.testNode.onNodeCreated();
 });
 assert.equal(await page.getByRole('button',{name:'Generate prompt',exact:true}).isDisabled(),true);
 await page.getByLabel('Video continuation',{exact:true}).selectOption('external_workflow');
 await page.getByLabel('Workflow video source',{exact:true}).selectOption('50');
 await page.getByLabel('接续起点 / Starting state',{exact:true}).fill('Blue punches from the left; red receives on the right.');
 await page.getByRole('button',{name:'Refine',exact:true}).click();
 await page.locator('.sw-plan-summary').waitFor();
 assert.equal(await page.locator('.sw-action-plan textarea').count(),0);
 assert.equal(await page.locator('.sw-plan-summary').count(),1);
 assert.equal(await page.locator('.sw-plan-row').count(),3);
 assert.equal(await page.locator('.sw-plan-actor').first().textContent(),'Red:');
 assert.equal(calls.length,1);assert.equal(calls[0].operation,'sequence');
 assert.equal(calls[0].body.workspace.shots[0].brief,'One kick, then close-range counter. Keep it continuous.');
 assert.equal(await page.getByRole('button',{name:'Generate prompt',exact:true}).isDisabled(),true);
 const confirmHelp=page.getByText('Confirm the action sequence first.',{exact:true});
 assert.equal(await confirmHelp.isVisible(),true);
 await page.getByRole('button',{name:'Confirm action sequence',exact:true}).click();
 assert.equal(await confirmHelp.isVisible(),false);
 assert.equal(await page.getByRole('button',{name:'Generate prompt',exact:true}).isEnabled(),true);
 await page.getByRole('button',{name:'Generate prompt',exact:true}).click();
 await page.locator('.sw-prompt-preview').waitFor();
 await page.waitForFunction(()=>!document.querySelector('.sw-write-prompt').disabled);
 assert.equal(await page.getByRole('button',{name:'Generate this shot',exact:true}).isEnabled(),true);
 await page.getByRole('button',{name:'Edit action sequence',exact:true}).click();
 await page.getByLabel('Action beats',{exact:true}).fill('Discard this draft');
 await page.getByRole('button',{name:'Cancel edit',exact:true}).click();
 assert.doesNotMatch(await page.locator('.sw-plan-summary').textContent(),/Discard/);
 assert.equal(await page.getByRole('button',{name:'Generate this shot',exact:true}).isEnabled(),true);
 await page.getByRole('button',{name:'Edit action sequence',exact:true}).click();
 await page.getByLabel('Action beats',{exact:true}).fill('Red: Redirects and immediately closes distance.\nBlue: Kicks once, then lands in close range.\nRed: Counters with a short palm; blue gives ground.');
 await page.getByRole('button',{name:'Save action sequence',exact:true}).click();
 assert.equal(await page.locator('.sw-action-plan textarea').count(),0);
 assert.equal(await page.getByRole('button',{name:'Generate prompt',exact:true}).isDisabled(),true);
 assert.equal(await page.getByRole('button',{name:'Generate this shot',exact:true}).isDisabled(),true);
 await page.getByRole('button',{name:'Confirm action sequence',exact:true}).click();
 assert.equal(await page.getByRole('button',{name:'Generate this shot',exact:true}).isDisabled(),true);
 await page.getByRole('button',{name:'Generate prompt',exact:true}).click();await page.waitForFunction(()=>document.querySelector('.sw-generate')&&!document.querySelector('.sw-generate').disabled);
 await page.evaluate(()=>{document.querySelector('.sw-editor').scrollTop=0;});
 await page.screenshot({path:path.join(out,'shot-panel.png'),fullPage:true});
 await page.evaluate(()=>document.querySelector('.sw-action-plan').scrollIntoView({block:'start'}));
 await page.screenshot({path:path.join(out,'action-sequence-panel.png'),fullPage:true});
 const saved=await page.evaluate(()=>JSON.parse(window.testNode.widgets[0].value));
 assert.equal(saved.shots[0].continuity.source_node_id,'50');assert.equal(saved.shots[0].action_plan.beats.length,3);
 assert.deepEqual(errors,[]);assert.deepEqual(calls.map(c=>c.operation),['sequence','write','write']);
 page.setDefaultTimeout(4000);
 // The mode belongs to a shot, preserves both briefs, and invalidates acceptance.
 const preservedPlan=JSON.stringify(saved.shots[0].action_plan);
 await page.getByLabel('Description mode',{exact:true}).selectOption('shot_description');
 assert.equal(await page.locator('.sw-action-plan').count(),0);
 assert.equal(await page.getByRole('button',{name:'Generate prompt',exact:true}).isEnabled(),true);
 assert.equal(await page.getByRole('button',{name:'Generate this shot',exact:true}).isDisabled(),true);
 await page.getByLabel('Shot description',{exact:true}).fill('Two people talk at the gate.');
 await page.getByRole('button',{name:'Refine',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('textarea[aria-label="Shot description"]')?.value.includes('quiet conversation'));
 assert.equal(calls.at(-1).operation,'refine');
 await page.getByRole('button',{name:'Generate prompt',exact:true}).click();
 await page.waitForFunction(()=>!document.querySelector('.sw-generate').disabled);
 await page.locator('.sw-shot-panel').evaluate(e=>e.scrollIntoView({block:'start'}));
 await page.screenshot({path:path.join(out,'mode-shot-description.png'),fullPage:true});
 await page.getByLabel('Description mode',{exact:true}).selectOption('action_sequence');
 assert.equal(await page.locator('.sw-plan-row').count(),3);
 assert.equal(await page.getByLabel('Rough shot description',{exact:true}).inputValue(),'One kick, then close-range counter. Keep it continuous.');
 assert.equal(await page.getByRole('button',{name:'Generate prompt',exact:true}).isDisabled(),true);
 assert.equal(await page.getByRole('button',{name:'Generate this shot',exact:true}).isDisabled(),true);
 let modes=await page.evaluate(()=>JSON.parse(window.testNode.widgets[0].value));
 assert.equal(JSON.stringify(modes.shots[0].action_plan),preservedPlan);
 await page.locator('.sw-shot-panel').evaluate(e=>e.scrollIntoView({block:'start'}));
 await page.screenshot({path:path.join(out,'mode-action-sequence.png'),fullPage:true});
 await page.getByRole('button',{name:'Confirm action sequence',exact:true}).click();
 await page.getByRole('button',{name:'Generate prompt',exact:true}).click();
 await page.waitForFunction(()=>!document.querySelector('.sw-generate').disabled);
 await page.getByLabel('Description mode',{exact:true}).selectOption('shot_description');
 assert.equal(await page.getByLabel('Shot description',{exact:true}).inputValue(),'Two people have a quiet conversation by the courtyard gate.');
 await page.getByRole('button',{name:'+ Shot',exact:true}).click();
 assert.equal(await page.getByLabel('Description mode',{exact:true}).inputValue(),'shot_description');
 assert.equal(await page.locator('.sw-action-plan').count(),0);
 await page.getByLabel('Active shot',{exact:true}).selectOption('s1');
 assert.equal(await page.getByLabel('Shot description',{exact:true}).inputValue(),'Two people have a quiet conversation by the courtyard gate.');
 await page.getByLabel('Description mode',{exact:true}).selectOption('action_sequence');
 await page.evaluate(()=>{
  const value=window.testNode.widgets[0].value,Node=window.testNode.constructor;
  document.querySelector('#host').replaceChildren();const n=new Node();n.widgets[0].value=value;window.testNode=n;n.onNodeCreated();
 });
 assert.equal(await page.getByLabel('Description mode',{exact:true}).inputValue(),'action_sequence');
 assert.equal(await page.locator('.sw-plan-row').count(),3);
 assert.equal(await page.getByRole('button',{name:'Generate prompt',exact:true}).isDisabled(),true);
 assert.deepEqual(errors,[]);
 const finalSaved=await page.evaluate(()=>JSON.parse(window.testNode.widgets[0].value));
 fs.writeFileSync(path.join(out,'browser-verification.json'),JSON.stringify({passed:true,actual_extension_JS:true,mocked_LLM:true,GPU_used:false,requests:calls.map(c=>c.operation),checks:['rough brief preserved','confirmation gate','edit invalidates prompt','workflow video source stored','per-shot modes','prose/action Refine routing','independent brief drafts restored','dormant action plan preserved','mode switch blocks stale generation','new shot defaults to prose','saved mode reload preserves confirmation gate','no image/video analysis repeated','no video generated'],saved,finalSaved},null,2));
 console.log('Action sequence browser flow passed; screenshot saved');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
