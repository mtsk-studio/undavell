import {lightField,sailCourse} from './bloom.js'
import {readSource} from './fields.js'
import {flowAt} from './zones.js'

// A trail stores distance-spaced parcels of entrained air in world metres.
// Keep them independent of the hull and of the eight short impact rings.
// Rows: x,z, unit tangent x/z, half width, m/s, strength, age in seconds,
// current x/z at release, hull flag. Only these numbers go in a project.
const limit=768
const budgets={low:112,balanced:160,high:224,ultra:288}
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v))
export function readTrails(rows){
  if(!Array.isArray(rows)||rows.length>limit)throw RangeError('Invalid wake history')
  return Array.from(rows,row=>{
    if(!Array.isArray(row)||row.length!==11||!Array.from(row).every(Number.isFinite)||
       Math.max(Math.abs(row[0]),Math.abs(row[1]))>1e9||Math.abs(Math.hypot(row[2],row[3])-1)>.001||
       row[4]<.05||row[4]>16||row[5]<0||row[5]>60||row[6]<0||row[6]>2||
       row[7]<0||row[7]>20||Math.hypot(row[8],row[9])>5.001||![0,1].includes(row[10]))
      throw RangeError('Invalid wake parcel')
    return row.slice()
  })
}

export function wakeTrails(wet,height){
  const sources=new Set()
  let previous=new WeakMap(),primary=null,disposed=false
  // Instantaneous waterline contacts are independent of distance-spaced wakes.
  // Each occupied slot is world X, Z, radius (metres) and contact strength.
  const state={light:null,marks:[],revision:0,settings:null,cache:null,contacts:new Float32Array(32),count:0}
  function clear(){
    state.light?.reset()
    clearFoam()
  }
  function clearFoam(){
    previous=new WeakMap()
    primary=null
    state.count=0
    state.marks.length=0
    state.cache=null
    state.revision++
  }
  function add(position,{radius=.45,strength=1,id,hull=false}={}){
    if(id!==undefined){
      readSource(id)
      if(['boat','swimmer'].includes(id)||[...sources].some(e=>e.id===id))throw RangeError('Choose a unique emitter ID')
    }
    if(disposed)throw Error('Surface disposed')
    if(typeof position!=='function'&&(!position||![position.x,position.z].every(Number.isFinite)||
        position.y!==undefined&&!Number.isFinite(position.y)))throw TypeError('Expected a world position or a function')
    if(!Number.isFinite(radius)||radius<.05||radius>16||!Number.isFinite(strength)||strength<0||strength>2)
      throw RangeError('Trail radius must be 0.05–16 m and strength 0–2')
    if(sources.size>=16)throw RangeError('At most 16 additional wake emitters per surface')
    const entry={position,radius,strength,id,hull:!!hull}
    sources.add(entry)
    return ()=>{previous.delete(entry);state.light?.forget(id??entry);return sources.delete(entry)}
  }
  function sync(settings,field){
    const before=state.settings
    if(before&&(before.scene!==settings.scene||before.area!==settings.area||
        before.land!==settings.land||before.boat!==settings.boat||before.mode!==settings.mode||
        before.physics!==settings.physics))clear()
    else if(before?.wakeTrail>0&&!settings.wakeTrail)clearFoam()
    state.settings=settings
    if(settings.bioEnabled){
      state.light??=lightField(wet)
      state.light.sync(settings)
    }else state.light=null
    if(settings.area!=='tank'||!settings.contactFoam||settings.physics==='off')state.count=0
    field.trails=state
  }
  function trace(key,x,z,radius,strength,dt,velocity){
    const hull=velocity!==undefined||!!key.hull
    if(velocity===undefined&&dt>0)state.light?.move(key.id??key,x,z,radius,strength,dt,key.hull?'boat':'object')
    if(!(strength>0)||Math.abs(x)>1e9||Math.abs(z)>1e9||!wet(x,z)){previous.delete(key);return}
    const s=state.settings
    if(s.area==='tank'&&s.contactFoam&&state.count<8){
      const i=state.count++*4
      state.contacts[i]=x
      state.contacts[i+1]=z
      state.contacts[i+2]=radius
      state.contacts[i+3]=strength
    }
    if(!s.wakeTrail||!(dt>0))return
    let last=previous.get(key)
    if(!last){
      previous.set(key,{x,z,carry:0})
      return
    }
    const dx=x-last.x,dz=z-last.z,distance=Math.hypot(dx,dz)
    last.x=x;last.z=z
    const speed=velocity??distance/dt
    // Never join two banks through a relocation, or spray while hovering.
    if(!distance)return
    if(speed<.08||speed>60||distance>Math.max(.22,dt*65)){
      last.carry=0
      return
    }
    const tx=dx/distance,tz=dz/distance
    const step=Math.max(radius*.19,speed*.042,.065)
    const settings=state.settings
    let travelled=step-Math.min(step,last.carry)
    for(;travelled<=distance;travelled+=step){
      const back=distance-travelled
      const px=x-back*tx,pz=z-back*tz
      if(!wet(px,pz)){last.carry=0;return}
      const local=flowAt(settings,px,pz)
      const vx=local.x,vz=local.z
      // The jets leave along the hull axis even when the stern swings
      // sideways. Deriving this axis from a single frame amplifies yaw jitter.
      state.marks.push([px,pz,velocity!==undefined?key[2]:tx,velocity!==undefined?key[3]:tz,radius,speed,strength,dt*back/distance,vx,vz,+hull])
    }
    last.carry=distance+step-travelled
  }
  function bodyTrail(body,dt){
    const fraction=body.submerged
    if(fraction<=.02||fraction>=.98){previous.delete(body);state.light?.forget(body);return}
    trace(body,body.x,body.z,clamp(body.radius,.05,16),4*fraction*(1-fraction),dt)
  }
  function step(dt,field,bodies,floating,sourceDt=dt,time=0,eye=null){
    const s=state.settings
    // A paused host can attach, remove or reposition a body without
    // advancing its clock. Refresh contact positions but leave history alone.
    const still=dt===0&&s.area==='tank'&&s.contactFoam>0
    if(state.light&&dt>0){
      const light=state.light
      light.begin(dt)
      const demo=sailCourse(s,time)
      if(demo)light.move('boat',demo.x,demo.z,demo.r,1,dt,'boat')
      if(eye&&eye[1]<.2&&eye[1]>-s.bedDepth)light.move('swimmer',eye[0],eye[2],.57,1,dt,'swimmer')
      const h=field.userWake||field.vessel
      if(h&&!demo){
        const [x,z,u,v]=h.frame,r=(h.beam||7.5*(h.scale||1))*.5,run=14*(h.scale||1)
        light.move('boat',x-run*u,z-run*v,r,1,field.userWake?sourceDt:dt,'boat',Math.abs(h.state.speed))
      }
    }
    if((!(dt>0)&&!still)||s.physics==='off')return
    state.count=0
    if(!state.light&&!s.wakeTrail&&!(s.area==='tank'&&s.contactFoam))return
    const marks=state.marks
    let count=0
    if(!still){
      for(const m of marks)if((m[7]+=dt)<s.wakeDuration)marks[count++]=m
      marks.length=count
    }
    const hull=field.userWake||field.vessel
    // A new wrapper is published each frame. The underlying frame is stable.
    if(primary!==hull?.frame){
      if(primary)previous.delete(primary)
      primary=hull?.frame
    }
    const hullDt=field.userWake?sourceDt:dt
    if(hull&&hullDt>0){
      const {frame:[x,z,dx,dz],scale=1}=hull
      const aft=14*scale
      trace(primary,x-dx*aft,z-dz*aft,clamp((hull.beam||7.5*scale)*.5,.05,16),1,hullDt,hull.state.speed)
    }
    for(const b of bodies)bodyTrail(b.body||b,dt)
    if(floating)for(const {body} of floating.values())bodyTrail(body,dt)
    // Host positions advance once per frame. Reading them on each internal
    // solver substep would overestimate velocity and reject ordinary motion.
    if(sourceDt>0||still)for(const entry of sources){
      const p=typeof entry.position==='function'?entry.position():entry.position
      if(!p||![p.x,p.z].every(Number.isFinite)||p.y!==undefined&&!Number.isFinite(p.y)){
        previous.delete(entry);state.light?.forget(entry.id??entry);continue
      }
      const immersion=p.y===undefined?1:1-Math.abs(p.y-height(p.x,p.z))/entry.radius
      trace(entry,p.x,p.z,entry.radius,entry.strength*Math.min(1,immersion*2.4),sourceDt)
    }
    if(still)return
    if(marks.length>limit)marks.splice(0,marks.length-limit)
    state.revision++
    if(!marks.length)state.cache=null
  }
  return {add,sync,step,clear,
    touch:(x,z,p)=>state.light?.touch(x,z,p),
    snapshot:()=>({...state.marks.length&&{trails:state.marks.map(row=>row.slice())},...state.light?.marks.length&&{light:state.light.marks.map(row=>row.slice())}}),
    restore(rows,light){clear();if(rows)state.marks=readTrails(rows);state.light?.restore(light)},
    dispose(){disposed=true;clear();sources.clear()}}
}

