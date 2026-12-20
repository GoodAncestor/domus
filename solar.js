import {esc} from './esc.js';
import {timberBay} from './racking.js';
import {roofProfile} from './section.js';

// World plan in metres, X east, Y south. Heights above the ground floor.
// Each ring starts in the NW. The four spans are N, E, S, W.
export function roofRings(model){
  const [x,y,z]=model.levels[1].origin.map(n=>n/1000);
  const p=model.basis.section;
  const {run,fall,split}=roofProfile(p);
  const height=ft=>z+ft*.3048+.04;
  const ring=(a,b,c,d,h)=>[[a+x,b+y,h],[c+x,b+y,h],[c+x,d+y,h],[a+x,d+y,h]];
  const outer=ring(1.524,0,23.622,19.812,height(p.high));
  const inner=ring(6.5532,6.9088,15.2908,12.9032,height(p.low));
  const r=run*.3048;
  return split?[outer,ring(1.524+r,r,23.622-r,19.812-r,height(p.high-fall)),inner]:[outer,inner];
}
const gap=.02, margin=.15;
export const hasPV=m=>!!m.basis?.power?.solar && !!m.components.find(c=>c.id==='L2_pv'&&!c.box);
export function solarLayout(model,extra=model.basis.power.solar.loggia.enabled){
  const spec=model.basis.power.solar;
  const {module_mm,watts,loggia}=spec;
  if(!hasPV(model)||![1,2].includes(spec.version)||!Array.isArray(module_mm)||module_mm.length!==3||
    !module_mm.every((n,i)=>Number.isFinite(n)&&n>=[800,1300,10][i]&&n<=[1600,2500,100][i])||
    !Number.isInteger(watts)||watts<100||watts>800||
    !Number.isFinite(loggia?.tilt_deg)||loggia.tilt_deg<=0||loggia.tilt_deg>40||
    ![...Object.values(spec.rows),loggia.count].every(n=>Number.isInteger(n)&&n>=1&&n<=30))
    throw Error('Review the solar layer settings.');
  const [w,l,thick]=module_mm.map(v=>v/1000);
  const rings=roofRings(model);
  const panels=[],counts={north:0,east:0,west:0,loggia:0};
  // Only use a continuous plane. Never bridge a pitch break or a diagonal seam.
  function row(side,start,end,along,inward,count){
    const a=rings[start],b=rings[end],i={north:0,east:1,west:3,loggia:2}[side];
    const A=a[i],B=a[(i+1)%4],C=b[i],D=b[(i+1)%4];
    const dot=(P,v)=>P[0]*v[0]+P[1]*v[1];
    const depth=dot(C,inward)-dot(A,inward);
    const slope=(A[2]-C[2])/depth;
    const reverse=side==='loggia';
    const tilt=reverse?loggia.tilt_deg*Math.PI/180:Math.atan(slope);
    const run=l*Math.cos(tilt),fall=l*Math.sin(tilt);
    if(depth<run+2*margin)return;
    const front=margin;
    const interp=(P,Q,d)=>dot(P,along)+(dot(Q,along)-dot(P,along))*d/depth;
    const lo=Math.max(...[front,front+run].map(d=>Math.min(interp(A,C,d),interp(B,D,d))))+margin;
    const hi=Math.min(...[front,front+run].map(d=>Math.max(interp(A,C,d),interp(B,D,d))))-margin;
    if(reverse){
      // The loggia is a 2.3368 m deep walkway bordering the open court.
      if(front+run>2.3368-margin)return;
    }
    const n=Math.min(count,Math.floor((hi-lo+gap)/(w+gap)));
    for(let j=0;j<n;j++){
      const u=(lo+hi)/2+(j-(n-1)/2)*(w+gap);
      const v=dot(A,inward)+front;
      const height=A[2]-front*slope+.115+(reverse?fall+run*(-slope):0);
      const point=(across,d)=>[0,1].map(k=>along[k]*(u+across)+inward[k]*(v+run*d)).concat(height-fall*d);
      panels.push({id:'PV_'+side+'_'+(j+1),side,watts,thick,tilt:tilt*180/Math.PI,
        facing:reverse?'south':({north:'south',east:'west',west:'east'})[side],
        corners:[point(-w/2,0),point(w/2,0),point(w/2,1),point(-w/2,1)]});
      counts[side]++;
    }
  }
  const parts=[],bounds=[];
  let clear=true;
  if(spec.version===2){
    const r=spec.rack;
    const sides=['north','east','west'];
    if(r?.type!=='ICHL-150'||!Array.isArray(r.runner_mm)||r.runner_mm.length!==3||
      !r.runner_mm.every((n,i)=>Number.isFinite(n)&&n>=[139.7,30,900][i]&&n<=[200,120,2000][i])||
      !Number.isFinite(r.gap_mm)||r.gap_mm<610||r.gap_mm>2000||
      !Number.isFinite(r.inset_mm)||!Number.isFinite(r.tilt_deg)||r.tilt_deg<2||r.tilt_deg>20||
      !sides.every(side=>Array.isArray(spec.courses?.[side])&&spec.courses[side].every(n=>Number.isInteger(n)&&n>0)&&
        spec.courses[side].reduce((a,b)=>a+b,0)===spec.rows[side]))throw Error('Review the timber rack and access spacing.');
    const aisle=r.gap_mm/1000;
    function bayRow(side,index,along,inward,course,count){
      const reverse=side==='loggia';
      const k=reverse?rings.length-1:Math.min(course,rings.length-2);
      const a=rings[k],b=rings[k+(reverse?-1:1)],j=(index+1)%4;
      const dot=(p,v)=>p[0]*v[0]+p[1]*v[1];
      const depth=dot(b[index],inward)-dot(a[index],inward);
      const pitch=Math.atan((a[index][2]-b[index][2])/depth);
      const tilt=reverse?loggia.tilt_deg*Math.PI/180:pitch+r.tilt_deg*Math.PI/180;
      const run=r.runner_mm[2]/1000*Math.cos(pitch);
      const start=(side==='north'?.08:.12)+(reverse?0:course-k)*(run+aisle+.02);
      const end=start+run;
      if(end+.08>(reverse?Math.min(depth,2.3368):depth))return;
      const edge=(i,d)=>dot(a[i],along)+(dot(b[i],along)-dot(a[i],along))*d/depth;
      const lo=Math.max(...[start,end].map(d=>Math.min(edge(index,d),edge(j,d))))+.10;
      const hi=Math.min(...[start,end].map(d=>Math.max(edge(index,d),edge(j,d))))-.10;
      const n=Math.min(count,Math.floor((hi-lo+aisle)/(l+aisle)));
      for(let m=0;m<n;m++){
        const offset=side==='west'&&course===1?Math.min(.25,(hi-lo-n*l-(n-1)*aisle)/2):0;
        const u=(lo+hi)/2+offset+(m-(n-1)/2)*(l+aisle),v=dot(a[index],inward)+start;
        const origin=[0,1].map(i=>along[i]*u+inward[i]*v).concat(a[index][2]-start*Math.tan(pitch));
        const bay=timberBay({id:'PV_'+side+'_'+(counts[side]+1),side,origin,along,inward,pitch,tilt,module_mm,watts,rack:r});
        panels.push({...bay.panel,course,plane:k,facing:({north:'south',east:'west',west:'east',loggia:'south'})[side]});
        // Measure the whole assembly including the lower face of each
        // timber. Pitch edits can bring adjacent sides together at a hip.
        const points=[bay.panel,...bay.parts].flatMap(p=>{
          const offset=p.thick*Math.sin(p.tilt*Math.PI/180);
          return p.corners.flatMap(c=>[c,[c[0]-offset*inward[0],c[1]-offset*inward[1]]]);
        });
        const box=[0,1].map(i=>{
          const values=points.map(c=>c[i]);
          return [Math.min(...values),Math.max(...values)];
        });
        if(bounds.some(other=>Math.hypot(...box.map(([low,high],i)=>
          Math.max(0,low-other[i][1],other[i][0]-high)))<aisle-1e-7))clear=false;
        bounds.push(box);
        parts.push(...bay.parts);
        counts[side]++;
      }
    }
    for(const [side,i,a,d] of [['north',0,[1,0],[0,1]],['east',1,[0,1],[-1,0]],['west',3,[0,1],[1,0]]])
      spec.courses[side].forEach((count,k)=>bayRow(side,i,a,d,k,count));
    if(extra)bayRow('loggia',2,[1,0],[0,1],0,loggia.count);
  }else{
  row('north',0,1,[1,0],[0,1],spec.rows.north);
  row('east',0,1,[0,1],[-1,0],spec.rows.east);
  row('west',0,1,[0,1],[1,0],spec.rows.west);
  if(extra)row('loggia',rings.length-1,rings.length-2,[1,0],[0,1],loggia.count);
  }
  return {rings,panels,parts,counts,watts,kWp:watts*panels.length/1000,extra,
    complete:clear&&['north','east','west'].every(k=>counts[k]===spec.rows[k])&&(!extra||counts.loggia===loggia.count)};
}
export function withLoggia(model,enabled){
  const m=structuredClone(model);
  m.basis.power.solar.loggia.enabled=enabled;
  const arr=m.components.find(c=>c.id==='L2_pv');
  arr.name=enabled?'PV array with south-facing loggia row':'20 kWp PV array';
  return m;
}
export function solarPlan(layout,t=en=>en,uncover=false){
  const {rings,panels}=layout;
  const [x,y]=rings[0][0];
  const xy=([a,b])=>[(a-x)*25+38,(b-y)*25+34];
  const poly=(points,fill,stroke)=>'<polygon points="'+points.map(p=>xy(p).join(',')).join(' ')+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="1.3"/>';
  let drawing='';
  for(let r=1;r<rings.length;r++)for(let i=0;i<4;i++){
    const a=rings[r-1],b=rings[r],j=(i+1)%4;
    drawing+=poly([a[i],a[j],b[j],b[i]],['#dbad8c','#edc6a6','#e9b694','#e3bd9e'][i],'#ad785b');
  }
  const inside=rings.at(-1),[cx,cy]=xy(inside[0]),[ex,ey]=xy(inside[2]);
  drawing+=poly(inside,'#d4e8dc','#89aa96');
  const label=(a,b,txt,size=18)=>'<text x="'+a+'" y="'+b+'" text-anchor="middle" font-size="'+size+'" fill="#19382f" font-family="Arial">'+esc(txt)+'</text>';
  for(const part of layout.parts){
    const c=part.kind==='runner'?'#8e5130':'#f4bc65';
    drawing+=poly(part.corners,c,c);
  }
  if(!uncover)for(const m of panels){
    drawing+=poly(m.corners,m.side==='loggia'?'#007964':'#173e60','#f9f6ed');
    const [p,q]=m.corners.map(xy);
    const [v,u]=m.corners.slice(2).map(xy);
    for(const f of [.25,.5,.75]){
      drawing+='<path stroke="#ffffff66" stroke-width=".6" d="M'+p.map((n,i)=>n+(u[i]-n)*f).join(' ')+'L'+q.map((n,i)=>n+(v[i]-n)*f).join(' ')+'"/>';
    }
  }
  drawing+=label((cx+ex)/2,(cy+ey)/2+6,t('Courtyard','Patio'),22);
  drawing+=label(314,24,'N ↑')+label(610,288,'E')+label(18,288,t('W','O'))+label(314,555,'S');
  if(layout.counts.loggia)drawing+=label((cx+ex)/2,ey+84,t('Facing south ↓','Hacia el sur ↓'));
  return '<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="'+esc(t('Roof solar layout','Plano fotovoltaico'))+'" viewBox="0 0 628 568" style="width:100%;display:block">'+drawing+'</svg>';
}
export function solarSummary(layout,t=en=>en){
  const {counts:c,kWp,watts,panels,complete}=layout;
  return panels.length+' × '+watts+' W · '+kWp+' kWp'+(complete?'':t(' · Check fit and access at this pitch',' · Revisar espacio y acceso con esta pendiente'))+
    '\n'+t('East','Este')+' '+c.east+'  /  '+t('West','Oeste')+' '+c.west+'  /  '+t('North','Norte')+' '+c.north+(c.loggia?'  /  '+t('Loggia','Galería')+' '+c.loggia:'')+
    (layout.parts.length?'\n'+layout.parts.filter(p=>p.kind==='runner').length+t(' runners',' largueros')+' · '+
    layout.parts.filter(p=>['front','back'].includes(p.kind)).length+t(' mounts',' soportes'):'');
}

