import {buildVessel,halfBeam} from './trawler.js'
import {sample,rad} from './surface.js'
import {shoreProfile} from './bathymetry.js'

// Five waterline stations on the moored sailboat. Sample across the
// beam as well as along the keel so a single short ripple cannot roll
// the whole mast. Both renderers consume the same rigid transform.
export function mooring(field,t,ride){
  const x=-15.3,z=58.5,a=.227,c=Math.cos(a),s=Math.sin(a)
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

let vessel
export function trawler(){
  return vessel??=buildVessel()
}

// Analytic track in world metres. The optional strait run eases to a stop
// before the end of the modelled coastline. No hidden camera in host scenes.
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
  let drive=null
  // Manual and cruise navigation share a helm. The original showcase route
  // stays suspended so leaving the helm restores the original camera shot.
  function helm(input,cfg){
    if(input===null){drive=null;return}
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
    if(!drive&&cfg.land){
      state.x=limit(state.x,-13,13)
      state.heading=limit(state.heading,-24,24)
    }
    drive=next
  }
  // First-order yaw response. The rudder loses authority at low speed.
  // Engine and hull drag act continuously across keyboard, touch and API use.
  function steer(cfg,dt){
    const hull=state
    const n=Math.ceil(dt*60)
    for(let i=0;i<n&&!hull.finished;i++){
      const h=dt/n
      const heading=hull.heading*rad
      const left=cfg.shipZ+393-hull.z
      let command=drive.manual?drive.rudder:0
      if(cfg.land){
        // Predict the cross-track position a hull length ahead. Ease the
        // wheel away from the banks before reaching the protected corridor.
        const predicted=hull.x+Math.sin(heading)*(16+hull.speed*1.8)
        const bend=Math.sin(cfg.heading*rad)*5*Math.sin((hull.z-cfg.shipZ+22)*.032)
        const error=drive.manual?limit(predicted,-10,10)-predicted:bend-predicted
        const assist=limit(error/7,-1,1)
        command=limit(command*(1-Math.abs(assist))+assist,-1,1)
      }
      const desired=command*hull.speed/38
      hull.turnRate+=(desired-hull.turnRate)*-Math.expm1(-h*(.39+.038*hull.speed))
      let target=12*drive.throttle/(1+.85*Math.abs(hull.turnRate))
      if(cfg.land)target=Math.min(target,Math.sqrt(Math.max(0,1.6*left)))
      const acceleration=(target-hull.speed)*(target>hull.speed?.29:.21)
      hull.speed+=h*limit(acceleration,-1.4,1.12)
      if(cfg.land)hull.speed=Math.min(hull.speed,Math.sqrt(Math.max(0,2*left)))
      if(hull.speed<.008&&!target){hull.speed=0;hull.turnRate=0}
      const turn=hull.turnRate*h
      const drift=heading+turn*.5-hull.turnRate*.62
      const move=hull.speed*h
      hull.x+=Math.sin(drift)*move
      hull.z+=Math.cos(drift)*move
      hull.distance+=move
      hull.heading=(hull.heading+turn/rad)%360
      if(cfg.land){
        hull.x=limit(hull.x,-14,14)
        hull.heading=limit(hull.heading,-32,32)
        if(left<=.03||hull.z>=cfg.shipZ+393){
          hull.z=cfg.shipZ+393
          hull.speed=hull.turnRate=0
          hull.finished=true
        }
      }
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
    field.userWake=!active&&offshore&&cfg.physics!=='off'?custom:null
    if(!active||cfg.physics==='off'||cfg.mode!=='complete')drive=null
    if(!active){
      field.vessel=null
      return null
    }
    if(drive){
      steer(cfg,dt)
      return publish(field)
    }
    state.turnRate=0
    const speed=cfg.physics==='off'?0:cfg.shipSpeed
    const step=speed*dt
    let a=cfg.heading*rad
    let x=cfg.shipX,z=cfg.shipZ,rate=speed
    if(cfg.land&&(speed||travelled)){
      // A shallow bend keeps the beam clear of the shoulders of the channel.
      const length=405
      travelled=Math.min(length,travelled+step)
      const end=Math.max(0,travelled-length+24)
      const d=travelled-end*end/48
      const bend=Math.sin(a)*7
      x=Math.max(-9,Math.min(9,x))+bend*Math.sin(d*.04)
      z+=d
      a=Math.atan(bend*.04*Math.cos(d*.04))
      rate*=1-end/24
      state.turnRate=-rate*bend*.0016*Math.sin(d*.04)*Math.cos(a)**2
      if(!rate)state.turnRate=0
      state.finished=travelled===length
    }else{
      travelled+=step
      dx+=Math.sin(a)*step
      dz+=Math.cos(a)*step
      x+=dx
      z+=dz
      state.finished=false
    }
    Object.assign(state,{x,z,heading:a/rad,speed:rate,distance:travelled-Math.max(0,travelled-381)**2/48*Number(cfg.land)})
    return publish(field)
  }
  return {advance,setWake,helm,get navigation(){return drive},
    get route(){return {travelled,dx,dz}},
    restore(route){travelled=route.travelled;dx=route.dx;dz=route.dz;drive=null},
    reset(){travelled=dx=dz=0;drive=null}}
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
  const stride=entry?6+4*widths.length:6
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
      if(!reuse)stripForces(along,across,cache?0:theta,table,j,entry)
      const si=cache?Math.sin(theta):0,co=cache?Math.cos(theta):1
      apply(table,j,si,co,amp,encounter,k)
      if(!cache&&cfg.hullInertia>0&&field.crestShape&&k*l<1.4){
        // The displaced long waves have narrower crests than troughs.
        // Project their bound second harmonic onto the same waterplane.
        // Inverting the orbital offset adds half of k*a*drift to it.
        const bound=Math.min(.14,field.crestShape*k*amp)+.5*field.drift*k*amp
        const gain=cfg.hullInertia*bound*Math.min(1,(1.4-k*l)*2)
        stripForces(2*along,2*across,2*theta-Math.PI/2,table,0,entry)
        apply(table,0,0,1,amp*gain,2*encounter,2*k)
      }
    }
  }
  integrate(waves,phase,1)
  // With inertia enabled, the wind bands encounter the moving boat at
  // their own frequencies. No prior-frame state or extra FFT is needed.
  const fft=field.fft,inertia=fft?.hullModes?cfg.hullInertia??0:0
  if(inertia){
    const bands=fft.hullModes()
    const m=fft.variation?fft.domain(x,z):null
    for(let i=0;i<bands.length;i++){
      integrate(bands[i].waves,bands[i].phase,inertia*fft.amplitude[i],true,m)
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

// Jointed cliffs in metres along +Z. Both banks share a submerged apron.
// The two detail levels sample the same coastline and the same rock groups.
const cliffs=[]
export function channel(low){
  const id=low?1:0
  if(cliffs[id])return cliffs[id]
  const {sin,cos,abs,max,sqrt,PI}=Math
  const n=low?150:300,m=low?36:72
  const rings=low?4:7,slices=low?8:14,groups=16,rocks=groups*3
  const wall=(m+1)*(n+1),stack=rings*slices+1
  const vertices=new Float32Array(2*(wall+rocks*stack)*6)
  const indices=new Uint32Array(2*(m*n*6+rocks*(2*rings-1)*slices*3))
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
  for(const side of [-1,1]){
    function coast(z,y){
      const k=z+side*127
      const shelf=y+.08*k+1.7*sin(k*.045)
      const fault=k+.11*y+3.5*sin(y*.104+.019*k)
      const cleft=sin(fault*.119+.88*sin(.056*fault))
      const ribs=sqrt(.035+cleft*cleft)
      const spur=7.1*sin(k*.055-.24*sin(y*.064))+4.3*sin(k*.027)+6*cos(k*.012)
      const strata=.34*sin(.48*shelf+sin(k*.67))+.22*sin(1.8*shelf+.82*sin(.43*k))
      const shear=.46*sin(.141*y+.54*k)+1.12*sin(.32*fault+sin(k*.16+y*.048))
      const joint=2.17*cos(.58*fault)+1.07*sin(1.44*fault+.42*y)+.81*cos(1.93*k+.86*sin(y*.39))
      const apron=9.7*Math.exp(-max(y,0)*.13)
      return side*max(30,58+spur-8*ribs+joint+strata+shear-apron+.001*y*y+.042*y)
    }
    for(let j=0;j<=n;j++){
      const f=j/n,z=-75+f*240+f**4*570,k=z+side*127
      const ridge=104+15*sin(k*.021)+10*cos(k*.056)+3*sin(k*.142)+1.6*cos(k*.347)
      for(let i=0;i<=m;i++){
        const u=i/m,y=-8+(ridge+8)*u*(.52+.48*u)
        const b=cursor/6
        vertex(coast(z,y),y,z)
        if(!i||!j)continue
        const p=b-m-2,q=side===1?b-1:p+1,r=side===1?p+1:b-1
        face(p,q,b)
        face(p,b,r)
      }
    }
    // Partly submerged stacks and fallen blocks interrupt the straight
    // waterline. Each has a closed crown and an open base below the sea.
    for(let g=0;g<groups;g++){
      const phase=g*7.91+side*2.35
      const center=27+g*11.5+g*g*.61+4.5*sin(phase)
      const size=4.8+2.7*cos(phase*.63)
      for(let rock=0;rock<3;rock++){
        const z=center+rock*3.2*sin(phase+rock)
        const x=side*max(29,abs(coast(z,0))-size*(.87+rock*.71))
        const radius=size/(1+rock*.78)
        const height=radius*(.76+.56*sin(phase*2+rock))
        const root=cursor/6,angle=phase+rock*3.77
        for(let i=0;i<rings;i++){
          const u=i/(rings-1)
          for(let j=0;j<slices;j++){
            const a=j*2*PI/slices
            const r=radius*(1-.54*u**3)*(.93+.15*sin(3*a+angle)+.083*cos(5*a+u))
            const y=-3+u*(3+height)+radius*u*(.21*cos(a+angle)+.08*sin(3*a))
            vertex(x+r*cos(a)+radius*u*.21,y,z+1.26*r*sin(a))
          }
        }
        const top=cursor/6
        vertex(x+radius*.21,height+radius*.11,z)
        for(let j=0;j<slices;j++){
          let a=root+j,b=root+(j+1)%slices
          for(let i=1;i<rings;i++){
            face(a,a+slices,b)
            face(b,a+slices,b+slices)
            a+=slices;b+=slices
          }
          face(a,top,b)
        }
      }
    }
  }
  for(let i=3;i<cursor;i+=6){
    const x=vertices[i],y=vertices[i+1],z=vertices[i+2]
    const inv=1/max(.000001,sqrt(x*x+y*y+z*z))
    vertices[i]=x*inv
    vertices[i+1]=y*inv
    vertices[i+2]=z*inv
  }
  return cliffs[id]={vertices,indices}
}
