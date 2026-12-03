const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'../..'),core=require(path.join(root,'core.js'));
const read=f=>JSON.parse(fs.readFileSync(path.join(root,f),'utf8'));
test('shortlist sanitizes stored records and never stores birth or scores',()=>{
 const x={surname:'王',n:'天健',wk:'work-1',l:'天行健，君子以自强不息。',birth:{date:'2000-01-01'},score:99};
 assert.deepEqual(core.normalizeShortlistCalc([null,{},x,x]),[{surname:'王',n:'天健',wk:'work-1',l:x.l}]);
 assert.equal(core.normalizeShortlistCalc([{...x,surname:'<script>'},{...x,l:7}]).length,0);
});
test('shortlist limits to ten without replacing first choices; exact source remains part of identity',()=>{
 const xs=Array.from({length:12},(_,i)=>({surname:'王',n:'天健',wk:'work-'+i,l:'天行健'}));
 const out=core.normalizeShortlistCalc(xs);assert.equal(out.length,10);assert.deepEqual(out,xs.slice(0,10));
 assert.notEqual(core.shortlistKeyCalc(xs[0]),core.shortlistKeyCalc(xs[1]));
 assert.equal(core.normalizeShortlistCalc([{...xs[0],surname:'欧阳'}]).length,1);
});
const data=read('data/names.json'),works=read('data/works.json'),culture=read('data/culture.json'),curated=read('data/curated.json');
test('all current names have exact source-specific cultural readings; defaults require suitable',()=>{
 const bound=core.bindCultureEntriesCalc(data,works,culture);assert.deepEqual(bound.errors,[]);assert.equal(bound.entries.length,7927);
 assert.equal(culture.quotes.length,3577);assert.equal(culture.quotes.reduce((n,q)=>n+q.names.length,0),7932);
 assert.equal(curated.entries.length,77);
 const defaults=core.bindCuratedEntriesCalc(data,works,curated,culture);assert.deepEqual(defaults.errors,[]);
 assert.ok(defaults.entries.every(e=>e.reviewed&&e.culture.suitability==='suitable'));
 assert.ok(bound.entries.filter(e=>e.culture.suitability==='avoid').every(e=>e.culture.wish===''));
 const editorial=require('../lib/editorial.cjs');assert.equal(editorial.validateExact(data,works,culture,curated).names,7927);
});
test('cultural bindings fail closed on wrong work, missing meaning, duplicate identity and wrong coordinates',()=>{
 for(const mutate of [d=>d.names[0].wk=d.names[1].wk,d=>d.names[0].pos=[9999],d=>d.names.push(d.names[0])]){
  const d=structuredClone(data);mutate(d);assert.equal(core.bindCultureEntriesCalc(d,works,culture).entries.length,0);
 }
 const c=structuredClone(culture);delete c.quotes[0].meaning;assert.equal(core.bindCultureEntriesCalc(data,works,c).entries.length,0);
 assert.equal(core.bindCultureEntriesCalc(data,works,null).entries.length,0);
 const forged=structuredClone(curated);forged.entries[0].culture.meaning='任意泛化祝福不得覆盖原句义';
 assert.equal(core.bindCuratedEntriesCalc(data,works,forged,culture).entries.length,0);
});
test('five preferred citations coexist with historical alternatives without changing saved source',()=>{
 for(const name of ['思齐','知新','浩然','长风','厚德']){
  const active=data.names.find(e=>e.n===name);const other=culture.quotes.find(q=>q.wk!==active.wk&&q.names.some(n=>n.n===name));assert.ok(other,name);
  const saved={n:name,wk:other.wk,l:other.sourceOriginal};const resolved=core.resolveSavedCultureCalc(data,works,culture,saved);
  assert.ok(resolved,name);assert.equal(resolved.wk,other.wk);assert.equal(resolved.culture.meaning,other.meaning);
  assert.equal(core.resolveSavedCultureCalc(data,works,culture,{...saved,l:saved.l+'伪文'}),null);
 }
});
test('explicit additions and quarantine are source-bound, not a global filter bypass',()=>{
 for(const name of ['云舒','令仪','令德','如磨','敬之','敬止','既明','昭质','景明','沅湘','沅芷','洵美','经纶','维桢','维翰','芃芃','蒹葭','蓁蓁','辰良','陶陶'])assert.ok(data.names.some(e=>e.n===name),name);
 for(const name of ['鹏','鹏涛','西书','德车','介石','充耳','孟姜','椒聊','维申','舍命'])assert.ok(!data.names.some(e=>e.n===name),name);
 const all=core.bindCultureEntriesCalc(data,works,culture).entries;
 assert.ok(all.find(e=>e.n==='昭质').culture.meaning.includes('二美') || all.find(e=>e.n==='昭质').culture.words.includes('二美'));
 assert.ok(all.find(e=>e.n==='景明').culture.words.includes('日光'));
});
test('source highlights use exact codepoint positions, including repeated characters and supplementary Han',()=>{
 const result=core.sourceHighlightPartsCalc('𡓜如如磨',[2,3]);assert.equal(result.filter(p=>p.selected).map(p=>p.text).join(''),'如磨');
});