// Place the top face exactly on the drawn panel. FreeCAD uses -plan Y as north.
export function panelBox(p){
  const [a,b,,d]=p.corners,angle=p.tilt*Math.PI/180;
  const across=Math.hypot(...b.map((n,i)=>n-a[i])),length=Math.hypot(...d.map((n,i)=>n-a[i]));
  const sideways=p.side==='west'||p.side==='east';
  const sign=p.side==='east'?-1:1;
  const q=Math.sin(angle/2)*sign;
  const corner=p.side==='west'?b:p.side==='east'?p.corners[2]:d;
  const offset=p.thick*Math.sin(angle);
  const xyz=[corner[0]-(sideways?sign*offset:0),-corner[1]+(sideways?0:offset),corner[2]-p.thick*Math.cos(angle)];
  return {id:p.id,name:p.name||p.id+' · '+p.watts+' W',origin:xyz.map(n=>n*1000),
    dimensions:(sideways?[length,across,p.thick]:[across,length,p.thick]).map(n=>n*1000),
    rotation:[sideways?0:q,sideways?q:0,0,Math.cos(angle/2)]};
}

// Orthographic side view, in the runner's local coordinates.
export function rackDetail(layout,t=en=>en){
  const panel=layout.panels[0];
  if(!panel||!layout.parts.length)return '';
  const parts=layout.parts.slice(0,4);
  const angle=parts[0].tilt*Math.PI/180;
  const [x,y,z]=parts[0].corners[0];
  const project=([a,b,h])=>{
    const s=panel.side==='north'?b-y:(panel.side==='east'?x-a:a-x);
    return [30+420*(s*Math.cos(angle)-(h-z)*Math.sin(angle)),155-420*(s*Math.sin(angle)+(h-z)*Math.cos(angle))];
  };
  const shape=(p,color)=>{
    const [a,,,b]=p.corners.map(project),d=(p.tilt-parts[0].tilt)*Math.PI/180;
    const bottom=([u,v])=>[u-p.thick*Math.sin(d)*420,v+p.thick*Math.cos(d)*420];
    return '<polygon points="'+[a,b,bottom(b),bottom(a)].map(p=>p.join(',')).join(' ')+'" fill="'+color+'"/>';
  };
  const label=(x,y,str)=>'<text x="'+x+'" y="'+y+'" fill="#19382f" font-size="18" font-family="Arial">'+esc(str)+'</text>';
  return '<svg viewBox="0 0 600 225" role="img" aria-label="'+esc(t('Section through one runner','Sección de un larguero'))+'">'+
    parts.map(p=>shape(p,p.kind==='runner'?'#956044':'#cd874c')).join('')+shape(panel,'#173e60')+
    '<path fill="none" stroke="#4b6055" d="M56 115H106 M540 148V88H492 M273 164V187"/>'+
    label(114,121,t('Rear · 2×4','Trasero · 2×4'))+label(350,81,t('Front · 2×6','Delantero · 2×6'))+
    label(180,209,t('Runner','Larguero')+' · '+Math.round(Math.max(...panelBox(parts[0]).dimensions))+' mm')+'</svg>';
}