// Soft compact footprints combined by max so frame rate and the density of
// samples along a turn cannot increase brightness. RGBA8 is filterable even
// on WebGL devices without floating point render targets.
function stamp(map,x,z,radius,channel,energy){
  if(energy<.003)return
  const {size,data}=map
  const r=Math.max(1.55,radius)
  const start=Math.max(1,Math.ceil(x-r)),end=Math.min(size-2,Math.floor(x+r))
  const last=Math.min(size-2,Math.floor(z+r)),inv=1/(r*r)
  const gain=255*Math.min(1,energy)
  for(let y=Math.max(1,Math.ceil(z-r));y<=last;y++){
    const h=1-(y-z)*(y-z)*inv
    let index=4*(y*size+start)+channel
    for(let i=start;i<=end;i++,index+=4){
      const f=h-(i-x)*(i-x)*inv
      if(f>0)data[index]=Math.max(data[index],gain*f*f)
    }
  }
}
function planing(speed,hull){
  const rate=hull?clamp((speed-3)/5,0,1):1
  return rate*rate*(3-2*rate)
}
export function trailMap(field,quality){
  const state=field.trails
  if(!state?.marks.length)return null
  const {marks,revision,settings:s}=state
  if(!s.wakeTrail||s.physics==='off')return null
  const size=budgets[quality]||budgets.balanced
  let map=state.cache
  if(map?.size!==size){
    map=state.cache={size,data:new Uint8Array(size*size*4),version:0,box:[0,0,0,0]}
  }
  const {wakeDuration:life,wakeDrift:drift,wakeSpread:spread,wakeSplit:split,kelvinWake:arms=1}=s
  if(map.revision===revision&&map.life===life&&map.drift===drift&&map.spread===spread&&map.split===split&&map.arms===arms)return map
  Object.assign(map,{revision,life,drift,spread,split,arms})
  map.data.fill(0)
  let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity,pass=0
  const newest=marks[marks.length-1]
  // Work in one local patch. A distant teleport must not lower the
  // resolution of nearby foam or draw a streak across the gap.
  for(const m of marks){
    const [x,z,,,r,speed,,age,vx,vz,hull]=m
    if(age>=life||Math.abs(x-newest[0])>192||Math.abs(z-newest[1])>192)continue
    if(age>=life*(.51+.49*planing(speed,hull)))continue
    const px=x+vx*age*drift,pz=z+vz*age*drift
    const pad=2*r+Math.min(28*r,age*speed)*Math.max(.40*arms,.22*spread*(.14+.86*arms))
    x0=Math.min(x0,px-pad);x1=Math.max(x1,px+pad)
    z0=Math.min(z0,pz-pad);z1=Math.max(z1,pz+pad)
    if(hull)pass=Math.max(pass,age)
  }
  // Quantize scale and origin in texels to stabilize the pattern on a pan.
  if(!Number.isFinite(x0)){state.cache=null;return null}
  const span=2**(Math.ceil(Math.log2(Math.max(6,x1-x0,z1-z0)*1.06)*4)/4)
  const k=size/span
  const left=Math.floor((x0+x1-span)*.5*k)/k,back=Math.floor((z0+z1-span)*.5*k)/k
  map.box=[left,back,1/span,Math.min(1,pass/1.3)]
  for(const m of marks){
    const [x,z,tx,tz,r,speed,power,age,vx,vz,hull]=m
    if(age>=life||Math.abs(x-newest[0])>192||Math.abs(z-newest[1])>192)continue
    // The parcel remembers the speed that made it, even if the helm
    // stops. Use a fraction of the author-selected lifetime at idle.
    const fast=planing(speed,hull)
    const u=age/(life*(.51+.49*fast))
    if(u>=1)continue
    const ageCurve=hull?u*(1-.64*fast*(1-u)):u
    const fade=(1-ageCurve)**2*(1+2*ageCurve)
    const drive=Math.min(1,speed/(hull?6:2.2))*power
    const a=(x+vx*age*drift-left)*k-.5,b=(z+vz*age*drift-back)*k-.5
    const width=r*k,distance=Math.min(28*width,speed*k*age)
    const run=distance*spread*(.14+.86*arms)
    const seed=(hull?.35:.13)+.15*split
    const slot=width*seed*arms+run*(hull?.052:.095)
    const brush=width*(hull?.45:.95)*(.82+.18*arms)+run*(hull?.133-.081*fast:.19)
    const fan=arms*((hull?1.21:.67)*width+distance*Math.SQRT1_2*.5)
    const tip=(hull?.29:.66)*width+.039*run
    // Vortices drift out of phase along the two sides. Dissipate the
    // narrow diverging ridges sooner than the cloud of air in the middle.
    const swirl=width*.11*Math.sin((.63*x+.94*z)/r+age*.75)
    for(const side of [-1,1]){
      const curl=swirl*side
      // Break the old prop wash into scalloped filaments in release
      // coordinates. The connected pressure arms fade independently.
      const filament=hull?Math.sin(.59*x+.73*z+side*2.6+.4*age)+.58*Math.sin(1.05*x-.85*z+side+.3*age):0
      const torn=fast*Math.min(1,3.8*u)
      const shoulder=slot*side+swirl+brush*.31*torn*filament
      const edge=fan*side+2*swirl
      stamp(map,a+tz*shoulder,b-tx*shoulder,brush,0,drive*fade*(1-(hull?.66-.34*fast:.66)*u)*(.92+curl/width)*Math.max(.11,1+.78*torn*filament))
      if(arms)stamp(map,a+tz*edge,b-tx*edge,tip,2,arms*drive*fade*(1-u)*(.91-1.5*curl/width))
    }
    stamp(map,a,b,width*.89+.151*run,1,drive*fade)
    stamp(map,a,b,width*1.1+.17*run,3,drive*fade*(1-u)*(1-u))
  }
  map.version++
  return map
}
