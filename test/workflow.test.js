import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFileSync,spawn} from 'node:child_process';
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'incastro-flow-'));
process.env.INCASTRO_HOME=path.join(temp,'state');
process.env.PATH=path.resolve('test/fake')+path.delimiter+process.env.PATH;
process.env.GH_LOG=path.join(temp,'gh.log');
const {Projects,Tasks,Events,Checkpoints,Gates,Jobs,Objectives,db}=await import('../src/db.js');
const {createTask,runTask,decideGate,resumeTask,stopTask}=await import('../src/engine.js');
const {fireJob,checkObjective}=await import('../src/scheduler.js');
const {patchConfig}=await import('../src/config.js');
const {fetchTicket,listTickets,commentTicket,moveTicket}=await import('../src/trackers/index.js');
const {Agreements}=await import('../src/agreements.js');
const git=(cwd,...args)=>execFileSync('git',args,{cwd,encoding:'utf8'}).trim();
const root=path.join(temp,'repo');fs.mkdirSync(root);
git(root,'init','-b','main');git(root,'config','user.name','Integration test');git(root,'config','user.email','test@localhost');
fs.writeFileSync(path.join(root,'check.cjs'),"const fs=require('fs');if(!fs.existsSync('ok.flag'))process.exit(1);if(!fs.readFileSync('hello.txt','utf8').trim())process.exit(2);\n");
git(root,'add','.');git(root,'commit','-m','Initial real repository');
const bare=path.join(temp,'remote.git');git(temp,'init','--bare',bare);git(root,'remote','add','origin',bare);git(root,'push','-u','origin','main');
const p=Projects.add({name:'integration',path:root,base_branch:'main',provider:'claude',tracker:'github',test_cmd:'node check.cjs',gates:{plan:true,push:true}});
const pause=ms=>new Promise(r=>setTimeout(r,ms));
async function drive(id){for(let count=0;count<12;count++){
 const run=runTask(id);let done=false;run.finally(()=>{done=true;});
 while(!done){for(const g of Gates.pending(id))if(g.kind==='command')decideGate(g.id,false,'Do not delete files');await pause(30);}
 const result=await run;if(result.status==='done'||result.status==='failed'||result.status==='stopped')return result;
 for(const g of Gates.pending(id))decideGate(g.id,true,'Inspected integration fixture');
 }throw new Error('Workflow did not finish');}
