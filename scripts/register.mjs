// Register a separate design in the current working tree. No network or Git operations.
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {base} from '../brief.js';
import {historyOf} from '../js/variations.js';
import {validate,check} from '../js/building.js';
import {catalog} from '../versions/catalog.js';

const [slug,input]=process.argv.slice(2);
if(!input||!/^([a-z0-9]+-)*[a-z0-9]+$/.test(slug)||slug.length>64)
  throw Error('Usage: node scripts/register.mjs lowercase-slug path-to-saved-design');
const file=name=>new URL('../versions/'+name+'.json',import.meta.url);
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const write=(path,data,flag='w')=>writeFileSync(path,JSON.stringify(data,null,2)+'\n',{flag});
if(existsSync(file(slug))||['primary','proposal','lang','primary-log','proposal-log'].includes(slug))throw Error('Reserved or existing design name');
const entries=read(file('catalog'));
if(JSON.stringify(entries)!==JSON.stringify(catalog))throw Error('Run node scripts/sync_domus.mjs first');
const data=read(input);
if(data.destination && data.destination!=='variant')throw Error('Only new variants can be registered here');
if(data.publishedBase && data.publishedBase.blob!==base.blob)throw Error('Review changes to the reference design before submitting');
const model=validate(data.model??data);
const history=historyOf(model),last=history.at(-1);
if(!last||!history.some(row=>row.kind==='branch'))throw Error('Save a named variation first');
if(model.lineage.root!==base.commit && !(model.modules && model.lineage.root==='Independent assembly · Domus kit'))throw Error('Unknown starting point');
if(check(model).length)throw Error('Review overlapping geometry');
const existing=new Map();
for(const item of entries){
  for(const row of historyOf(read(file(item.slug))))existing.set(row.id,row);
}
const branch=history.findLast(row=>row.kind==='branch');
if(existing.has(branch.id))throw Error('This variation already exists. Preserve its file path for revisions.');
for(const row of history){
  if(existing.has(row.id)&&JSON.stringify(existing.get(row.id))!==JSON.stringify(row))throw Error('Parent record differs from the published history');
}
entries.push({slug,name:[last.title,last.title],author:last.author,caption:[last.note,last.note]});
write(file(slug),model,'wx');
write(file('catalog'),entries);
await import('./sync_domus.mjs');
console.log('Added '+slug+'. Review public credits and translate the second title and caption in versions/catalog.json. Run node scripts/sync_domus.mjs and npm test.');
