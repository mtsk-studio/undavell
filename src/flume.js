// Optional, closed-edge shallow-water model in metres. Water depths are
// cell averages, discharges are shared faces in m²/s. Scale every outgoing
// face at the donor cell before transfer, preserving mass on drying flats.
import {coverage} from './fields.js'
export const flumeDefaults={
  flume:false,flumeX:0,flumeZ:12,flumeSize:24,flumeDepth:1,flumeHead:1.6,flumeLink:0,
  flumeFill:0,flumeDrain:0,flumeDrag:.55,flumeTension:.12,flumeVortex:0,flumeBreak:.42,
  flumeSourceX:-6,flumeSourceZ:12,flumeDrop:2.4,flumeCurl:0,flumeLoop:0,flumeSlope:0,flumePulse:0
}
export const flumeRanges={
  flumeX:[-500,500,.1],flumeZ:[-500,500,.1],flumeSize:[8,80,.5],flumeDepth:[0,6,.01],flumeHead:[0,5,.01],
  flumeLink:[0,1,.01],flumeFill:[0,10,.05],flumeDrain:[0,10,.05],flumeDrag:[0,5,.01],flumeTension:[0,1,.01],
  flumeVortex:[-4,4,.05],flumeBreak:[0,1,.01],flumeSourceX:[-500,500,.1],flumeSourceZ:[-500,500,.1],
  flumeDrop:[.1,8,.1],flumeCurl:[0,1,.01],flumeLoop:[0,30,.5],flumeSlope:[-1,1,.01],flumePulse:[0,2,.01]
}
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x))
const terrainKeys=['flumeX','flumeZ','flumeSize','flumeDepth','flumeHead','flumeSlope','depthPaint','shelf','shelfAngle','shelfOffset','shelfWidth','shelfRoughness','shoreDepth']
export function readBasin(data){
  if(!data||typeof data!=='object')throw RangeError('Expected a basin snapshot')
  const out={}
  for(const key of ['elapsed','added','removed','initial']){
    const v=data[key]
    if(!Number.isFinite(v)||v<0||v>1e12)throw RangeError('Invalid volume clock or ledger')
    out[key]=v
  }
  for(const key of ['column','fx','fz','froth']){
    const a=data[key]
    if(!Array.isArray(a)||a.length!==4096)throw RangeError('Invalid volume grid')
    out[key]=Array.from(a,n=>{
      if(!Number.isFinite(n)||Math.abs(n)>1e7||key==='column'&&(n< -1e-6||n>1e4)||key==='froth'&&(n<0||n>1))throw RangeError('Invalid volume cell')
      return key==='column'?Math.max(0,n):n
    })
  }
  return out
}
export function flumeField(s,depthAt,custom=false){
  const n=64,N=n*n,dx=s.flumeSize/n,left=s.flumeX-s.flumeSize*.5,near=s.flumeZ-s.flumeSize*.5
  const array=()=>new Float64Array(N)
  const column=array(),bed=array(),fx=array(),fz=array(),scale=array(),head=array(),froth=array(),dry=new Uint8Array(N)
  const surface={size:n,version:0,data:new Float32Array(N*4),box:[left,near,1/s.flumeSize,dx]}
  const obstacles=s.regions?.filter(l=>l.kind==='barrier'&&!l.hidden)||[]
  const pools=s.regions?.filter(l=>l.kind==='reservoir'&&!l.hidden)||[]
  const sources=s.regions?.filter(l=>l.kind==='jet'&&!l.hidden)||[]
  const jets=array()
  let forceX,forceZ,forceLayers
  function refreshForces(layers){
    const active=layers?.filter(l=>!l.hidden&&(l.kind==='current'||l.kind==='vortex'))||[]
    if(active.length===forceLayers?.length&&active.every((l,i)=>l===forceLayers[i]))return
    forceLayers=active
    if(!active.length){forceX=forceZ=null;return}
    forceX=new Float32Array(N);forceZ=new Float32Array(N)
    for(const l of active){
      // Cache weights while painting. The solver spends no time walking
      // paths during its stability substeps. A lasso spins about its own
      // wet footprint rather than the world origin or camera.
      const single=[l.blend==='max'?l:{...l,blend:'max'}],weight=new Float32Array(N)
      let cx=0,cz=0,area=0
      for(let i=0;i<N;i++)if(!dry[i]){
        const x=left+(i%n+.5)*dx,z=near+(Math.floor(i/n)+.5)*dx
        const w=coverage(single,x,z,l.kind)
        weight[i]=w;area+=w;cx+=x*w;cz+=z*w
      }
      if(!area)continue
      cx/=area;cz/=area
      const a=l.heading*Math.PI/180,u=Math.sin(a),v=Math.cos(a)
      for(let i=0;i<N;i++){
        const w=weight[i]
        if(l.blend==='subtract'||l.blend==='intersect'){
          const k=l.blend==='subtract'?1-w:w
          forceX[i]*=k;forceZ[i]*=k
        }else if(w){
          const x=left+(i%n+.5)*dx-cx,z=near+(Math.floor(i/n)+.5)*dx-cz
          const spin=l.kind==='vortex',r=spin?Math.max(dx,Math.hypot(x,z)):1
          const fx=l.force*w*(spin?-z/r:u),fz=l.force*w*(spin?x/r:v)
          if(l.blend==='add'){forceX[i]+=fx;forceZ[i]+=fz}
          else if(fx*fx+fz*fz>=forceX[i]**2+forceZ[i]**2){forceX[i]=fx;forceZ[i]=fz}
        }
      }
    }
  }
  const hasDam=s.flumeHead>0&&!pools.length,gate=[]
  // Gate cells start empty. Closing the sluice pushes their remaining
  // water back to the adjacent wettable bank without resetting either lake.
  function setGate(fraction){
    for(const [i,bank,threshold] of gate){
      const closed=+(fraction<=threshold)
      if(closed===dry[i])continue
      dry[i]=closed
      jetArea+=closed?-jets[i]:jets[i]
      if(!closed)continue
      column[bank]+=column[i];column[i]=0
      fx[i]=fx[i-1]=fz[i]=froth[i]=0
      if(i>=n)fz[i-n]=0
    }
    if(jetArea<1e-9)jetArea=0
  }
  const index=(x,z)=>Math.floor((x-left)/dx)+n*Math.floor((z-near)/dx)
  const within=(x,z)=>x>=left&&z>=near&&x<left+dx*n&&z<near+dx*n
  let initial=0,added=0,removed=0,elapsed=0,jetArea=0
  const at=(x,z)=>{
    if(!within(x,z))return {height:0,depth:0,dx:0,dz:0,x:0,z:0,foam:0}
    const i=index(x,z)
    const u=clamp((x-left)/dx-.5,0,n-1),v=clamp((z-near)/dx-.5,0,n-1)
    const k=Math.min(n-2,Math.floor(u)),j=Math.min(n-2,Math.floor(v))
    const a=u-k,b=v-j,h=k+n*j
    function read(channel){
      const p=h*4+channel,d=surface.data
      return (d[p]*(1-a)+d[p+4]*a)*(1-b)+(d[p+n*4]*(1-a)+d[p+n*4+4]*a)*b
    }
    return {height:read(0),depth:read(1),dx:read(2),dz:read(3),x:fx[i]/Math.max(.05,column[i]),z:fz[i]/Math.max(.05,column[i]),foam:froth[i]}
  }
  function publish(){
    const d=surface.data
    for(let i=0;i<N;i++){
      const h=bed[i]+column[i],k=i*4
      const y=j=>dry[j]||column[j]<.004?h:column[j]+bed[j]
      d[k]=h;d[k+1]=column[i]
      d[k+2]=((i%n<n-1?y(i+1):h)-(i%n?y(i-1):h))*.5/dx
      d[k+3]=((i<N-n?y(i+n):h)-(i>=n?y(i-n):h))*.5/dx
    }
    // Extend each wet elevation into adjacent solid cells for interpolation
    // only. Do not pull the surface down to the rock bed along a wall.
    for(let i=0;i<N;i++)if(dry[i]){
      let h=0,count=0
      for(const j of [i-1,i+1,i-n,i+n])if(j>=0&&j<N&&Math.abs(i%n-j%n)<=1&&!dry[j]&&column[j]>.001){count++;h+=d[j*4]}
      if(count)d[i*4]=h/count
    }
    surface.version++
  }
  function initialize(){
    gate.length=0
    initial=added=removed=elapsed=jetArea=0
    fx.fill(0);fz.fill(0);froth.fill(0)
    for(let i=0;i<N;i++){
      const u=(i%n+.5)/n-.5,v=(Math.floor(i/n)+.5)/n-.5
      const x=s.flumeX+u*s.flumeSize,z=s.flumeZ+v*s.flumeSize
      const depth=s.depthPaint||custom||s.shelf?depthAt(x,z):s.flumeDepth
      const wall=hasDam&&Math.abs(u)<.032
      const reservoir=pools.length?coverage(pools,x,z,'reservoir'):u<-.032?1:0
      const solid=(!!s.depthPaint||custom||s.shelf)&&depth===0||coverage(obstacles,x,z,'barrier')>.48
      dry[i]=+(solid||wall)
      if(wall&&!solid)gate.push([i,i-i%n+(u<0?n/2-3:n/2+2),Math.abs(v)/.45])
      bed[i]=-depth+v*s.flumeSlope*3
      column[i]=dry[i]?0:Math.max(0,s.flumeHead*reservoir-bed[i])
      if(sources.length&&!solid)jets[i]=coverage(sources,x,z,'jet')
      if(!dry[i])jetArea+=jets[i]
      initial+=column[i]*dx*dx
    }
    for(let k=gate.length-1;k>=0;k--)if(dry[gate[k][1]])gate.splice(k,1)
    setGate(s.flumeLink)
    forceLayers=null;refreshForces(s.regions)
    publish()
  }
  function pulse(x,z,amount){
    if(!within(x,z))return
    const i=index(x,z)
    if(dry[i])return
    for(const d of [1,n]){
      const flux=d===1?fx:fz
      if((d===1?i%n<n-1:i<N-n)&&!dry[i+d])flux[i]+=amount*.35
      if((d===1?i%n:i>=n)&&!dry[i-d])flux[i-d]-=amount*.35
    }
    froth[i]=Math.min(1,froth[i]+Math.abs(amount))
  }
  function step(dt){
    const q=dt/dx,visc=Math.exp(-dt*s.flumeDrag),area=dx*dx
    const xf=s.flumeSourceX,zf=s.flumeSourceZ
    const src=within(xf,zf)?index(xf,zf):-1
    const volume=s.flumeFill*dt
    if(volume&&jetArea===0&&src>=0&&!dry[src]){
      column[src]+=volume/area
      added+=volume
      pulse(xf,zf,Math.min(.47,volume*Math.sqrt(2*s.gravity*s.flumeDrop)*2))
    }
    let wet=0
    for(let i=0;i<N;i++)if(!dry[i]){
      if(jetArea&&jets[i]){const a=volume*jets[i]/jetArea;column[i]+=a/area;added+=a}
      if(column[i]>0)wet++
    }
    if(s.flumeDrain&&wet){
      // First skim evenly. When shallow cells run dry, take the shortfall
      // from the remaining volume so the requested flow rate is upheld.
      const demand=s.flumeDrain*dt/area,skim=demand/wet
      let taken=0,left=0
      for(let i=0;i<N;i++){
        const a=Math.min(column[i],skim)
        column[i]-=a;taken+=a;left+=column[i]
      }
      const rest=clamp(demand-taken,0,left)
      if(rest>1e-12){
        const keep=1-rest/left
        for(let i=0;i<N;i++)column[i]*=keep
        taken+=rest
      }
      removed+=taken*area
    }
    for(let i=0;i<N;i++)head[i]=column[i]+bed[i]
    if(s.flumeTension>0){
      for(let i=0;i<N;i++){
        if(dry[i])continue
        const h=column[i]+bed[i]
        let lap=0
        if(i%n&&!dry[i-1])lap+=column[i-1]+bed[i-1]-h
        if(i%n<n-1&&!dry[i+1])lap+=column[i+1]+bed[i+1]-h
        if(i>=n&&!dry[i-n])lap+=column[i-n]+bed[i-n]-h
        if(i<N-n&&!dry[i+n])lap+=column[i+n]+bed[i+n]-h
        head[i]-=s.flumeTension*.08*lap
      }
    }
    function flux(i,j,old,force){
      if(dry[j])return 0
      const d=Math.max(0,Math.max(head[i],head[j])-Math.max(bed[i],bed[j]))
      if(!d)return 0
      const limit=d*Math.sqrt(s.gravity*d)*1.5
      return clamp(old*visc+q*d*s.gravity*(head[i]-head[j])+dt*d*force,-limit,limit)
    }
    const push=s.flumePulse*Math.sin(elapsed*3.4)*8,decay=Math.exp(-dt*1.4)
    for(let i=0;i<N;i++)if(!dry[i]){
      const u=(i%n+.5)/n-.5,v=(Math.floor(i/n)+.5)/n-.5
      const swirl=s.flumeVortex? s.flumeVortex*Math.exp(-12*(u*u+v*v))*2.8:0
      if(i%n<n-1)fx[i]=flux(i,i+1,fx[i],-v*swirl+(forceX?.[i]||0))
      if(i<N-n)fz[i]=flux(i,i+n,fz[i],u*swirl+(forceZ?.[i]||0)+(v<-.42?push:0))
    }
    for(let i=0;i<N;i++){
      const demand=Math.max(0,fx[i])+Math.max(0,fz[i])+Math.max(0,-fx[i-1]||0)+Math.max(0,-fz[i-n]||0)
      scale[i]=demand>0?Math.min(1,column[i]/(demand*q)):1
      froth[i]*=decay
    }
    function transfer(i,j,arr){
      // Clamp the transfer, not the final depth. The two cells receive
      // exactly opposite increments even on the last fraction of a column.
      const m=arr[i]*scale[arr[i]>=0?i:j]
      const v=clamp(m*q,-column[j],column[i])
      arr[i]=v===m*q?m:v/q
      column[i]-=v;column[j]+=v
      const breaking=clamp(Math.abs(head[i]-head[j])/dx-.24,0,1)
      froth[i]=Math.max(froth[i],breaking)
    }
    for(let i=0;i<N;i++){
      if(fx[i])transfer(i,i+1,fx)
      if(fz[i])transfer(i,i+n,fz)
    }
    elapsed+=dt
  }
  initialize()
  return {surface,at,pulse,reset:initialize,
    capture(){return {elapsed,added,removed,initial,column:Array.from(column),fx:Array.from(fx),fz:Array.from(fz),froth:Array.from(froth)}},
    restore(data){
      const v=readBasin(data)
      const volume=v.column.reduce((sum,h)=>sum+h*dx*dx,0)
      if(Math.abs(volume-v.initial-v.added+v.removed)>1e-6*Math.max(1,volume)||Math.abs(initial-v.initial)>1e-6*Math.max(1,initial))
        throw RangeError('Basin and volume ledger do not match')
      for(let i=0;i<N;i++)if(dry[i]&&(v.column[i]||v.fx[i]||v.fz[i])||i%n===n-1&&v.fx[i]||i>=N-n&&v.fz[i]||dry[i+1]&&v.fx[i]||dry[i+n]&&v.fz[i])
        throw RangeError('Flow through a closed boundary')
      column.set(v.column);fx.set(v.fx);fz.set(v.fz);froth.set(v.froth)
      added=v.added;removed=v.removed;elapsed=v.elapsed
      publish()
    },
    update(next,dt){
      if(hasDam&&s.flumeLink!==next.flumeLink){setGate(next.flumeLink);forceLayers=null}
      if(!forceLayers||s.regions!==next.regions)refreshForces(next.regions)
      s=next
      while(dt>1e-8){
        let h=.1
        for(let i=0;i<N;i++)h=Math.max(h,column[i])
        // Split at the exact seam so slow frames do not lengthen a loop.
        if(s.flumeLoop&&elapsed>=s.flumeLoop-1e-9)initialize()
        const remaining=s.flumeLoop?s.flumeLoop-elapsed:Infinity
        const d=Math.min(dt,.012,remaining,.26*dx/Math.sqrt(s.gravity*h))
        step(d);dt-=d
        if(s.flumeLoop&&elapsed>=s.flumeLoop-1e-9)initialize()
      }
      publish()
    },
    stats(){
      let volume=0
      for(const h of column)volume+=h*dx*dx
      return {elapsed,initial,added,removed,volume,error:volume-initial-added+removed,grid:n,bytes:surface.data.byteLength+9*N*8+N+(forceX?8*N:0)}
    }}
}
export function waterFlow(current,field,x,z){
  if(!field.flume)return current
  const a=field.flume.at(x,z)
  return {...current,x:current.x+a.x,z:current.z+a.z,foam:Math.min(1,current.foam+a.foam)}
}
export function flumeDriver(depthAt){
  let prev,state,map
  const hydro=l=>['reservoir','jet','barrier'].includes(l.kind)
  function changed(a,b){
    if(a===b)return false
    const first=a?.filter(hydro)||[],second=b?.filter(hydro)||[]
    return first.length!==second.length||first.some((l,i)=>l!==second[i])
  }
  return (field,s,dt=0,input=map)=>{
    if(!s.flume||s.area==='tank'){state=prev=field.flume=null;return}
    if(!state||map!==input||changed(prev.regions,s.regions)||terrainKeys.some(k=>s[k]!==prev[k]))state=flumeField(s,depthAt,!!input&&!input.basin)
    map=input
    if(dt>0&&Number.isFinite(dt)||prev&&s.flumeLink!==prev.flumeLink)state.update(s,Number.isFinite(dt)?dt:0)
    field.flume=state;prev=s
  }
}
const maths=`
uniform highp sampler2D hydraulic;
uniform vec4 hydraulicBox;
uniform float flumeBreak;
vec4 bedLayer(vec2 p){
  vec2 uv=(p-hydraulicBox.xy)*hydraulicBox.z;
  if(any(greaterThan(abs(uv-.5),vec2(.5))))return vec4(0.);
  vec2 v=clamp(uv*64.-.5,vec2(0.),vec2(62.9999));
  ivec2 a=ivec2(v);
  vec2 f=fract(v);
  return mix(mix(texelFetch(hydraulic,a,0),texelFetch(hydraulic,a+ivec2(1,0),0),f.x),
             mix(texelFetch(hydraulic,a+ivec2(0,1),0),texelFetch(hydraulic,a+ivec2(1),0),f.x),f.y);
}
`
export function flumeVertex(source){
  return source.replace('void main(){',maths+'\nvoid main(){')
    .replace('  parcel=u;', '  u=hydraulicBox.xy+(vec2(grid.x*.5+.5,grid.y)-.5)*1.04/hydraulicBox.z+.5/hydraulicBox.z;\n  parcel=u;')
    .replace('  // A perspective near clip',`
  vec4 cell=bedLayer(clamp(pos.xz,hydraulicBox.xy+.001,hydraulicBox.xy+1./hydraulicBox.z-.001));
  pos.y+=cell.r;
  tangentX.y+=dot(cell.ba,tangentX.xz);
  tangentZ.y+=dot(cell.ba,tangentZ.xz);
  compression+=min(1.,length(cell.ba)*flumeBreak);
  // A perspective near clip`)
}
export function flumeFragment(source){
  return source.replace('void main(){',maths+'\nvoid main(){')
    .replace('float column=waterDepth(p);','vec4 hydraulicState=bedLayer(p);float column=hydraulicState.g-.002;')
    .replace('  if(wetFeather>0.)color.a*=',`
    float rimSpeed=smoothstep(.16,1.2,length(hydraulicState.ba));
    float washNoise=smoothstep(.26,.76,grain(p*2.+t*.021));
    color.rgb=mix(color.rgb,foamTint,flumeBreak*rimSpeed*washNoise);
    if(wetFeather>0.)color.a*=`)
}
