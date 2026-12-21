import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const types={'.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.tgz':'application/gzip'};
export function send(res,code,body,type='application/json') {res.writeHead(code,{'content-type':type,'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'same-origin','x-frame-options':'DENY','content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self' https: http://127.0.0.1:* http://localhost:*; frame-ancestors 'none'; object-src 'none'; base-uri 'self'"});res.end(type==='application/json'?JSON.stringify(body):body);}
export async function readBody(req) {let raw='',n=0;for await(const chunk of req){n+=chunk.length;if(n>1_000_000){const e=new Error('Request too large');e.status=413;throw e;}raw+=chunk;}try{return JSON.parse(raw||'{}');}catch{throw new Error('Invalid JSON');}}
export function staticAsset(url,res) {
 if(!url.pathname.startsWith('/assets/'))return false;
 const file=path.resolve(root,'public','.'+url.pathname);const assets=path.join(root,'public','assets')+path.sep;
 if(!file.startsWith(assets)||!fs.existsSync(file)||!fs.statSync(file).isFile()){send(res,404,{error:'Asset not found'});return true;}
 send(res,200,fs.readFileSync(file),types[path.extname(file)]||'application/octet-stream');return true;
}
