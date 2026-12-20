import {esc} from './esc.js';
import {defaults,revise} from './openings.js';
import {previewLink} from './brief.js';
export function openingDemo(model,t){
  const $=id=>document.getElementById(id);
  let portal=3400;
  function paint(){
    const p={...defaults(),portal};
    const result=revise(model,p);
    const [left,right,head]=['a','b','head'].map(k=>result.next.components.find(c=>c.id==='L1_rev_portal_'+k).box);
    const x=left[4],w=head[4],h=head[2],wall=x+w+right[4],top=left[5]-h;
    const m=n=>(n/1000).toLocaleString(t('en-US','es-DO'),{maximumFractionDigits:3})+' m';
    const change=portal===3000;
    const lines=(a,b,n)=>'<path d="M'+a+' 4630H'+b+'M'+a+' 4470v320M'+b+' 4470v320" stroke="#f6d59e" stroke-width="12"/><text x="'+((a+b)/2)+'" y="4950" fill="#fff9e9" text-anchor="middle" font-family="Georgia" font-size="215">'+esc(m(n))+'</text>';
    const shelf=(a)=>[0,1,2,3].map(i=>'<rect x="'+a+'" y="'+(2310+i*455)+'" width="1230" height="58" fill="#965334"/>').join('');
    $('opening-drawing').innerHTML=`<svg viewBox="-260 -300 7073.2 5520" role="img" aria-label="${esc(`${t('Kitchen elevation','Alzado de la cocina')} · ${m(x)} / ${m(w)} / ${m(right[4])}`)}">
    <defs><pattern id="plaster" width="95" height="95" patternUnits="userSpaceOnUse"><circle r="7" cx="8" cy="11" fill="#a77857" opacity=".3"/></pattern></defs>
    <rect width="${wall}" height="${left[5]}" fill="#eddfbf"/>
    <rect width="${wall}" height="${left[5]}" fill="url(#plaster)"/>
    <path d="M0 115H6553M0 305H6553M0 3910H6553" stroke="#ac8464" stroke-width="30"/>
    <rect x="${x-90}" y="${top-90}" width="${w+180}" height="${h+90}" fill="#693f2d"/>
    <rect x="${x}" y="${top}" width="${w}" height="${h}" fill="#9c7154"/>
    <rect x="${x+155}" y="${top+205}" width="${w-310}" height="${h-205}" fill="#42594a"/>
    <path d="M2220 4100V2960a1057 800 0 0 1 2114 0V4100" fill="#eacb91"/>
    <path d="M2220 2950Q2530 2510 2710 3280Q3000 2510 3250 3180Q3690 2710 3820 3270Q3900 2500 4334 2670V3950H2220" fill="#83946a"/>
    <path fill="#b26b45" d="M2090 3400h2370v867H2090Z"/><path d="M2050 3400H4500" stroke="#f1d9ad" stroke-width="95"/>
    <path d="M2700 3450V4267M3850 3450V4267" stroke="#904829" stroke-width="24"/>
    ${change?shelf(265)+shelf(5058):''}
    <path stroke="#fff1d3" stroke-width="18" d="M-160 4267H6713"/>
    ${lines(0,x,x)+lines(x,x+w,w)+lines(x+w,wall,right[4])}</svg>`;
    $('wide').setAttribute('aria-pressed',!change);
    $('narrow').setAttribute('aria-pressed',change);
    $('wall-change').textContent=change?t('A 3 m opening gives you 20 cm more wall on each side. The shelves illustrate the space gained.','Con un vano de 3 m ganas 20 cm de muro a cada lado. Los estantes ilustran el espacio ganado.'):t('The 3.4 m opening is centered on the island. Try the narrower version to see how the view changes.','El vano de 3,4 m queda centrado frente a la isla. Prueba el más estrecho para ver cómo cambia la vista.');
    $('adapt-link').href=previewLink(p,t(false,true));
  }
  $('wide').onclick=()=>{portal=3400;paint();};
  $('narrow').onclick=()=>{portal=3000;paint();};
  return paint;
}
