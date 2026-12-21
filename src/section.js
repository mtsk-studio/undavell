// Query the running controller synchronously. All points share its current
// phase, floor, timeline and wakes. Shading-only ripples never change draft.
export function waterSection(sea,{from,to,samples=129}={}){
  const point=a=>Array.isArray(a)&&a.length===2&&[a[0],a[1]].every(n=>Number.isFinite(n)&&Math.abs(n)<=1e6)
  if(!point(from)||!point(to))throw TypeError('Use two finite [x, z] coordinates within one million metres.')
  const dx=to[0]-from[0],dz=to[1]-from[1],length=Math.hypot(dx,dz)
  if(length<.001)throw RangeError('Measure between two different positions.')
  if(!Number.isInteger(samples)||samples<2||samples>1025)throw RangeError('Choose 2 to 1025 samples.')
  if(!sea||!['sample','depthAt','bedDepthAt','flowAt'].every(k=>typeof sea[k]==='function'))
    throw TypeError('Measure a live water controller.')
  let wet=0,unresolved=0,shallowest=null,deepest=null,fastest=null
  const points=[]
  for(let i=0;i<samples;i++){
    const t=i/(samples-1)
    const x=i===samples-1?to[0]:from[0]+dx*t,z=i===samples-1?to[1]:from[1]+dz*t
    const distance=length*t
    const {inside,height,normal,converged}=sea.sample(x,z)
    if(!inside){
      points.push({x,z,distance,wet:false})
      continue
    }
    wet++
    if(!converged)unresolved++
    const optical=sea.depthAt(x,z),bed=sea.bedDepthAt(x,z),flow=sea.flowAt(x,z)
    const depth=Math.max(0,bed+height),speed=Math.hypot(flow.x,flow.z)
    const slope=Math.atan2(Math.hypot(normal[0],normal[2]),normal[1])*180/Math.PI
    const along=(flow.x*dx+flow.z*dz)/length
    const across=(flow.z*dx-flow.x*dz)/length
    const p={x,z,distance,wet:true,converged,height,slope,optical,bed,depth,
      flowX:flow.x,flowZ:flow.z,speed,along,across}
    if(!shallowest||depth<shallowest.depth)shallowest=p
    if(!deepest||depth>deepest.depth)deepest=p
    if(!fastest||speed>fastest.speed)fastest=p
    points.push(p)
  }
  return {length,spacing:length/(samples-1),points,wet,unresolved,shallowest,deepest,fastest}
}

export function sectionCSV(section){
  const rows=['distance_m,x_m,z_m,wet,converged,surface_m,slope_deg,optical_m,bed_m,column_m,flow_x_m_s,flow_z_m_s,speed_m_s,along_m_s,across_m_s']
  const value=n=>{
    if(!Number.isFinite(n))throw TypeError('A measurement is not finite.')
    return String(Number(n.toFixed(8)))
  }
  for(const p of section.points){
    const cells=[value(p.distance),value(p.x),value(p.z),Number(p.wet)]
    if(p.wet)cells.push(Number(p.converged),...[p.height,p.slope,p.optical,p.bed,p.depth,
      p.flowX,p.flowZ,p.speed,p.along,p.across].map(value))
    else cells.push(...Array(11).fill(''))
    rows.push(cells.join(','))
  }
  return rows.join('\r\n')+'\r\n'
}
