import {solarLayout,panelBox,hasPV} from '../solar.js';
import {validate} from './building.js';
// IFC4 (ISO 10303-21) export of the same boxes as the FreeCAD file. IFC is right-handed with
// +Y north, so plan Y is reversed exactly as in FreeCAD: a box [x,y,z,w,d,h] has its corner at
// (x, -y-d, z) in its storey and extends +w, +d, +h. Every component is written, unplaced ones
// without placement or geometry so the file carries the whole schedule.
export const LICENSE='CC BY-SA 4.0 · © Andrew Malone and Good Ancestor Foundation';
export const LICENSE_URL='https://creativecommons.org/licenses/by-sa/4.0/';
export const classes={wall:'IFCWALL',door:'IFCDOOR',window:'IFCWINDOW',column:'IFCCOLUMN',deck:'IFCSLAB',
  panel:'IFCSOLARDEVICE',rack:'IFCMEMBER'};
const types={IFCWALL:'.NOTDEFINED.',IFCDOOR:'.DOOR.,.NOTDEFINED.,$',IFCWINDOW:'.WINDOW.,.NOTDEFINED.,$',
  IFCCOLUMN:'.COLUMN.',IFCSLAB:'.FLOOR.',IFCSOLARDEVICE:'.SOLARPANEL.',IFCMEMBER:'.MEMBER.',
  IFCBUILDINGELEMENTPROXY:'.USERDEFINED.'};

// ISO 10303-21 strings: printable ASCII stays, ' and \ double, everything else is hex-encoded
// (\X2\ for UTF-16 code units of the BMP, \X4\ for code points beyond it).
export function str(s){
  if(s===undefined||s===null)return '$';
  let out='',run='',wide='';
  const hex=(n,w)=>n.toString(16).toUpperCase().padStart(w,'0');
  const flush=()=>{if(run)out+='\\X2\\'+run+'\\X0\\';if(wide)out+='\\X4\\'+wide+'\\X0\\';run=wide='';};
  for(const ch of String(s)){
    const c=ch.codePointAt(0);
    if(c>=0x20&&c<=0x7e){flush();out+=ch==="'"?"''":ch==='\\'?'\\\\':ch;}
    else if(c>0xffff){if(run)flush();wide+=hex(c,8);}
    else if(c>=0xa0||c===0x09){if(wide)flush();run+=hex(c,4);}
    // other control characters are dropped; validate() already refuses them in names
  }
  flush();
  return "'"+out+"'";
}
const num=n=>{let s=String(+(+n).toFixed(6));if(s==='-0')s='0';if(/e/.test(s))s=(+n).toFixed(9);return s.includes('.')?s:s+'.';};

// Deterministic 128-bit GUID per key (cyrb128-style), marked as an RFC 9562 version-8 UUID,
// written in the 22-character IFC base64 alphabet.
const B64='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$';
export function guid(key){
  let h1=1779033703,h2=3144134277,h3=1013904242,h4=2773480762;
  for(let i=0;i<key.length;i++){
    const k=key.charCodeAt(i);
    h1=h2^Math.imul(h1^k,597399067);h2=h3^Math.imul(h2^k,2869860233);
    h3=h4^Math.imul(h3^k,951274213);h4=h1^Math.imul(h4^k,2716044179);
  }
  h1=Math.imul(h3^(h1>>>18),597399067);h2=Math.imul(h4^(h2>>>22),2869860233);
  h3=Math.imul(h1^(h3>>>17),951274213);h4=Math.imul(h2^(h4>>>19),2716044179);
  h1^=h2^h3^h4;h2^=h1;h3^=h1;h4^=h1;
  h2=(h2&0xffff0fff|0x8000)>>>0;h3=(h3&0x3fffffff|0x80000000)>>>0;
  let n=[h1,h2,h3,h4].reduce((a,h)=>a<<32n|BigInt(h>>>0),0n),out='';
  for(let i=21;i>=0;i--)out+=B64[Number(n>>BigInt(6*i)&63n)];
  return out;
}

const rotate=([x,y,z,w],[vx,vy,vz])=>{
  const tx=2*(y*vz-z*vy),ty=2*(z*vx-x*vz),tz=2*(x*vy-y*vx);
  return [vx+w*tx+y*tz-z*ty,vy+w*ty+z*tx-x*tz,vz+w*tz+x*ty-y*tx];
};

