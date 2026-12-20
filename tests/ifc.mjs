import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {ifc,classes,str,guid} from '../js/ifc.js';
import {solarLayout} from '../solar.js';
const model=JSON.parse(readFileSync('model/domus.json','utf8'));
const text=await ifc(model);
// ISO 10303-21 framing
const lines=text.trimEnd().split('\n');
assert.equal(lines[0],'ISO-10303-21;');
assert.equal(lines.at(-1),'END-ISO-10303-21;');
assert.match(text,/\nHEADER;\nFILE_DESCRIPTION\(.*\);\nFILE_NAME\(.*\);\nFILE_SCHEMA\(\('IFC4'\)\);\nENDSEC;\nDATA;\n/);
assert.ok(text.includes('CC BY-SA 4.0')&&text.includes('https://creativecommons.org/licenses/by-sa/4.0/'));
assert.ok(/^[\x0a\x20-\x7e]*$/.test(text),'pure 7-bit ASCII');
const parse=t=>{
  const data=t.slice(t.indexOf('DATA;\n')+6,t.lastIndexOf('ENDSEC;')).trimEnd().split('\n');
  const ents=new Map();
  for(const l of data){
    const m=/^#(\d+)=([A-Z0-9]+)\((.*)\);$/.exec(l);
    assert.ok(m,'entity line '+l);
    assert.ok(!ents.has(m[1]),'duplicate #'+m[1]);
    ents.set(m[1],{type:m[2],args:m[3]});
  }
  return ents;
};
const ents=parse(text);
const of=type=>[...ents.values()].filter(e=>e.type===type);
// every #ref resolves (strings stripped first so text cannot fake a reference)
for(const [id,e] of ents)for(const [,r] of e.args.replace(/'(?:[^']|'')*'/g,"''").matchAll(/#(\d+)/g))
  assert.ok(ents.has(r),'#'+id+' refers to undefined #'+r);
// spatial structure
assert.equal(of('IFCPROJECT').length,1);
assert.equal(of('IFCSITE').length,1);
assert.equal(of('IFCBUILDING').length,1);
assert.equal(of('IFCBUILDINGSTOREY').length,2);
assert.equal(of('IFCRELCONTAINEDINSPATIALSTRUCTURE').length,2);
assert.equal(of('IFCRELAGGREGATES').length,3);
// one element per component, class by family, Tag = id
const counts={};
for(const c of model.components){const k=classes[c.family]||'IFCBUILDINGELEMENTPROXY';counts[k]=(counts[k]||0)+1;}
for(const [k,n] of Object.entries(counts))assert.equal(of(k).length,n,k);
assert.equal(of('IFCWALL').length,191);
assert.equal(of('IFCSOLARDEVICE').length,0);
const split=a=>{const out=[];let cur='',q=false,d=0;
  for(const ch of a){if(ch==="'")q=!q;else if(!q&&ch==='(')d++;else if(!q&&ch===')')d--;
    if(!q&&!d&&ch===','){out.push(cur);cur='';}else cur+=ch;}
  return [...out,cur];};
const tags=Object.keys(counts).flatMap(k=>of(k).map(e=>split(e.args)[7].slice(1,-1)));
assert.deepEqual(new Set(tags),new Set(model.components.map(c=>c.id)));
const proxies=new Set(of('IFCBUILDINGELEMENTPROXY').map(e=>split(e.args)[4]));
assert.deepEqual(proxies,new Set(['garage','hatch','water','electrical','thermal','hvac'].map(f=>"'"+f+"'")));
assert.equal(of('IFCEXTRUDEDAREASOLID').length,model.components.filter(c=>c.box).length);
// stable, unique GlobalIds
const ids=t=>[...t.matchAll(/=IFC[A-Z0-9]+\('([0-9A-Za-z_$]{22})'/g)].map(m=>m[1]);
const all=ids(text);
assert.ok(all.length>model.components.length+10);
assert.equal(new Set(all).size,all.length,'GlobalIds unique');
assert.ok(all.every(g=>/^[0-3][0-9A-Za-z_$]{21}$/.test(g)));
assert.equal(await ifc(model),text,'re-export is byte-identical');
assert.equal(guid('element:L1_north_0'),guid('element:L1_north_0'));
assert.notEqual(guid('element:L1_north_0'),guid('element:L1_north_1'));
// ISO 10303-21 string escaping
assert.equal(str("plain"),"'plain'");
assert.equal(str("O'Brien \\ x"),"'O''Brien \\\\ x'");
assert.equal(str('Baño · 中文'),"'Ba\\X2\\00F1\\X0\\o \\X2\\00B7\\X0\\ \\X2\\4E2D6587\\X0\\'");
assert.equal(str('a😀b'),"'a\\X4\\0001F600\\X0\\b'");
assert.equal(str(undefined),'$');
const hostile=structuredClone(model);
hostile.components[0].name="');#1=IFCWALL($);/* O'Brien \\ ñ 😀";
const h=await ifc(hostile);
parse(h);
assert.ok(h.includes(",''');#1=IFCWALL($);/* O''Brien \\\\ \\X2\\00F1\\X0\\ \\X4\\0001F600\\X0\\'"),'hostile name escaped');
assert.equal(ids(h).join(),all.join(),'names do not move GlobalIds');
// solar layer: panels and racking
const solar=await ifc(model,true),layout=solarLayout(model);
const se=parse(solar),sof=type=>[...se.values()].filter(e=>e.type===type).length;
assert.equal(sof('IFCSOLARDEVICE'),layout.panels.length);
assert.equal(sof('IFCMEMBER'),layout.parts.length);
assert.equal(new Set(ids(solar)).size,ids(solar).length);
assert.equal(readFileSync('Domus.ifc','utf8'),text,'Domus.ifc is stale: run node scripts/export_ifc.mjs');
console.log('PASS ifc: '+ents.size+' entities, '+model.components.length+' components, '+
  layout.panels.length+' panels + '+layout.parts.length+' rack parts with solar');
