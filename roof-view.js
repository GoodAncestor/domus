import {solarLayout} from './solar.js?v=15';

// Lightweight 3D and the CAD editor share the same roof and module corners
// as the WebGL tour. Lift follows the upper storey. Projection uses mm.
export function roofView(model,project,lift){
  const {rings,panels}=solarLayout(model);
  const faces=[];
  const add=(vertices,fill,stroke,width,id)=>{
    const points=vertices.map(([x,y,z])=>project([x*1000,y*1000,z*1000+lift]));
    faces.push({points,fill,stroke,width,id});
  };
  for(let r=1;r<rings.length;r++){
    const a=rings[r-1],b=rings[r];
    for(let i=0;i<4;i++){
      const j=(i+1)%4;
      add([a[i],a[j],b[j],b[i]],['#c88661','#d99970','#e7a77e','#cf8e63'][i],'#965e43',22);
    }
  }
  for(const panel of panels){
    add(panel.corners,panel.side==='loggia'?'#066959':'#173e60','#fff9ed',38,panel.id);
  }
  return faces;
}