let completed;
test('ticket → plan gate → checkpoint process restart → isolated code → failed test retry → push gate → PR review',async()=>{
 const t=await createTask({project:p,ticket:'#12'});
 assert.equal((await runTask(t.id)).status,'waiting');
 const g=Gates.pending(t.id)[0];assert.equal(g.kind,'plan');
 // A fresh Node process reads SQLite and approves the saved checkpoint.
 execFileSync(process.execPath,['--input-type=module','-e',`const {decideGate}=await import('./src/engine.js');decideGate(${JSON.stringify(g.id)},true,'Read saved plan after restart');`],{cwd:process.cwd(),env:process.env});
 completed=await drive(t.id);assert.equal(completed.status,'done',completed.error);
 assert.equal(git(root,'branch','--show-current'),'main');assert.equal(fs.existsSync(path.join(root,'hello.txt')),false);
 assert.ok(fs.existsSync(path.join(completed.worktree,'hello.txt')));assert.equal(completed.pr_url,'https://github.com/acme/repo/pull/7');
 assert.ok(completed.attempts>=1);assert.equal(Checkpoints.last(t.id).state.tests,'passed');assert.equal(Checkpoints.last(t.id).state.reviewed,true);
 assert.ok(git(bare,'show-ref',completed.branch));assert.match(fs.readFileSync(process.env.GH_LOG,'utf8'),/ISSUECOMMENT/);
 assert.ok(Gates.forTask(t.id).some(g=>g.kind==='command'&&g.status==='denied'));
 const before=Tasks.get(t.id).status;decideGate(g.id,true);assert.equal(Tasks.get(t.id).status,before,'stale approval must not requeue work');
});
test('milestone evidence rejects unfinished criteria, incomplete tasks and edited history',()=>{
 const w=Agreements.create({title:'Paid coding change',customer:'0x1111111111111111111111111111111111111111',payee:'0x2222222222222222222222222222222222222222',due:Math.floor(Date.now()/1000)+86400,milestones:[{title:'Deliver code',amount:'0.001',criteria:['Tests pass','Review inspected']}]});
 assert.throws(()=>Agreements.delivery(w.id,0),/incomplete/);
 Agreements.updateMilestone(w.id,0,{task_id:completed.id,checks:[true,true]});
 const d=Agreements.delivery(w.id,0);assert.match(d.hash,/^0x[0-9a-f]{64}$/);assert.equal(d.receipt.commit,Checkpoints.last(completed.id).state.sha);
 const exported=Agreements.export(w.id);assert.equal(exported.evidence[0].commit,d.receipt.commit);
 assert.equal(Agreements.import(exported).id,w.id);
 assert.throws(()=>Agreements.import({...exported,manifest:{...exported.manifest,title:'Changed brief'}}),/conflicts/);
 assert.throws(()=>db.prepare('DELETE FROM work_history WHERE agreement_id=?').run(w.id),/append-only/);
});
test('recurring job queues a real workflow and objective writes persistent receipt',async()=>{
 const j=Jobs.add({project_id:p.id,name:'Routine',cron:'@daily',prompt:'Inspect hello'});const t=await fireJob(j);assert.equal(t.job_id,j.id);assert.ok(Jobs.get(j.id).last_run);
 const o=Objectives.add({project_id:p.id,title:'Test coverage',cadence_min:360});const r=await checkObjective(o);assert.equal(r.health,'at-risk');assert.ok(Objectives.receipts(o.id).length);assert.ok(Tasks.list().some(t=>t.objective_id===o.id));
});
test('stop closes pending gates and explicit resume queues the same checkpoint',async()=>{const t=await createTask({project:p,goal:'Another change'});await runTask(t.id);stopTask(t.id);assert.equal(Tasks.get(t.id).status,'stopped');assert.equal(Gates.pending(t.id).length,0);resumeTask(t.id);assert.equal(Tasks.get(t.id).stage,'plan');});
test('Linear and Jira adapters send authenticated read, comment and transition requests',async()=>{
 const server=spawn(process.execPath,['test/mock-services.js','18873'],{env:process.env,stdio:'ignore'});try{
 let up=false;for(let n=0;n<30;n++){try{await fetch('http://127.0.0.1:18873/__calls');up=true;break;}catch{await pause(60);}}assert.ok(up);
 // Adapter URLs are module-level; run in a fresh process so overrides are set before import.
 const script=`const {patchConfig}=await import('./src/config.js');const T=await import('./src/trackers/index.js');patchConfig(c=>c.trackers={linear:{apiKey:'lin_test'},jira:{site:'fixture.atlassian.net',email:'fixture',token:'fixture'}});for(const [tracker,key] of [['linear','ENG-42'],['jira','PROJ-7']]){const i=await T.fetchTicket({tracker,key},'.');if(!i.title)throw Error('missing title');await T.listTickets(tracker,{scope:'me',cwd:'.'});await T.commentTicket({tracker,key},'Reviewed fixture','.');await T.moveTicket({tracker,key},'In Review','.');}`;
 const child=spawn(process.execPath,['--input-type=module','-e',script],{cwd:process.cwd(),env:{...process.env,INCASTRO_LINEAR_URL:'http://127.0.0.1:18873/linear',INCASTRO_JIRA_BASE:'http://127.0.0.1:18873'},stdio:['ignore','pipe','pipe']});let err='';child.stderr.on('data',d=>err+=d);const code=await new Promise(r=>child.on('close',r));assert.equal(code,0,err);const calls=await (await fetch('http://127.0.0.1:18873/__calls')).json();assert.ok(calls.some(c=>c.includes('commentCreate')));assert.ok(calls.some(c=>c.includes('transitions')));
 }finally{server.kill();}
});
