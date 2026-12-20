import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {solarLayout,solarPlan,panelBox,withLoggia} from '../solar.js';
import {validate,fcstd,schedule,solarBayFile} from '../js/building.js';
import {sectionModel} from '../section.js';
import {takeoff} from '../estimate.js';
import Zip from '../vendor/jszip.min.mjs';
import * as T from '../three.module.min.js';
import {pvMeshes} from '../pv-mesh.js';
const model=JSON.parse(readFileSync('model/domus.json','utf8'));
const alt=withLoggia(model,true);
const base=solarLayout(model),extra=solarLayout(alt);
assert.deepEqual(base.counts,{east:15,west:9,north:16,loggia:0});
assert.equal(base.kWp,20);
assert.equal(extra.kWp,21.5);
assert.equal(extra.counts.loggia,3);
assert.ok(extra.complete);
assert.deepEqual(extra.panels.slice(0,40),base.panels);
assert.deepEqual(new Set(extra.panels.map(x=>x.side)),new Set(['west','east','north','loggia']));
const [outer,bend,inner]=extra.rings;
const approx=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b);
const all=[...extra.panels,...extra.parts];
const ids=new Set(all.map(p=>p.id));
assert.equal(ids.size,43*9);
const groups=new Map(extra.panels.map(p=>[p.id,[]]));
for(const panel of all){
 const box=panelBox(panel);
 const rot=new T.Quaternion(...box.rotation);
 const [w,d,h]=box.dimensions;
 const vertices=[0,h].flatMap(z=>[[0,0,z],[w,0,z],[w,d,z],[0,d,z]].map(a=>new T.Vector3(...a).applyQuaternion(rot).add(new T.Vector3(...box.origin))));
 for(const [x,y,z] of panel.corners){
   const expected=new T.Vector3(x*1000,-y*1000,z*1000);
   assert.ok(vertices.slice(4).some(c=>c.distanceTo(expected)<.001),'FreeCAD placement '+panel.id);
 }
 const parent=panel.id.split('_').slice(0,3).join('_');
 const face=extra.panels.find(p=>p.id===parent);
 const i={north:0,east:1,west:3,loggia:2}[panel.side],j=(i+1)%4;
 const a=extra.rings[face.plane],b=extra.rings[face.plane+(i===2?-1:1)];
 for(const [k,v] of vertices.entries()){
   const [x,y,z]=[v.x/1000,-v.y/1000,v.z/1000];
   groups.get(parent).push([x,y]);
   const axis=i%2,other=1-axis;
   const f=([x,y][other]-a[i][other])/(b[i][other]-a[i][other]);
   const edge=n=>a[n][axis]*(1-f)+b[n][axis]*f;
   const u=[x,y][axis];
   assert.ok(f>0&&f<1&&u>Math.min(edge(i),edge(j))&&u<Math.max(edge(i),edge(j)),panel.id+' seam');
   const roof=a[i][2]*(1-f)+b[i][2]*f;
   if(panel.kind==='runner'&&k<4)approx(z,roof);
   else assert.ok(z>roof,panel.id);
   if(i===2)assert.ok(y<15.24&&x>20.955&&x<29.6926);
 }
}
const bounds=[...groups.values()].map(points=>[0,1].map(i=>{
 const coords=points.map(p=>p[i]);return [Math.min(...coords),Math.max(...coords)];
}));
for(const [i,p] of bounds.entries())for(const q of bounds.slice(i+1)){
 const gap=Math.hypot(...p.map(([lo,hi],k)=>Math.max(0,lo-q[k][1],q[k][0]-hi)));
 assert.ok(gap>=.61-1e-7,'Access gap '+gap);
}
for(const p of extra.panels){
 const parts=extra.parts.filter(x=>x.id.startsWith(p.id+'_'));
 for(const k of ['runner','back','front','lip'])assert.equal(parts.filter(x=>x.kind===k).length,2);
 if(p.side==='loggia'){assert.equal(p.facing,'south');approx(p.tilt,15);}
 else approx(p.tilt-parts[0].tilt,10);
}
for(const k of ['runner','back','front']){
 const totals=m=>takeoff(m).filter(x=>x.key.startsWith('roof_PV_'+k)).reduce((a,b)=>a+b.qty,0);
 assert.equal(totals(model),80);assert.equal(totals(alt),86);
}
assert.ok(!takeoff(alt).some(x=>x.key.includes('lip')));
assert.ok(!solarPlan(base,undefined,true).includes('#173e60'));
const old=structuredClone(model);
Object.assign(old.basis.power.solar,{version:1,rows:{north:14,east:13,west:13}});
old.basis.power.solar.loggia.count=6;
assert.equal(solarLayout(old,true).kWp,23);
assert.equal(solarLayout(old,true).parts.length,0);
assert.ok(!solarPlan(base).includes('Facing south'));
assert.ok(solarPlan(extra).includes('Facing south'));
assert.equal(takeoff(alt).find(c=>c.key==='roof_PV_500').qty,43);
assert.equal(takeoff(model).find(c=>c.key==='roof_PV_500').qty,40);
assert.ok(!takeoff(alt,'L1').some(c=>c.key.includes('PV')));
assert.match(schedule(alt),/solar layer/);
const kit=await Zip.loadAsync(await solarBayFile(model.basis.power.solar));
assert.equal((await kit.file('Document.xml').async('string')).match(/Part::Box/g).length,9);
const xml=async m=>(await Zip.loadAsync(await fcstd(m,true))).file('Document.xml').async('string');
assert.equal(((await xml(model)).match(/Part::Box/g)||[]).length,280+40*9);
assert.equal(((await xml(alt)).match(/Part::Box/g)||[]).length,280+43*9);
const raised=sectionModel(model,{...model.basis.section,rise:17});
approx(solarLayout(raised).panels[0].corners[0][2]-base.panels[0].corners[0][2],.3048);
const flat=sectionModel(model,{...model.basis.section,high:12.5});
assert.equal(solarLayout(flat).complete,false);
await assert.rejects(fcstd(flat,true),/roof/);
const invalid=structuredClone(alt);
invalid.basis.power.solar.loggia.tilt_deg=-15;
assert.throws(()=>validate(invalid));
globalThis.document={createElement:()=>({getContext:()=>({fillRect(){}})})};
const pv=pvMeshes(model,new T.Plane());
assert.equal(pv.meshes.length,43);
for(const mesh of pv.meshes){
 const face=mesh.userData.panel;
 const normal=new T.Vector3(0,1,0).applyQuaternion(mesh.quaternion);
 assert.ok(normal.y>0);
 if(face.side==='loggia')assert.ok(normal.z>0);
 const center=mesh.position.clone().addScaledVector(normal,.02);
 const [a,,c]=face.corners;
 approx(center.x,(a[0]+c[0])/2);approx(center.z,(a[1]+c[1])/2);approx(center.y,(a[2]+c[2])/2);
}
pv.dispose();
console.log('PASS PV roof faces, south-facing loggia, 3D geometry, pricing and rotated FreeCAD solids');

