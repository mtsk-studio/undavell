import {buildVessel,halfBeam} from './trawler.js'
import {sample,rad} from './surface.js'
import {shoreProfile} from './bathymetry.js'

// Five waterline stations on the moored sailboat. Sample across the
// beam as well as along the keel so a single short ripple cannot roll
// the whole mast. Both renderers consume the same rigid transform.
export function mooring(field,t,ride){
  const {x=-15.3,z=58.5,a=.227}=field.course||{},c=Math.cos(a),s=Math.sin(a)
  const station=(u,v)=>ride?sample(field,x+c*u-s*v,z+s*u+c*v,t).height:0
  const left=station(-2.75,0),right=station(2.75,0)
  const near=station(0,-.87),far=station(0,.87)
  const y=.32*station(0,0)+.17*(near+far+left+right)
  const pitch=Math.atan2(right-left,5.5),roll=Math.atan2(far-near,1.74)
  const cp=Math.cos(pitch),sp=Math.sin(pitch),cr=Math.cos(roll),sr=Math.sin(roll)
  return {origin:[x,y,z],basis:[c*cp,sp,s*cp,
    -c*sp*cr+s*sr,cp*cr,-s*sp*cr-c*sr,
    -c*sp*sr-s*cr,cp*sr,-s*sp*sr+c*cr]}
}

const vessels=[]
export function trawler(cinematic=false,reverseMarks=false){
  const index=(cinematic?1:0)+(reverseMarks?2:0)
  return vessels[index]??=buildVessel(cinematic,reverseMarks)
}

// Only the built-in trawler follows the optional offshore limit.
// External wake sources and host-controlled hulls own their navigation.
export function voyage(){
  let travelled=0,dx=0,dz=0,custom=null
  // A host may drive the same disturbance with its own mesh. One source per
  // surface, expressed in metres and degrees, +Z forward at heading zero.
  function setWake(source){
    if(source===null){custom=null;return}
    const {x,z,heading,speed,length=28}=source
    if(![x,z,heading,speed,length].every(Number.isFinite)||length<2||length>112||speed<0||speed>60)
      throw new RangeError('Expected a finite wake position, heading, speed (0–60 m/s) and length (2–112 m)')
    custom??={frame:new Float32Array(4),state:{},scale:1}
    const a=heading*rad
    custom.frame[0]=x;custom.frame[1]=z;custom.frame[2]=Math.sin(a);custom.frame[3]=Math.cos(a)
    custom.state.speed=speed
    custom.scale=length/28
  }
  const state={x:0,z:0,heading:0,speed:0,distance:0,turnRate:0,finished:false}
  const frame=new Float32Array(4)
  const limit=(v,lo,hi)=>Math.max(lo,Math.min(hi,v))
  let drive=null,contactTime=0
  // Manual and cruise navigation share a helm. The original showcase route
  // stays suspended so leaving the helm restores the original camera shot.
  function helm(input,cfg){
    if(input===null){drive=null;contactTime=0;return}
    if(!input||typeof input!=='object'||Array.isArray(input)||
      Object.keys(input).some(key=>!['manual','view','rudder','throttle'].includes(key)))
      throw TypeError('Expected a helm command or null')
    const next={view:'chase',manual:true,throttle:state.speed/12,rudder:0,...drive,...input}
    if(!['chase','bridge','deck','bow','free'].includes(next.view)||typeof next.manual!=='boolean'||
       !Number.isFinite(next.throttle)||next.throttle<0||next.throttle>1||
       !Number.isFinite(next.rudder)||Math.abs(next.rudder)>1)
      throw RangeError('Invalid helm view or control value')
    if(!next.manual){
      next.rudder=0
      if(input.throttle===undefined&&input.manual===false&&!next.throttle)next.throttle=(cfg.shipSpeed||5.8)/12
    }
    drive=next
  }
  // First-order yaw response. The rudder loses authority at low speed.
  // Engine and hull drag act continuously across keyboard, touch and API use.
  function steer(cfg,dt){
    const hull=state
    const n=Math.ceil(dt*60)
    for(let i=0;i<n;i++){
      const h=dt/n
      const heading=hull.heading*rad
      // Propeller wash keeps the rudder working against a rock at low
      // forward speed. The helm is always free to turn out of contact.
      const flow=Math.max(hull.speed,6.5*drive.throttle*contactTime)
      const desired=drive.rudder*flow/38
      hull.turnRate+=(desired-hull.turnRate)*-Math.expm1(-h*(.39+.038*hull.speed))
      const target=12*drive.throttle/(1+.85*Math.abs(hull.turnRate))
      const acceleration=(target-hull.speed)*(target>hull.speed?.29:.21)
      hull.speed+=h*limit(acceleration,-1.4,1.12)
      if(hull.speed<.008&&!target){hull.speed=0;hull.turnRate=0}
      const turn=hull.turnRate*h
      const drift=heading+turn*.5-hull.turnRate*.62
      const s=Math.sin(drift),c=Math.cos(drift)
      const room=courseRoom(cfg,hull.x,hull.z,s,c)
      // Brake toward the perimeter without cancelling the rudder. Only
      // the outgoing direction is restricted, even if the limit shrinks.
      hull.finished=room<.001
      if(room<60)hull.speed=hull.finished?0:Math.min(hull.speed,Math.sqrt(2.8*room),room/h)
      const move=hull.speed*h
      hull.x+=s*move
      hull.z+=c*move
      hull.heading=(hull.heading+turn/rad)%360
      const hit=cfg.land?slide(hull,hull.heading):0
      // Contact is intermittent when the bow pivots. Let wash decay
      // between hits instead of dropping all steering on the next step.
      contactTime=hit>0||hull.finished?1:Math.max(0,contactTime-h)
      if(hit>0)hull.speed*=Math.sqrt(Math.max(0,1-hit*hit))
      hull.distance+=hull.speed*h
    }
  }
  function publish(field){
    const a=state.heading*rad
    frame[0]=state.x;frame[1]=state.z;frame[2]=Math.sin(a);frame[3]=Math.cos(a)
    field.vessel={frame,state}
    return state
  }
  function advance(cfg,field,dt=0){
    const offshore=cfg.scene==='ocean'&&cfg.area!=='tank'
    const active=offshore&&cfg.area==='infinite'&&cfg.boat&&(cfg.mode==='complete'||cfg.mode==='current')
    field.userWake=!active&&cfg.area!=='tank'&&cfg.physics!=='off'?custom:null
    if(!active||cfg.physics==='off'||cfg.mode!=='complete'){drive=null;contactTime=0}
    if(!active){
      field.vessel=null
      return null
    }
    if(drive){
      if(!cfg.sailingLimit||!cfg.land)state.finished=false
      steer(cfg,dt)
      return publish(field)
    }
    state.turnRate=0
    const speed=cfg.physics==='off'?0:cfg.shipSpeed
    const step=speed*dt
    const a=cfg.heading*rad,s=Math.sin(a),c=Math.cos(a)
    let x=cfg.shipX+dx,z=cfg.shipZ+dz,rate=speed
    let room=courseRoom(cfg,x,z,s,c)
    // Split long playback steps too, so a seek never tunnels through a
    // sea stack. With no obstruction the course is an exact straight line.
    if(cfg.land&&step>0&&nearIslands(x,z,step)){
      let remaining=step
      const point={x,z}
      while(remaining>0&&room>.000001){
        // Outside the archipelago skip straight to the nearest possible
        // contact. A course heading away from it takes just one step.
        const u=point.x-bounds.x,v=point.z-bounds.z
        const gap=Math.hypot(u,v)-bounds.radius
        const request=gap>0&&u*s+v*c>=0?remaining:Math.min(remaining,Math.max(1.5,gap))
        const delta=brakingDistance(room,request)
        const px=point.x,pz=point.z
        point.x+=s*delta
        point.z+=c*delta
        const hit=slide(point,cfg.heading)
        const fraction=hit>0?Math.min(1,Math.hypot(point.x-px,point.z-pz)/delta):1
        rate=speed*fraction
        travelled+=delta*fraction
        remaining-=request
        if(fraction<.00001)break
        // A slide changes the course line. Recheck the remaining travel
        // before a large playback seek can cross the far side.
        room=hit>0?courseRoom(cfg,point.x,point.z,s,c):Math.max(0,room-delta)
      }
      dx=point.x-cfg.shipX;dz=point.z-cfg.shipZ
      x=point.x;z=point.z
    }else{
      const distance=brakingDistance(room,step)
      travelled+=distance
      dx+=s*distance
      dz+=c*distance
      room-=distance
      x=cfg.shipX+dx;z=cfg.shipZ+dz
    }
    if(room<brakingRun)rate*=Math.sqrt(Math.max(0,room/brakingRun))
    const finished=room<.00001
    Object.assign(state,{x,z,heading:cfg.heading,speed:finished?0:rate,distance:travelled,finished})
    return publish(field)
  }
  return {advance,setWake,helm,get navigation(){return drive},
    get route(){return {travelled,dx,dz}},
    restore(route){travelled=route.travelled;dx=route.dx;dz=route.dz;drive=null;contactTime=0},
    reset(){travelled=dx=dz=0;drive=null;contactTime=0}}
}

