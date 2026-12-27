import {inside,sample} from './surface.js'
import {flowAt,hasFlow} from './zones.js'
import {depthAt,shoreProfile} from './bathymetry.js'

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
export function makeBody(kind,x,z,settings){
  const radius=kind==='ball'?.67:.8
  return {kind,x,z,radius,y:settings.drop+radius,vy:0,roll:0,spin:0,submerged:0,held:false}
}
export function drops(settings,view){
  const yaw=view.yaw*Math.PI/180
  if(settings.object==='none')return []
  const tank=settings.area==='tank'
  const body=makeBody(settings.object,tank?settings.centerX:view.x+10*Math.sin(yaw),tank?settings.centerZ:view.z+10*Math.cos(yaw),settings)
  body.yaw=yaw
  if(settings.physics==='off')body.y=.33
  return [body]
}

// Vertical orbital velocity of incident waves at the immersed part of a
// floating body. Use intrinsic frequency: advection by the ambient current
// changes crest speed, but does not add vertical speed to the water.
function verticalFlow(field,s,x,z,time,depth,floor){
  if(floor<=depth)return 0
  const {waves,phase}=field,angle=(s.wind+s.currentTurn)*Math.PI/180
  const currentX=s.current*Math.sin(angle),currentZ=s.current*Math.cos(angle)
  let velocity=0
  for(let i=0;i<waves.length;i+=4){
    const a=waves[i],b=waves[i+1],k=waves[i+2],h=waves[i+3]
    if(!h||k*depth>8)continue
    const omega=phase[i/2],intrinsic=omega-k*(a*currentX+b*currentZ)
    const theta=k*(x*a+z*b)-time*omega+phase[i/2+1]
    // At shallow depths the vertical component must vanish at the floor.
    const kd=k*floor
    const decay=kd>8?Math.exp(-k*depth):Math.sinh(kd-k*depth)/Math.sinh(kd)
    velocity-=h*intrinsic*Math.cos(theta)*decay
  }
  const attenuation=field.shore&&shoreProfile(field.shore,x,z)
  return velocity*(attenuation?attenuation[0]:1)
}

