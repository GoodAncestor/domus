import assert from 'node:assert/strict';
import {readFileSync,existsSync,readdirSync,statSync} from 'node:fs';
import {resolve,dirname} from 'node:path';
import {base,project,handoff} from '../brief.js';
import {catalog} from '../versions/catalog.js';
import {record} from '../js/variations.js';
const read=p=>readFileSync(p,'utf8');
const model=JSON.parse(read(base.file));
assert.equal(project,'GoodAncestor/domus');
assert.deepEqual(catalog,JSON.parse(read('versions/catalog.json')));
const saved=record(model,{title:'Domus',author:'Visitor',note:'Plan for review'},base.commit);
for(const destination of ['primary','parent','variant']){
  const proposal=handoff(saved,destination);
  assert.equal(proposal.repository,'https://github.com/GoodAncestor/domus');
  assert.equal(proposal.summary.version,saved.lineage.entries[0].id);
  assert.equal(proposal.destination,destination);
}
const clean=path=>path.split(/[?#]/)[0];
const pages=readdirSync('.',{recursive:true}).filter(f=>f.endsWith('.html')&&!/^(dist|node_modules|\.git)\//.test(f));
for(const f of pages){
  const text=read(f);
  const ids=[...text.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(ids.length,new Set(ids).size,'Duplicate IDs in '+f);
  assert.doesNotMatch(text,/\bgrok\b|paste it into|copy your note|pull request|how to fork|see it in the house/i);
  for(const [,href] of text.matchAll(/\s(?:href|src)="([^"]+)"/g)){
    if(/^(?:https?:|data:|mailto:)/.test(href))continue;
    let target=clean(href)?resolve(dirname(f),clean(href)):f;
    assert.ok(existsSync(target),f+' → '+href);
    if(statSync(target).isDirectory())target+='/index.html';
    assert.ok(existsSync(target),f+' → '+href);
    const fragment=href.split('#')[1];
    if(fragment)assert.ok(read(target).includes('id="'+fragment+'"'),f+' → '+href);
  }
  const embedded=text.match(/<script id="domus-data" type="application\/json">(.*?)<\/script>/s);
  if(embedded)assert.deepEqual(JSON.parse(embedded[1]),model);
}
for(const f of readdirSync('.',{recursive:true}).filter(f=>f.endsWith('.js')&&!/^(dist|node_modules|\.git)\//.test(f))){
  for(const [,path] of read(f).matchAll(/(?:from\s*|import\()['"](\.[^'"]+)/g))
    assert.ok(existsSync(resolve(dirname(f),clean(path))),f+' → '+path);
}
assert.match(read('team/index.html'),/embedded=true/);
assert.match(read('team/index.html'),/built Iconic CAD v2 and created the digital models/);
console.log('PASS '+pages.length+' pages, local links and modules, contact, credits and contribution destinations');
const {openingDemo}=await import('../aperture.js');
const elements={};
globalThis.document={getElementById:id=>elements[id]??={setAttribute(){}}};
const render=openingDemo(model,(en,es)=>en);
render();
assert.equal(new URL(elements['adapt-link'].href).searchParams.get('portal'),'3400');
elements.narrow.onclick();
assert.equal(new URL(elements['adapt-link'].href).searchParams.get('portal'),'3000');
assert.match(elements['opening-drawing'].innerHTML,/1.777 m/);
elements.wide.onclick();
assert.match(elements['opening-drawing'].innerHTML,/1.577 m/);
for(const file of pages.filter(f=>f!=='building.html')){
 const header=read(file).match(/<nav [^>]*class="project-nav[^>]*>(.*?)<\/nav>/s)?.[1]||'';
 for(const url of ['team/','design/','history/','versions/'])assert.ok(header.includes(url),file+' navigation '+url);
 assert.doesNotMatch(header,/before &amp; after|#revision|#parts|#cost/i);
}
console.log('PASS navigation and kitchen illustration linked to the model');
