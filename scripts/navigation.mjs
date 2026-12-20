// Generate a consistent site header even when JavaScript is disabled.
import {readFileSync,writeFileSync} from 'node:fs';
const icon='<svg viewBox="0 0 44 42" width="36" height="36" aria-hidden="true"><path d="M2 39V19a20 17 0 0 1 40 0v20H2m7 0V19a13 11 0 0 1 26 0v20m-19 0V19a6 5 0 0 1 12 0v20" fill="none" stroke="currentColor" stroke-width="2.2"/></svg>';
for(const page of ['index.html','design/index.html','site-prep/index.html','team/index.html','versions/index.html','history/index.html','history/es.html','history/atlas.html','history/atlas-es.html']){
  const path=new URL('../'+page,import.meta.url);
  let html=readFileSync(path,'utf8');
  const root=page==='index.html',book=page.startsWith('history/'),spanish=book&&page.endsWith('es.html');
  const prefix=root?'./':'../',local=root?'data-local':book?'':'lang-link';
  const lang=spanish?'?lang=es':'';
  const current=root?'house':page.split('/')[0];
  const link=(id,url,en,es,cls='')=>{
    const translate=book?'':' data-es="'+es+'"';
    const marker=current===id?' aria-current="page"':'';
    const localize=id==='history'?(root?'data-history':'data-book'):local;
    return '<a class="'+cls+'" '+localize+' href="'+url+'"'+marker+translate+'>'+(spanish?es:en)+'</a>';
  };
  const pages=[
    link('house',root?'#story':prefix+lang,'The house','La casa'),
    link('history',prefix+'history/'+(spanish?'es.html':''),'History','Historia'),
    link('versions',prefix+'versions/'+lang,'Variations','Variantes'),
    link('team',prefix+'team/'+lang,'Team','Equipo')
  ].join('');
  const language=book?html.match(/<a class="lang"[^>]+>[^<]*<\/a>/)[0]:
   root?'<button id="lang" aria-label="Español">ES</button>':'<a id="lang" href="?lang=es" data-es="EN" aria-label="English / Español">ES</a>';
  const nav='<nav aria-label="'+(spanish?'Domus · Navegación':'Domus')+'" class="project-nav'+(root?' wrap':'')+'">'+
    '<a class="brand" '+local+' href="'+prefix+lang+'">'+icon+' Domus</a><div class="project-links">'+pages+'</div>'+
    language+link('design',prefix+'design/'+lang,'Design your own →','Diseña tu casa →','design-link')+'</nav>';
  html=html.replace(/<nav\b[^>]*>[\s\S]*?<\/nav>/,nav);
  if(!html.includes('navigation.css'))html=html.replace('</head>','<link rel="stylesheet" href="'+prefix+'navigation.css">\n</head>');
  writeFileSync(path,html);
}
