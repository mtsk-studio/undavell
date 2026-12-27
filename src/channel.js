import {zonePoint,zoneFraction,normalizeZones} from './zones.js'
import {normalizePaint,depthAt} from './bathymetry.js'

// The path belongs to the author. Only a regular height grid and optional
// surface zones are needed in a game. All dimensions are in world metres.
const pathCache=new WeakSet()
export function channelPath(input){
  if(pathCache.has(input))return input
  if(!input||!Array.isArray(input.points)||input.points.length<2||input.points.length>9)
    throw RangeError('Use two to nine channel points.')
  function number(value,min,max,name){
    if(!Number.isFinite(value)||value<min||value>max)throw RangeError(name+' must be between '+min+' and '+max+'.')
    return value
  }
  function flag(key){
    const value=input[key]===undefined?true:input[key]
    if(typeof value!=='boolean')throw TypeError('Expected a switch for '+key+'.')
    return value
  }
  const points=Array.from(input.points,(point,i)=>{
    if(!point||typeof point!=='object')throw TypeError('Invalid channel point '+(i+1)+'.')
    const {x,z,width=8,depth=4,speed=.85}=point
    return Object.freeze({x:number(x,-100000,100000,'Point X'),z:number(z,-100000,100000,'Point Z'),
      width:number(width,.2,500,'Channel width'),depth:number(depth,.05,60,'Channel depth'),
      speed:number(speed,-3,3,'Current speed')})
  })
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i]
    if(Math.hypot(a.x-b.x,a.z-b.z)<.05)throw RangeError('Keep adjacent points at least 5 cm apart.')
  }
  const {bank=.86,smooth=.86,background=0,resolution=128}=input
  const fit=flag('fit')
  if(!Number.isInteger(resolution))throw RangeError('Use a whole number of samples.')
  let bounds=input.bounds
  if(bounds===undefined){
    const low=k=>Math.min(...points.map(p=>p[k]-Math.max(.5,p.width*.66)))
    const high=k=>Math.max(...points.map(p=>p[k]+Math.max(.5,p.width*.66)))
    bounds=[low('x'),low('z'),high('x'),high('z')]
  }
  if(!Array.isArray(bounds)||bounds.length!==4)throw TypeError('Expected [minX, minZ, maxX, maxZ].')
  const [x,z,right,far]=Array.from(bounds,n=>number(n,-101000,101000,'Map edge'))
  if(right-x<1||far-z<1)throw RangeError('Map dimensions must be at least 1 m.')
  if(fit&&(right-x>500||far-z>500||Math.abs(x+right)>500||Math.abs(z+far)>500))
    throw RangeError('Fitted water is limited to 500 m with a centre within ±250 m. Turn off Fit water for larger maps.')
  const path=Object.freeze({points:Object.freeze(points),bounds:Object.freeze([x,z,right,far]),fit,
    resolution:number(resolution,16,256,'Resolution'),bank:number(bank,.05,1,'Bank fraction'),
    smooth:number(smooth,0,1,'Bend smoothing'),background:number(background,0,60,'Outside depth'),
    currents:flag('currents'),link:flag('link')})
  pathCache.add(path)
  return path
}

// At a junction the two adjoining chords rotate towards their angle
// bisector. Limit the slope on hairpins to avoid loops and foldovers.
export function channelSegments(input){
  const {points,smooth}=channelPath(input)
  const sides=points.slice(1).map((p,i)=>{
    const dx=p.x-points[i].x,dz=p.z-points[i].z,k=Math.hypot(dx,dz)
    return {x:dx/k,z:dz/k}
  })
  const turn=i=>{
    const a=sides[i-1],b=sides[i]
    if(!a||!b)return 0
    const half=(a.x*b.z-a.z*b.x)/Math.max(.0001,1+a.x*b.x+a.z*b.z)
    return smooth*Math.max(-1.5,Math.min(1.5,half))
  }
  return normalizeZones(sides.map((_,i)=>{
    const a=points[i],b=points[i+1]
    return {name:'Channel '+(i+1),enabled:true,x0:a.x,z0:a.z,x1:b.x,z1:b.z,
      radius:a.width*.5,radius1:b.width*.5,bend0:-turn(i)||0,bend1:turn(i+1)||0,
      speed:a.speed,speed1:b.speed,opacity:1,feather:.69,foam:.12,roughness:1.2,
      tint:'#43cbbc',tintStrength:0}
  }))
}

