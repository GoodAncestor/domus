// Publish designs that staff saved from the editor (submissions/<slug>.json).
// Run by .github/workflows/publish-save.yml on a save/* branch. No network.
// A new design goes through scripts/register.mjs. A revision of a published
// design replaces its file only when the saved history extends the published one.
import {readFileSync,writeFileSync,readdirSync,rmSync,existsSync,mkdtempSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {historyOf} from '../js/variations.js';
import {validate,check} from '../js/building.js';

const root=new URL('../',import.meta.url);
const dir=new URL('submissions/',root);
if(!existsSync(dir)){console.log('No saved designs to publish.');process.exit(0);}
const names=readdirSync(dir).filter(n=>n.endsWith('.json'));
if(!names.length)throw Error('submissions/ is empty');
const published=[];
for(const name of names){
  const sub=JSON.parse(readFileSync(new URL(name,dir),'utf8'));
  const slug=name.slice(0,-5);
  if(sub.schema!=='domus.submission/1'||sub.slug!==slug)throw Error(name+': not a saved design');
  if(!/@goodancestor\.com$/i.test(sub.savedBy||'')&&sub.savedBy!=='approved editor')throw Error(name+': saved without an editor account');
  const model=validate(sub.design);
  const history=historyOf(model),last=history.at(-1);
  const target=new URL('versions/'+slug+'.json',root);
  if(existsSync(target)){
    const current=historyOf(validate(JSON.parse(readFileSync(target,'utf8'))));
    const extends_=current.length<history.length&&current.every((row,i)=>JSON.stringify(row)===JSON.stringify(history[i]));
    if(!extends_)throw Error(slug+' is already published with a different history. Save it as a new variation with another name.');
    if(check(model).length)throw Error(slug+': review overlapping geometry');
    writeFileSync(target,JSON.stringify(model,null,2)+'\n');
    published.push(slug+' (revision: '+last.title+')');
  }else{
    const tmp=join(mkdtempSync(join(tmpdir(),'domus-')),'design.json');
    writeFileSync(tmp,JSON.stringify(model));
    execFileSync(process.execPath,['scripts/register.mjs',slug,tmp],{cwd:root,stdio:'inherit'});
    published.push(slug+' (new: '+last.title+')');
  }
}
rmSync(dir,{recursive:true});
execFileSync(process.execPath,['scripts/sync_domus.mjs'],{cwd:root,stdio:'inherit'});
console.log('Published '+published.join(', '));