export function pose(cfg,field,t,entry){
  const ship=field.vessel?.state
  const {sin,cos}=Math,a=(ship?.heading??cfg.heading)*rad,s=sin(a),c=cos(a)
  const x=ship?.x??cfg.shipX,z=ship?.z??cfg.shipZ
  const {y,pitch,roll}=waterplane(cfg,field,t,x,z,a,28,8.38,entry)
  // A displacement hull settles a little under power. Centripetal acceleration
  // produces a small outward heel, limited in sharp turns.
  const speed=cfg.physics==='off'?0:ship?.speed||0,gravity=cfg.gravity||9.81
  const heel=roll+Math.atan2(speed*(ship?.turnRate||0),gravity)*.27
  const load=Math.min(1,speed*speed/(gravity*14))
  const trim=pitch+.013*load
  const r=sin(heel),q=cos(heel),b=sin(trim),p=cos(trim)
  return {origin:[x,y-(cfg.draft??1.05)-.17*load,z],basis:[c*q-s*b*r,p*r,-s*q-c*b*r, -c*r-s*b*q,q*p,s*r-c*b*q, s*p,b,c*p]}
}

// Use the exact station widths from the visible Kestrel hull. The narrower
// bow shifts the centre of flotation aft.
const widths=halfBeam
const area=widths.reduce((sum,w)=>sum+w,0)
const center=widths.reduce((sum,w,i)=>sum+w*(2*i-13),0)/area
const foreMoment=widths.reduce((sum,w,i)=>sum+w*((2*i-13-center)**2+1/3),0)
const sideMoment=widths.reduce((sum,w)=>sum+w**3/3,0)

// One vec4 per station, stern to bow. XY hold the actual port and
// starboard water elevations, ZW the corresponding hull waterline in
// world metres. Their difference is immersion relative to the moving hull.
// Unlike buoyancy, the visible seam includes the vessel's pressure field.
export function hullProfile(field,t,transform,draft,length=28,beam=8.38){
  const {origin,basis}=transform
  const profile=new Float32Array(4*widths.length)
  const widthScale=beam/8.38,span=length/28
  const x=origin[0]+draft*basis[3],y=origin[1]+draft*basis[4],z=origin[2]+draft*basis[5]
  for(let i=0;i<widths.length;i++){
    const u=widths[i]*widthScale,v=(2*i-13)*span
    const cx=x+v*basis[6],cy=y+v*basis[7],cz=z+v*basis[8]
    const dx=u*basis[0],dy=u*basis[1],dz=u*basis[2]
    profile[4*i]=sample(field,cx-dx,cz-dz,t).height
    profile[4*i+1]=sample(field,cx+dx,cz+dz,t).height
    profile[4*i+2]=cy-dy
    profile[4*i+3]=cy+dy
  }
  return profile
}

// The transom is a full-width face, not a blend of the last two sides.
// Sample across it in ship space so a crossing breaker can pass under
// one corner without lifting the wet line on the opposite corner.
export function sternProfile(field,t,{origin,basis},draft,out=new Float32Array(26)){
  const x=origin[0]+draft*basis[3]-14.25*basis[6]
  const y=origin[1]+draft*basis[4]-14.25*basis[7]
  const z=origin[2]+draft*basis[5]-14.25*basis[8]
  for(let i=0;i<13;i++){
    const u=(i-6)*.6
    out[2*i]=sample(field,x+u*basis[0],z+u*basis[2],t).height
    out[2*i+1]=y+u*basis[1]
  }
  return out
}

// The area mean of cos(k*x) and first moment of sin(k*x) over a strip,
// q = wavenumber times half span. Series avoid cancellation near broadside.
const mean=q=>Math.abs(q)<.001?1-q*q/6:Math.sin(q)/q
const moment=(q,m)=>Math.abs(q)<.001?q*(1/3-q*q/30):(m-Math.cos(q))/q

// Steady-state response of a damped oscillator to a travelling wave.
// r is signed encounter frequency / natural frequency. A fraction of the
// drag follows the moving water. The quadrature term yields a phase lag
// without storing previous frames, so seeks and variable frame rates agree.
function respond(force,quadrature,r,damping,entrained){
  const k=1-r*r,b=2*damping*r
  return ((k+entrained*b*b)*force+b*(1-entrained*k)*quadrature)/(k*k+b*b)
}

