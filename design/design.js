import {mountAssembly} from '../assembly.js';
import {base,editor,previewLink,complete,prompt,handoff} from '../brief.js';
import {setup,$,t,es,copy,download} from '../studio.js';
import {sheet} from '../redline.js?v=13';
import {defaults,brief,revise,fromLink,fields} from '../openings.js?v=13';
import {viewer} from '../tour.js?v=15';
import {openCosts} from '../costs.js?v=15';
import {record,describeChanges} from '../js/variations.js?v=15';

setup();
const model=JSON.parse($('domus-data').textContent);
const reference=defaults(),proposed=revise(model,reference).next;
const walk=viewer(model,t);
const format=n=>n.toLocaleString(es?'es-DO':'en-US',{maximumFractionDigits:3});
const width=n=>n?format(n)+' mm':t('unchanged','sin cambio');
const example=()=>({...defaults(),portal:3000});
const query=new URLSearchParams(location.search);
let mine=example(),selected,working,initial=reference,invalid=false;
if(fields.some(([key])=>query.has(key))){
  try{
    mine=fromLink(query);
    initial=mine;
    $('request').value=t('Show me how this version differs from Andrew’s proposal.','Muéstrame las diferencias entre esta versión y la propuesta de Andrew.');
  }catch{
    invalid=true;
    $('warning').textContent=t('This link has invalid dimensions. Showing Andrew’s proposal. Choose My version to try the 3 m example.','El enlace contiene medidas no válidas. Se muestra la propuesta de Andrew. Elige Mi versión para probar el ejemplo de 3 m.');
  }
}
function updateBrief(){
  $('prompt').value=prompt(brief(initial),es,$('request').value);
  $('feedback').textContent='';
}
updateBrief();
$('request').oninput=updateBrief;
$('copy').onclick=async()=>{
  await copy($('prompt'),$('feedback'));
  if($('feedback').textContent!==t('Copied.','Copiado.')){
    $('text').open=true;
    $('prompt').focus();$('prompt').select();
  }
};
function render(p){
  selected=p;
  const original=p===reference;
  working=original?proposed:revise(model,p).next;
  $('reference').setAttribute('aria-pressed',original);
  $('mine').setAttribute('aria-pressed',!original);
  $('plan').innerHTML=sheet(working,'after',p,t);
  $('width').textContent=(original?t('Andrew’s proposal','Propuesta de Andrew'):t('My version','Mi versión'))+' · '+t('Ground floor','Planta baja');
  $('portal').hidden=!p.portal;
  $('portal').value=p.portal||3400;
  $('size').textContent=p.portal?format(p.portal/1000)+' m':t('Open edge','Lado abierto');
  const delta=(reference.portal-p.portal)/2;
  const diff=delta===0?'':(' · '+format(Math.abs(delta))+(delta>0?t(' mm more',' mm más'):t(' mm less',' mm menos')));
  $('measurement').textContent=p.portal?format((6553.2-p.portal)/2)+t(' mm of wall on each side',' mm de muro a cada lado')+diff:t('The kitchen keeps its original open side facing the courtyard.','La cocina conserva el lado abierto hacia el patio.');
  $('remaining').textContent=t('Office door · ','Puerta del despacho · ')+width(p.office)+t('  /  Dining passage · ','  /  Paso al comedor · ')+width(p.north);
  $('preview').href=editor+'?'+new URLSearchParams({case:'openings',office:p.office,portal:p.portal,north:p.north});
  $('link-text').value=previewLink(p,es);
  $('link-text').hidden=true;
  $('link-feedback').textContent=$('result').textContent='';
  $('cost').textContent=original?t('Costs vs original house','Costos frente al original'):t('Costs vs Andrew’s proposal','Costos frente a la propuesta');
}
$('reference').onclick=()=>render(reference);
$('mine').onclick=()=>{$('warning').textContent='';render(mine);};
$('example').onclick=()=>{mine=example();$('mine').onclick();};
$('portal').oninput=()=>{
  mine={...selected,portal:Number($('portal').value)};
  $('mine').onclick();
};
$('walk').onclick=()=>walk('passage',13,working);
$('cost').onclick=()=>openCosts(working,t,null,selected===reference?model:proposed);
$('share-link').onclick=()=>copy($('link-text'),$('link-feedback'));
let lastSave;
function version(){
  const key=JSON.stringify([selected,$('author').value.trim()]);
  if(lastSave?.key===key)return lastSave.saved;
  const p=selected;
  const title=t('Kitchen and office','Cocina y despacho')+' · '+width(p.portal);
  const note=t('Kitchen opening · ','Vano de cocina · ')+width(p.portal)+' / '+$('remaining').textContent;
  const saved=record({...working,derivedFrom:base.commit},{kind:'branch',title,note,
    author:$('author').value.trim()||t('Anonymous','Anónimo')},base.commit);
  saved.lineage.entries[0].summary=describeChanges(model,saved);
  lastSave={key,saved};
  return saved;
}
$('save').onclick=()=>{
  const saved=version();
  const id=saved.lineage.entries[0].id;
  download('Domus-'+id.slice(0,8)+'.json',saved);
  let local=false;
  try{localStorage.setItem('iconic.domus.v1.'+id,JSON.stringify(saved));local=true;}catch{}
  $('link-feedback').textContent=local?t('Saved in My designs. Keep the download for other devices.','Guardado en Mis diseños. Conserva la descarga para otros dispositivos.'):t('Open this file in the editor with Open JSON.','Usa Open JSON en el editor para abrir el archivo.');
};
for(const [id,destination] of [['improve','primary'],['variant','variant']]){
  $(id).onclick=()=>{
    download('Domus-'+destination+'-brief.json',handoff(version(),destination));
    $('result').textContent=t('Brief prepared for the plan above. Give it to your assistant to request a review. Nothing has been submitted.','Ficha preparada para el plano de arriba. Entrégasela a tu asistente para pedir una revisión. No se ha enviado nada.');
  };
}
$('full').onclick=()=>download('Domus-design-brief.json',complete({...working,derivedFrom:base.commit}));
$('developer').onclick=()=>download('Domus-developer-brief.json',complete({...working,derivedFrom:base.commit},true));
render(invalid?reference:mine);
mountAssembly($,t,editor,download);
