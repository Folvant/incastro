import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { localAPI } from './local-api.js';
import { BRAND } from './brand.js';
import { send, readBody, staticAsset } from './http.js';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
export const token=crypto.randomBytes(32).toString('hex');
export function startServer({port=BRAND.port}={}) {
 const server=http.createServer(async(req,res)=>{
  try{
   const host=req.headers.host||'';let url;try{url=new URL(req.url,`http://${host}`);}catch{return send(res,400,{error:'Invalid host'});}
   if(!['127.0.0.1','localhost','[::1]'].includes(url.hostname))return send(res,403,{error:'Local workspace only'});
   if(req.headers.origin&&req.headers.origin!==url.origin)return send(res,403,{error:'Cross-origin request rejected'});
   if(req.method==='GET'&&staticAsset(url,res))return;
   if(req.method==='GET'&&['/','/app','/app/'].includes(url.pathname))return send(res,200,fs.readFileSync(path.join(root,'board/index.html'),'utf8').replaceAll('__TOKEN__',token),'text/html; charset=utf-8');
   if(!url.pathname.startsWith('/api/'))return send(res,404,{error:'Page not found'});
   if(req.headers['x-token']!==token)return send(res,401,{error:'Open the local workspace to start this session'});
   const body=req.method==='GET'?{}:await readBody(req);
   return send(res,200,await localAPI(req.method,url.pathname.split('/').filter(Boolean),url,body));
  }catch(e){return send(res,e.status||400,{error:e.message});}
 });server.listen(port,'127.0.0.1');return server;
}
