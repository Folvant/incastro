import fs from 'node:fs';import path from 'node:path';import {execFileSync} from 'node:child_process';
process.chdir(path.resolve(import.meta.dirname,'..'));
const pkg=JSON.parse(fs.readFileSync('package.json')),report=JSON.parse(fs.readFileSync('content/verification.json'));
if(pkg.version!==report.version||!report.checks.automatedTests)throw new Error('Run build and check before packaging');
const destination=path.resolve('..','deliverables','v'+pkg.version);fs.mkdirSync(destination,{recursive:true});
execFileSync('python3',['-c',`import pathlib,zipfile,json,sys
root=pathlib.Path.cwd();version=json.loads((root/'package.json').read_text())['version'];out=pathlib.Path(sys.argv[1])/('INCASTRO-v'+version+'-VPS.zip')
with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:
 for p in sorted(root.rglob('*')):
  rel=p.relative_to(root)
  if not p.is_file() or any(x in ('node_modules','.git','.incastro','test-results') for x in rel.parts) or p.name=='.env' or p.name.endswith(('.db','.db-wal','.db-shm','.log')):continue
  z.write(p,str(rel))
with zipfile.ZipFile(out) as z:
 assert z.testzip() is None
 assert 'package.json' in z.namelist() and '.env.example' in z.namelist()
 assert not any(x.startswith('node_modules/') or x=='.env' for x in z.namelist())
print(out)
`,destination],{stdio:'inherit'});
if(pkg.version==='1.0.0')fs.copyFileSync('scripts/update-incastro.sh',path.join(destination,'update-incastro.sh'));
fs.copyFileSync('docs/UPDATE.md',path.join(destination,`PANDUAN-UPDATE-INCASTRO-v${pkg.version}.md`));
fs.copyFileSync('content/verification.json',path.join(destination,`VERIFIKASI-INCASTRO-v${pkg.version}.json`));
execFileSync('python3',['-c',`import pathlib,hashlib,sys
p=pathlib.Path(sys.argv[1]);version=sys.argv[2];files=sorted(x for x in p.iterdir() if x.is_file() and not x.name.startswith('SHA256SUMS'))
(p/('SHA256SUMS-INCASTRO-v'+version+'.txt')).write_text(''.join(hashlib.sha256(f.read_bytes()).hexdigest()+'  '+f.name+'\\n' for f in files))
`,destination,pkg.version]);
console.log('Source ZIP, release guide, verification and checksums prepared.');
