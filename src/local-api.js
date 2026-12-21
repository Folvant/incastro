import path from 'node:path';
import { Projects, Tasks, Events, Checkpoints, Gates, Jobs, Objectives, Stats } from './db.js';
import { createTask, decideGate, stopTask, resumeTask } from './engine.js';
import { providerStatus } from './providers.js';
import { listTickets } from './trackers/index.js';
import { fireJob, parseCron, nextRun, checkObjective } from './scheduler.js';
import { loadConfig, patchConfig } from './config.js';
import { Agreements } from './agreements.js';
import { paymentConfig, syncAgreement, verifiedContract } from './payments.js';
import * as G from './git.js';
const required=(v,name)=>{if(typeof v!=='string'||!v.trim()||v.length>12000)throw new Error(`Provide ${name}`);return v.trim();};
const project=id=>{const p=Projects.get(id);if(!p)throw new Error('Project not found');return p;};
export async function localAPI(method,parts,url,body) {
 const [,resource,id,action]=parts;
 if(method==='GET'&&resource==='state')return {stats:Stats.summary(),projects:Projects.list(),tasks:Tasks.list({limit:200}),gates:Gates.pending(),jobs:Jobs.list().map(j=>({...j,next:nextRun(j.cron)?.getTime()||null})),objectives:Objectives.list(),activity:Events.recent(60),payments:paymentConfig(),trackers:Object.keys(loadConfig().trackers)};
 if(method==='GET'&&resource==='providers')return providerStatus();
 if(method==='GET'&&resource==='tasks'&&id){const task=Tasks.get(id);if(!task)throw new Error('Task not found');return {task,events:Events.since(id,0,5000),checkpoints:Checkpoints.list(id),gates:Gates.forTask(id)};}
 if(method==='POST'&&resource==='projects'&&!id){
  const root=await G.repoRoot(path.resolve(required(body.path,'repository path')));if(!root)throw new Error('Path is not a Git repository');if(Projects.byPath(root))throw new Error('Repository already registered');
  const name=required(body.name,'project name');if(!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,60}$/.test(name))throw new Error('Use a short project name with letters, numbers, dot, dash or underscore');
  const provider=body.provider||'claude';if(!['claude','codex','gemini','ollama'].includes(provider))throw new Error('Unknown agent');
  const base=await G.defaultBranch(root);if((await G.git(root,'rev-parse','--verify',base)).code!==0)throw new Error('Repository needs its first commit');
  return Projects.add({name,path:root,base_branch:base,provider,model:body.model||null,review_provider:body.review_provider||provider,tracker:body.tracker||'github',test_cmd:required(body.test_cmd,'test command'),gates:{plan:true,push:true,merge:true}});
 }
 if(method==='POST'&&resource==='tasks'&&!id){const p=project(body.project);const status=await providerStatus();if(!status[body.provider||p.provider]?.installed)throw new Error('Install and sign in to the selected coding agent first');return createTask({project:p,goal:body.goal,ticket:body.ticket,provider:body.provider,model:body.model});}
 if(method==='POST'&&resource==='tasks'&&action==='stop')return stopTask(id);
 if(method==='POST'&&resource==='tasks'&&action==='resume')return resumeTask(id);
 if(method==='POST'&&resource==='gates'){if(typeof body.approved!=='boolean')throw new Error('Approval must be true or false');return decideGate(id,body.approved,String(body.note||'').slice(0,4000));}
 if(method==='GET'&&resource==='tickets'){const p=project(url.searchParams.get('project'));return listTickets(p.tracker||'github',{scope:p.tracker_scope,cwd:p.path});}
 if(method==='POST'&&resource==='jobs'&&!id){const p=project(body.project);parseCron(required(body.cron,'schedule'));return Jobs.add({project_id:p.id,name:required(body.name,'name'),cron:body.cron,prompt:required(body.prompt,'task instructions'),provider:p.provider});}
 if(method==='POST'&&resource==='jobs'&&action==='run'){const j=Jobs.get(id);if(!j)throw new Error('Job not found');return fireJob(j);}
 if(method==='POST'&&resource==='jobs'&&action==='toggle'){const j=Jobs.get(id);if(!j)throw new Error('Job not found');Jobs.set(id,{enabled:j.enabled?0:1});return Jobs.get(id);}
 if(method==='POST'&&resource==='objectives'&&!id){const p=project(body.project),cadence=Number(body.cadence_min||360);if(!Number.isInteger(cadence)||cadence<5)throw new Error('Cadence must be at least 5 minutes');return Objectives.add({project_id:p.id,title:required(body.title,'objective'),body:String(body.body||''),cadence_min:cadence});}
 if(method==='POST'&&resource==='objectives'&&action==='check'){const o=Objectives.get(id);if(!o)throw new Error('Objective not found');return checkObjective(o);}
 if(method==='POST'&&resource==='objectives'&&action==='toggle'){const o=Objectives.get(id);if(!o)throw new Error('Objective not found');Objectives.set(id,{status:o.status==='active'?'paused':'active'});return Objectives.get(id);}
 if(method==='GET'&&resource==='objectives'&&id)return {objective:Objectives.get(id),receipts:Objectives.receipts(id)};
 if(method==='GET'&&resource==='payments'&&id==='verify'){const v=await verifiedContract();return {verified:true,address:v.config.contract,chainId:v.config.chainId};}
 if(method==='POST'&&resource==='agreements'&&id==='import')return Agreements.import(body);
 if(method==='GET'&&resource==='agreements'&&action==='export')return Agreements.export(id);
 if(method==='GET'&&resource==='agreements')return id?Agreements.get(id):Agreements.list();
 if(method==='POST'&&resource==='agreements'&&!id)return Agreements.create(body);
 if(method==='POST'&&resource==='agreements'&&action==='milestone')return Agreements.updateMilestone(id,Number(body.position),body);
 if(method==='POST'&&resource==='agreements'&&action==='delivery')return Agreements.delivery(id,Number(body.position));
 if(method==='POST'&&resource==='agreements'&&action==='manifest')return Agreements.manifest(id);
 if(method==='POST'&&resource==='agreements'&&action==='sync')return syncAgreement(id,body.txHash);
 if(method==='POST'&&resource==='settings'&&id==='payments'){
  const chainId=Number(body.chainId||4663),rpc=new URL(required(body.rpcUrl,'RPC URL'));
  if(!Number.isSafeInteger(chainId)||chainId<=0||!['https:','http:'].includes(rpc.protocol))throw new Error('Invalid network configuration');
  if(rpc.protocol==='http:'&&!['localhost','127.0.0.1','[::1]'].includes(rpc.hostname))throw new Error('Use HTTPS for remote RPC');
  const payments={chainId,rpcUrl:rpc.href,contract:required(body.contract,'deployed contract address')};
  await verifiedContract({...payments,confirmations:2});patchConfig(c=>{c.payments=payments;});return {ok:true};
 }
 const e=new Error('Route not found');e.status=404;throw e;
}