function stripForces(along,across,theta,out,index,edges){
  const longitudinal=mean(along),first=moment(along,longitudinal)
  let h=0,hq=0,p=0,pq=0,r=0,rq=0
  for(let j=0;j<widths.length;j++){
    const half=widths[j],station=2*j-13,arm=station-center
    const angle=theta+station*along
    const si=Math.sin(angle),co=Math.cos(angle)
    const cross=across*half,lateral=mean(cross)
    const weight=half*lateral,pressure=weight*longitudinal
    const lever=moment(cross,lateral)
    const side=half*half*longitudinal*lever
    if(edges){
      // Reuse the strip quadrature to recover both edges without
      // evaluating two more wave phases at every sample on the hull.
      const sn=cross*lateral,cs=lateral-cross*lever,k=index+6+j*4
      out[k]=co*cs+si*sn
      out[k+1]=si*cs-co*sn
      out[k+2]=co*cs-si*sn
      out[k+3]=si*cs+co*sn
    }
    h+=pressure*si
    hq+=pressure*co
    p+=arm*pressure*si+weight*first*co
    pq+=arm*pressure*co-weight*first*si
    r+=side*co
    rq-=side*si
  }
  out[index]=h;out[index+1]=hq
  out[index+2]=p;out[index+3]=pq
  out[index+4]=r;out[index+5]=rq
}