// The default Walk in 3D pose used to uncheck the roof while showing
// the main array as selected. Exercise the actual viewer controls.
const {viewer}=await import('../tour.js');
const buttons=['orbit','solar'].map(pose=>({dataset:{pose},setAttribute(){}}));
const controls={cover:{checked:false},immersive:{querySelectorAll:q=>q==='[data-pose]'?buttons:[]}};
globalThis.document.getElementById=id=>controls[id]??={setAttribute(){}};
globalThis.cancelAnimationFrame=()=>{};
viewer(model,en=>en);
controls['solar-mode'].value='main';
controls.cover.checked=false;
buttons[0].onclick();
assert.equal(controls.cover.checked,true);
assert.equal(controls.storey.value,'all');
assert.equal(controls.layer.value,'all');
assert.equal(controls['solar-mode'].value,'main');
controls.cover.checked=false;
controls['solar-mode'].value='off';
buttons[1].onclick();
assert.equal(controls.cover.checked,true);
assert.equal(controls['solar-mode'].value,'main');
const {roofView}=await import('../roof-view.js');
for(const [m,layout] of [[model,base],[alt,extra]]){
 const faces=roofView(m,p=>p,16000).filter(p=>p.id);
 assert.deepEqual(faces.map(f=>f.id),layout.panels.map(p=>p.id));
 for(const [i,f] of faces.entries())assert.deepEqual(f.points,
   layout.panels[i].corners.map(([x,y,z])=>[x*1000,y*1000,z*1000+16000]));
}
console.log('PASS Orbit and Solar visibility, lightweight and exploded roof placement');
