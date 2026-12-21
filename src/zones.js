// Drawing space is the water plane in world metres. A stack of soft-ended
// strokes stays editable at any camera distance, without a flow texture.
export const zoneLimits=Object.freeze({
  x0:[-100000,100000],z0:[-100000,100000],x1:[-100000,100000],z1:[-100000,100000],
  radius:[.1,500],feather:[.01,1],opacity:[0,1],speed:[-3,3],
  tintStrength:[0,1],roughness:[.1,2],foam:[0,1]
})
// Tangents are measured relative to the endpoint chord. A slope of one
// turns the current 45 degrees to the left. Omitting the four controls
// keeps the original straight, constant-width strokes and file format.
export const curveLimits=Object.freeze({bend0:[-1.5,1.5],bend1:[-1.5,1.5],radius1:[.1,500],speed1:[-3,3]})
const known=new WeakSet(),packed=new WeakMap()
const empty=Object.freeze([])
export function normalizeZones(input){
  if(!Array.isArray(input)||input.length>8)throw RangeError('Supply up to eight water zones')
  if(!input.length)return empty
  if(known.has(input))return input
  const zones=Object.freeze(Array.from(input,(zone,i)=>{
    if(!zone||typeof zone.name!=='string'||!zone.name.trim()||zone.name.length>32||
       typeof zone.enabled!=='boolean'||typeof zone.tint!=='string'||!/^#[a-f0-9]{6}$/i.test(zone.tint))
      throw TypeError('Invalid name, visibility or tint in zone '+(i+1))
    const copy={name:zone.name,enabled:zone.enabled,tint:zone.tint}
    for(const [k,[low,high]] of Object.entries(zoneLimits)){
      const v=zone[k]
      if(!Number.isFinite(v)||v<low||v>high)throw RangeError('Invalid '+k+' in zone '+(i+1))
      copy[k]=v
    }
    for(const [k,[low,high]] of Object.entries(curveLimits)){
      if(!Object.hasOwn(zone,k))continue
      const v=zone[k]
      if(!Number.isFinite(v)||v<low||v>high)throw RangeError('Invalid '+k+' in zone '+(i+1))
      copy[k]=v
    }
    if(Object.keys(zone).some(k=>!Object.hasOwn(copy,k)))throw TypeError('Unknown zone setting')
    if(Math.hypot(copy.x1-copy.x0,copy.z1-copy.z0)<.05)throw RangeError('Draw a path at least 5 cm long')
    return Object.freeze(copy)
  }))
  known.add(zones)
  return zones
}

// Cubic Hermite centreline in chord coordinates. This representation
// cannot loop backwards along its own chord. Bends, taper and direction
// can be interpolated with a single parameter in both renderers.
function offset(a,b,t){return t*(1-t)*(a-(a+b)*t)}
function slope(a,b,t){return a+t*(3*(a+b)*t-4*a-2*b)}
export function zonePoint(zone,t){
  const {x0,z0,x1,z1,bend0:a=0,bend1:b=0,radius,radius1=radius,speed,speed1=speed}=zone
  const dx=x1-x0,dz=z1-z0,f=offset(a,b,t),k=slope(a,b,t)
  return {x:x0+dx*t-dz*f,z:z0+dz*t+dx*f,dx:dx-dz*k,dz:dz+dx*k,
    radius:radius+(radius1-radius)*t,speed:speed+(speed1-speed)*t}
}

// One tangent projection corrects the chord estimate. Also test the
// end caps so an oblique approach cannot pull a nearby endpoint away.
export function zoneFraction(zone,x,z){
  const {x0,z0,x1,z1,bend0:a=0,bend1:b=0}=zone
  const dx=x1-x0,dz=z1-z0,u=x-x0,v=z-z0,inv=1/(dx*dx+dz*dz)
  const p=(u*dx+v*dz)*inv
  let t=Math.min(1,Math.max(0,p))
  if(!a&&!b)return t
  const q=(v*dx-u*dz)*inv
  const k=slope(a,b,t)
  t=Math.min(1,Math.max(0,t+(p-t+(q-offset(a,b,t))*k)/(1+k*k)))
  const side=q-offset(a,b,t),near=p<.5?0:1
  return (p-near)**2+q*q<(p-t)**2+side*side?near:t
}

const inactive=Object.freeze({zoneCount:0})
// Clip the whole stack conservatively against a perspective camera.
// Each region is the hull of two circles. Test both endpoints, allowing
// for a generous vertical displacement and two metres of edge tolerance.
export function zonesInView(zones,eye,forward,right,up,lens,shift){
  for(let i=0;i<zones.zoneCount;i++){
    const p=zones.zonePath,j=i*4
    const x0=p[j]-eye[0],z0=p[j+1]-eye[2],x1=p[j+2]-eye[0],z1=p[j+3]-eye[2]
    const radius=zones.zoneTail[j+2]+2
    let visible=true
    for(let plane=0;plane<5;plane++){
      const idx=plane<2?0:1,axis=idx===0?right:up
      const a=plane===4?0:plane%2?1:-1
      const b=plane===4?1:lens[idx]*(1-a*(shift?.[idx]||0))
      const nx=forward[0]*b+axis[0]*a,ny=forward[1]*b+axis[1]*a,nz=forward[2]*b+axis[2]*a
      const support=radius*Math.hypot(nx,nz)+30*Math.abs(ny)
      if(Math.max(x0*nx+z0*nz,x1*nx+z1*nz)-ny*eye[1]+support<0){
        visible=false
        break
      }
    }
    if(visible)return true
  }
  return false
}
export function zoneUniforms(s){
  if(!s.zones?.length||s.area==='tank')return inactive
  const old=packed.get(s.zones)
  if(old)return old
  const buffer=()=>new Float32Array(32)
  const result={zoneCount:0,zonePath:buffer(),zoneColor:buffer(),zoneParams:buffer(),zoneSurface:buffer(),zoneTail:buffer()}
  for(const z of s.zones){
    if(!z.enabled||!z.opacity)continue
    const i=result.zoneCount++*4
    result.zonePath.set([z.x0,z.z0,z.x1,z.z1],i)
    result.zoneParams.set([z.radius,z.feather,z.opacity,z.speed],i)
    const {radius1=z.radius,speed1=z.speed,bend0=0,bend1=0}=z
    const margin=Math.hypot(z.x1-z.x0,z.z1-z.z0)*.25*Math.max(Math.abs(bend0),Math.abs(bend1))
    result.zoneSurface.set([z.roughness,z.foam,bend0,bend1],i)
    result.zoneTail.set([radius1,speed1,Math.max(z.radius,radius1)+margin,0],i)
    const n=parseInt(z.tint.slice(1),16)
    result.zoneColor.set([(n>>16)/255,((n>>8)&255)/255,(n&255)/255,z.tintStrength],i)
  }
  packed.set(s.zones,result)
  return result
}

// Match the GPU's over-compositing order. Games can sample these painted
// currents for their own particles or steering without reading GPU pixels.
export function plungeRun(s){
  return Math.min(9,2.47*s.flow*(1+.42*s.storm)*Math.sqrt(2*s.fallsHeight/s.gravity))
}
// Centre of the surface roller, in pool coordinates. Spread the two
// slow notches across their downstream widths after the sheet fans out.
export function landing(x,run){
  const u=Math.min(4.6,Math.max(-4.6,x))
  const a=(.48+.134*run)*Math.exp(-2.1*(u+1.95)**2)
  const b=(.28+.071*run)*Math.exp(-1.13*(u-3.99)**2)
  const k=.17+.046*run
  const z=26-run+.42*Math.sin(.91*u)-k*Math.cos(1.61*u)+a+b-.046*u-.12
  const slope=Math.abs(x)>=4.6?0:.3822*Math.cos(.91*u)+1.61*k*Math.sin(1.61*u)-4.2*(u+1.95)*a-2.26*(u-3.99)*b-.046
  return {z,slope}
}
export const landingGLSL=`
vec2 landing(float x,float run){
  float u=clamp(x,-4.6,4.6);
  float a=(.48+.134*run)*exp(-2.1*(u+1.95)*(u+1.95));
  float b=(.28+.071*run)*exp(-1.13*(u-3.99)*(u-3.99));
  float k=.17+.046*run;
  float z=26.-run+.42*sin(.91*u)-k*cos(1.61*u)+a+b-.046*u-.12;
  float slope=abs(x)>=4.6?0.:.3822*cos(.91*u)+1.61*k*sin(1.61*u)-4.2*(u+1.95)*a-2.26*(u-3.99)*b-.046;
  return vec2(z,slope);
}
float airDepth(float depthLimit,float strength,float drop,float g){
  return min(.78*depthLimit,max(.17,.134*sqrt(2.*g*drop*strength)-.32));
}
`
export function plungeCurrent(s){
  return s.scene==='falls'&&s.mode==='complete'&&s.land&&s.area==='infinite'
}
export function hasFlow(s){
  return s.area!=='tank'&&!!(s.current||s.zones?.length||plungeCurrent(s))
}
export function flowAt(settings,x,z){
  if(!Number.isFinite(x)||!Number.isFinite(z))throw TypeError('Expected a finite world position')
  const out={x:0,z:0,roughness:1,foam:0}
  if(settings.area==='tank')return out
  if(plungeCurrent(settings)){
    // A finite surface jet spreads away from the falling sheet and slows
    // along the pool banks. Authored strokes blend over this background.
    const run=plungeRun(settings),away=landing(x,run).z-z
    const bank=Math.max(0,1-(x/11)**2)
    const flux=.078*settings.flow*Math.sqrt(2*settings.gravity*settings.fallsHeight)
    const speed=flux*bank*bank*Math.exp(-.103*Math.abs(away))*(1+.23*settings.storm)
    out.z=-speed*Math.tanh(.72*(away+1.4))
    out.x=speed*.53*Math.tanh(x*.49)*Math.exp(-.18*Math.abs(away))
    // The narrow side chute contributes a smaller jet at its own landing.
    const side=23.6-run-z,dx=x+8.52
    const branch=flux*.48*Math.exp(-.185*Math.abs(side)-.36*dx*dx)
    out.z-=branch*Math.tanh(.88*(side+.83))
    out.x+=.35*branch*Math.tanh(dx)
  }
  for(const a of settings.zones){
    if(!a.enabled||!a.opacity)continue
    const p=zonePoint(a,zoneFraction(a,x,z))
    const r=Math.hypot(x-p.x,z-p.z)/p.radius
    if(r>=1)continue
    const length=Math.hypot(p.dx,p.dz)
    const t=Math.min(1,(1-r)/a.feather),weight=t*t*(3-2*t)*a.opacity
    out.x+=(p.dx*p.speed/length-out.x)*weight
    out.z+=(p.dz*p.speed/length-out.z)*weight
    out.foam+=(a.foam-out.foam)*weight
    out.roughness+=(a.roughness-out.roughness)*weight
  }
  // A uniform background velocity advects the painted disturbance too.
  if(settings.current){
    const angle=(settings.wind+settings.currentTurn)*Math.PI/180
    out.x+=settings.current*Math.sin(angle)
    out.z+=settings.current*Math.cos(angle)
  }
  return out
}
