import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {esc} from '../esc.js';
import {base} from '../brief.js';
import {sheet} from '../redline.js';
import {defaults} from '../openings.js';
import {elevation,initialSection} from '../section.js';
import {solarLayout,solarPlan,rackDetail} from '../solar.js';
const model=JSON.parse(readFileSync(base.file,'utf8'));
// esc: identity except & < > " '
assert.equal(esc('Cocina · Baño ñ áé 2×4 ′ ↑'),'Cocina · Baño ñ áé 2×4 ′ ↑');
assert.equal(esc(`&<>"'`),'&amp;&lt;&gt;&quot;&#39;');
assert.equal(esc(12.5),'12.5');
assert.equal(esc('&lt;'),'&amp;lt;');
const bad='<script>alert(1)</script><img src=x onerror=alert(1)>"\'';
const hostile=(en)=>bad+en;
const clean=(name,svg)=>{
  assert.ok(svg.length>200,name+' rendered');
  assert.doesNotMatch(svg,/<script|<img/i,name);
  assert.match(svg,/&lt;script&gt;/,name+' escaped text present');
};
for(const state of ['mark','before','after'])clean('sheet '+state,sheet(model,state,defaults(),hostile));
clean('elevation',elevation(initialSection,hostile));
const layout=solarLayout(model);
clean('solarPlan',solarPlan(layout,hostile));
clean('rackDetail',rackDetail(layout,hostile));
// aperture: aria-label comes from t()
const {openingDemo}=await import('../aperture.js');
const els={};
globalThis.document={getElementById:id=>els[id]??={setAttribute(){}}};
openingDemo(model,(en,es)=>/^[a-z]{2}-[A-Z]{2}$/.test(en)?en:hostile(en))();
clean('aperture',els['opening-drawing'].innerHTML);
// normal output unchanged for plain text
assert.match(sheet(model,'after',defaults(),(en)=>en),/>Kitchen<\/text>/);
console.log('PASS esc unit cases, hostile strings neutralised in redline sheet, section elevation, solar plan, rack detail and aperture drawing');