// Each FFT band has constant wave numbers. Store the strip integrals at
// zero phase for a given hull and heading. Changes of speed and stability
// modify the oscillator response without invalidating the integrals.
const hullTransfers=new WeakMap()
// Section stations in metres measured from the hull pivot along +Z.
// Fit the free surface under both rails with waterplane-area weighting.
// Inclination stays independent of a varying beam and asymmetric stations.
export function hullSections(input,length,beam){
  if(input==null)return null
  if(!Array.isArray(input)||input.length<2||input.length>16)throw RangeError('Use 2–16 hull sections')
  return Array.from(input,([z,width],i)=>{
    if(!Number.isFinite(z)||Math.abs(z)>length/2||!Number.isFinite(width)||width<=0||width>beam||(i&&z<=input[i-1][0]))
      throw RangeError('Use increasing keel stations within the hull and a positive width up to its beam')
    const span=((input[i+1]?.[0]??z)-(input[i-1]?.[0]??z))*.5
    return [z,width*.5,span*width]
  })
}
export function sectionPlane(field,t,x,z,a,sections,wet){
  const c=Math.cos(a),s=Math.sin(a)
  let n=0,mid=0,sum=0,zz=0,xx=0,zy=0,xy=0
  for(const [u,r,w] of sections){
    const px=x+s*u,pz=z+c*u
    if(!wet(px,pz))continue
    const star=sample(field,px+c*r,pz-s*r,t).height
    const port=sample(field,px-c*r,pz+s*r,t).height
    const h=(star+port)*.5
    n+=w;mid+=w*u;sum+=w*h
    zz+=w*u*u;xx+=w*r*r;zy+=w*u*h;xy+=.5*w*(star-port)*r
  }
  if(!n)return null
  const slope=(zy-sum*mid/n)/Math.max(.000001,zz-mid*mid/n)
  return {y:(sum-slope*mid)/n,pitch:Math.atan(slope),roll:Math.atan(xy/xx)}
}
export function waterplane(cfg,field,t,x,z,a,length,beam,entry){
  if(entry)entry.fill(0)
  if(cfg.physics==='off')return {y:0,pitch:0,roll:0}
  const c=Math.cos(a),s=Math.sin(a),w=Math.max(.001,beam/8.38),l=length/28
  const {waves,phase,impacts}=field
  const speed=field.vessel?.state.speed??field.userWake?.state.speed??0
  const damping=.54+.46*(cfg.stability??1)
  // Approximate inertia including added water, divided by hydrostatic
  // stiffness. These are three different time scales, in seconds.
  const g=cfg.gravity,draft=(cfg.draft??1.05)*l
  const heaveTime=Math.sqrt((.36*beam+.63*draft)/g)
  const pitchTime=Math.sqrt((.091*length+.68*draft)/g)
  const rollTime=Math.sqrt((.97*beam+.74*draft)/g)
  let lift=0,trim=0,heel=0
  let rise=0,nose=0,bank=0
  const fft=field.fft,inertia=fft?.hullModes?cfg.hullInertia??0:0
  // Resolve the focused part of the wind swell on both rails. Filter
  // its two phase components through the same damped response before
  // tightening the crest. No resimulation, frame history or wake feedback.
  const bands=inertia?fft.hullModes():null
  const ridge=inertia&&fft.ridge?.[2]?fft.ridge:null
  const load=ridge?new Float64Array(8*widths.length):null
  const stride=entry||ridge?6+4*widths.length:6
  // Differentiate the same damped response with respect to time. A boat
  // riding a long wave should see almost no vertical impact at either rail.
  function apply(table,j,si,co,amp,encounter,k){
    const h=table[j]*co+table[j+1]*si,hq=table[j+1]*co-table[j]*si
    const p=table[j+2]*co+table[j+3]*si,pq=table[j+3]*co-table[j+2]*si
    const r=table[j+4]*co+table[j+5]*si,rq=table[j+5]*co-table[j+4]*si
    lift+=amp*respond(h,hq,encounter*heaveTime,.59*damping,.45)
    trim+=amp*respond(p,pq,encounter*pitchTime,.54*damping,.36)
    heel+=amp*respond(r,rq,encounter*rollTime,.37*damping,.16)
    if(!entry)return
    const rate=-encounter*amp
    rise+=rate*respond(hq,-h,encounter*heaveTime,.59*damping,.45)
    nose+=rate*respond(pq,-p,encounter*pitchTime,.54*damping,.36)
    bank+=rate*respond(rq,-r,encounter*rollTime,.37*damping,.16)
    // Smooth the incident velocity over the footprint of a bow sheet.
    // Centimetre chop makes wet paint sparkle but cannot lift the sheet.
    const force=rate/(1+(.34*l*k)**2)
    for(let i=0;i<2*widths.length;i++){
      const m=j+6+2*i
      entry[i]+=force*(table[m]*co-table[m+1]*si)
    }
  }
  function loadRidge(table,j,si,co,amp,encounter,k,projection){
    // Reject chop below a strip width. The dynamic response carries a
    // phase delay, including when the ship overtakes a travelling wave.
    const r=encounter*heaveTime
    const gain=amp*Math.min(1,(1.6-k*l)*2)/(1+(.96*l*k)**4)
    const a=gain*respond(1,0,r,.59*damping,.45)
    const b=gain*respond(0,1,r,.59*damping,.45)
    const c=a*co-b*si,s=a*si+b*co
    for(let i=0;i<load.length;i+=4){
      const m=j+6+i/2
      const h=table[m]*s+table[m+1]*c,q=table[m]*c-table[m+1]*s
      load[i]+=h
      load[i+1]+=q*projection+.14*h
      load[i+2]-=q*encounter
      load[i+3]+=(h*projection-.14*q)*encounter
    }
  }
  // Integrate each incident wave over rectangular transverse strips. This
  // rejects wavelengths shorter than the hull without aliasing point probes.
  // The vessel's own pressure field and wake never enter the forcing.
  function integrate(waves,phase,gain,cache=false,m=null){
    if(!gain)return
    const saved=cache&&hullTransfers.get(waves)
    const reuse=saved&&saved.a===a&&saved.w===w&&saved.l===l&&saved.stride===stride&&saved.x===m?.x&&saved.z===m?.z
    const table=cache&&saved?.stride===stride?saved.table:new Float64Array(cache?waves.length/4*stride:stride)
    if(cache&&!reuse)hullTransfers.set(waves,{a,w,l,stride,table,x:m?.x,z:m?.z})
    for(let i=0;i<waves.length;i+=4){
      const dx=waves[i],dz=waves[i+1],k=waves[i+2],amp=waves[i+3]*gain
      if(!amp)continue
      // Linearise the slowly varying phase over the waterplane, including
      // its spatial derivative in the boat's encounter frequency.
      const gx=m?dx*m.xx+dz*m.zx:dx,gz=m?dx*m.xz+dz*m.zz:dz
      const along=k*(gx*s+gz*c)*l,across=k*(gx*c-gz*s)*w
      const theta=k*(dx*(m?m.x:x)+dz*(m?m.z:z))+phase[i/2+1]-phase[i/2]*t
      const encounter=phase[i/2]-speed*along/l
      const j=cache?i/4*stride:0
      if(!reuse)stripForces(along,across,cache?0:theta,table,j,entry||ridge)
      const si=cache?Math.sin(theta):0,co=cache?Math.cos(theta):1
      apply(table,j,si,co,amp,encounter,k)
      if(cache&&ridge&&k*l<1.6)
        loadRidge(table,j,si,co,amp*(waves===bands[0].waves?1:.42),encounter,k,fft.orbit*(dx*ridge[0]+dz*ridge[1]))
      if(!cache&&cfg.hullInertia>0&&field.crestShape&&k*l<1.4){
        // The displaced long waves have narrower crests than troughs.
        // Project their bound second harmonic onto the same waterplane.
        // Inverting the orbital offset adds half of k*a*drift to it.
        // Only the low-frequency projection of a sharpened shoulder
        // can lift a 28 m hull. Higher terms wash across its waterline.
        const shoulder=field.pinch&&i<60?.11879592*field.pinch:0
        const bound=Math.min(.14,field.crestShape*k*amp)+.5*field.drift*k*amp+shoulder
        const gain=cfg.hullInertia*bound*Math.min(1,(1.4-k*l)*2)
        stripForces(2*along,2*across,2*theta-Math.PI/2,table,0,entry)
        apply(table,0,0,1,amp*gain,2*encounter,2*k)
      }
    }
  }
  integrate(waves,phase,1)
  // With inertia enabled, the wind bands encounter the moving boat at
  // their own frequencies. No prior-frame state or extra FFT is needed.
  if(bands){
    const m=fft.variation?fft.domain(x,z):null
    for(let i=0;i<bands.length;i++){
      integrate(bands[i].waves,bands[i].phase,inertia*fft.amplitude[i],true,m)
    }
  }
  if(ridge){
    // Only add the excess over the linear solution. Integrate the
    // pressure linearly across each section (moment arm = beam/6).
    // Differentiate the same lift so impacts use the moving hull speed.
    const gain=ridge[2],e=ridge[3]
    for(let i=0;i<load.length;i+=4){
      const h=load[i]
      if(h<=0)continue
      const q=load[i+1],d=Math.sqrt(q*q+e*e),b=Math.sqrt(h*h+e*e),r=Math.sqrt(h*h+d*d)
      const station=i>>3,half=widths[station]
      const arm=2*station-13-center,side=(i&4?1:-1)*half/3
      const weight=.5*half*gain
      const force=weight*(r-d-.59*(b-e))
      lift+=force
      trim+=arm*force
      heel+=side*force
      if(entry){
        const rate=weight*(h*(1/r-.59/b)*load[i+2]+q*(1/r-1/d)*load[i+3])
        rise+=rate
        nose+=arm*rate
        bank+=side*rate
      }
    }
  }
  // Integrate transient ripples separately at two transverse quadrature
  // points per strip. A tap on one side should also roll a small boat.
  const probes=fft&&inertia<1
  const splashes=impacts?.some((v,i)=>i%4===2&&t>=v&&t-v<=4)
  if(probes||splashes){
    if(probes)fft.update(t)
    const rings={waves:[],drift:0,gravity:g,impacts}
    for(let j=0;j<widths.length;j++){
      const half=widths[j],station=2*j-13,u=half/Math.sqrt(3),v=station*l
      const h=side=>{
        const px=x+s*v+c*w*side,pz=z+c*v-s*w*side
        const wave=probes?(1-inertia)*fft.sample(px,pz).height:0
        return splashes?wave+sample(rings,px,pz,t).height:wave
      }
      const star=h(u),port=h(-u),pressure=half*(star+port)*.5
      lift+=pressure
      trim+=pressure*(station-center)
      heel+=half*u*(star-port)*.5
    }
  }
  if(field.shore){
    // First order change across the waterplane. This keeps the filtered
    // heave and the pitch/roll response when crossing a sloping shelf.
    const a=shoreProfile(field.shore,x,z)
    if(a){
      const avg=lift/area
      trim=trim*a[0]+avg*foreMoment*l*(a[1]*s+a[2]*c)
      heel=heel*a[0]+avg*sideMoment*w*(a[1]*c-a[2]*s)
      lift*=a[0]
      if(entry){
        rise*=a[0];nose*=a[0];bank*=a[0]
        for(let i=0;i<entry.length;i++)entry[i]*=a[0]
      }
    }
  }
  const pitch=Math.atan2(trim,foreMoment*l),roll=Math.atan2(heel,sideMoment*w)
  const y=lift/area-center*l*Math.sin(pitch)
  if(entry){
    const cp=Math.cos(pitch),cr=Math.cos(roll)
    const dp=nose*cp*cp/(foreMoment*l),dr=bank*cr*cr/(sideMoment*w)
    const lateral=cr*cp*dr-Math.sin(roll)*Math.sin(pitch)*dp
    for(let i=0;i<widths.length;i++){
      const vertical=rise/area+(2*i-13-center)*l*cp*dp
      const side=widths[i]*w*lateral
      entry[2*i]-=vertical-side
      entry[2*i+1]-=vertical+side
    }
  }
  return {y,pitch,roll}
}

