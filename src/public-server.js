import http from 'node:http';
import fs from 'node:fs';
import { send, staticAsset } from './http.js';
import { render, ROUTES, VERSION, status } from './site.js';
const build=()=>{try{return JSON.parse(fs.readFileSync(new URL('../content/build.json',import.meta.url)));}catch{return {project:'incastro',version:VERSION,builtAt:null};}};
const verification=()=>{try{return JSON.parse(fs.readFileSync(new URL('../content/verification.json',import.meta.url)));}catch{return {summary:'Verification report not generated',productionVerified:false};}};
export function createPublicServer(){return http.createServer(async(req,res)=>{
 try{
  const url=new URL(req.url,'https://incastro.site');
  if(!['GET','HEAD'].includes(req.method))return send(res,405,{error:'Public website is read-only. Use your local board.'});
  if(staticAsset(url,res))return;
  if(['/health','/healthz'].includes(url.pathname))return send(res,200,{ok:true,project:'incastro',version:VERSION});
  if(url.pathname==='/api/build')return send(res,200,build());
  if(url.pathname==='/api/status')return send(res,200,status());
  if(url.pathname==='/api/verification')return send(res,200,verification());
  if(url.pathname==='/api/stats')return send(res,200,{source:'public-site',tasks:null,prs:null,agents:null,settledPayments:null,reason:'Private local workspaces are not aggregated. No public on-chain deployment has been configured.'});
  if(url.pathname==='/llms.txt'){const s=status();return send(res,200,`# Incastro\n\nDomain: ${s.domain}\nVersion: ${VERSION}\n\nLocal-first AI coding workspace. Native ETH work agreements are optional.\n\n${s.features.map(f=>`- ${f.name}: implementation included; production verification ${f.productionVerified?'recorded':'pending'}. ${f.requirement}`).join('\n')}\n\nPublic stats: /api/stats. Verification: /api/verification. No production agent, ticket or payment execution is asserted.\nToken: ticker INCASTRO; no token contract configured.\n\nDocs: /developers\nSecurity: /security\nPrivacy: /privacy\n`,'text/plain; charset=utf-8');}
  if(url.pathname==='/robots.txt')return send(res,200,'User-agent: *\nAllow: /\nSitemap: https://incastro.site/sitemap.xml\n','text/plain');
  if(url.pathname==='/sitemap.xml')return send(res,200,`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${ROUTES.filter(r=>r!='/404').map(r=>`<url><loc>https://incastro.site${r==='/'?'':r}</loc></url>`).join('')}</urlset>`,'application/xml');
  if(url.pathname==='/openapi.json')return send(res,200,JSON.parse(fs.readFileSync(new URL('../content/openapi.json',import.meta.url))));
  const route=url.pathname.replace(/\/$/,'')||'/';if(!ROUTES.includes(route))return send(res,404,render('/404'),'text/html; charset=utf-8');
  return send(res,route==='/404'?404:200,render(route),'text/html; charset=utf-8');
 }catch(e){send(res,500,{error:'Request failed'});console.error(e.message);}
});}
export function startPublicServer(){
 const args=process.argv.slice(2),value=name=>{const i=args.indexOf(name);return i>=0?args[i+1]:undefined;};
 const port=Number(value('--port')??process.env.PORT??3159),host=value('--host')??process.env.HOST??'127.0.0.1';
 if(!Number.isInteger(port)||port<0||port>65535)throw new Error('Invalid public server port');
 const server=createPublicServer();
 server.on('error',error=>{console.error('Incastro HTTP startup failed:',error.message);process.exitCode=1;});
 server.listen(port,host,()=>console.log(`Incastro ${VERSION}: public site on ${host}:${server.address().port}`));
 return server;
}
