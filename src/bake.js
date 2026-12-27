import {resolve,spectrum,climate,activeWaveModel,inside} from './surface.js'
import {fourier} from './fourier.js'
import {depthAt} from './bathymetry.js'
import {flowAt,hasFlow} from './zones.js'
import {gridSampler,flatGrid} from './mesh.js'
export {bakeFlume,readVolume} from './volume-bake.js'
export {mapInfo,encodeWaterMap} from './map-files.js'
export {waterSection,sectionCSV} from './section.js'
export {joinChannel,waterChannel,channelPath,channelSegments} from './channel.js'

const tau=2*Math.PI
function ease(a,b,v){
  const s=Math.min(1,Math.max(0,(v-a)/(b-a)))
  return s*s*(3-2*s)
}

// Snap travelling modes to the actual spatial and temporal Fourier bins.
// Matching the phase at the patch centre avoids a dissolve at the loop and
// retains as much of the original sea state as the requested period allows.
function fitSpectrum(water,{size,x,z,resolution,time,loop,tile,filter}){
  const cell=size/resolution
  const lengthFor=l=>tile?size/Math.max(1,Math.round(size/l)):l
  const angular=w=>loop?Math.round(w*loop/tau)*tau/loop:w
  const taper=k=>filter?1-ease(.65,1,cell*k/Math.PI):1
  const peaks=[0,0]
  function prepare(coefficients,length,band){
    for(let i=0;i<coefficients.length;i+=6){
      const omega=coefficients[i+4]
      coefficients[i+4]=angular(omega)
      coefficients[i+5]-=time*omega
      coefficients[i+2]*=taper(coefficients[i+3])
      peaks[band]+=2*Math.abs(coefficients[i+2])
    }
  }
  // Seamless maps require an exactly repeating lattice.
  const field=spectrum(water,undefined,s=>fourier(s,{lengthFor,prepare,tile}))
  const {fft}=field
  // Double precision here matters for long periods and distant coordinates.
  const w=field.waves=new Float64Array(field.waves)
  const f=field.phase=new Float64Array(field.phase)
  let steepness=0,peak=0,variance=0
  for(let i=0;i<w.length;i+=4){
    const kx=w[i]*w[i+2],kz=w[i+1]*w[i+2]
    if(tile){
      let a=Math.round(kx*size/tau),b=Math.round(kz*size/tau)
      // A wavelength beyond the tile cannot fit as a travelling mode.
      // Fade its amplitude before redirecting it to the fundamental.
      if(!a&&!b){
        if(Math.abs(kx)>Math.abs(kz))a=Math.sign(kx)
        else b=Math.sign(kz)
      }
      const k=Math.hypot(a,b)*tau/size
      w[i+3]*=Math.min(1,w[i+2]/k)
      w[i+2]=k
      w[i]=a*tau/(size*k)
      w[i+1]=b*tau/(size*k)
      f[i/2+1]+=(kx-k*w[i])*x+(kz-k*w[i+1])*z
    }
    f[i/2+1]-=f[i/2]*time
    f[i/2]=angular(f[i/2])
    w[i+3]*=taper(w[i+2])
    const amp=Math.abs(w[i+3])
    steepness+=w[i+2]*amp
    peak+=amp
    variance+=.5*amp*amp
  }
  if(steepness)field.drift=Math.min(field.drift,.88/steepness)
  // A short loop or a coarse grid can remove entire swells. The
  // crest correction must use the surviving variance or even a flat
  // filtered tile would be offset below zero. Include its gain in the
  // fixed displacement range, so a steep crossing cannot clip the map.
  if(tile||filter)field.packetRms=Math.sqrt(variance)
  peak*=Math.max(field.drift,(1+(field.drift ? .14 : field.crestShape)+.274*field.pinch)*(1+.55*field.pinch))
  if(fft)peak+=peaks[0]*fft.amplitude[0]+peaks[1]*fft.amplitude[1]
  // One scale for the complete clip. Independent per-frame normalisation
  // causes pulsing and makes it impossible to reconstruct metric offsets.
  return {field,peak:Math.max(.001,Math.ceil(peak*1001)/1000)}
}

