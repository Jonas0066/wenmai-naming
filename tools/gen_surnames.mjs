// Separate surname reference readings from given-name polyphones.
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,join} from 'node:path';
const require=createRequire(import.meta.url),{pinyin}=require('pinyin-pro'),Core=require('../core.js');
const root=join(dirname(fileURLToPath(import.meta.url)),'..'),out=process.env.WENMAI_STAGE||join(root,'data');
const py=JSON.parse(readFileSync(join(out,'pinyin.json'),'utf8'));
const single={},compound={};
function entry(surname){
 const preferred=pinyin(surname,{mode:'surname',surname:'all',toneType:'none',type:'array'}).map(s=>s.replace(/ü/g,'v'));
 const options=[...surname].map((c,i)=>[...new Set([preferred[i],...(py[c]||[])])].filter(s=>s&&/^[a-zv]+$/.test(s)));
 return {preferred,options};
}
for(const ch of Object.keys(py))single[ch]=entry(ch);
for(const surname of Core.COMPOUND_SURNAMES)compound[surname]=entry(surname);
writeFileSync(join(out,'surnames.json'),JSON.stringify({meta:{version:'3.0.1-rc.2',source:'Locked pinyin-pro surname mode; reference only, confirm family pronunciation',date:'2026-10-16'},single,compound}));
