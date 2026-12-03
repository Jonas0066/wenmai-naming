const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
function verifyFrozenInputs(root){
 const manifest=JSON.parse(fs.readFileSync(path.join(root,'vendor-data/FROZEN-INPUTS.json'),'utf8'));
 for(const [relative,expected] of Object.entries(manifest.files)){
  const full=path.resolve(root,relative);
  if(!full.startsWith(path.resolve(root)+path.sep))throw Error('Frozen input path escaped root');
  const actual=crypto.createHash('sha256').update(fs.readFileSync(full)).digest('hex');
  if(actual!==expected)throw Error('Frozen input drift: '+relative);
 }
 return Object.keys(manifest.files).length;
}
module.exports={verifyFrozenInputs};
