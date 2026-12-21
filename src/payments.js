import fs from 'node:fs';
import { JsonRpcProvider, Contract, getAddress } from 'ethers';
import { Agreements } from './agreements.js';
import { loadConfig } from './config.js';
export const artifactPath=new URL('../public/assets/escrow.json',import.meta.url);
export const artifact=()=>JSON.parse(fs.readFileSync(artifactPath,'utf8'));
export function paymentConfig() {const p=loadConfig().payments||{}; return {chainId:Number(process.env.CHAIN_ID||p.chainId||4663),rpcUrl:process.env.RPC_URL||p.rpcUrl||'https://rpc.mainnet.chain.robinhood.com',contract:process.env.ESCROW_ADDRESS||p.contract||null,explorer:'https://robinhoodchain.blockscout.com',confirmations:Number(process.env.CHAIN_CONFIRMATIONS||2)};}
export async function verifiedContract(config=paymentConfig()) {
  if(!config.contract) throw new Error('Configure the deployed Incastro escrow address first');
  const address=getAddress(config.contract),provider=new JsonRpcProvider(config.rpcUrl,undefined,{cacheTimeout:-1});
  const net=await provider.getNetwork(); if(Number(net.chainId)!==config.chainId) throw new Error('RPC chain ID mismatch');
  const code=await provider.getCode(address);
  if(code.toLowerCase()!==artifact().deployedBytecode.toLowerCase()) throw new Error('Escrow bytecode does not match this release');
  return {contract:new Contract(address,artifact().abi,provider),provider,config:{...config,contract:address}};
}
export async function syncAgreement(a,txHash,config=paymentConfig()) {
  const w=Agreements.get(a),manifest=Agreements.manifest(a),v=await verifiedContract(config);
  let receipt;
  if(txHash){if(!/^0x[0-9a-f]{64}$/i.test(txHash))throw new Error('Invalid transaction hash');receipt=await v.provider.getTransactionReceipt(txHash);if(!receipt||receipt.status!==1||receipt.to?.toLowerCase()!==v.config.contract.toLowerCase())throw new Error('Transaction is not a successful call to this escrow');if(await receipt.confirmations()<config.confirmations)throw new Error('Wait for more confirmations');}
  const head=await v.provider.getBlockNumber(),block=head-Math.max(0,config.confirmations-1);if(block<0)throw new Error('Chain is not ready');
  const on=await v.contract.works(manifest.workId,{blockTag:block});
  if(on.customer.toLowerCase()!==w.customer.toLowerCase()||on.payee.toLowerCase()!==w.payee.toLowerCase()||on.brief!==manifest.brief||Number(on.due)!==manifest.due||Number(on.count)!==manifest.amounts.length)throw new Error('Funded work does not match the agreed brief, parties, deadline or milestone count');
  const milestones=[];
  for(let i=0;i<manifest.amounts.length;i++){const m=await v.contract.milestones(manifest.workId,i,{blockTag:block});if(m.amount.toString()!==manifest.amounts[i])throw new Error('On-chain amount mismatch');milestones.push({amount:m.amount.toString(),delivery:m.delivery,status:Number(m.status)});}
  return Agreements.bind(a,{chainId:config.chainId,contract:v.config.contract,workId:manifest.workId,fundedTx:txHash,state:{block,cursor:Number(on.cursor),remaining:on.remaining.toString(),closed:on.closed,customerCancel:on.customerCancel,payeeCancel:on.payeeCancel,milestones}});
}
