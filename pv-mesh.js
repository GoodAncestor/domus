import * as T from './three.module.js';
import {solarLayout} from './solar.js?v=15';

// The same module faces drive the plan, the roof view and the CAD export.
export function pvMeshes(model,plane){
  const layout=solarLayout(model,true);
  const layer=new T.Group(),extra=new T.Group();
  layer.add(extra);
  const glass=document.createElement('canvas');
  glass.width=144;glass.height=264;
  const ctx=glass.getContext('2d');
  ctx.fillStyle='#d5d8ce';ctx.fillRect(0,0,144,264);
  ctx.fillStyle='#132737';ctx.fillRect(3,3,138,258);
  for(let i=0;i<6;i++)for(let j=0;j<12;j++){
    ctx.fillStyle=(i+j)%3===0?'#244769':'#1c3d61';
    ctx.fillRect(4+i*23,4+j*21.4,22,20.4);
  }
  const texture=new T.CanvasTexture(glass);texture.colorSpace=T.SRGBColorSpace;
  const material=new T.MeshStandardMaterial({map:texture,roughness:.34,metalness:.17,clippingPlanes:[plane],clipShadows:true});
  const rim=new T.MeshStandardMaterial({color:0x87959b,clippingPlanes:[plane],clipShadows:true});
  const [w,l,h]=model.basis.power.solar.module_mm.map(x=>x/1000);
  const wide=layout.parts.length>0;
  if(wide){texture.center.set(.5,.5);texture.rotation=Math.PI/2;}
  const module=new T.BoxGeometry(wide?l:w,h,wide?w:l);
  const wood=color=>new T.MeshStandardMaterial({color,clippingPlanes:[plane],clipShadows:true});
  const runner=wood(0x99623d),block=wood(0xe5b475);
  const brace=new T.BoxGeometry();
  const vec=([x,y,z])=>new T.Vector3(x,z,y);
  const meshes=[];
  for(const panel of layout.panels){
    const [a,b,c,d]=panel.corners.map(vec);
    const down=d.clone().sub(a).normalize();
    const across=new T.Vector3(down.z,0,-down.x).normalize();
    const normal=down.clone().cross(across).normalize();
    const mesh=new T.Mesh(module,[rim,rim,material,rim,rim,rim]);
    mesh.position.copy(a).lerp(c,.5).addScaledVector(normal,-h/2);
    mesh.setRotationFromMatrix(new T.Matrix4().makeBasis(across,normal,down));
    mesh.castShadow=true;mesh.receiveShadow=true;
    mesh.userData.panel=panel;
    meshes.push(mesh);
    const optional=panel.side==='loggia';
    (optional?extra:layer).add(mesh);
    if(optional&&!wide){
      const ring=layout.rings.at(-1)[2],outer=layout.rings.at(-2)[2];
      for(const point of [a,b,c,d]){
        const post=new T.Mesh(brace,rim);
        const p=point.clone().lerp(mesh.position,.09);
        const roof=ring[2]+(p.z-ring[1])*(outer[2]-ring[2])/(outer[1]-ring[1]);
        post.scale.set(.045,p.y-roof,.045);
        post.position.set(p.x,(p.y+roof)/2,p.z);
        extra.add(post);
      }
    }
  }
  for(const part of layout.parts){
    const [a,b,c,d]=part.corners.map(vec);
    const down=d.clone().sub(a).normalize();
    const across=new T.Vector3(down.z,0,-down.x).normalize();
    const normal=down.clone().cross(across).normalize();
    const mesh=new T.Mesh(brace,part.kind==='runner'?runner:block);
    mesh.scale.set(a.distanceTo(b),part.thick,a.distanceTo(d));
    mesh.position.copy(a).lerp(c,.5).addScaledVector(normal,-part.thick/2);
    mesh.setRotationFromMatrix(new T.Matrix4().makeBasis(across,normal,down));
    mesh.name=part.id;
    mesh.castShadow=mesh.receiveShadow=true;
    (part.side==='loggia'?extra:layer).add(mesh);
  }
  return {layer,extra,meshes,dispose(){for(const item of [module,brace,texture,material,rim,runner,block])item.dispose();}};
}
