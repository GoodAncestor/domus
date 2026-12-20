// Gross geometric comparisons from the reference model. No CEB eligibility assumed.
export function wallVolumes(model) {
  const totals={office:0,pair:0,three:0,lower:0,all:0};
  for(const c of model.components){
    if(c.family!=='wall'||!c.box||c.source==='kit'||c.studyGroup) continue;
    const volume=c.box[3]*c.box[4]*c.box[5]/1e9;
    totals.all+=volume;
    if(c.level==='L1') totals.lower+=volume;
    if(/^L1_office_/.test(c.id)) totals.office+=volume;
    if(/^L1_(office|kitchen)_/.test(c.id)) totals.pair+=volume;
    if(/^L1_(office|kitchen|dining)_/.test(c.id)) totals.three+=volume;
  }
  return totals;
}

export function balance({cut,reserve,usable,yieldRate,wall,other}){
  if(![cut,reserve,usable,yieldRate,wall,other].every(n=>Number.isFinite(n)&&n>=0)
    || reserve>cut || usable>100 || yieldRate===0 || wall===0) throw RangeError('Check soil inputs');
  const available=(cut-reserve)*usable/100;
  const built=Math.min(wall,available*yieldRate);
  const pressed=built/yieldRate;
  const surplus=Math.max(0,cut-reserve-pressed);
  const reuse=Math.min(other,surplus);
  const haul=surplus-reuse;
  const avoided=Math.max(0,cut-reserve-other)-haul;
  return {reserve,available,pressed,reuse,haul,avoided,built,remaining:wall-built,percent:100*built/wall};
}

export function difference(result,{masonry,production,haulage,fixed}){
  if(![masonry,production,haulage,fixed].every(n=>Number.isFinite(n)&&n>=0)) throw RangeError('Check costs');
  return (masonry-production)*result.built + result.avoided*haulage - fixed;
}