// Prepare once and sample as many stateless frames as needed. Local maps are
// evaluated on the reference lattice, so terrain, masks and flow don't slide
// with moving parcels of water. The displaced normals use the physical bank.
export function waterMaps(settings,options={}){
  if(!options||typeof options!=='object'||Array.isArray(options))throw TypeError('Expected water map options')
  for(const key of Object.keys(options)){
    if(!['x','z','size','resolution','tile','loop','time','sequenceTime','clock','weather','filter'].includes(key))
      throw TypeError('Unknown map option '+key)
  }
  const cfg=resolve(settings)
  if(cfg.flume)throw RangeError('Choose Bake volume in the Flow tab for bounded simulations.')
  const {time=0,sequenceTime=time,clock=time,weather={},tile=false,filter=true,resolution=128,loop=0,
    x=cfg.centerX,z=cfg.centerZ,size=cfg.area==='infinite'?48:Math.max(cfg.width,cfg.length)}=options
  if(typeof tile!=='boolean'||typeof filter!=='boolean'||!Number.isInteger(resolution)||resolution<4||resolution>1024)
    throw RangeError('Use boolean map switches and an integer resolution between 4 and 1024')
  if(![x,z,size,time,clock,sequenceTime,loop].every(Number.isFinite)||Math.max(Math.abs(x),Math.abs(z))>1e6||
      size<.1||size>1e5||Math.min(time,clock,sequenceTime)<0||Math.max(time,clock,sequenceTime)>1e9||
      loop<0||loop>600||loop>0&&loop<.25)throw RangeError('Use finite map coordinates, a positive patch and an optional loop of 0.25 to 600 seconds')
  if(!weather||typeof weather!=='object'||Array.isArray(weather)||Object.entries(weather).some(([k,v])=>
    !['clouds','storm','rain','haze'].includes(k)||!Number.isFinite(v)||v<0||v>1))
    throw RangeError('Invalid map weather snapshot')
  const live=climate(cfg,{clock,sequenceTime,weather:{...weather}},0)
  const {field,peak}=fitSpectrum(live,{size,x,z,resolution,time,loop,tile,filter})
  const n=resolution,step=size/n,left=x-size/2,near=z-size/2
  const evaluate=gridSampler(field,n-1,step,left+step/2,near+step/2,true)
  const flow=new Float32Array(n*n*3),base=new Float32Array(flow.length)
  const local=!tile&&live.area!=='tank'
  const grid=live.depthPaint||field.shore?.grid
  const mapped=local&&!!(grid||live.shelf)
  const moving=local&&hasFlow(live)
  let deepest=live.depth
  for(let j=0,o=0;j<n;j++)for(let i=0;i<n;i++,o+=3){
    const u=left+(i+.5)*step,v=near+(j+.5)*step
    const d=mapped?depthAt(live,grid,u,v):live.depth
    const wet=tile||(inside(live,u,v)&&d>0)
    flow[o+2]=1
    if(!wet)continue
    base[o+1]=d
    base[o+2]=1
    if(moving){
      const current=flowAt(live,u,v)
      flow[o]=current.x
      flow[o+1]=current.z
      flow[o+2]=current.roughness
      base[o]=current.foam
    }
    if(mapped)base[o]=Math.max(base[o],live.shoreFoam*(1-ease(.06,.72,d)))
    deepest=Math.max(deepest,d)
  }
  const lengths=fftLengths(field)
  const metadata=Object.freeze({resolution,size,x,z,step,time,clock,sequenceTime,tile,loop,filter,
    waveModel:activeWaveModel(live),fftLengths:lengths,maxDepth:deepest,maxOffset:peak})
  function frame(seconds=0){
    if(!Number.isFinite(seconds)||seconds<0||seconds>1e9)throw RangeError('Use a nonnegative map time in seconds')
    const t=loop?seconds%loop:seconds
    const {position,normal,compression}=evaluate(t,tile?null:field.shore)
    const masks=base.slice()
    const threshold=.699-.36*live.foam-.31*live.breakBias
    const feather=.32/live.foamEdge
    for(let i=0,o=0;i<n*n;i++,o+=3){
      if(!masks[o+2]){
        position[o]=position[o+1]=position[o+2]=normal[o]=normal[o+2]=0
        normal[o+1]=1
        continue
      }
      // This is a stable, light-independent coverage mask. Fine lace,
      // ephemeral spray, hull wakes and display grading belong to the host.
      const strength=2.12*compression[i]+.25*position[o+1]
      const crest=live.foam*ease(threshold,threshold+feather,strength)
      masks[o]=Math.min(1,live.foamCover*(masks[o]+(1-masks[o])*crest))
    }
    // File normals are tangent-space RGB (+X,+Z,+Y). Return the same order
    // here. Displacement retains world XYZ with vertical motion in green.
    for(let i=0;i<normal.length;i+=3){
      const y=normal[i+1]
      normal[i+1]=normal[i+2]
      normal[i+2]=y
    }
    return {displacement:position,normal,masks,flow:flow.slice()}
  }
  return {metadata,frame}
}

function fftLengths(field){
  return Object.freeze(field.fft?[...field.fft.lengths]:[])
}

export function mapGrid(metadata,segments=Math.min(128,metadata?.resolution)){
  const {x,z,size}=metadata||{}
  if(![x,z,size].every(Number.isFinite)||Math.max(Math.abs(x),Math.abs(z))>1e6||size<.1||size>1e5)
    throw RangeError('Invalid water grid bounds')
  return flatGrid(size,x,z,segments)
}