// Finite, navigable skerries. The closed waterline of each mass is shared
// by both mesh resolutions, contact tests and the trailing cameras.
let shores,bounds
function islands(){
  if(shores)return shores
  shores=[]
  const {sin,cos,min,sqrt}=Math
  // The spine of each island is a survey in metres [east, elevation].
  // Vary the width of its two flanks separately. The shared zero-height
  // contours are also the shoreline for vessel and camera contact.
  function ridge(z,width,seed,spine){
    const left=spine[0][0],right=spine.at(-1)[0],x=(left+right)/2
    const stations=[]
    // Keep every break of slope at both resolutions. Fan the transects
    // out from the strait so adjacent headlands retain their own skylines.
    for(let k=1;k<spine.length;k++){
      const [a,h]=spine[k-1],[b,j]=spine[k]
      const count=2*Math.ceil((b-a)/(.0073*z))
      for(let i=k===1?0:1;i<=count;i++){
        const u=a+(b-a)*i/count,peak=h+(j-h)*i/count
        const fade=sqrt(Math.max(0,min(1,(u-left)/width,(right-u)/width)))
        const bend=.115*sin(.072*u+seed)+.037*sin(.19*u+seed*3)+.009*cos(.51*u+seed)
        const centre=z+width*bend*fade
        const span=width*fade*(.94+.059*sin(.153*u+seed)+.13*cos(.047*u+seed)+.027*cos(.49*u))
        // Broad irregular aprons join the seaward ridges into headlands.
        // Keep isolated rocks narrow where the channel forks.
        const apron=width>.075*z?2.08+.47*cos(.039*u+seed)+.22*sin(.092*u-seed):.9
        const front=centre-span,back=centre+span*apron
        const run=peak*(.233+.083*cos(seed+u*.029)+.037*sin(u*.081))
        stations.push({x:u,peak,centre,front,back,run})
      }
    }
    // Talus fans lean towards the channel. Bound the change in run
    // along a slope so even knife-edge notches keep a simple shoreline.
    for(let i=1;i<stations.length;i++){
      const a=stations[i-1],b=stations[i]
      b.run=min(b.run,a.run+.45*(b.x-a.x))
    }
    for(let i=stations.length-2;i>=0;i--){
      const a=stations[i],b=stations[i+1]
      a.run=min(a.run,b.run+.45*(b.x-a.x))
    }
    for(const s of stations)s.run*=-Math.sign(x)
    const rim=stations.map(s=>({x:(s.x+s.run)*s.front/z,z:s.front}))
    for(let i=stations.length-2;i>0;i--){
      const s=stations[i]
      rim.push({x:(s.x+s.run)*s.back/z,z:s.back})
    }
    let extent=0
    for(const v of rim)extent=Math.max(extent,Math.hypot(v.x-x,v.z-z))
    shores.push({x,z,extent,seed,rim,stations})
  }
  // Western divide, high shoulder, then the broken headlands and two tidal spurs.
  ridge(850,87,0.55,[
    [-1166.8,0],[-985.1,51.2],[-839,67.9],[-787.7,64.4],[-758.3,84.6],[-738.8,84.6],[-726.9,78.5],[-714.3,80.2],
    [-710.4,74.1],[-696.9,75.8],[-683.4,67.1],[-655.4,60.9],[-626,72.3],[-615.6,68.8],[-596.6,61.8],[-548.7,85.5],
    [-429.2,60.9],[-300.7,0]])
  ridge(804,83,5.12,[
    [-628.3,0],[-537.5,67.9],[-496,113.3],[-420.6,179.3],[-381.6,196.2],[-350.6,223.5],[-332.1,230.6],[-316.7,244.2],
    [-304.7,236.2],[-299.2,229.8],[-291.8,229],[-287.2,218.7],[-278.9,221.9],[-274.9,217.9],[-258.4,215.5],[-247.1,209.9],
    [-220,202.6],[-215.2,196.2],[-203.7,193.8],[-193.9,188.2],[-187.6,175.2],[-178.8,159.9],[-173.8,159.9],[-169,149.3],
    [-159.9,148.5],[-149.2,140.3],[-127.2,112.5],[-104,94.4],[-89.1,74.5],[-66.6,54.6],[-55.7,43.7],[-33,24.5],
    [-20.3,17.8],[-16.1,0]])
  ridge(615,86,1.92,[
    [-490.3,0],[-456.5,41.2],[-439.3,46.9],[-424.1,62.2],[-414.1,67.2],[-401,71],[-390.6,83.6],[-383.8,89.3],
    [-378.8,97.4],[-371.9,116.8],[-369,121.8],[-365.8,122.4],[-362.2,130.4],[-357.6,132.3],[-350.5,145.9],[-346.1,145.3],
    [-338.4,146.5],[-331.6,155.1],[-326.3,158.8],[-320.7,157.6],[-310.2,152.7],[-296.6,158.8],[-285,163.1],[-277.2,167.4],
    [-266.9,171.7],[-258.6,173.5],[-250.6,169.8],[-242.5,166.2],[-233.5,155.7],[-229.8,152.7],[-224.7,152],[-219.9,144.7],
    [-211.9,140.3],[-205.2,131.1],[-194.7,121.8],[-183,109.3],[-169.7,104.9],[-152,98.1],[-144.6,89.9],[-130,80.5],
    [-118.7,68.5],[-90.8,47.6],[-78.8,31.6],[-48.5,16.8],[-33.1,0]])
  ridge(463,64,2.38,[
    [-496.7,0],[-470.9,21.8],[-440.1,28.6],[-409.2,20.9],[-370.6,10.7],[-337.2,27.6],[-314.7,37.2],[-256.1,61.5],
    [-230.1,71.5],[-218.6,79],[-207.5,80.4],[-201.3,79.9],[-193.4,85.6],[-185.7,85.1],[-176.5,87.9],[-167.2,92.1],
    [-160.9,94.9],[-158,95.9],[-156.1,95.4],[-152.4,91.7],[-148,94],[-146.1,92.1],[-144.7,92.6],[-141.9,89.3],
    [-138.8,80.4],[-136,78.5],[-132.9,69.6],[-132.2,61],[-126,59.1],[-119.7,57.7],[-115.5,53.4],[-109.2,52],
    [-102.6,45.8],[-92.6,40.1],[-78.3,23.3],[-59.6,0]])
  ridge(362,43,0.85,[
    [-326.1,0],[-296.3,9.6],[-276.2,17.2],[-269.7,22.8],[-266.2,24],[-262.7,30.7],[-259.4,34.8],[-257.9,34.8],
    [-256.5,37.8],[-254.2,38.2],[-253.2,42.3],[-249.7,43.4],[-242.9,43.4],[-233.3,46.4],[-223.9,45.6],[-212.4,48.6],
    [-198.7,50.5],[-188.3,53.4],[-175.8,56.4],[-174.2,58.2],[-168.5,59],[-164.7,60.4],[-162.1,60.1],[-159.1,58.2],
    [-156.1,57.9],[-152.1,55.3],[-146.9,53],[-144.1,47.9],[-140.2,42.7],[-131.7,37.8],[-124.2,34.1],[-107.8,26.2],
    [-78.2,9.6],[-64.2,0]])
  ridge(294,42,1.76,[
    [-342.4,0],[-330.9,7.3],[-310.2,15.3],[-297.8,15.9],[-285.4,10.4],[-262.9,5.5],[-247.2,7.6],[-222,14.1],
    [-207.1,19],[-191.7,22.4],[-178.7,28.1],[-171.7,32.7],[-168.4,37.2],[-167.6,39.3],[-164.2,39.9],[-163.2,41.4],
    [-160.8,41.7],[-157.4,40.8],[-156,39.6],[-154.1,39.9],[-150.2,39],[-147.8,38.1],[-143.8,37.2],[-137.2,34.8],
    [-132.9,34.2],[-128.7,32.7],[-127.2,32.7],[-122.9,30.9],[-119.4,28.1],[-116,27.8],[-113,26],[-108.7,24.2],
    [-106.6,24.2],[-101.5,19.9],[-93.9,15.6],[-82,9.8],[-65.5,0]])
  ridge(232,26,2.04,[
    [-239.8,0],[-225.4,7.7],[-217.5,8.4],[-207.9,6],[-199.2,7.7],[-196.3,7.5],[-189.8,9.4],[-180.7,10.4],
    [-172.3,11.6],[-165.1,12.3],[-162.4,13.8],[-158.8,13.1],[-149.6,14.5],[-143.2,16.2],[-140.5,16],[-135.3,14.5],
    [-132.8,11.4],[-126.7,10.6],[-111.3,5.5],[-106.3,0]])
  ridge(192,19,3.67,[
    [-171.1,0],[-167.2,6],[-158.5,8],[-151.7,7.2],[-142.8,7.4],[-138.1,8.4],[-134.5,8.2],[-130.8,9],
    [-129.4,8.6],[-124.9,9.2],[-119.3,8],[-115.6,6.4],[-107.9,0]])
  // The low skerry sits between the straight and returning courses.
  // Leave sea room on both sides, including at the vessel’s turning radius.
  ridge(1110,57,1.87,[
    [45.7,0],[62,6.1],[78.3,20],[91.1,30.5],[94.6,30.5],[97.3,0]])
  // Eastern arête and receding steps down to the low foreland.
  ridge(925,86,3.87,[
    [95.7,0],[98.2,31.2],[108.8,42.7],[118.3,59.1],[128,61],[146.2,71.5],[160.5,83.9],[180,79.2],
    [193.6,75.4],[208,81.1],[223.2,92.5],[231.7,101.1],[242.4,98.2],[249.1,101.1],[256.5,111.5],[266.1,111.5],
    [282.3,118.2],[312,124.8],[381,155],[439.4,176.5],[465.5,172.8],[483.9,168.1],[506.2,164.3],[525.7,158.7],
    [613.4,122.9],[721,77.3],[864.4,0]])
  ridge(727,78,3.14,[
    [81.4,0],[122.3,28.7],[167.7,47.6],[182.6,59.7],[190.1,63.4],[198.1,76.2],[206.9,89.6],[212.1,91.9],
    [227.9,96.3],[233.1,99.3],[238,111.9],[242.4,113.4],[245,126.7],[249.3,132.6],[256.8,134.8],[260.3,140.7],
    [263.5,134.8],[269.2,144.4],[272.7,150.2],[276.1,160.5],[279.8,161.2],[297.3,156.1],[312.6,150.2],[323.4,144.4],
    [336.3,140],[355.4,134.1],[367.8,127.4],[400.7,118.6],[453.1,102.3],[568.1,53.7],[713.9,0]])
  ridge(560,64,4.32,[
    [78.1,0],[100.7,18.2],[117,29.3],[130.9,40.9],[134.9,42.7],[144.2,46.1],[151.2,46.7],[170,47.3],
    [179.2,53.1],[185.7,50.8],[193.3,50.2],[199.1,53.6],[203.5,59.4],[211.7,60],[220.5,58.3],[228.7,59.4],
    [238.3,65.8],[246.3,71.5],[253.6,76.1],[268.8,76.1],[282.3,74.4],[302.3,81.2],[330.3,80.7],[411,53.1],
    [488.6,29.9],[504.8,32.2],[532.4,39.2],[565.5,47.9],[591.8,49],[645.5,25.2],[730.3,0]])
  ridge(433,52,6.5,[
    [80,0],[121.2,15.8],[131,22.6],[149,28],[161.4,35.2],[175.8,38.3],[189.6,43.7],[201.7,47.2],
    [210.7,48.1],[222.6,53],[230.4,59.2],[236,64.1],[238.5,69],[243.8,69.8],[249.9,72.9],[260.9,76.9],
    [264.3,79.5],[268.3,80.4],[275.7,77.3],[286.7,74.7],[296.7,72.9],[306,67.6],[319.6,61.4],[333.2,48.6],
    [335.5,48.1],[340.7,45],[349.5,41.9],[352.5,39.2],[357,39.2],[364.1,35.6],[367.7,36.1],[377.1,32.5],
    [391.8,30.2],[418.7,23.9],[424.4,12.6],[433,0]])
  ridge(348,35,7.65,[
    [86,0],[107.1,7.6],[130.4,12.7],[145.2,16.4],[156.9,24.7],[164.9,26.9],[175.1,33.7],[179.9,39.4],
    [187.7,43.4],[196.9,47.3],[204.2,45.5],[209.6,46.2],[219.7,41.9],[227.6,37.6],[236,36.9],[251.1,39.1],
    [267.8,40.2],[276.2,34.4],[294.3,27.2],[313.6,23.6],[367.8,0]])
  ridge(281,36,2.76,[
    [84,0],[92.4,6.4],[102.1,9],[115.6,11.7],[118.1,14.6],[121.4,14.9],[123.9,18.4],[126.5,18.7],
    [129.1,20.5],[135.2,21.9],[140.7,23.7],[148.9,25.7],[155.5,27.1],[161.7,27.4],[167.5,28.3],[173.7,28.3],
    [178.2,26.9],[182.3,27.7],[192.4,29.5],[199.3,28.6],[205.6,26.3],[213.2,23.4],[227.5,20.7],[231.9,17.8],
    [247.3,14],[268.2,11.7],[283.6,13.7],[294,18.7],[301.2,18.1],[315.1,12.3],[330.1,8.4],[340.6,0]])
  ridge(224,22,3.81,[
    [131.5,0],[136.4,4.1],[139,6.9],[148.6,11.9],[156.1,13],[167.7,14.9],[172.7,14.4],[175.1,13.3],
    [182.9,13.7],[194.7,9.8],[204.1,8.1],[218.3,0]])
  const x=shores.reduce((sum,m)=>sum+m.x,0)/shores.length
  const z=shores.reduce((sum,m)=>sum+m.z,0)/shores.length
  const radius=Math.max(...shores.map(m=>Math.hypot(m.x-x,m.z-z)+m.extent))+16
  bounds={x,z,radius}
  return shores
}

