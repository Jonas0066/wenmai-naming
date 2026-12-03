// One generation per synchronous commit. Roll back only operations performed
// by this transaction. Preserve backups if recovery itself fails.
const fs = require('node:fs'), path = require('node:path');
function commitAll(pairs, opts = {}) {
  const backupDir = path.join(opts.dataDir, '.commit-bak');
  if (fs.existsSync(backupDir)) return {ok:false,error:'Unresolved previous transaction backup; review before retry',recoveryRequired:true};
  const targets=new Set();
  for(const p of pairs){const name=path.basename(p.dst);if(targets.has(name)||!fs.existsSync(p.stage))return {ok:false,error:'Invalid transaction inputs'};targets.add(name)}
  fs.mkdirSync(backupDir,{recursive:true});
  const backups=[],installed=[];
  const failAt=opts.failAt!=null?opts.failAt:Number(process.env.WENMAI_FAIL_AT||0);
  let step=0;
  try {
    for(const p of pairs){if(fs.existsSync(p.dst)){const backup=path.join(backupDir,path.basename(p.dst));fs.renameSync(p.dst,backup);backups.push({dst:p.dst,backup})}}
    for(const p of pairs){if(++step===failAt)throw Error('FAULT-INJECT at install #'+step);fs.renameSync(p.stage,p.dst);installed.push(p.dst)}
  } catch(error) {
    try {
      for(const dst of installed.reverse())fs.rmSync(dst,{force:true});
      for(const b of backups.reverse())fs.renameSync(b.backup,b.dst);
      fs.rmSync(backupDir,{recursive:true});
      if(opts.stageDir)fs.rmSync(opts.stageDir,{recursive:true,force:true});
      return {ok:false,error:error.message,steps:step,rolledBack:true};
    } catch(recoveryError){return {ok:false,error:error.message,recoveryError:recoveryError.message,recoveryRequired:true,backupDir}}
  }
  try {fs.rmSync(backupDir,{recursive:true});}catch(error){return {ok:true,steps:step,cleanupWarning:error.message}}
  return {ok:true,steps:step};
}
module.exports={commitAll};
