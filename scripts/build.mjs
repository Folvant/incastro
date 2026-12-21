import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import solc from 'solc';
const root=path.resolve(import.meta.dirname,'..');process.chdir(root);
const pkg=JSON.parse(fs.readFileSync('package.json'));
const input={language:'Solidity',sources:{'IncastroEscrow.sol':{content:fs.readFileSync('contracts/IncastroEscrow.sol','utf8')}},settings:{optimizer:{enabled:true,runs:200},evmVersion:'shanghai',outputSelection:{'*':{'*':['abi','evm.bytecode.object','evm.deployedBytecode.object']}}}};
const compiled=JSON.parse(solc.compile(JSON.stringify(input)));for(const e of compiled.errors||[]){if(e.severity==='error')throw new Error(e.formattedMessage);}
const c=compiled.contracts['IncastroEscrow.sol'].IncastroEscrow;
const artifact={contractName:'IncastroEscrow',compiler:solc.version(),abi:c.abi,bytecode:'0x'+c.evm.bytecode.object,deployedBytecode:'0x'+c.evm.deployedBytecode.object};
fs.writeFileSync('public/assets/escrow.json',JSON.stringify(artifact,null,2));
for(const name of ['three.module.js','three.core.js'])fs.copyFileSync('node_modules/three/build/'+name,'public/assets/'+name);
fs.copyFileSync('node_modules/ethers/dist/ethers.min.js','public/assets/ethers.js');
fs.writeFileSync('content/build.json',JSON.stringify({project:'incastro',version:pkg.version,builtAt:new Date().toISOString(),domain:'incastro.site',chainId:4663,escrowAddress:null},null,2));
const paths={};for(const [method,p,summary] of [['get','/api/build','Release identity'],['get','/api/stats','Public statistics with explicit no-data reason'],['get','/api/status','Feature source of truth'],['get','/api/verification','Verification record'],['get','/api/state','Private local workspace state'],['post','/api/tasks','Create local task'],['post','/api/projects','Register repository'],['post','/api/gates/{id}','Decide approval'],['post','/api/agreements','Create work agreement'],['post','/api/agreements/{id}/sync','Verify contract state']]){paths[p]||={};paths[p][method]={summary,responses:{200:{description:'Successful response'},400:{description:'Invalid input'},401:{description:'Local session required'}}};if(p.includes('{id}'))paths[p][method].parameters=[{in:'path',name:'id',required:true,schema:{type:'string'}}];if(['/api/state','/api/tasks','/api/projects','/api/gates/{id}','/api/agreements','/api/agreements/{id}/sync'].includes(p))paths[p][method].security=[{localToken:[]}];}
fs.writeFileSync('content/openapi.json',JSON.stringify({openapi:'3.1.0',info:{title:'Incastro public and local APIs',version:pkg.version,description:'Local endpoints exist only on http://127.0.0.1:41863 and require x-token. Public site endpoints cannot run local tasks.'},servers:[{url:'http://127.0.0.1:41863',description:'Local workspace'},{url:'https://incastro.site',description:'Public read endpoints only'}],components:{securitySchemes:{localToken:{type:'apiKey',in:'header',name:'x-token'}}},paths},null,2));
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'incastro-pack-'));
try {const result=JSON.parse(execFileSync('npm',['pack','--json','--ignore-scripts','--pack-destination',temp],{encoding:'utf8',maxBuffer:4e6}));fs.copyFileSync(path.join(temp,result[0].filename),`public/assets/incastro-cli-${pkg.version}.tgz`);}finally{fs.rmSync(temp,{recursive:true,force:true});}
console.log(`Built Incastro ${pkg.version}; escrow ${artifact.deployedBytecode.length/2-1} bytes; installable CLI package ready.`);