// Use a fixed-size substep. Buoyancy is proportional to the submerged volume.
// The sphere uses the integral of its horizontal cross sections, boxes use height.
export function advance(body,s,field,time,dt,splash,wet=(x,z)=>inside(s,x,z)&&(!s.shelf||depthAt(s,null,x,z)>0),floorAt){
  if(s.physics==='off'||dt<=0)return
  const {radius:r,x,z}=body
  const level=sample(field,x,z,time)
  // Use the same wet mask as surface queries, including dry terrain
  // cells. The collision floor is independent unless linked in Shore.
  const immersed=wet(x,z)
  const f=immersed?clamp((level.height-body.y+r)/(2*r),0,1):0
  let fraction=body.kind==='ball'?f*f*(3-2*f):f
  let torque=0
  // Integrate displacement over four columns across a rocking box.
  if(s.physics==='physical'&&body.kind==='crate'&&immersed&&Math.abs(body.y-level.height)<r*1.6){
    const yaw=body.yaw||0
    const c=Math.cos(yaw),sn=Math.sin(yaw)
    fraction=0
    for(const side of [-1,1])for(const end of [-1,1]){
      const dx=.55*r*side,dz=.55*r*end
      const px=x+dx*c+dz*sn,pz=z+dz*c-dx*sn
      if(!wet(px,pz))continue
      const top=sample(field,px,pz,time).height
      const column=clamp((top-body.y-dx*Math.sin(body.roll)+r)/(2*r),0,1)
      fraction+=column*.25
      torque+=column*side*.25
    }
  }
  const bed=(px,pz)=>field.flume&&floorAt?floorAt(px,pz):field.shore?.grid?.basin?depthAt(s,field.shore.grid,px,pz):
    s.bedFollowsDepth&&floorAt?floorAt(px,pz):s.bedDepth
  const floorHere=bed(x,z)
  const flow=s.physics==='physical'&&fraction>0
    ?verticalFlow(field,s,x,z,time,Math.max(f*r,level.height-body.y),floorHere):0
  const entrySpeed=flow-body.vy
  const touching=body.submerged===0&&fraction>0&&(entrySpeed>.84||body.held&&body.above)
  body.above=body.y-r>level.height
  const cartoon=s.physics==='cartoon'
  if(touching){
    // Match the disturbance to displaced volume and impact speed relative
    // to the rising or falling water. Keep stylized overrides independent.
    const displacement=s.physics==='physical'?Math.sqrt(r/.67)*Math.cbrt(s.bodyDensity/415):1
    splash(x,z,clamp(entrySpeed*.16*displacement,.35,2))
    if(!body.held&&cartoon&&body.vy<-2.6)body.vy*=-s.bounce
    body.spin+=clamp(body.vy*.034,-.45,.45)*(x<0?-1:1)
  }
  // A moving object displaces the surface on both sides of its path.
  if(!touching&&fraction>.035&&fraction<.98&&body.lastWake!==undefined){
    const dx=x-body.wakeX,dz=z-body.wakeZ,d=Math.hypot(dx,dz)
    const elapsed=time-body.lastWake
    if(elapsed>.17&&d>r*.44&&d<r*8){
      const energy=clamp(.086*d/elapsed,.09,.56)
      const a=.61*r/d
      splash(x-dz*a,z+dx*a,energy)
      splash(x+dz*a,z-dx*a,energy)
      body.lastWake=undefined
    }
  }
  if(body.lastWake===undefined||touching||fraction===0||time-body.lastWake>1){
    body.lastWake=time
    body.wakeX=x
    body.wakeZ=z
  }
  body.submerged=fraction
  if(body.held){body.vx=body.vz=0;return}
  // Current drift is opt-in. Otherwise the host owns horizontal motion.
  // A separate horizontal velocity lets a floating prop coast across layers.
  if(s.zoneDrift>0&&(field.flume||hasFlow(s))&&immersed&&fraction>0){
    const current=flowAt(s,x,z)
    if(field.flume){
      const local=field.flume.at(x,z)
      current.x+=local.x;current.z+=local.z
    }
    const inertia=s.physics==='physical'?clamp(s.density/s.bodyDensity,.2,4):1
    const response=1-Math.exp(-dt*fraction*s.drag*inertia)
    const vx=(body.vx||0)*(1-response)+s.zoneDrift*current.x*response
    const vz=(body.vz||0)*(1-response)+s.zoneDrift*current.z*response
    const nextX=x+vx*dt,nextZ=z+vz*dt
    // Slide along the nearest wet boundary. A dry cell is an obstacle.
    if(wet(nextX,nextZ)){
      body.x=nextX;body.z=nextZ;body.vx=vx;body.vz=vz
    }else if(wet(nextX,z)){body.x=nextX;body.vx=vx;body.vz=0}
    else if(wet(x,nextZ)){body.z=nextZ;body.vz=vz;body.vx=0}
    else body.vx=body.vz=0
  }else if(body.vx||body.vz)body.vx=body.vz=0
  if(s.physics==='game'&&fraction>0){
    body.vy+=((level.height+.34*r-body.y)*24-body.vy*7)*dt
  }else{
    const ratio=cartoon?6.4:s.density/s.bodyDensity
    body.vy+=s.gravity*(fraction*ratio-1)*dt
    const relative=body.vy-flow
    body.vy=flow+relative/(1+dt*fraction*(cartoon?s.drag+3.5:s.drag)*(1+.44*Math.abs(relative)))
  }
  body.y+=body.vy*dt
  const floor=x===body.x&&z===body.z?floorHere:bed(body.x,body.z)
  if(body.y<-floor+r){
    body.y=-floor+r
    body.vy=Math.max(0,-body.vy*.13)
  }
  const target=immersed?clamp(-level.normal[0],-.3,.3)*(cartoon?1.6:.72):0
  if(s.physics==='physical'){
    const restoring=body.kind==='ball'?0:torque*s.gravity*1.6*s.density/(r*s.bodyDensity)
    body.spin+=(restoring-3*body.spin*Math.min(1,fraction*3)-body.roll*2*fraction)*dt
  }else body.spin+=((target-body.roll)*11-4*body.spin)*dt
  body.roll+=body.spin*dt
}

// Construct the demonstration props as closed beveled solids in local space.
export function prop(kind){
  const vertices=[],indices=[]
  function point(x,y,z,light){
    vertices.push(x,y,z,light,light,light)
    return vertices.length/6-1
  }
  function strip(n,m,vertex){
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
      const id=vertex(i/n,j/m,i,j)
      if(i&&j)indices.push(id-n-2,id-n-1,id,id,id-1,id-n-2)
    }
  }
  const tau=Math.PI*2
  if(kind==='ball'){
    strip(44,22,(u,v)=>{
      const a=tau*u,b=tau*v
      return point(.67*Math.cos(a)*Math.sin(b/2),.67*Math.cos(b/2),.67*Math.sin(a)*Math.sin(b/2),v>.43&&v<.53?.38:1)
    })
  }
  function bar(x,y,w,h,angle,depth=.35,light=1){
    const rings=[[.055,-depth],[0,-depth+.055],[0,depth-.055],[.055,depth]]
    const c=Math.cos(angle),s=Math.sin(angle)
    const corners=[[-1,-1],[1,-1],[1,1],[-1,1]]
    const base=vertices.length/6
    strip(4,3,(_,__,i,j)=>{
      const [rim,z]=rings[j]
      const dx=corners[i%4][0]*(w*.5-rim),dy=corners[i%4][1]*(h*.5-rim)
      return point(x+dx*c-dy*s,y+dy*c+dx*s,z,light)
    })
    for(const id of [base,base+15])indices.push(id,id+1,id+2,id,id+2,id+3)
  }
  if(kind==='crate'){
    bar(0,0,1.58,1.58,0,.77,.66)
    for(const k of [-.72,.72]){
      bar(k,0,.17,1.6,0,.81)
      bar(0,k,1.56,.17,0,.82)
    }
    bar(0,0,.18,1.87,.785,.795)
  }
  return {vertices:new Float32Array(vertices),indices:new Uint32Array(indices)}
}
