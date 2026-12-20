import assert from 'node:assert/strict';
import fs from 'node:fs';
import {wallVolumes,balance,difference} from '../site-prep/earth.js';
const walls=wallVolumes(JSON.parse(fs.readFileSync(new URL('../model/domus.json',import.meta.url))));
const near=(a,b)=>assert.ok(Math.abs(a-b)<.00001,a+' != '+b);
near(walls.pair,34.62678);
near(walls.all,508.49269);
const run=(override={})=>balance({cut:70,reserve:12,usable:80,yieldRate:.72,other:0,wall:walls.pair,...override});
near(run().built,33.408);
near(run().haul,11.6);
near(run({usable:0}).built,0);
near(run({reserve:70}).haul,0);
near(run({usable:100,wall:20,other:50}).avoided,8);
near(run({usable:100,wall:20,other:58}).avoided,0);
near(run({usable:100,wall:58,yieldRate:1}).remaining,0);
near(difference(run(),{masonry:50,production:20,haulage:10,fixed:150}),1316.24);
for(const wall of Object.values(walls))for(const usable of [0,10,80,100])for(const other of [0,15,60]){
 const r=run({wall,usable,other});
 near(r.reserve+r.pressed+r.reuse+r.haul,70);
 near(r.built+r.remaining,wall);
 assert.ok(r.built<=wall&&r.haul>=0&&r.avoided>=0&&r.pressed<=r.available+.00001);
}
for(const a of [{usable:101},{reserve:71},{yieldRate:0},{wall:0},{other:-1},{cut:NaN}])assert.throws(()=>run(a));
console.log('Earth balance, model scopes and avoided costs passed.');