// Support planes enclose the actual coastline and the open approach in
// one convex perimeter. No internal wall between islands or across a bay.
let offshorePlanes
function courseRoom(cfg,x,z,s,c){
  if(!cfg.land||!(cfg.sailingLimit>0))return Infinity
  if(!offshorePlanes){
    const land=islands()
    offshorePlanes=Array.from({length:32},(_,i)=>{
      const u=Math.sin(i*Math.PI/16),v=Math.cos(i*Math.PI/16)
      let reach=40*Math.abs(u)+Math.max(0,160*v)
      for(const mass of land)for(const p of mass.rim)reach=Math.max(reach,u*p.x+v*p.z)
      return {u,v,reach:reach+20} // allow the entire hull to swing around
    })
  }
  let remaining=Infinity
  for(const plane of offshorePlanes){
    const speed=plane.u*s+plane.v*c
    if(speed>1e-8)remaining=Math.min(remaining,(plane.reach+cfg.sailingLimit-plane.u*x-plane.v*z)/speed)
  }
  return Math.max(0,remaining)
}

// Constant deceleration over the final boat length. Integrate in distance
// so a single time seek stops in the same place as continuous playback.
const brakingRun=32
function brakingDistance(room,step){
  if(step<=0||room>=brakingRun+step)return step
  const inside=step-Math.max(0,room-brakingRun)
  const root=Math.sqrt(Math.min(room,brakingRun))-inside/(2*Math.sqrt(brakingRun))
  return room-Math.max(0,root)**2
}

