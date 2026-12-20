import {setup,$,t,es} from '../studio.js';
import {wallVolumes,balance,difference} from './earth.js';
setup();
const volumes=wallVolumes(JSON.parse($('domus-data').textContent));
const fmt=n=>n.toLocaleString(es?'es-ES':'en-US',{maximumFractionDigits:2});
const m=n=>fmt(n)+' m³';
const inputs=[
 ['cut','Excavation (m³)','Excavación (m³)',70],
 ['reserve','Topsoil and backfill (m³)','Tierra vegetal y relleno (m³)',12],
 ['usable','Suitable share of remainder (%)','Fracción apta del resto (%)',80],
 ['yieldRate','Trial yield (m³/m³)','Rendimiento (m³/m³)',0.72],
 ['other','Other on-site reuse capacity (m³)','Otros usos posibles en obra (m³)',0]
];
const costs=[
 ['masonry','Conventional wall per m³','Muro convencional por m³'],
 ['production','Earth wall per m³','Muro de tierra por m³'],
 ['haulage','Hauling and disposal per m³ in place','Transporte y vertido por m³ sin excavar'],
 ['fixed','Press transport and setup','Transporte y montaje de la prensa']
];
for(const [id,en,spanish,start] of [...inputs,...costs]){
  const label=document.createElement('label'),field=document.createElement('input');
  label.textContent=t(en,spanish);
  Object.assign(field,{type:'number',step:'any',min:'0',id,defaultValue:start??''});
  if(id==='usable') field.max='100';
  label.append(field);
  $(start===undefined?'rates':'quantities').append(label);
  field.addEventListener('input',render);
}
const values=list=>Object.fromEntries(list.map(([id])=>[id,$(id).valueAsNumber]));
function render(){
  const wall=volumes[$('scope').value];
  let result;
  $('saving').textContent='';
  try {result=balance({...values(inputs),wall});}
  catch {
    $('notice').textContent=t('Fill every field. Reserve at most the dig volume, use 0–100% suitable soil and a positive yield.','Completa los campos. La reserva no puede superar la excavación. Usa un porcentaje del 0 al 100 y rendimiento positivo.');
    $('results').hidden=true;return;
  }
  $('notice').textContent='';$('results').hidden=false;
  const {built,percent,reserve,pressed,reuse,haul,remaining}=result;
  $('share').textContent=fmt(percent)+'%';
  $('bar').firstElementChild.style.width=percent+'%';
  $('coverage').textContent=m(built)+t(' of ',' de ')+m(wall)+t(' of masonry',' de muro');
  $('ledger').replaceChildren();
  for(const [name,quantity] of [
    [t('Topsoil and backfill','Tierra vegetal y relleno'),reserve],
    [t('Soil for the press','Tierra para la prensa'),pressed],
    [t('Other uses on site','Otros usos en obra'),reuse],
    [t('Soil left to place or haul','Tierra por usar o retirar'),haul],
    [t('Remaining masonry','Muro pendiente'),remaining]
  ]){
    const dt=document.createElement('dt'),dd=document.createElement('dd');
    dt.textContent=name;dd.textContent=m(quantity);$('ledger').append(dt,dd);
  }
  $('interpret').textContent=(haul<1e-8?t('All the soil has a use here. ','Toda la tierra se aprovecha aquí. '):t('Some soil still needs a destination. ','Queda tierra sin destino. '))+
    (remaining<1e-8?t('The selected walls are covered.','Se cubren los muros elegidos.'):t('The walls need additional material.','Los muros necesitan más material.'));
  try{
    const delta=difference(result,values(costs));
    $('saving').textContent=delta===0?t('The two costs match.','Los costes coinciden.'):
      (delta>0?t('Estimated saving of ','Ahorro estimado de '):t('Additional cost of ','Coste adicional de '))+fmt(Math.abs(delta))+t(' in local currency.',' en moneda local.');
  }catch{
    $('saving').textContent=t('Enter all four costs, including any zeros.','Introduce los cuatro costes, incluidos los ceros.');
  }
}
$('scope').addEventListener('change',render);
$('soil').addEventListener('submit',e=>e.preventDefault());
$('soil').addEventListener('reset',()=>{
  for(const [id] of costs) $(id).value='';
  setTimeout(render,0);
});
render();
