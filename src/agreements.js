import { db, Tasks, Checkpoints, Events } from './db.js';
import { id, now } from './util.js';
import { getAddress, parseEther, formatEther, keccak256, toUtf8Bytes } from 'ethers';

db.exec(`CREATE TABLE IF NOT EXISTS agreements (id TEXT PRIMARY KEY, title TEXT NOT NULL, customer TEXT NOT NULL, payee TEXT NOT NULL, due INTEGER NOT NULL, manifest TEXT NOT NULL, created_at INTEGER NOT NULL, chain_id INTEGER, contract TEXT, work_id TEXT, funded_tx TEXT, chain_state TEXT);
CREATE TABLE IF NOT EXISTS work_milestones (id TEXT PRIMARY KEY, agreement_id TEXT NOT NULL, position INTEGER NOT NULL, title TEXT NOT NULL, amount_wei TEXT NOT NULL, criteria TEXT NOT NULL, checks TEXT NOT NULL, task_id TEXT, delivery TEXT, UNIQUE(agreement_id, position));
CREATE TABLE IF NOT EXISTS work_history (id INTEGER PRIMARY KEY AUTOINCREMENT, agreement_id TEXT NOT NULL, ts INTEGER NOT NULL, kind TEXT NOT NULL, detail TEXT NOT NULL);
CREATE TRIGGER IF NOT EXISTS work_history_no_update BEFORE UPDATE ON work_history BEGIN SELECT RAISE(ABORT,'History is append-only'); END;
CREATE TRIGGER IF NOT EXISTS work_history_no_delete BEFORE DELETE ON work_history BEGIN SELECT RAISE(ABORT,'History is append-only'); END;`);
if(!db.prepare('PRAGMA table_info(work_milestones)').all().some(c=>c.name==='imported_evidence')) db.exec('ALTER TABLE work_milestones ADD COLUMN imported_evidence TEXT');
const q = s => db.prepare(s);
export const digest = value => keccak256(toUtf8Bytes(typeof value === 'string' ? value : JSON.stringify(value)));
function transaction(fn) { db.exec('BEGIN IMMEDIATE'); try { const out=fn(); db.exec('COMMIT'); return out; } catch(e) { db.exec('ROLLBACK'); throw e; } }
function text(v, name, max=4000) { if(typeof v!=='string' || !v.trim() || v.length>max) throw new Error(`Invalid ${name}`); return v.trim(); }
const event=(a,kind,detail)=>q('INSERT INTO work_history (agreement_id,ts,kind,detail) VALUES (?,?,?,?)').run(a,now(),kind,JSON.stringify(detail));
export const Agreements = {
  create(input, importedId) {
    const title=text(input.title,'title',200), customer=getAddress(input.customer), payee=getAddress(input.payee);
    if(customer===payee) throw new Error('Customer and payee must differ');
    const due=Number(input.due);
    if(!Number.isSafeInteger(due) || (due<=Math.floor(now()/1000)&&!importedId)) throw new Error('Choose a future deadline');
    if(!Array.isArray(input.milestones) || input.milestones.length<1 || input.milestones.length>24) throw new Error('Use 1–24 milestones');
    const milestones=input.milestones.map(m=>{
      const title=text(m.title,'milestone title',200);
      if(!Array.isArray(m.criteria)||!m.criteria.length||m.criteria.length>30) throw new Error('Each milestone needs 1–30 acceptance criteria');
      const criteria=m.criteria.map(c=>text(c,'criterion',1000));
      const amount=parseEther(String(m.amount)); if(amount<=0n) throw new Error('Amounts must be positive ETH');
      return {title,amountWei:amount.toString(),criteria};
    });
    return transaction(()=>{
      const a=importedId||id('work'), manifest={id:a,title,customer,payee,due,milestones};
      q('INSERT INTO agreements (id,title,customer,payee,due,manifest,created_at) VALUES (?,?,?,?,?,?,?)').run(a,title,customer,payee,due,JSON.stringify(manifest),now());
      milestones.forEach((m,i)=>q('INSERT INTO work_milestones (id,agreement_id,position,title,amount_wei,criteria,checks) VALUES (?,?,?,?,?,?,?)').run(id('mile'),a,i,m.title,m.amountWei,JSON.stringify(m.criteria),JSON.stringify(m.criteria.map(()=>false))));
      event(a,'created',{title}); return this.get(a);
    });
  },
  get(a) { const row=q('SELECT * FROM agreements WHERE id=?').get(a); if(!row) throw new Error('Work agreement not found'); return {...row,manifest:JSON.parse(row.manifest),chain_state:row.chain_state?JSON.parse(row.chain_state):null,milestones:q('SELECT * FROM work_milestones WHERE agreement_id=? ORDER BY position').all(a).map(m=>({...m,criteria:JSON.parse(m.criteria),checks:JSON.parse(m.checks)})),history:q('SELECT * FROM work_history WHERE agreement_id=? ORDER BY id').all(a).map(e=>({...e,detail:JSON.parse(e.detail)}))}; },
  list() { return q('SELECT id FROM agreements ORDER BY created_at DESC').all().map(a=>this.get(a.id)); },
  export(a) {const w=this.get(a);return {format:'incastro-work-1',manifest:w.manifest,evidence:w.milestones.map((m,i)=>{const own=w.history.filter(e=>e.kind==='delivery-prepared'&&e.detail.position===i).at(-1)?.detail;return own?.receipt || (m.imported_evidence?JSON.parse(m.imported_evidence):null);})};},
  import(data) {
    if(data?.format!=='incastro-work-1'||!/^work_[a-f0-9]{10}$/.test(data.manifest?.id||''))throw new Error('Invalid Incastro agreement file');
    const m=data.manifest;
    let existing;try{existing=this.get(m.id);}catch{}
    if(existing&&digest(existing.manifest)!==digest(m))throw new Error('Imported brief conflicts with local agreement');
    if(!existing)this.create({...m,milestones:m.milestones.map(x=>({...x,amount:formatEther(x.amountWei)}))},m.id);
    return transaction(()=>{
      const current=this.get(m.id);
      for(let i=0;i<current.milestones.length;i++){
        const receipt=data.evidence?.[i];if(!receipt)continue;
        if(receipt.agreement!==m.id||receipt.position!==i||JSON.stringify(receipt.criteria)!==JSON.stringify(m.milestones[i].criteria)||!receipt.commit||receipt.tests!=='passed'||typeof receipt.review!=='string')throw new Error('Imported receipt is inconsistent with the brief');
        if(current.chain_state?.milestones?.[i]?.status===2)continue;
        q('UPDATE work_milestones SET imported_evidence=?, delivery=? WHERE agreement_id=? AND position=?').run(JSON.stringify(receipt),digest(receipt),m.id,i);
      }
      event(m.id,'imported',{source:'counterparty-provided file; inspect evidence independently'});return this.get(m.id);
    });
  },
  updateMilestone(a,position,input) {
    const work=this.get(a),m=work.milestones[position]; if(!m) throw new Error('Milestone not found');
    const state=work.chain_state?.milestones?.[position]?.status;
    if(state===2) throw new Error('Accepted milestones cannot be edited');
    if(input.task_id && !Tasks.get(input.task_id)) throw new Error('Task not found');
    const checks=input.checks??m.checks;
    if(!Array.isArray(checks)||checks.length!==m.criteria.length||checks.some(c=>typeof c!=='boolean')) throw new Error('Check every acceptance criterion explicitly');
    return transaction(()=>{q('UPDATE work_milestones SET task_id=?, checks=?, delivery=NULL WHERE id=?').run(input.task_id||m.task_id||null,JSON.stringify(checks),m.id);event(a,'criteria-updated',{position,task_id:input.task_id||m.task_id,checks});return this.get(a);});
  },
  delivery(a,position) {
    const w=this.get(a),m=w.milestones[position]; if(!m) throw new Error('Milestone not found');
    if(!m.checks.every(Boolean)) throw new Error('Acceptance criteria are incomplete');
    if(!m.task_id && m.imported_evidence){const receipt=JSON.parse(m.imported_evidence);return {hash:digest(receipt),receipt,source:'counterparty-provided'};}
    const t=m.task_id?Tasks.get(m.task_id):null; if(!t||t.status!=='done') throw new Error('Link a completed task first');
    const cp=Checkpoints.last(t.id); if(cp?.state?.tests!=='passed'||!cp?.state?.reviewed||!cp?.state?.sha) throw new Error('Task needs passing tests, a commit and completed review');
    const receipt={agreement:a,position,task:t.id,branch:t.branch,commit:cp.state.sha,pr:t.pr_url,tests:cp.state.tests,review:cp.state.review,criteria:m.criteria,checks:m.checks};
    const hash=digest(receipt);
    if(m.delivery!==hash) transaction(()=>{q('UPDATE work_milestones SET delivery=? WHERE id=?').run(hash,m.id);event(a,'delivery-prepared',{position,hash,receipt});});
    return {hash,receipt};
  },
  manifest(a) {const w=this.get(a);return {workId:digest(w.id),brief:digest(w.manifest),customer:w.customer,payee:w.payee,due:w.due,amounts:w.manifest.milestones.map(m=>m.amountWei),total:w.manifest.milestones.reduce((s,m)=>s+BigInt(m.amountWei),0n).toString()};},
  bind(a,binding) {
    const w=this.get(a); if(w.contract && (w.contract.toLowerCase()!==binding.contract.toLowerCase()||w.chain_id!==binding.chainId)) throw new Error('Work is already bound to another contract');
    transaction(()=>{q('UPDATE agreements SET chain_id=?, contract=?, work_id=?, funded_tx=?, chain_state=? WHERE id=?').run(binding.chainId,binding.contract,binding.workId,w.funded_tx||binding.fundedTx||null,JSON.stringify(binding.state),a);event(a,'chain-synced',{chainId:binding.chainId,contract:binding.contract,block:binding.state.block,cursor:binding.state.cursor,remaining:binding.state.remaining});});
    return this.get(a);
  }
};
