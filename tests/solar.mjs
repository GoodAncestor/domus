import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {solarLayout,solarPlan,panelBox,withLoggia} from '../solar.js';
import {validate,fcstd,schedule} from '../js/building.js';
import {sectionModel} from '../section.js';
import {takeoff} from '../estimate.js';
import Zip from '../vendor/jszip.min.mjs';
import * as T from '../three.module.js';
import {pvMeshes} from '../pv-mesh.js';
const model=JSON.parse(readFileSync('model/domus.json','utf8'));
const alt=withLoggia(model,true);
const base=solarLayout(model),extra=solarLayout(alt);
assert.deepEqual(base.counts,{east:13,west:13,north:14,loggia:0});
assert.equal(base.kWp,20);
assert.equal(extra.kWp,23);
assert.equal(extra.counts.loggia,6);
assert.ok(extra.complete);
assert.deepEqual(extra.panels.slice(0,40),base.panels);
assert.deepEqual(new Set(extra.panels.map(x=>x.side)),new Set(['west','east','north','loggia']));
const [outer,bend,inner]=extra.rings;
const approx=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b);
for(const panel of extra.panels){
 const box=panelBox(panel);
 const rot=new T.Quaternion(...box.rotation);
 const [w,d,h]=box.dimensions;
 const cad=[[0,0,h],[w,0,h],[w,d,h],[0,d,h]].map(a=>new T.Vector3(...a).applyQuaternion(rot).add(new T.Vector3(...box.origin)));
 for(const [x,y,z] of panel.corners){
   const expected=new T.Vector3(x*1000,-y*1000,z*1000);
   assert.ok(cad.some(c=>c.distanceTo(expected)<.001),'FreeCAD placement '+panel.id);
   if(panel.side==='loggia'){
     assert.equal(panel.facing,'south');
     assert.ok(panel.corners[0][2]>panel.corners[3][2]);
     assert.ok(y>12.9032&&y<15.24&&x>20.955&&x<29.6926);
     const roof=inner[2][2]+(bend[2][2]-inner[2][2])*(y-inner[2][1])/(bend[2][1]-inner[2][1]);
     assert.ok(z>roof+.1);
   }else{
     const edges=[y,outer[1][0]-x,outer[2][1]-y,x-outer[0][0]];
     const depth=Math.min(...edges);
     assert.equal(['north','east','south','west'][edges.indexOf(depth)],panel.side);
     assert.ok(depth>0&&depth<bend[0][1]);
     approx(z,outer[0][2]-depth/3+.115);
   }
 }
}
assert.ok(!solarPlan(base).includes('Facing south'));
assert.ok(solarPlan(extra).includes('Facing south'));
assert.equal(takeoff(alt).find(c=>c.key==='roof_PV_500').qty,46);
assert.equal(takeoff(model).find(c=>c.key==='roof_PV_500').qty,40);
assert.ok(!takeoff(alt,'L1').some(c=>c.key.includes('PV')));
assert.match(schedule(alt),/solar layer/);
const xml=async m=>(await Zip.loadAsync(await fcstd(m,true))).file('Document.xml').async('string');
assert.equal(((await xml(model)).match(/Part::Box/g)||[]).length,320);
assert.equal(((await xml(alt)).match(/Part::Box/g)||[]).length,326);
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
assert.equal(pv.meshes.length,46);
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
