// Timber PV bay, adapted from OSE's Panel Front + Back Mounts (ICHL-150).
// https://wiki.opensourceecology.org/wiki/PV_Mounting
// https://docs.google.com/presentation/d/1ze61chProYdNDnC5Q7xCx283QmyARcUHXUF9RRuQWb0/edit?slide=id.g39807f10b79_0_157
// Concept geometry in metres. Local axes across the roof, down its slope
// and normal to the roof. No Domus dependencies or assumptions about joists.
export function timberBay({id,side,origin,along,inward,pitch,tilt,module_mm,watts,rack}){
  const [depth,width,thick]=module_mm.map(n=>n/1000);
  const [rw,rh,length]=rack.runner_mm.map(n=>n/1000);
  const inset=rack.inset_mm/1000, delta=tilt-pitch;
  const cos=Math.cos(delta),sin=Math.sin(delta);
  const rear=.0381, seat=.013, rebate=.0254;
  const toe=rear+depth*cos;
  const name='ICHL-150 ';
  if(!(delta>0&&delta<Math.PI/3&&inset>=rw/2&&width>=2*inset+rw&&
    toe+.1397-rebate<=length&&rear>=thick*sin))throw Error('Check timber bay fit and tilt.');
  function point(u,s,n){
    const d=s*Math.cos(pitch)+n*Math.sin(pitch);
    return [origin[0]+u*along[0]+inward[0]*d,origin[1]+u*along[1]+inward[1]*d,
      origin[2]-s*Math.sin(pitch)+n*Math.cos(pitch)];
  }
  const parts=[];
  for(const sign of [-1,1]){
    const u=sign*(width/2-inset),prefix=id+(sign<0?'_A_':'_B_');
    function solid(kind,label,s,z,w,l,h){
      const corner=(du,ds)=>point(u+du*w/2,s+ds*l,z+h);
      parts.push({id:prefix+kind,name:name+label,kind,side,tilt:pitch*180/Math.PI,thick:h,
        corners:[corner(-1,0),corner(1,0),corner(1,1),corner(-1,1)]});
    }
    solid('runner','runner',0,0,rw,length,rh);
    // Two contiguous solids describe ONE rebated block. The relief is
    // simplified to a step. Confirm frame return and kerf before fabrication.
    solid('front','front seat · 2×6',toe-rebate,rh,.1397,.1397,seat);
    solid('lip','front shoulder · same block',toe,rh+seat,.1397,.1397-rebate,.0381-seat);
    // Downhill edge of the post meets the underside of the high frame.
    solid('back','rear support · 2×4',rear,rh,.0889,rear,seat+depth*sin-rear*Math.tan(delta));
  }
  const corner=(sign,d)=>point(sign*width/2,rear+d*depth*cos+thick*sin,rh+seat+(1-d)*depth*sin+thick*cos);
  const panel={id,side,watts,thick,tilt:tilt*180/Math.PI,
    corners:[corner(-1,0),corner(1,0),corner(1,1),corner(-1,1)]};
  return {panel,parts};
}
