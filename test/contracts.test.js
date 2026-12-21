import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import ganache from 'ganache';import {JsonRpcProvider,ContractFactory,parseEther,keccak256,toUtf8Bytes,ZeroAddress,ZeroHash} from 'ethers';
process.env.INCASTRO_HOME=fs.mkdtempSync(path.join(os.tmpdir(),'incastro-chain-'));
const artifact=JSON.parse(fs.readFileSync('public/assets/escrow.json','utf8'));
const hash=s=>keccak256(toUtf8Bytes(s));
test('escrow lifecycle: exact funding, authorization, rejected delivery, accepted stages, cancellation, expiry and independent synchronization',async t=>{
 const chain=ganache.server({logging:{quiet:true},chain:{chainId:31337},wallet:{totalAccounts:4}});await chain.listen(0,'127.0.0.1');
 const provider=new JsonRpcProvider('http://127.0.0.1:'+chain.address().port,undefined,{cacheTimeout:-1});provider.pollingInterval=30;
 try{const customer=await provider.getSigner(0),payee=await provider.getSigner(1),outsider=await provider.getSigner(2);
 const ca=await customer.getAddress(),pa=await payee.getAddress(),contract=await new ContractFactory(artifact.abi,artifact.bytecode,customer).deploy();await contract.waitForDeployment();const address=await contract.getAddress();
 const amount=parseEther('0.01'),due=Math.floor(Date.now()/1000)+3600,id=hash('job');
 await t.test('rejects invalid budgets, parties and schedules',async()=>{
  await assert.rejects(contract.fund(id,pa,hash('brief'),due,[amount],{value:amount-1n}));
  await assert.rejects(contract.fund(id,ca,hash('brief'),due,[amount],{value:amount}));
  await assert.rejects(contract.fund(id,ZeroAddress,hash('brief'),due,[amount],{value:amount}));
  await assert.rejects(contract.fund(id,pa,ZeroHash,due,[amount],{value:amount}));
  await assert.rejects(contract.fund(id,pa,hash('brief'),1,[amount],{value:amount}));
 });
 await(await contract.fund(id,pa,hash('brief'),due,[amount,amount],{value:amount*2n})).wait();
 await t.test('cannot fund twice, submit as outsider or accept before delivery',async()=>{
  await assert.rejects(contract.fund(id,pa,hash('brief'),due,[amount],{value:amount}));await assert.rejects(contract.connect(outsider).submit(id,hash('work')));await assert.rejects(contract.accept(id));
 });
 await(await contract.connect(payee).submit(id,hash('receipt-1'))).wait();
 await t.test('only customer can accept or reject',async()=>{await assert.rejects(contract.connect(payee).accept(id));await assert.rejects(contract.connect(outsider).reject(id));});
 await(await contract.reject(id)).wait();assert.equal((await contract.milestones(id,0)).status,0n);
 await(await contract.connect(payee).submit(id,hash('receipt-1-revised'))).wait();await(await contract.accept(id)).wait();assert.equal(await contract.claimable(pa),amount);assert.equal((await contract.works(id)).cursor,1n);
 await t.test('cannot double pay a stage',async()=>{await assert.rejects(contract.accept(id));});
 await(await contract.connect(payee).submit(id,hash('receipt-2'))).wait();await(await contract.accept(id)).wait();assert.equal((await contract.works(id)).closed,true);assert.equal(await contract.claimable(pa),amount*2n);
 await(await contract.connect(payee).withdraw(pa)).wait();assert.equal(await contract.claimable(pa),0n);await assert.rejects(async()=>{const tx=await contract.connect(payee).withdraw(pa);await tx.wait();});
 await t.test('mutual cancellation returns only unaccepted budget',async()=>{const k=hash('cancel');await(await contract.fund(k,pa,hash('b'),due,[amount],{value:amount})).wait();await(await contract.requestCancel(k)).wait();assert.equal((await contract.works(k)).closed,false);await(await contract.connect(payee).requestCancel(k)).wait();assert.equal(await contract.claimable(ca),amount);await(await contract.withdraw(ca)).wait();});
 await t.test('expired open work refundable; submitted work cannot be silently refunded',async()=>{const block=await provider.getBlock('latest'),deadline=Number(block.timestamp)+20;const k=hash('expiry'),s=hash('submitted-expiry');await(await contract.fund(k,pa,hash('b'),deadline,[amount],{value:amount})).wait();await(await contract.fund(s,pa,hash('b'),deadline,[amount],{value:amount})).wait();await(await contract.connect(payee).submit(s,hash('delivered'))).wait();await provider.send('evm_increaseTime',[40]);await provider.send('evm_mine',[]);await(await contract.refundExpired(k)).wait();await assert.rejects(contract.refundExpired(s));});
 await t.test('server checks bytecode, chain and full agreement instead of trusting supplied hashes',async()=>{
  const {Agreements}=await import('../src/agreements.js'),{syncAgreement,verifiedContract}=await import('../src/payments.js');const latest=await provider.getBlock('latest');
  const w=Agreements.create({title:'Bound work',customer:ca,payee:pa,due:Number(latest.timestamp)+3600,milestones:[{title:'Code',amount:'0.01',criteria:['Review complete']}]});const m=Agreements.manifest(w.id),config={chainId:31337,rpcUrl:'http://127.0.0.1:'+chain.address().port,contract:address,confirmations:1};
  await assert.rejects(syncAgreement(w.id,null,config),/does not match/);
  const tx=await contract.fund(m.workId,pa,m.brief,m.due,m.amounts,{value:m.total});await tx.wait();
  const synced=await syncAgreement(w.id,tx.hash,config);assert.equal(synced.chain_state.remaining,m.total);assert.equal(synced.chain_id,31337);
  await assert.rejects(verifiedContract({...config,chainId:4663}),/chain ID/);await assert.rejects(verifiedContract({...config,contract:ca}),/bytecode/);
  const unrelated=await customer.sendTransaction({to:pa,value:1n});await unrelated.wait();await assert.rejects(syncAgreement(w.id,unrelated.hash,config),/not a successful/);
 });
 }finally{await provider.destroy();await chain.close();}
});