export async function ifc(m,includeSolar=false){
  validate(m);
  const extra=[];
  if(includeSolar&&hasPV(m)){
    const layout=solarLayout(m);
    if(!layout.complete)throw Error('Adjust the roof before exporting the solar layout.');
    extra.push(...layout.panels.map(p=>({...panelBox(p),kind:'panel'})),
      ...layout.parts.map(p=>({...panelBox(p),kind:p.kind})));
    const ids=new Set(m.components.map(c=>c.id));
    for(const p of extra){if(ids.has(p.id))throw Error('Duplicate solar component ID');ids.add(p.id);}
  }
  const lines=[],memo=new Map();
  const add=(type,args)=>{lines.push('#'+(lines.length+1)+'='+type+'('+args+');');return '#'+lines.length;};
  const once=(type,args)=>{const k=type+args;if(!memo.has(k))memo.set(k,add(type,args));return memo.get(k);};
  const point=v=>once('IFCCARTESIANPOINT','('+v.map(num).join(',')+')');
  const dir=v=>once('IFCDIRECTION','('+v.map(num).join(',')+')');
  const axes=(at,q)=>q?add('IFCAXIS2PLACEMENT3D',point(at)+','+dir(rotate(q,[0,0,1]))+','+dir(rotate(q,[1,0,0]))):
    once('IFCAXIS2PLACEMENT3D',point(at)+',$,$');
  const place=(rel,at,q)=>add('IFCLOCALPLACEMENT',(rel||'$')+','+axes(at,q));
  const list=a=>'('+a.join(',')+')';

  const origin=axes([0,0,0]);
  const ctx=add('IFCGEOMETRICREPRESENTATIONCONTEXT',"$,'Model',3,1.E-05,"+origin+',$');
  const body=add('IFCGEOMETRICREPRESENTATIONSUBCONTEXT',"'Body','Model',*,*,*,*,"+ctx+',$,.MODEL_VIEW.,$');
  const units=[['LENGTHUNIT','.MILLI.','METRE'],['AREAUNIT','$','SQUARE_METRE'],['VOLUMEUNIT','$','CUBIC_METRE'],
    ['PLANEANGLEUNIT','$','RADIAN']].map(([u,p,n])=>add('IFCSIUNIT','*,.'+u+'.,'+p+',.'+n+'.'));
  const project=add('IFCPROJECT',str(guid('project'))+',$,'+str(m.title)+','+str('Conceptual volumes · revision '+m.revision)+
    ',$,$,$,('+ctx+'),'+add('IFCUNITASSIGNMENT',list(units)));
  const licence=add('IFCDOCUMENTINFORMATION',str('CC-BY-SA-4.0')+','+str(LICENSE)+','+
    str('Licence of the Domus design and model data')+','+str(LICENSE_URL)+",'Licence',$,$,$,$,$,$,$,$,$,$,.PUBLIC.,$");
  add('IFCRELASSOCIATESDOCUMENT',str(guid('rel:licence'))+",$,'Licence',$,("+project+'),'+licence);
  const sitePlace=place(null,[0,0,0]),buildingPlace=place(sitePlace,[0,0,0]);
  const site=add('IFCSITE',str(guid('site'))+",$,'Site',$,$,"+sitePlace+',$,$,.ELEMENT.,$,$,$,$,$');
  const building=add('IFCBUILDING',str(guid('building'))+',$,'+str(m.title)+',$,$,'+buildingPlace+',$,$,.ELEMENT.,$,$,$');
  add('IFCRELAGGREGATES',str(guid('rel:project'))+',$,$,$,'+project+',('+site+')');
  add('IFCRELAGGREGATES',str(guid('rel:site'))+',$,$,$,'+site+',('+building+')');
  const storeys={};
  for(const l of m.levels){
    const [x,y,z]=l.origin;
    storeys[l.id]={origin:[x,-y,z],placement:place(buildingPlace,[x,-y,z]),items:[]};
    storeys[l.id].ref=add('IFCBUILDINGSTOREY',str(guid('storey:'+l.id))+',$,'+str(l.id)+',$,$,'+
      storeys[l.id].placement+',$,$,.ELEMENT.,'+num(z));
  }
  add('IFCRELAGGREGATES',str(guid('rel:building'))+',$,$,$,'+building+','+list(m.levels.map(l=>storeys[l.id].ref)));

  const psets=new Map();
  const value=(name,v)=>once('IFCPROPERTYSINGLEVALUE',str(name)+',$,'+
    (typeof v==='boolean'?'IFCBOOLEAN('+(v?'.T.':'.F.')+')':'IFCLABEL('+str(v)+')')+',$');
  const element=(e,storey)=>{
    const cls=classes[e.family]||'IFCBUILDINGELEMENTPROXY';
    let at,q,dims=e.dimensions;
    if(e.box){const [x,y,z,w,d,h]=e.box;at=[x,-y-d,z];dims=[w,d,h];}
    else if(e.origin){at=e.origin.map((v,i)=>v-storey.origin[i]);q=e.rotation;}
    let placement='$',shape='$';
    if(dims){
      const [w,d,h]=dims;
      const profile=add('IFCRECTANGLEPROFILEDEF','.AREA.,$,'+add('IFCAXIS2PLACEMENT2D',point([w/2,d/2])+',$')+','+num(w)+','+num(d));
      const solid=add('IFCEXTRUDEDAREASOLID',profile+','+origin+','+dir([0,0,1])+','+num(h));
      shape=add('IFCPRODUCTDEFINITIONSHAPE','$,$,('+add('IFCSHAPEREPRESENTATION',body+",'Body','SweptSolid',("+solid+')')+')');
      placement=place(storey.placement,at,q);
    }
    const ref=add(cls,str(guid('element:'+e.id))+',$,'+str([...e.name].slice(0,255).join(''))+','+str(e.note)+','+
      (cls==='IFCBUILDINGELEMENTPROXY'||cls==='IFCMEMBER'?str(e.kind||e.family):'$')+','+placement+','+shape+','+str(e.id)+','+
      (cls==='IFCDOOR'||cls==='IFCWINDOW'?(dims?num(dims[2])+','+num(dims[0]):'$,$')+',':'')+types[cls]);
    storey.items.push(ref);
    const props=[['Family',e.family],['Source',e.source],['Review',e.review],['Placed',!!dims]];
    const key=JSON.stringify(props);
    if(!psets.has(key))psets.set(key,{props,items:[]});
    psets.get(key).items.push(ref);
  };
  for(const c of m.components)element({...c,source:m.sources[c.source],review:c.review||(c.box?'concept':'unplaced')},storeys[c.level]);
  const roof=storeys[m.levels.at(-1).id];
  for(const p of extra)element({id:p.id,name:p.name,kind:p.kind==='panel'?undefined:p.kind,family:p.kind==='panel'?'panel':'rack',origin:p.origin,
    dimensions:p.dimensions,rotation:p.rotation,source:'solar layer · '+(p.kind==='panel'?'PV module':'ICHL-150 '+p.kind),
    review:'concept'},roof);
  for(const l of m.levels)add('IFCRELCONTAINEDINSPATIALSTRUCTURE',str(guid('rel:contains:'+l.id))+',$,$,$,'+
    list(storeys[l.id].items)+','+storeys[l.id].ref);
  for(const [key,{props,items}] of psets){
    const set=add('IFCPROPERTYSET',str(guid('pset:'+key))+",$,'Domus_Component',$,"+list(props.map(([k,v])=>value(k,v))));
    add('IFCRELDEFINESBYPROPERTIES',str(guid('rel:pset:'+key))+',$,$,$,'+list(items)+','+set);
  }
  const stamp=/^\d{4}-\d{2}-\d{2}/.test(m.revision)?m.revision.slice(0,10)+'T00:00:00':'1970-01-01T00:00:00';
  return ['ISO-10303-21;','HEADER;',
    "FILE_DESCRIPTION(('ViewDefinition [ReferenceView_V1.2]'),'2;1');",
    'FILE_NAME('+str((m.title||'Domus')+'.ifc')+','+str(stamp)+",('Andrew Malone','Cameron Colby Thomson'),"+
      "('Good Ancestor Foundation'),'GoodAncestor/domus js/ifc.js','Iconic CAD v2',"+str(LICENSE+' · '+LICENSE_URL)+');',
    "FILE_SCHEMA(('IFC4'));",'ENDSEC;','DATA;',...lines,'ENDSEC;','END-ISO-10303-21;',''].join('\n');
}
