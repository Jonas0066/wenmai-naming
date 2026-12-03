const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const root=path.resolve(__dirname,'..'),pkg=require('../package.json');
function ok(v,m){if(!v)throw Error(m)}
ok(pkg.license==='MIT','Software license missing');
ok(fs.readFileSync(path.join(root,'VERSION'),'utf8').trim()===pkg.version,'Version mismatch');
require('./lib/frozen.cjs').verifyFrozenInputs(root);
const read=n=>JSON.parse(fs.readFileSync(path.join(root,'data',n),'utf8'));
require('./lib/editorial.cjs').validateExact(read('names.json'),read('works.json'),read('culture.json'),read('curated.json'));
const page=fs.readFileSync(path.join(root,'dist','文脉起名.html'),'utf8');
for(const s of ['MIT License','CC BY-SA 4.0','lunar-typescript','WENMAI_CULTURE','WenmaiCore'])ok(page.includes(s),'Standalone license/data missing '+s);
let paths;
try{paths=cp.execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{cwd:root,encoding:'utf8',stdio:['ignore','pipe','pipe']}).split('\0').filter(Boolean)}
catch{
 paths=[];
 const walk=(dir,rel='')=>{for(const e of fs.readdirSync(dir,{withFileTypes:true})){
  if(['.git','node_modules','_acceptance'].includes(e.name))continue;
  const name=rel?rel+'/'+e.name:e.name;
  if(e.isDirectory())walk(path.join(dir,e.name),name);else if(e.isFile())paths.push(name);
 }};walk(root);
}
const bad=[];
for(const rel of paths){
 if(/^(?:node_modules|scraps|evidence)\//.test(rel)||/(?:baihua|iching)\.json$/.test(rel)||/(?:^|\/)\.env(?:$|\.)/.test(rel))bad.push(rel);
 const full=path.join(root,rel);if(!fs.statSync(full).isFile())continue;
 const text=fs.readFileSync(full,'utf8');
 if(/[A-Z]:[\\/]+Users[\\/]+/i.test(text)||/(?<![A-Za-z0-9_-])(?:ghp_[A-Za-z0-9]{30,}|sk-(?:proj-)?[A-Za-z0-9_-]{24,})/.test(text)||/-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----/.test(text))bad.push(rel);
}
ok(!bad.length,'Private/credential material in public files: '+bad.join(', '));
console.log(JSON.stringify({status:'PASS',version:pkg.version,names:7927,bindings:7932,quotes:3577,curated:77,publicFilesChecked:paths.length}));
