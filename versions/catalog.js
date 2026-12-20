import {base} from '../brief.js';
import {revise} from '../openings.js?v=13';

// Only reviewed, repository-owned data files may be opened by a public link.
import {catalog} from './entries.js';
export {catalog};
export function pathFor(slug){
  if(!catalog.some(c=>c.slug===slug)||!/^[a-z0-9-]+$/.test(slug))throw Error('Unknown published design');
  return 'versions/'+slug+'.json';
}
export function materialize(item,model){
  if(item.schema==='iconic.building/1'&&item.lineage?.entries?.length)return item;
  if(item.schema!=='iconic.domus-variant/1'||item.lineage?.root!==base.commit||model.revision!==base.revision)
    throw Error('This variation requires its original model.');
  return {...revise(model,item.patch).next,lineage:item.lineage};
}
export async function loadVariant(slug,model){
  pathFor(slug);
  const res=await fetch(new URL(slug+'.json',import.meta.url));
  if(!res.ok)throw Error('Could not open variation. Try the downloaded file with Open JSON.');
  return materialize(await res.json(),model);
}
