// Reviewed correction layer over immutable RC2 reconstruction. No network or OS-specific core rules.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const VERSION='3.0.1-oss.1',PACK_SHA='45f090f998840d76ed37256e5ccf8a86ec7b7364bb7321a6e250ced62f777fb7';
const digest=s=>crypto.createHash('sha256').update(s).digest('hex');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
function validateExact(names,works,culture,curated){
 const wm=new Map(works.works.map(w=>[w.id,w])),qm=new Map(culture.quotes.map(q=>[q.id,q])),seen=new Set();
 if(wm.size!==works.works.length||qm.size!==culture.quotes.length)throw Error('Duplicate work/culture identity');
 for(const q of qm.values()){
  const w=wm.get(q.wk),i=w?.lines.indexOf(q.sourceOriginal);
  if(i==null||i<0||w.linesS[i]!==q.quote||digest(q.sourceOriginal)!==q.quoteSha256||digest(q.quote)!==q.sourceNormalizedSha256)throw Error('Cultural source mismatch '+q.id);
  const ns=new Set();for(const n of q.names){
   const p=q.sourcePositions.find(p=>p.n===n.n);
   if(ns.has(n.n)||!p||p.pos.map(i=>[...q.quote][i]).join('')!==n.n||!['suitable','conditional','avoid'].includes(n.suitability))throw Error('Invalid cultural name '+n.n);
   for(const k of ['words','rationale','reason'])if(typeof n[k]!=='string'||n[k].length<10)throw Error('Missing substantive '+k+' '+n.n);
   if(n.suitability==='avoid'?!!n.wish:typeof n.wish!=='string'||n.wish.length<10)throw Error('Invalid modern wish '+n.n);
   ns.add(n.n);
  }
 }
 for(const n of names.names){
  const q=qm.get(n.cultureQuoteId),p=q?.sourcePositions.find(p=>p.n===n.n),c=q?.names.find(c=>c.n===n.n);
  if(seen.has(n.n)||!q||q.wk!==n.wk||q.quote!==n.ls||!p||JSON.stringify(p.pos)!==JSON.stringify(n.pos)||p.contig!==n.contig||c.suitability!==n.suitability)throw Error('Name/source/culture mismatch '+n.n);
  seen.add(n.n);
 }
 const cs=new Set();for(const c of curated.entries){const q=qm.get(c.cultureQuoteId),n=q?.names.find(n=>n.n===c.n);if(cs.has(c.n)||!n||n.suitability!=='suitable'||c.quote!==q.sourceOriginal||c.quoteS!==q.quote||c.wk!==q.wk)throw Error('Invalid default selection '+c.n);cs.add(c.n)}
 if(names.names.length!==7927||culture.quotes.length!==3577||culture.quotes.reduce((a,q)=>a+q.names.length,0)!==7932||curated.entries.length!==77)throw Error('Reviewed exact coverage differs');
 return {names:seen.size,quotes:qm.size,bindings:7932,defaultSelections:cs.size};
}
function applyEditorial(root,stage){
 const raw=fs.readFileSync(path.join(root,'vendor-data/editorial-layer-rc3.json'));if(digest(raw)!==PACK_SHA)throw Error('Reviewed editorial pack SHA mismatch');
 const pack=JSON.parse(raw),baseNames=read(path.join(stage,'names.json')),baseWorks=read(path.join(stage,'works.json'));
 if(digest(JSON.stringify(baseNames.names))!=='3e2596cbaa30116bde88381572519d59acb762582039dcb49dd327d1660e3cd2'||digest(JSON.stringify(baseWorks.works))!=='c09496abb0e6c9429e47a129012607e3d34fe1a21fc95b85d8fab52fed5433a5')throw Error('Immutable baseline reconstruction drift; review instead of applying old corrections');
 if(digest(fs.readFileSync(path.join(root,'vendor-data/rc2-works-identity-fixture.json')))!=='568ae2392d9d3f6cdb13040b5057518a93d107fe1bc1042325bcffa18df3ae61')throw Error('Historical work identity fixture drift');
 const names=pack.names,works=pack.works,culture=pack.culture,qm=new Map(culture.quotes.map(q=>[q.id,q])),wm=new Map(works.works.map(w=>[w.id,w]));
 const meta={version:VERSION,reviewMethod:'Codex AI source-specific semantic review',editorialPackSha256:PACK_SHA,reviewedOriginalNames:7911,sourceQuarantine:4,explicitAdditions:20,currentNames:7927,reviewedBindings:7932,expertPhilologyCertification:false,reviewBoundary:'AI source-specific review, not human philology certification'};
 for(const w of works.works){const old=baseWorks.works.find(o=>o.id===w.id);if(old&&JSON.stringify(old.lines)!==JSON.stringify(w.lines)&&!w.sourceRepair){if(!['chuci-399449299d4f8183','chuci-be8e8223eab74bfe','chuci-7b9b177f3106d2bd','chuci-ad98914cf83105b6'].includes(w.id))throw Error('Unrecorded body change '+w.id);w.sourceRepair={kind:'REMOVE-NONBODY-CATEGORY-ROWS',receiptSha256:'d819332580bccf1569e592ec74c8825be25f854d44bca1a94764815b9ac5ba65'};}}
 names.meta={...names.meta,...meta};works.meta={...works.meta,...meta,identityRule:'Historical wk preserved with explicit corrections and quote aliases; only recovered初放 receives a new ID.'};culture.meta=meta;
 const selection=c=>{const q=qm.get(c.quoteId),w=wm.get(c.wk),n=q.names.find(n=>n.n===c.n);return {n:c.n,wk:w.id,book:w.book,title:w.t,ts:q.displayTitle||w.displayTitle||w.ts,author:q.displayAuthor||w.displayAuthor||w.a,quote:q.sourceOriginal,quoteS:q.quote,quoteSha256:q.quoteSha256,posInQuote:c.pos,contig:c.contig,cultureQuoteId:q.id,displayNote:n.rationale,citationSource:pack.preferredCitations.some(p=>p.n===c.n&&p.quoteId===c.quoteId)?'preferred-reviewed-citation':'reviewed-name-bank-citation',reviewStatus:'CODEX-AI-SOURCE-REVIEWED',phoneticsStatus:'Reference readings; surname/dialect separately checked',culture:{meaning:q.meaning,context:q.context,words:n.words,rationale:n.rationale,wish:n.wish,suitability:n.suitability,reason:n.reason,pronunciation:n.pronunciation,risks:q.risks}}};
 const curated={meta:{...meta,note:'精选是经审读后建议优先比较的77条；全库亦有逐条释读，需斟酌与不建议项另列。'},entries:pack.defaultSelection.map(selection),preferredCitations:pack.preferredCitations.map(selection),notAdmitted:pack.missingDispositions.filter(d=>!d.newNameAdmitted)};
 const result=validateExact(names,works,culture,curated);
 // corpus is the reproducible build source, but its final recorded bodies must agree with works.
 const corpus=read(path.join(stage,'corpus.json')),norm=s=>s.replace(/[\s\p{P}\p{S}]/gu,'');
 const oldWorks=baseWorks.works;
 for(const book of corpus.books)for(const poem of book.poems){
  const lines=poem.stanzas.flat();const old=oldWorks.find(w=>w.bookKey===book.key&&w.t===poem.title&&JSON.stringify(w.lines)===JSON.stringify(lines));
  if(!old)throw Error('Cannot bind reconstructed corpus work '+book.key+'/'+poem.title);
  const w=wm.get(old.id);poem.stanzas=w.lines.map(l=>[l]);poem.stableWk=w.id;poem.displayTitle=w.displayTitle;poem.displayAuthor=w.displayAuthor;
 }
 const recovered=works.works.find(w=>w.sourceExtent==='RECOVERED-SELECTED-WORK-WITNESS');if(recovered){const book=corpus.books.find(b=>b.key==='chuci');book.poems.push({title:recovered.t,author:recovered.a,stanzas:recovered.lines.map(l=>[l]),stableWk:recovered.id,sourceOnly:true});}
 corpus.meta={...corpus.meta,...meta,sourceContract:'Build begins from pinned immutable original-corpus; final corrected bodies use explicit historical stableWk. No names generated from repaired additions.'};
 for(const [file,value]of Object.entries({'names.json':names,'works.json':works,'culture.json':culture,'curated.json':curated,'corpus.json':corpus}))fs.writeFileSync(path.join(stage,file),JSON.stringify(value));
 const changePath=path.join(stage,'build-changes.json'),changes=read(changePath);changes.editorial={version:VERSION,packSha256:PACK_SHA,...result,preferredBankMigrations:pack.preferredBankMigrations,quarantine:culture.sourceRejections};fs.writeFileSync(changePath,JSON.stringify(changes,null,1));
 return result;
}
module.exports={applyEditorial,validateExact,VERSION,PACK_SHA};
