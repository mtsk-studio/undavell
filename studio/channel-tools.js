import {channelPath,channelSegments} from '../src/channel.js'
import {zonePoint,zoneFraction} from '../src/zones.js'

// A path is retained in the project while its grid is active. It never
// has to be interpreted by a host water renderer.
export function channelTemplate(settings,kind='bend',bounds){
  const s=settings
  const target=bounds||s.depthPaint?.bounds||(s.area!=='infinite'?
    [s.centerX-s.width/2,s.centerZ-s.length/2,s.centerX+s.width/2,s.centerZ+s.length/2]:
    s.scene==='ocean'?[-48,-2,48,62]:s.scene==='oasis'?[-21,-6,21,22]:[-24,-3,24,29])
  const [x,z,right,far]=target
  const w=right-x,h=far-z,m=Math.min(w,h)
  const shapes={
    bend:[[.09,.33,.17,3,.7],[.32,.28,.21,5,1.12],[.48,.55,.146,3,1.9],[.68,.73,.22,6,1.25],[.9,.49,.15,4,.76]],
    mouth:[[.1,.65,.1,2,1.23],[.33,.56,.13,3,1.64],[.53,.34,.24,4.5,1.1],[.77,.48,.39,8,.7],[.93,.62,.71,13,.38]],
    stream:[[.08,.26,.09,1,.73],[.31,.34,.12,1.4,.7],[.46,.51,.08,1.1,1.12],[.64,.43,.09,1.4,.59],
      [.77,.59,.095,1.2,.87],[.88,.79,.11,1.8,.6]]
  }
  if(!Object.hasOwn(shapes,kind))throw TypeError('Choose a channel shape.')
  const clamp=n=>Math.max(-100000,Math.min(100000,+n.toFixed(3)))
  return channelPath({points:shapes[kind].map(([u,v,width,depth,speed])=>({
    x:clamp(x+u*w),z:clamp(z+h*v),width:Math.min(500,Math.max(.2,+(m*width).toFixed(2))),depth,speed})),
    bounds:target,fit:w<=500&&h<=500&&Math.abs(right+x)<=500&&Math.abs(far+z)<=500,
    smooth:.94,resolution:192,bank:.89,background:kind==='mouth'?.28:0})
}

export function resizeChannel(path,box){
  const [x,z,right,far]=path.bounds
  const [a,b,c,d]=box
  const sx=(c-a)/(right-x),sz=(d-b)/(far-z)
  const scale=Math.min(sx,sz)
  return channelPath({...path,bounds:box,points:path.points.map(p=>({...p,
    x:a+(p.x-x)*sx,z:b+(p.z-z)*sz,width:Math.max(.2,Math.min(500,p.width*scale))}))})
}

export function insertKnot(path,segment,t=.5){
  if(path.points.length>=9)throw RangeError('A path can have up to nine points.')
  const zones=channelSegments(path)
  if(!Number.isInteger(segment)||!zones[segment]||!(t>0&&t<1))throw RangeError('Select a point between two ends.')
  const {x,z,radius,speed}=zonePoint(zones[segment],t)
  const points=path.points.slice()
  const depth=points[segment].depth*(1-t)+points[segment+1].depth*t
  points.splice(segment+1,0,{x,z,width:2*radius,depth,speed})
  return channelPath({...path,points})
}
export function channelNearest(path,x,z){
  let best
  channelSegments(path).forEach((s,index)=>{
    const t=zoneFraction(s,x,z)
    const p=zonePoint(s,t)
    const distance=Math.hypot(x-p.x,z-p.z)
    if(!best||distance<best.distance)best={t,index,distance}
  })
  return best
}

export function pathHistory(initial){
  let current=channelPath(initial),group
  const previous=[],next=[]
  function step(from,to){
    if(!from.length)return current
    group=null
    to.push(current)
    current=from.pop()
    return current
  }
  return {
    get value(){return current},
    get back(){return previous.length>0},
    get ahead(){return next.length>0},
    change(input,id){
      const path=channelPath(input)
      if(current===path)return current
      if(!id||group!==id)previous.push(current)
      if(previous.length>64)previous.shift()
      group=id
      next.length=0
      current=path
      return current
    },
    undo(){return step(previous,next)},
    redo(){return step(next,previous)}
  }
}