function nearIslands(x,z,reach){
  if(!bounds)islands()
  return (x-bounds.x)**2+(z-bounds.z)**2<=(bounds.radius+reach)**2
}

// Signed distance to the nearest shoreline edge, restricted to the search
// radius. A point beyond the broad phase never has to walk the shoreline.
function shoreContact(x,z,r){
  let best=null
  for(const mass of islands()){
    const limit=mass.extent+r
    if((x-mass.x)**2+(z-mass.z)**2>limit*limit)continue
    const ring=mass.rim
    let inside=false,d2=Infinity,nx=0,nz=0,a=ring[ring.length-1]
    for(const b of ring){
      const u=b.x-a.x,v=b.z-a.z
      if((a.z>z)!==(b.z>z)&&x<a.x+(z-a.z)*u/v)inside=!inside
      const t=Math.min(1,Math.max(0,((x-a.x)*u+(z-a.z)*v)/(u*u+v*v)))
      const dx=x-a.x-u*t,dz=z-a.z-v*t
      const d=dx*dx+dz*dz
      if(d<d2){d2=d;nx=dx;nz=dz}
      a=b
    }
    const gap=Math.sqrt(d2)*(inside?-1:1)
    if(gap>=r||best&&best.gap<=gap)continue
    if(Math.abs(gap)<1e-8){
      const length=Math.hypot(x-mass.x,z-mass.z)||1
      nx=(x-mass.x)/length;nz=(z-mass.z)/length
    }else{nx/=gap;nz/=gap}
    best={gap,nx,nz}
  }
  return best
}

// Overlapping waterplane circles cover the beam and taper at the bow.
// Resolve only the inward component of a step. Tangential motion remains.
const keelDiscs=[[-11,4.52],[-7,4.68],[-3,4.68],[1,4.67],[5,4.36],[8,3.69],[11,2.72],[13,1.55]]
export function islandContact(x,z,heading){
  if(!nearIslands(x,z,0))return null
  let near=false
  for(const m of shores){
    if((x-m.x)**2+(z-m.z)**2<=(m.extent+16)**2){near=true;break}
  }
  if(!near)return null
  const a=heading*rad,s=Math.sin(a),c=Math.cos(a)
  let best=null
  for(const [offset,radius] of keelDiscs){
    const hit=shoreContact(x+s*offset,z+c*offset,radius)
    if(hit){
      const depth=radius-hit.gap
      if(!best||best.depth<depth)best={depth,x:hit.nx,z:hit.nz}
    }
  }
  return best
}

function slide(hull,heading){
  let blocked=0
  const a=heading*rad,s=Math.sin(a),c=Math.cos(a)
  for(let pass=0;pass<6;pass++){
    const hit=islandContact(hull.x,hull.z,heading)
    if(!hit)break
    hull.x+=hit.x*(hit.depth+.0001)
    hull.z+=hit.z*(hit.depth+.0001)
    blocked=Math.max(blocked,-s*hit.x-c*hit.z)
  }
  return Math.min(1,blocked)
}

// Retract an orbit only if real shoreline lies between the eye and hull.
export function clearArm(ship,dx,dz){
  const length=Math.hypot(dx,dz)
  if(length<.01)return 1
  let f=1
  for(const mass of islands()){
    if((ship.x-mass.x)**2+(ship.z-mass.z)**2>(mass.extent+length)**2)continue
    const ring=mass.rim
    let a=ring[ring.length-1]
    for(const b of ring){
      const x=a.x-ship.x,z=a.z-ship.z,u=b.x-a.x,v=b.z-a.z
      const det=dx*v-dz*u
      if(Math.abs(det)>1e-7){
        const t=(x*v-z*u)/det,h=(x*dz-z*dx)/det
        if(t>0&&t<=1&&h>=0&&h<=1)f=Math.min(f,Math.max(.025,t-1.25/length))
      }
      a=b
    }
  }
  return f
}

// Linear interpolation over triangular cells leaves the angled planes of
// shattered rock intact. The same coordinates work at either mesh density.
function fracture(x,y){
  const i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j
  const k=i+311*j
  const v=fractureValue(k),w=fractureValue(k+312)
  return a>b?v*(1-a)+w*b+fractureValue(k+1)*(a-b)
            :v*(1-b)+w*a+fractureValue(k+311)*(b-a)
}
function fractureValue(k){
  k=Math.imul(k^(k>>>16),0x45d9f3b)
  return Math.imul(k^(k>>>16),0x45d9f3b)/2147483648
}