// Rasterize only the expanded bounding box of each segment. At a bend
// or junction the deeper cut wins. A shared end cap fills gaps on the
// outside of a sharp bend without flattening the upstream bed profile.
// Join a tributary without flattening existing depths or replacing currents.
// Use the original extent, resampling only if the new path is higher resolution.
export function joinChannel(input,base){
  const original=normalizePaint(base?.depthPaint)
  if(!original)throw RangeError('Create the main river first.')
  const next=channelPath(input)
  if(next.bounds.some((v,i)=>Math.abs(v-original.bounds[i])>.00001))
    throw RangeError('Use the same map bounds when joining a channel.')
  const result=waterChannel(next)
  const a=result.depthPaint,b=original
  const width=Math.max(a.width,b.width),height=Math.max(a.height,b.height)
  const [x,z,r,f]=original.bounds,settings={depth:0}
  const data=new Float32Array(width*height)
  for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const u=x+(r-x)*(i/(width-1)),v=z+(f-z)*(j/(height-1))
    data[j*width+i]=Math.max(depthAt(settings,a,u,v),depthAt(settings,b,u,v))
  }
  if(result.zones){
    const zones=[...(base.zones||[]),...result.zones]
    if(zones.length>8)throw RangeError('Eight currents maximum. Remove a point or turn off currents for this branch.')
    result.zones=normalizeZones(zones)
  }
  result.depthPaint=normalizePaint({width,height,bounds:b.bounds,data})
  return result
}
export function waterChannel(input){
  const path=channelPath(input),segments=channelSegments(path)
  const {bounds,background,bank,resolution,points}=path
  const [x,z,right,far]=bounds,w=right-x,h=far-z
  const step=Math.max(w,h)/(resolution-1)
  const width=Math.max(2,Math.round(w/step)+1),height=Math.max(2,Math.round(h/step)+1)
  const data=new Float32Array(width*height).fill(background)
  const sx=w/(width-1),sz=h/(height-1)
  const joins=new Float32Array(width*height)
  let hit=false
  for(const [n,seg] of segments.entries()){
    const a=points[n],b=points[n+1]
    const margin=Math.max(seg.radius,seg.radius1)+.25*Math.hypot(b.x-a.x,b.z-a.z)*Math.max(Math.abs(seg.bend0),Math.abs(seg.bend1))
    const x0=Math.max(0,Math.floor((Math.min(a.x,b.x)-margin-x)/sx))
    const x1=Math.min(width-1,Math.ceil((Math.max(a.x,b.x)+margin-x)/sx))
    const z0=Math.max(0,Math.floor((Math.min(a.z,b.z)-margin-z)/sz))
    const z1=Math.min(height-1,Math.ceil((Math.max(a.z,b.z)+margin-z)/sz))
    for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){
      const px=x+sx*i,pz=z+sz*j
      const t=zoneFraction(seg,px,pz),point=zonePoint(seg,t)
      const r=Math.hypot(px-point.x,pz-point.z)/point.radius
      if(r>=1)continue
      const v=Math.min(1,(1-r)/bank)
      const depth=a.depth+(b.depth-a.depth)*t
      const value=background+(depth-background)*v*v*(3-2*v)
      const k=j*width+i
      const shared=t===0&&n>0||t===1&&n<segments.length-1
      if(shared)joins[k]=Math.max(joins[k],value)
      else if(value>data[k])data[k]=value
      if(value>background)hit=true
    }
  }
  const fill=Math.fround(background)
  for(let k=0;k<data.length;k++)if(data[k]===fill&&joins[k]>fill)data[k]=joins[k]
  if(!hit)throw RangeError('No deeper channel on this grid. Check its position, width, resolution and outside depth.')
  const patch={depthPaint:normalizePaint({width,height,bounds,data}),bedFollowsDepth:path.link}
  if(path.currents)patch.zones=segments
  if(path.fit)Object.assign(patch,{area:'rectangle',width:w,length:h,centerX:(x+right)/2,centerZ:(z+far)/2})
  return patch
}