const cliffs=[]
// Every box includes the vertices on both sides of its seam.
function boundStrip(vertices,indices,first,head){
  let x0=Infinity,y0=Infinity,z0=Infinity,x1=-Infinity,y1=-Infinity,z1=-Infinity
  for(let j=first;j<head;j++){
    const k=indices[j]*6,x=vertices[k],y=vertices[k+1],z=vertices[k+2]
    x0=Math.min(x0,x);y0=Math.min(y0,y);z0=Math.min(z0,z)
    x1=Math.max(x1,x);y1=Math.max(y1,y);z1=Math.max(z1,z)
  }
  return {first,x0,y0,z0,x1,y1,z1}
}

// The cove meshes include scans and small vegetation after the main
// islands. Group contiguous triangle runs without reordering any draws.
export function coastStrips(mesh){
  const {vertices,indices}=mesh,groups=[]
  const stride=3*2048
  for(let first=0;first<indices.length;first+=stride)
    groups.push(boundStrip(vertices,indices,first,Math.min(indices.length,first+stride)))
  return {...mesh,groups}
}

export function channel(low){
  const id=low?1:0
  if(cliffs[id])return cliffs[id]
  const {sin,cos,abs,max,sqrt}=Math
  // Both resolutions sample the same profile. Lower detail drops
  // every other cross section while keeping the same ridge endpoints.
  const stride=low?2:1
  const steps=m=>m.z>500?(low?7:10):(low?10:16)
  let points=0,faces=0
  for(const m of islands()){
    const n=(m.stations.length-1)/stride,l=steps(m)
    // At each tip the two flanks share a single edge down to the seabed.
    points+=(n-1)*(2*l+3)+4
    faces+=2*(n-1)*(2*l+2)+4
  }
  const vertices=new Float32Array(points*6)
  const indices=new Uint32Array(faces*3)
  let cursor=0,head=0
  function vertex(x,y,z){
    vertices[cursor++]=x
    vertices[cursor++]=y
    vertices[cursor++]=z
    cursor+=3
  }
  // Accumulate area-weighted normals, keeping peaks and dark joints coherent
  // as triangles recede. The last three floats are free on non-vessel meshes.
  function face(a,b,c){
    indices[head++]=a
    indices[head++]=b
    indices[head++]=c
    const i=a*6,j=b*6,k=c*6,v=vertices
    const x=v[j]-v[i],y=v[j+1]-v[i+1],z=v[j+2]-v[i+2]
    const u=v[k]-v[i],h=v[k+1]-v[i+1],w=v[k+2]-v[i+2]
    const nx=y*w-z*h,ny=z*u-x*w,nz=x*h-y*u
    v[i+3]+=nx;v[j+3]+=nx;v[k+3]+=nx
    v[i+4]+=ny;v[j+4]+=ny;v[k+4]+=ny
    v[i+5]+=nz;v[j+5]+=nz;v[k+5]+=nz
  }
  const groups=[]
  for(const mass of islands()){
    const {stations,seed:p}=mass,l=steps(mass),rows=2*l+3
    const scale=mass.z/360
    let previous=0,first=head
    for(let i=0;i<stations.length;i+=stride){
      const {x,centre,peak,front,back,run}=stations[i]
      const a=x/scale,base=cursor/6
      if(!i||i===stations.length-1){
        vertex(x,0,mass.z)
        vertex(x,-12,mass.z)
      }else{
        // Low turf-covered benches above a narrow cliff edge. The tilted
        // faults cut through both flanks. Fine break-up stays below the crest.
        const notch=.32*sin(.74*a+2*p)+.16*sin(1.67*a+p)+.08*cos(3.8*a+1.31*p)
        const summit=peak+notch*scale*Math.min(1,peak*.25)
        const fault=sin(.049*a+p)+.46*sin(.14*a-p)+.21*cos(.45*a+p)
        const lip=.315+.093*cos(.051*a+p)+.042*sin(.19*a)
        const drop=(.265+.113*cos(.087*a-p))*Math.min(1,peak/21)
        for(let j=-l-1;j<=l+1;j++){
          const u=Math.min(1,abs(j)/l),e=u*(1-u)
          const q=a+(2*fault+5*sin(.11*a+p))*u+2.5*sin(9*u+.095*a)
          const block=fracture(a*.082+u*.97,p*23+u*3.6)
          const gully=fracture(q*.24+block,p*31+u*6.2)
          const chip=fracture(q*.57-u*4,p*43+u*14)
          const shelf=.57*sin(11*u+.067*a+p)+.31*cos(24*u-.028*a+p)+.12*cos(41*u+.19*a)
          const slab=abs(cos(.092*a+5*u+fault))-.58
          const bench=u+e*(.12*fault+.056*gully-.14*slab+.23*block)
          const scarp=Math.min(1,max(0,(bench-lip)*7.8))
          const fall=drop*scarp+(1-drop)*bench*(.57+.43*bench)
          const fold=1-fall+e*(.32*shelf+.115*gully+.067*fault+.37*slab+.17*block+.122*chip)*Math.min(1,.19+peak/26)
          const span=(j<0?front:back)-centre
          const v=u+e*(.235*gully+.115*fault-.19*slab-.31*block+.158*chip)
          const z=centre+span*v
          const level=Math.min(1-u*.048,max(.18*(1-u),fold))
          const height=abs(j)>l?-12:summit*level*z/mass.z
          const splinter=e*scale*(2.1*gully+1.6*sin(13*u+.15*a+p)+.91*chip)
          vertex((x+run*(1-level)+splinter)*z/mass.z,height,z)
        }
      }
      if(i){
        for(let j=0;j<rows-1;j++){
          const a=previous+j,b=base+j
          if(i===stride){
            face(b,previous,b+1)
            if(!j)face(previous+1,previous,b)
            if(j===rows-2)face(previous,previous+1,b+1)
          }else if(i===stations.length-1){
            face(a,a+1,base)
            if(!j)face(a,base,base+1)
            if(j===rows-2)face(base,a+1,base+1)
          }else{
            face(a,a+1,b)
            face(b,a+1,b+1)
          }
        }
      }
      // Preserve triangle order and include the seam triangles shared
      // with the previous strip in the conservative bounds.
      if(i&&(i===stations.length-1||i%(stride*20)===0)){
        groups.push(boundStrip(vertices,indices,first,head))
        first=head
      }
      previous=base
    }
  }
  for(let i=3;i<cursor;i+=6){
    const x=vertices[i],y=vertices[i+1],z=vertices[i+2]
    const inv=1/max(.000001,sqrt(x*x+y*y+z*z))
    vertices[i]=x*inv
    vertices[i+1]=y*inv
    vertices[i+2]=z*inv
  }
  return cliffs[id]={vertices,indices,groups}
}
