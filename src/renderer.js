import {frameCost,rgbaBytes} from './frame-cost.js'
import {sheetState,sheetVertex,sheetFragment} from './sheet.js'
import {finishFeatures,hasFinish,lightUniforms,sailCourse} from './bloom.js'
import {finishUniforms} from './layers.js'
import {finishShader} from './finish.js'
const flatBands=new Float32Array(16)
import {trawler,channel,coastStrips,pose,hullProfile,sternProfile,mooring} from './maritime.js'
const dryHull=new Float32Array(56)
import * as habitat from './habitat.js'
import {shell,wallVertex,wallFragment} from './volume.js'
import {prop} from './dynamics.js'
import * as marine from './dive.js'
import {rampColor,rampUniforms,rampPath,rampRow,rampResolution} from './ramp.js'
import {trailMap} from './trails.js'
import {zoneUniforms,zonesInView} from './zones.js'
import {sample,rad} from './surface.js'
import {depthAt,depthUniforms} from './bathymetry.js'
import {surfaceMap,windMap,coastline,sailboat} from './world.js'
import {sheetImage,cruisingBoat} from './scenery.js'
import * as shaders from './optics.js'

// Shared budgets for the standalone and Three.js renderers. Resolution
// does not control physical displacement or the time used by the waves.
const profiles={
  low:     {grid:[150,136],detail:.4, shadow:512, pixels:650000, mirror:.32,soft:.29,coastal:288, cadence:4},
  balanced:{grid:[248,210],detail:.68,shadow:1024,pixels:1350000,mirror:.49,soft:.40,coastal:512, cadence:2},
  high:    {grid:[342,290],detail:1,  shadow:1536,pixels:2500000,mirror:.75,soft:.56,coastal:896, cadence:1},
  ultra:   {grid:[480,400],detail:1,  shadow:2048,pixels:8294400,mirror:1,  soft:.82,coastal:1536,cadence:1}
}
for(const p of Object.values(profiles)){Object.freeze(p.grid);Object.freeze(p)}
// Preserve launch heights while the ring buffer of surface events shifts.
// Both renderers use the same eight slots and skip idle slots.
export function impactSampler(){
  const values=new Float32Array(16),keys=new Map()
  const dyes=new Float32Array(32),uniforms={impactLevels:values,impactDyes:dyes}
  return (settings,waves,impacts,t,eye,grid)=>{
    values.fill(0)
    dyes.fill(0)
    const physical=settings.physics==='physical'
    const ramp=settings.rampAmount>0&&settings.colorRamp
    if(!physical)keys.clear()
    if(!physical&&!ramp||t-impacts[30]>1.35&&keys.size===0)return uniforms
    // Never seek the shared FFT back in time to locate an old impact.
    const incident={...waves,impacts:null,fftFrame:t}
    for(const [key,hit] of keys)if(t-hit.time>1.35||t<hit.time)keys.delete(key)
    for(let i=0;i<32;i+=4){
      const age=t-impacts[i+2]
      if(age<0||age>=1.35||impacts[i+3]<=0)continue
      const x=impacts[i],z=impacts[i+1],time=impacts[i+2]
      const {height:level,normal}=sample(incident,x,z,t)
      // Evaluate the user's pigment once per contact, not for every
      // droplet. All vertices of a splash share its point of origin.
      if(ramp){
        let at=level
        if(ramp.axis==='depth')at=settings.area==='tank'?0:Math.max(0,depthAt(settings,grid,x,z))
        if(ramp.axis==='slope')at=Math.hypot(normal[0],normal[2])/Math.max(.04,Math.abs(normal[1]))
        if(ramp.axis==='angle'){
          const dx=eye[0]-x,dy=eye[1]-level,dz=eye[2]-z
          const dot=normal[0]*dx+normal[1]*dy+normal[2]*dz
          at=1-Math.min(1,Math.max(0,dot/Math.max(.001,Math.hypot(dx,dy,dz))))
        }
        const rgb=parseInt(rampColor(ramp,at).slice(1),16)
        dyes[i]=(rgb>>16)/255
        dyes[i+1]=((rgb>>8)&255)/255
        dyes[i+2]=(rgb&255)/255
        dyes[i+3]=settings.rampAmount
      }
      if(!physical)continue
      const key=x+'/'+z+'/'+time
      if(!keys.has(key)){
        if(keys.size>=8)keys.delete(keys.keys().next().value)
        keys.set(key,{time,y:age<.001?level:sample(incident,x,z,time).height})
      }
      values[i/2]=level
      values[i/2+1]=keys.get(key).y
    }
    return uniforms
  }
}
export function flatFinish(settings){
  return settings.gameStyle===1&&settings.ink===0&&
    (settings.gameFacets===1||settings.gamePixel===1)
}
export function shadowKey(state,profile,size,light,t){
  // Foliage bends even in clear air. Share the same simulation clock
  // with the caster pass, including when time is paused or scrubbed.
  const moving=state.vegetation>0
  const gust=moving?Math.floor(t*(profile.detail<.6?3:profile.detail<1?6:10)):0
  return [size,state.scene,state.style,state.landscapeReady,state.gameStyle>0,state.filmGrade>0,state.fallsHeight,state.vegetation,gust,
    state.wind,Math.round(state.storm*8),...light.map(v=>Math.round(v*900))].join('/')
}
export function renderProfile(quality){
  return profiles[quality]||profiles.balanced
}
// Auto scales only the image. The wave clock, grid used for sampling
// heights, and the user's explicit quality choices stay independent.
export function autoBudget(quality,scene,pixels,fps){
  if(quality==='balanced'){
    if(fps>=23)return 0
    return fps<7?280000:fps<12?420000:650000
  }
  if(fps>=20)return 0
  const limit=pixels>440000?420000:280000
  // Keep the last step for open water or genuinely overloaded views.
  if(limit<420000&&scene!=='ocean'&&fps>=15)return 0
  return pixels>limit*1.05?limit:0
}
export function frameInterval(config,auto='balanced'){
  if(config.frameRate==='native')return 0
  if(config.frameRate!=='auto')return 1000/Number(config.frameRate)
  const fast=config.quality==='high'||config.quality==='ultra'||config.quality==='auto'&&auto==='balanced'
  return 1000/(fast?60:30)
}
// Oversample a standard-density screen in Ultra. Cap total surface area
// and either axis separately so a portrait monitor has the same budget.
export function canvasSize(settings,quality,w,h,dpr,autoLimit=Infinity,deviceLimit=4096){
  const pixels=w*h
  const ultra=quality==='ultra'
  const review=quality==='high'&&settings.scene==='ocean'?Math.min(1.38,Math.sqrt(1440000/pixels)):1
  const base=Math.min(Math.max(dpr,ultra?1.5:review),Math.sqrt(renderProfile(quality).pixels/pixels))
  const scale=Math.min(base*settings.renderScale,Math.sqrt(Math.min(8294400,autoLimit)/pixels),
    Math.min(deviceLimit,ultra?4096:3200)/Math.max(w,h))
  return [Math.max(1,Math.floor(w*scale)),Math.max(1,Math.floor(h*scale))]
}
export function mirrorSize(settings,quality,width,height,host=false,deviceLimit=4096){
  // The mirror sampler must remain complete even with no reflections.
  if(!settings.reflection)return [1,1]
  const profile=renderProfile(quality)
  const offshore=settings.scene==='ocean'&&settings.area!=='tank'
  const soft=offshore&&settings.facetResponse===1&&settings.roughness>=.8
  const ratio=soft?profile.soft:profile.mirror
  const budget=profile.pixels*profile.mirror*profile.mirror
  const base=host&&!offshore?Math.min(profile.coastal/width,(quality==='ultra'?1536:1024)/height):
    Math.min(ratio,Math.sqrt(budget/(width*height)))
  const scale=Math.min(base*settings.reflectionScale,Math.sqrt(4194304/(width*height)),
    Math.min(deviceLimit,quality==='ultra'?3072:2048)/Math.max(width,height))
  return [Math.max(1,Math.floor(width*scale)),Math.max(1,Math.floor(height*scale))]
}

// At grazing angles the ocean grid projects many thin triangles onto a
// few rows of pixels. Let the full-screen pass evaluate their shared light
// once. Keep the forward path at the split lens, on small previews, and
// when there is no multisample overdraw to recover.
export function oceanResolve(quality,multisample,width,height,altitude,adaptive=false){
  // Auto starts on Balanced. Reuse its already linked programs if the
  // frame budget changes instead of stalling for a second ocean shader.
  return (quality==='balanced'||adaptive&&quality==='low')&&multisample&&
    width*height>=(adaptive?260000:320000)&&altitude>=.52
}

export function oceanMesh(cols,rows){
  const points=new Float32Array((cols+1)*(rows+1)*2)
  // WebGL reserves the highest index for primitive restart.
  const Index=points.length/2<=65535?Uint16Array:Uint32Array
  const indices=new Index(cols*rows*6)
  let k=0
  for(let y=0;y<=rows;y++) for(let x=0;x<=cols;x++){
    const i=y*(cols+1)+x
    points[2*i]=2*x/cols-1
    points[2*i+1]=y/rows
    if(x&&y){
      indices[k++]=i-cols-2
      indices[k++]=i-cols-1
      indices[k++]=i
      indices[k++]=i
      indices[k++]=i-1
      indices[k++]=i-cols-2
    }
  }
  return {vertices:points,indices}
}
const {sin,cos,tan,max,min}=Math
export const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255)
export function cameraFrame({yaw,pitch,altitude,fov,x=0,z=0},aspect){
  const y=yaw*rad,p=pitch*rad
  // Limit portrait cropping using a wider vertical lens.
  const h=tan(fov*rad/2)/min(1,max(.65,aspect))
  return {
    rightAxis:[cos(y),0,-sin(y)],
    upAxis:[sin(y)*sin(p),cos(p),cos(y)*sin(p)],
    forward:[sin(y)*cos(p),-sin(p),cos(y)*cos(p)],
    eye:[x,altitude,z],
    lens:[h*aspect,h]
  }
}

// A sphere outside any side of the view cone can be skipped. Include
// vertical spillway scaling and test the mirrored eye independently.
export function groveRanges(groups,count,state,draw){
  const {eye,forward,rightAxis,upAxis,lens,flip}=state
  const scale=state.habitat===3?state.fallsHeight/11:1
  const rx=Math.hypot(1,lens[0]),ry=Math.hypot(1,lens[1])
  let begin=0
  for(let i=0;i<groups.length;i++){
    const g=groups[i],x=g.x-eye[0],z=g.z-eye[2]
    const y=g.y*(1+scale)*.5*flip-eye[1]
    const r=g.radius*max(1,scale)+Math.abs(g.y*(scale-1))*.5
    const ahead=x*forward[0]+y*forward[1]+z*forward[2]
    if(ahead>=-r&&
        Math.abs(x*rightAxis[0]+y*rightAxis[1]+z*rightAxis[2])<=ahead*lens[0]+r*rx&&
        Math.abs(x*upAxis[0]+y*upAxis[1]+z*upAxis[2])<=ahead*lens[1]+r*ry)continue
    if(g.first>begin)draw(begin,g.first-begin)
    begin=groups[i+1]?.first??count
  }
  if(begin<count)draw(begin,count-begin)
}

// Aerial views can see the whole wake without seeing a single cliff.
// Test the support vertex facing each frustum plane in the pass's own
// frame. The sky reflection has its own lens and reflected Y coordinate.
export function cliffRanges(groups,count,{eye,forward,rightAxis,upAxis,lens,flip},draw){
  const planes=[]
  for(let i=0;i<2;i++)for(const sign of [-1,1]){
    const axis=i?upAxis:rightAxis
    const a=forward[0]*lens[i]+sign*axis[0]
    const b=forward[1]*lens[i]+sign*axis[1]
    const c=forward[2]*lens[i]+sign*axis[2]
    planes.push([a,b*flip,c,a*eye[0]+b*eye[1]+c*eye[2]-.05])
  }
  let start=0
  for(let j=0;j<groups.length;j++){
    const box=groups[j]
    for(let i=0;i<4;i++){
      const p=planes[i]
      if(p[0]*(p[0]<0?box.x0:box.x1)+p[1]*(p[1]<0?box.y0:box.y1)+
         p[2]*(p[2]<0?box.z0:box.z1)>=p[3])continue
      if(box.first>start)draw(start,box.first-start)
      start=groups[j+1]?.first??count
      break
    }
  }
  if(start<count)draw(start,count-start)
}

// Bounds of the camera's footprint on mean water level. Express the
// frustum in a horizontal frame, enclosing roll and off-axis projections.
// Fit the same number of rows between the visible banks of the frustum.
// The last term controls perspective spacing (zero for a vertical view).
export function waterRows(h,down,rollX,rollY,lens,shiftX=0,shiftY=0){
  const horizontal=Math.hypot(rollX,rollY)
  const x=lens[0]*(1+Math.abs(shiftX)),y=lens[1]*(1+Math.abs(shiftY))
  const cos=horizontal>.0001?Math.abs(rollY)/horizontal:1
  const sin=horizontal>.0001?Math.abs(rollX)/horizontal:0
  const vertical=1.035*(y*cos+x*sin),side=1.035*(x*cos+y*sin)
  // Leave a guard band for horizontal displacement and raised crests.
  const margin=4,far=4300
  const low=(horizontal-down*vertical)/Math.max(.00001,down+horizontal*vertical)
  const high=(horizontal+down*vertical)/Math.max(.00001,down-horizontal*vertical)
  const start=Math.min(far-1,h*low-margin*(1+Math.abs(low)))
  const end=Math.max(start+1,Math.min(far,h*high+margin*(1+Math.abs(high))))
  const span=end-start
  const ratio=span*horizontal/Math.max(4,down*h+horizontal*start+margin)
  return [start,span,ratio,side]
}

export function renderer(canvas,refresh=()=>{}){
  const contactVelocity=new Float32Array(28),sternLevels=new Float32Array(26)
  const g=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:true,preserveDrawingBuffer:false})
  if(!g)throw Error('WebGL 2 is unavailable. Enable hardware acceleration in your browser.')
  const multisample=g.getParameter(g.SAMPLES)>1
  const limit=Math.min(g.getParameter(g.MAX_RENDERBUFFER_SIZE),g.getParameter(g.MAX_TEXTURE_SIZE),...g.getParameter(g.MAX_VIEWPORT_DIMS))
  const release=[]
  const create = type=>{
    const item=g['create'+type]()
    release.push(()=>g['delete'+type](item))
    return item
  }
  const parallel=g.getExtension('KHR_parallel_shader_compile')
  const meter=frameCost(g),{stage}=meter
  release.push(meter.reset)
  const waiting=new Set(),surfaceLinks=new Set(),vertexStages=new Map(),bindings=new Map()
  release.push(()=>{waiting.clear();surfaceLinks.clear();vertexStages.clear();bindings.clear()})
  function link(vertex,fragment,surface=false){
    const pass=create('Program')
    for(const [kind,text] of [[g.VERTEX_SHADER,vertex],[g.FRAGMENT_SHADER,fragment]]){
      // A material edit typically changes only the fragment stage.
      // Programs sharing a vertex source can link to the same object.
      const shared=kind===g.VERTEX_SHADER
      let shader=shared&&vertexStages.get(text)
      if(!shader){
        shader=g.createShader(kind)
        release.push(()=>g.deleteShader(shader))
        g.shaderSource(shader,text)
        g.compileShader(shader)
        if(shared)vertexStages.set(text,shader)
      }
      g.attachShader(pass,shader)
    }
    // Submit both stages together. Asking for compile results after each
    // stage stalls the main thread even when the following link succeeds.
    g.linkProgram(pass)
    if(parallel)(surface?surfaceLinks:waiting).add(pass)
    return pass
  }
  function program(vertex,fragment,surface=false){
    const pass=link(vertex,fragment,surface)
    let draw
    const use=state=>(draw??=bindProgram(pass))(state)
    if(surface)use.pass=pass
    return use
  }
  function bindProgram(pass){
    if(bindings.has(pass))return bindings.get(pass)
    waiting.delete(pass)
    surfaceLinks.delete(pass)
    if(!g.getProgramParameter(pass,g.LINK_STATUS)){
      const logs=g.getAttachedShaders(pass).map(shader=>g.getShaderInfoLog(shader))
      throw Error([...logs,g.getProgramInfoLog(pass)].filter(Boolean).join('\n'))
    }
    const setters=[]
    const count=g.getProgramParameter(pass,g.ACTIVE_UNIFORMS)
    for(let i=0;i<count;i++){
      const {name,type}=g.getActiveUniform(pass,i)
      const loc=g.getUniformLocation(pass,name)
      const key=name.replace('[0]','')
      const apply=({
        [g.FLOAT]:v=>g.uniform1f(loc,v), [g.FLOAT_VEC2]:v=>g.uniform2fv(loc,v),
        [g.FLOAT_VEC3]:v=>g.uniform3fv(loc,v),[g.FLOAT_VEC4]:v=>g.uniform4fv(loc,v),
        [g.UNSIGNED_INT_SAMPLER_2D]:v=>g.uniform1i(loc,v),[g.SAMPLER_2D]:v=>g.uniform1i(loc,v),[g.SAMPLER_3D]:v=>g.uniform1i(loc,v),[g.BOOL]:v=>g.uniform1i(loc,v),[g.INT]:v=>g.uniform1i(loc,v),
        [g.FLOAT_MAT3]:v=>g.uniformMatrix3fv(loc,false,v)
      })[type]
      if(!apply) throw Error('Unhandled uniform '+key)
      // Uniform state belongs to this program, even across mirror passes.
      // Scalars can be skipped by value. Vectors and arrays are often
      // mutated in place (wake, FFT and camera), always upload those.
      if(type===g.FLOAT||type===g.BOOL||type===g.INT||type===g.SAMPLER_2D||type===g.SAMPLER_3D){
        let last=NaN
        setters.push(state=>{
          const value=state[key]
          if(last!==value){apply(value);last=value}
        })
      }else setters.push(state=>apply(state[key]))
    }
    const bind=state=>{
      g.useProgram(pass)
      for(const set of setters)set(state)
    }
    bindings.set(pass,bind)
    return bind
  }
  function upload({vertices,indices,groups},stride=6){
    const vao=create('VertexArray')
    g.bindVertexArray(vao)
    g.bindBuffer(g.ARRAY_BUFFER,create('Buffer'))
    g.bufferData(g.ARRAY_BUFFER,vertices,g.STATIC_DRAW)
    g.enableVertexAttribArray(0)
    g.vertexAttribPointer(0,min(stride,3),g.FLOAT,false,4*stride,0)
    if(stride>3){
      g.enableVertexAttribArray(1)
      g.vertexAttribPointer(1,3,g.FLOAT,false,24,12)
    }
    g.bindBuffer(g.ELEMENT_ARRAY_BUFFER,create('Buffer'))
    g.bufferData(g.ELEMENT_ARRAY_BUFFER,indices,g.STATIC_DRAW)
    const count=indices.length
    const strideBytes=indices.BYTES_PER_ELEMENT
    const format=strideBytes===2?g.UNSIGNED_SHORT:g.UNSIGNED_INT
    const range=(first,n)=>{
      meter.count(n/3)
      g.drawElements(g.TRIANGLES,n,format,first*strideBytes)
    }
    return (instances=1,view)=>{
      g.bindVertexArray(vao)
      if(view&&groups?.length){
        const cull=groups[0].x0===undefined?groveRanges:cliffRanges
        cull(groups,count,view,range)
      }
      else{
        meter.count(count/3*instances)
        g.drawElementsInstanced(g.TRIANGLES,count,format,0,instances)
      }
    }
  }
  const clear=()=>{while(release.length)release.pop()()}
  try{
    // Keep the water-only export independent of the sky and island programs.
    // Submit both stages up front and wait only at their first use.
    let rockDepth
    function depthPass(){
      // Use the identical projected position and cutoff as objectFragment.
      return rockDepth??=program(shaders.objectVertex,`#version 300 es
precision highp float;
in vec3 world;
uniform float flip,facetResponse;
out vec4 color;
void main(){
  if(world.y<-.07&&(flip<0.||facetResponse<=0.))discard;
  color=vec4(0.);
}`)
    }
    const skies=[],worlds=[]
    function sceneryPass(cache,vertex,fragment,offshore){
      const key=Number(offshore)
      if(!cache[key]){
        cache[key]=program(vertex,shaders.sceneryShader(fragment,offshore))
      }
      return cache[key]
    }
    function skyPass(sea,s){
      // Only create a reduced program on an exact, fully covered opening.
      // A general sky already in the cache also covers this endpoint. Don't
      // force a second compilation at the end of a weather transition.
      if(sea&&(!skies[1]||skies[2])&&shaders.fullFront(s)){
        return skies[2]??=program(shaders.skyVertex,shaders.sceneryShader(shaders.stormSkyFragment,true))
      }
      return sceneryPass(skies,shaders.skyVertex,shaders.skyFragment,sea)
    }
    const worldPass=sea=>sceneryPass(worlds,shaders.objectVertex,shaders.objectFragment,sea)
    const sky=state=>skyPass(state.offshore,state)(state)
    const world=state=>worldPass(state.offshore)(state)
    let flumeSheet,flumeGrid
    const surfaces=[]
    const effects=new Map()
    function bindField(key,source){
      const unit=key==='paint'?21:key==='light'?22:23
      let slot=effects.get(key)
      if(!source){
        if(slot){g.deleteTexture(slot.texture);effects.delete(key)}
        return 0
      }
      const fp=key==='hydraulic'
      if(slot?.source===source&&slot.version===source.version)return unit
      g.activeTexture(g.TEXTURE0+unit)
      if(!slot){
        slot={texture:g.createTexture()}
        effects.set(key,slot)
        g.bindTexture(g.TEXTURE_2D,slot.texture)
        for(const k of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D,k,g.CLAMP_TO_EDGE)
        g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,fp?g.NEAREST:g.LINEAR)
        g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,fp?g.NEAREST:g.LINEAR)
      }else g.bindTexture(g.TEXTURE_2D,slot.texture)
      const {size,data,height=size}=source
      const type=fp?g.FLOAT:g.UNSIGNED_BYTE
      // A sparse wake reuses its CPU buffer. A skipped frame, a new field,
      // or a dense update needs a complete upload to keep the GPU in sync.
      const dirty=source.dirty
      if(dirty&&slot.source?.data===data&&source.version===slot.version+1&&
         dirty.length<=6&&dirty.reduce((sum,r)=>sum+r.w*r.h,0)<size*height*.65){
        g.pixelStorei(g.UNPACK_ROW_LENGTH,size)
        try{
          for(const {x,y,w,h} of dirty)
            g.texSubImage2D(g.TEXTURE_2D,0,x,y,w,h,g.RGBA,type,data,4*(y*size+x))
        }finally{g.pixelStorei(g.UNPACK_ROW_LENGTH,0)}
      }else if(slot.source?.size===size)g.texSubImage2D(g.TEXTURE_2D,0,0,0,size,height,g.RGBA,type,data)
      else g.texImage2D(g.TEXTURE_2D,0,fp?g.RGBA32F:g.RGBA8,size,height,0,g.RGBA,type,data)
      slot.source=source;slot.version=source.version
      g.activeTexture(g.TEXTURE1)
      return unit
    }
    const clearFields=()=>{for(const id of effects.keys())bindField(id,null)}
    release.push(clearFields)
    const walls={}
    let lamps,wall,yacht,cruiser,trawl,workingBoat,marineWorld,mirrorFrame=0,lastScene=''
    let atlasImage,landTexture
    function materials(state){
      state.landscapeReady=false
      state.landscapeMap=0
      if(!state.detailedWater||state.offshore||state.habitat===6||!(state.land||state.boat))return
      if(!atlasImage){
        atlasImage=sheetImage()
        if(!atlasImage)return
        if(!atlasImage.complete){
          atlasImage.addEventListener('load',refresh,{once:true})
          release.push(()=>atlasImage.removeEventListener('load',refresh))
        }
      }
      if(!atlasImage.naturalWidth)return
      if(!landTexture){
        landTexture=create('Texture')
        g.activeTexture(g.TEXTURE13)
        g.bindTexture(g.TEXTURE_2D,landTexture)
        g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,atlasImage)
        g.generateMipmap(g.TEXTURE_2D)
        g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR)
        g.activeTexture(g.TEXTURE1)
        lastScene=''
      }
      state.landscapeReady=true
      state.landscapeMap=13
    }
    const shore={},banks={}
    let fftMap,fftSize,fftVersion,fftData
    function uploadSpectrum(fft,t){
      if(!fft)return
      const data=fft.update(t),n=fft.size,rows=data.length/(n*4)
      if(fftData===data&&fftVersion===fft.version)return
      g.activeTexture(g.TEXTURE9)
      fftMap??=create('Texture')
      g.bindTexture(g.TEXTURE_2D,fftMap)
      if(fftSize===n&&fftData.length===data.length)g.texSubImage2D(g.TEXTURE_2D,0,0,0,n,rows,g.RGBA,g.FLOAT,data)
      else{
        g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.NEAREST)
        g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.NEAREST)
        g.texImage2D(g.TEXTURE_2D,0,g.RGBA32F,n,rows,0,g.RGBA,g.FLOAT,data)
        fftSize=n
      }
      fftData=data
      fftVersion=fft.version
      g.activeTexture(g.TEXTURE1)
    }
    let dyeTexture,lastDye
    function uploadDye(ramp){
      if(lastDye===ramp)return
      g.activeTexture(g.TEXTURE10)
      if(!dyeTexture){
        dyeTexture=create('Texture')
        g.bindTexture(g.TEXTURE_2D,dyeTexture)
        g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR)
        g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.LINEAR)
        g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE)
        g.texImage2D(g.TEXTURE_2D,0,g.RGBA16F,rampResolution,1,0,g.RGBA,g.HALF_FLOAT,rampRow(ramp))
      }else{
        g.bindTexture(g.TEXTURE_2D,dyeTexture)
        g.texSubImage2D(g.TEXTURE_2D,0,0,0,rampResolution,1,g.RGBA,g.HALF_FLOAT,rampRow(ramp))
      }
      g.activeTexture(g.TEXTURE1)
      lastDye=ramp
    }
    const emptyTrail=[0,0,0,0],emptyContacts=new Float32Array(32)
    let trailTexture,trailData,trailSize,trailVersion,trailBox=emptyTrail
    function clearTrail(){
      if(trailTexture)g.deleteTexture(trailTexture)
      trailTexture=trailData=null
      trailBox=emptyTrail
      trailSize=0
    }
    release.push(clearTrail)
    function uploadTrail(history){
      if(!history){
        if(trailTexture)clearTrail()
        return
      }
      const {data,size,version,box}=history
      trailBox=box
      if(trailData===data&&trailVersion===version&&trailSize===size)return
      g.activeTexture(g.TEXTURE11)
      try{
        if(!trailTexture){
          trailTexture=g.createTexture()
          g.bindTexture(g.TEXTURE_2D,trailTexture)
          g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR)
          g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.LINEAR)
          g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE)
          g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE)
        }else g.bindTexture(g.TEXTURE_2D,trailTexture)
        if(trailSize===size)g.texSubImage2D(g.TEXTURE_2D,0,0,0,size,size,g.RGBA,g.UNSIGNED_BYTE,data)
        else g.texImage2D(g.TEXTURE_2D,0,g.RGBA8,size,size,0,g.RGBA,g.UNSIGNED_BYTE,data)
        trailData=data
        trailVersion=version
        trailSize=size
      }finally{
        g.activeTexture(g.TEXTURE1)
      }
    }
    const seaBands=[]
    let depthGrid=null,depthTexture,linearBed=false
    function clearDepth(){
      if(depthTexture)g.deleteTexture(depthTexture)
      depthTexture=depthGrid=null
    }
    release.push(clearDepth)
    function uploadDepth(grid){
      if(!grid){clearDepth();return}
      const {width,height,data}=grid
      if(!depthTexture||width!==depthGrid.width||height!==depthGrid.height){
        const limit=g.getParameter(g.MAX_TEXTURE_SIZE)
        if(width>limit||height>limit)throw RangeError('Depth map exceeds the GPU texture limit')
      }
      g.activeTexture(g.TEXTURE8)
      try{
        if(!depthTexture){
          depthTexture=g.createTexture()
          linearBed=!!g.getExtension('OES_texture_float_linear')
          g.bindTexture(g.TEXTURE_2D,depthTexture)
          g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,linearBed?g.LINEAR:g.NEAREST)
          g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,linearBed?g.LINEAR:g.NEAREST)
        }else g.bindTexture(g.TEXTURE_2D,depthTexture)
        if(depthGrid&&width===depthGrid.width&&height===depthGrid.height)
          g.texSubImage2D(g.TEXTURE_2D,0,0,0,width,height,g.RED,g.FLOAT,data)
        else g.texImage2D(g.TEXTURE_2D,0,g.R32F,width,height,0,g.RED,g.FLOAT,data)
        depthGrid=grid
      }finally{
        g.activeTexture(g.TEXTURE1)
      }
    }
    function prepareBand(dispersive){
      const target=dispersive?g.TEXTURE_3D:g.TEXTURE_2D
      if(seaBands[+dispersive])return
      const band=seaBands[+dispersive]=create('Texture')
      g.activeTexture(g.TEXTURE7)
      g.bindTexture(target,band)
      if(dispersive)g.texImage3D(target,0,g.RGBA8,128,128,32,0,g.RGBA,g.UNSIGNED_BYTE,windMap(true))
      else g.texImage2D(target,0,g.RGBA,128,128,0,g.RGBA,g.UNSIGNED_BYTE,windMap())
      g.texParameteri(target,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR)
      g.generateMipmap(target)
      g.activeTexture(g.TEXTURE1)
    }
    function shoreBatch(state){
      const small=state.detail<.6
      const grove=habitat.groveStyle(state,state.landscapeReady)
      return banks[state.scene+small+grove]??=upload(habitat.shoreMesh(state.scene,small,grove))
    }
    const impactLevels=impactSampler()
    let leaves,cast,atlas,target,zBuffer,mapSize=0,sunKey='',sunDir
    function projectShade(state,profile){
      state.leafAA=false
      state.shadeSize=0
      state.canopyMap=6
      state.shadeMap=0
      state.shadeDir=state.light
      if(state.habitat<3||state.habitat>5||!state.land||state.externalLight)return
      if(!leaves){
        leaves=create('Texture')
        g.activeTexture(g.TEXTURE6)
        g.bindTexture(g.TEXTURE_2D,leaves)
        g.texImage2D(g.TEXTURE_2D,0,g.RGBA,512,512,0,g.RGBA,g.UNSIGNED_BYTE,habitat.leafMap())
        g.generateMipmap(g.TEXTURE_2D)
        g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR)
        for(const axis of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D,axis,g.CLAMP_TO_EDGE)
        g.activeTexture(g.TEXTURE1)
      }
      if(!state.landShadows)return
      const size=Math.min(limit,profile.shadow)
      // Quantize shadow refresh separately from camera rendering. Low and
      // Balanced avoid a second geometry pass on every animated frame.
      const key=shadowKey(state,profile,size,state.light,state.t)
      if(sunKey!==key){
        cast??=program(habitat.shadowVertex,habitat.shadowFragment)
        target??=create('Framebuffer')
        zBuffer??=create('Renderbuffer')
        atlas??=create('Texture')
        g.bindFramebuffer(g.FRAMEBUFFER,target)
        if(mapSize!==size){
          g.activeTexture(g.TEXTURE5)
          g.bindTexture(g.TEXTURE_2D,atlas)
          g.texImage2D(g.TEXTURE_2D,0,g.RGBA,size,size,0,g.RGBA,g.UNSIGNED_BYTE,null)
          g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.NEAREST)
          g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.NEAREST)
          g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,atlas,0)
          g.bindRenderbuffer(g.RENDERBUFFER,zBuffer)
          g.renderbufferStorage(g.RENDERBUFFER,g.DEPTH_COMPONENT24,size,size)
          g.framebufferRenderbuffer(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.RENDERBUFFER,zBuffer)
          if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('Sunlight map unavailable')
          g.activeTexture(g.TEXTURE1)
          mapSize=size
        }
        g.enable(g.DEPTH_TEST)
        g.viewport(0,0,size,size)
        g.clearColor(1,1,1,1)
        g.clear(g.COLOR_BUFFER_BIT|g.DEPTH_BUFFER_BIT)
        sunDir=state.light
        cast(state)
        shoreBatch(state)()
        g.bindFramebuffer(g.FRAMEBUFFER,null)
        sunKey=key
      }
      state.shadeDir=sunDir
      state.shadeSize=size
      state.shadeMap=5
    }
    let bank,falls,fallDraw,fog,motes
    function nature(state,land){
      if(state.habitat<3||state.habitat>5)return
      if(land){
        bank??=program(habitat.bankVertex,habitat.bankFragment)
        const draw=shoreBatch(state)
        bank(state)
        if(state.leafAA){
          g.enable(g.SAMPLE_ALPHA_TO_COVERAGE)
          g.colorMask(true,true,true,false)
        }
        draw(1,state)
        if(state.leafAA){
          g.colorMask(true,true,true,true)
          g.disable(g.SAMPLE_ALPHA_TO_COVERAGE)
        }
      }
      if(state.habitat===3){
        falls??=program(habitat.fallsVertex,habitat.fallsFragment)
        fallDraw??=upload(habitat.cataract())
        falls(state)
        fallDraw()
      }
    }
    let model,bowSpray,spindrift,spray,crown
    const props={}
    const grids={}
    // Only defer opaque water. The record carries a sky sentinel for
    // partially covered views, including gaps behind steep crests.
    // The normal grid still writes the final MSAA depth
    // at every sample along ships, shorelines and overlapping waves.
    let flight,flightDisabled=false
    const aerialPasses=new Map(),emptyWater=new Float32Array(4)
    const records=new Map(),resolves=new Map()
    const skyRecord=new Uint32Array([0,0,0,0xffffffff])
    function releaseFlight(){
      if(!flight)return
      for(const texture of flight.maps)g.deleteTexture(texture)
      g.deleteRenderbuffer(flight.z)
      g.deleteFramebuffer(flight.geometry)
      g.deleteFramebuffer(flight.shading)
      flight=null
    }
    release.push(releaseFlight)
    function flightBuffers(width,height,offshore){
      const channels=offshore?4:3
      if(flight?.width===width&&flight.height===height&&flight.channels===channels)return true
      releaseFlight()
      // Use even-height strips so derivative quads never cross a join.
      // The lit image stays full size. Cap intermediate storage even at 4K.
      const strips=Math.ceil(width*height/1048576)
      const rows=min(height,2*Math.ceil(height/(2*strips)))
      const maps=[],geometry=g.createFramebuffer(),shading=g.createFramebuffer(),z=g.createRenderbuffer()
      flight={geometry,shading,z,maps,width,height,rows,channels}
      const targets=[]
      const attach=(i,format,slot)=>{
        const map=g.createTexture()
        maps.push(map)
        g.activeTexture(g.TEXTURE0+16+i)
        g.bindTexture(g.TEXTURE_2D,map)
        g.texStorage2D(g.TEXTURE_2D,1,format,width,i===4?height:rows)
        g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.NEAREST)
        g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.NEAREST)
        g.framebufferTexture2D(g.FRAMEBUFFER,slot,g.TEXTURE_2D,map,0)
      }
      g.bindFramebuffer(g.FRAMEBUFFER,geometry)
      for(let i=0;i<channels;i++){
        targets.push(g.COLOR_ATTACHMENT0+i)
        attach(i,g.RGBA32UI,targets[i])
      }
      g.drawBuffers(targets)
      g.bindRenderbuffer(g.RENDERBUFFER,z)
      g.renderbufferStorage(g.RENDERBUFFER,g.DEPTH_COMPONENT24,width,rows)
      g.framebufferRenderbuffer(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.RENDERBUFFER,z)
      g.bindRenderbuffer(g.RENDERBUFFER,null)
      let ok=g.checkFramebufferStatus(g.FRAMEBUFFER)===g.FRAMEBUFFER_COMPLETE
      g.bindFramebuffer(g.FRAMEBUFFER,shading)
      attach(4,g.RGBA8,g.COLOR_ATTACHMENT0)
      ok=ok&&g.checkFramebufferStatus(g.FRAMEBUFFER)===g.FRAMEBUFFER_COMPLETE
      g.bindFramebuffer(g.FRAMEBUFFER,null)
      g.activeTexture(g.TEXTURE1)
      if(!ok){releaseFlight();flightDisabled=true}
      return ok
    }
    function flightPasses({variant,features,detail,facets,offshore}){
      let passes=aerialPasses.get(variant)
      if(!passes){
        const vertex=shaders.surfaceVertex(features,offshore)
        // Glow, paint and optical edits change only the lighting program.
        // Reuse the exact geometry and MSAA programs and their uniform cache.
        const recordKey=(features&(2|1024|2048))|Number(offshore)
        if(!records.has(recordKey))records.set(recordKey,link(vertex,shaders.aerialSurface(features&2,offshore),true))
        const shade=link(shaders.skyVertex,shaders.waterShader(detail,facets,false,offshore,false,features,true),true)
        if(!resolves.has(vertex))resolves.set(vertex,link(vertex,shaders.aerialResolve,true))
        passes={pending:[records.get(recordKey),shade,resolves.get(vertex)]}
        aerialPasses.set(variant,passes)
      }
      return passes
    }
    function fly(state,grid,plan){
      const passes=flightPasses(plan),variant=plan.variant
      if(passes.pending){
        // During a camera move, keep drawing with the already-linked
        // forward program while the browser builds the aerial variant.
        if(parallel&&surfaces[variant]&&passes.pending.some(p=>!g.getProgramParameter(p,parallel.COMPLETION_STATUS_KHR)))return false
        if(passes.pending.some(p=>!g.getProgramParameter(p,g.LINK_STATUS))){
          flightDisabled=true
          releaseFlight()
          return false
        }
        passes.record=bindProgram(passes.pending[0])
        passes.shade=bindProgram(passes.pending[1])
        passes.finish=bindProgram(passes.pending[2])
        passes.pending=null
      }
      if(!flightBuffers(canvas.width,canvas.height,state.offshore))return false
      const {width,height,rows,geometry,shading}=flight
      Object.assign(state,{flightPos:16,flightParcel:17,flightTangent:18,flightFold:19,flightColor:20})
      for(let row=0;row<height;row+=rows){
        g.bindFramebuffer(g.FRAMEBUFFER,geometry)
        g.viewport(0,-row,width,height)
        g.clear(g.DEPTH_BUFFER_BIT)
        // Every strip reuses the same attachments. Mark uncovered pixels
        // before rasterizing so an old wave can never appear above the sea.
        g.clearBufferuiv(g.COLOR,0,skyRecord)
        passes.record(state)
        grid()
        g.bindFramebuffer(g.FRAMEBUFFER,shading)
        // A moving shoreline can expose a pixel from the previous frame.
        // A zero alpha value is a dry sample, not black water.
        if(!row)g.clearBufferfv(g.COLOR,0,emptyWater)
        g.viewport(0,row,width,min(rows,height-row))
        g.disable(g.DEPTH_TEST)
        g.bindVertexArray(null)
        state.flightY=row
        passes.shade(state)
        arrays(g.TRIANGLES,0,3)
        g.enable(g.DEPTH_TEST)
      }
      g.bindFramebuffer(g.FRAMEBUFFER,null)
      g.viewport(0,0,width,height)
      passes.finish(state)
      grid()
      return true
    }

    let fieldTexture
    function prepareField(){
      if(fieldTexture)return
      g.activeTexture(g.TEXTURE0)
      fieldTexture=create('Texture')
      g.bindTexture(g.TEXTURE_2D,fieldTexture)
      g.texImage2D(g.TEXTURE_2D,0,g.RGBA,512,512,0,g.RGBA,g.UNSIGNED_BYTE,surfaceMap())
      g.generateMipmap(g.TEXTURE_2D)
      g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR)
      g.activeTexture(g.TEXTURE1)
    }
    g.activeTexture(g.TEXTURE1)
    const mirror=create('Texture')
    g.bindTexture(g.TEXTURE_2D,mirror)
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR)
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.LINEAR)
    for(const axis of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D,axis,g.CLAMP_TO_EDGE)
    const frame=create('Framebuffer'),depth=create('Renderbuffer')
    let w=0,h=0,lastMirrorEye=null,mirrorLevels=1,splitBytes=0
    function resize(width,height){
      w=width
      h=height
      mirrorLevels=1
      g.bindTexture(g.TEXTURE_2D,mirror)
      g.texImage2D(g.TEXTURE_2D,0,g.RGBA,w,h,0,g.RGBA,g.UNSIGNED_BYTE,null)
      g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,mirror,0)
      g.bindRenderbuffer(g.RENDERBUFFER,depth)
      g.renderbufferStorage(g.RENDERBUFFER,g.DEPTH_COMPONENT24,w,h)
      g.framebufferRenderbuffer(g.FRAMEBUFFER,g.DEPTH_ATTACHMENT,g.RENDERBUFFER,depth)
      if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)throw Error('Reflection buffer unavailable')
    }
    const env=create('Texture')
    function environment(image){
      g.activeTexture(g.TEXTURE2)
      g.bindTexture(g.TEXTURE_2D,env)
      g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR)
      g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE)
      if(image)g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,image)
      else g.texImage2D(g.TEXTURE_2D,0,g.RGBA,1,1,0,g.RGBA,g.UNSIGNED_BYTE,new Uint8Array([128,161,190,255]))
      g.activeTexture(g.TEXTURE1)
    }
    environment()
    function propsPass(state,bodies){
      if(!bodies.length)return
      model??=program(shaders.objectVertex,shaders.propFragment)
      for(const body of bodies){
        const u=cos(body.roll),v=sin(body.roll),a=cos(body.yaw),b=sin(body.yaw)
        const origin=[body.x,body.y,body.z]
        const basis=[a*u,v,-b*u,-a*v,u,b*v,b,0,a]
        model({...state,basis,origin,boat:true})
        const draw=props[body.kind]??=upload(prop(body.kind))
        draw()
      }
    }
    function backdrop(state,bodies,visible,deferSky=false,main=false){
      // Only the multisampled, opaque main view can use alpha to mask
      // samples. Preserve alpha on cutouts for compositing and captures.
      state.leafAA=main&&visible&&multisample&&state.land&&state.habitat>=3&&state.habitat<=5
      g.clearColor(0,0,0,state.leafAA?1:0)
      g.clear(g.DEPTH_BUFFER_BIT | g.COLOR_BUFFER_BIT)
      g.enable(g.DEPTH_TEST)
      nature(state,state.land)
      if(state.land&&state.habitat<3){
        const landState={...state,boat:false}
        const detail=state.detail
        const key=(state.landscapeReady?'scan':'plain')+detail
        const islands=state.offshore?(shore['channel'+detail]??=upload(channel(detail<.6))):(shore[key]??=upload(coastStrips(coastline(detail,state.landscapeReady))))
        // Offset away from the viewer, then use normal LESS in the
        // color pass. Tied depths retain the original draw order.
        if(state.offshore){
          depthPass()(landState)
          g.colorMask(false,false,false,false)
          g.enable(g.POLYGON_OFFSET_FILL)
          g.polygonOffset(0,2)
          try{islands(1,state)}finally{
            g.polygonOffset(0,0)
            g.disable(g.POLYGON_OFFSET_FILL)
            g.colorMask(true,true,true,true)
          }
        }
        world(landState)
        islands(1,state)
      }
      if(state.boat){
        world(state)
        const hull=state.offshore?(state.styleId===2?(workingBoat??=upload(trawler(true))):(trawl??=upload(trawler()))):state.landscapeReady&&state.habitat===1?
          (cruiser??=upload(cruisingBoat())):(yacht??=upload(sailboat()))
        hull()
      }
      propsPass(state,bodies)
      if(!deferSky)skyAndLamps(state,visible)
    }
    function skyAndLamps(state,visible){
      // Shade only the samples left uncovered by opaque scenery and water.
      if(visible){
        g.depthFunc(g.LEQUAL)
        g.bindVertexArray(null)
        sky(state)
        arrays(g.TRIANGLES,0,3)
        g.depthFunc(g.LESS)
      }
      if(state.offshore&&state.boat&&state.bloom>0){
        lamps??=program(shaders.lampVertex,shaders.lampFragment)
        g.enable(g.BLEND)
        g.blendFuncSeparate(g.SRC_ALPHA,g.ONE,g.ZERO,g.ONE)
        g.depthMask(false)
        g.bindVertexArray(null)
        lamps({...state,bufferHeight:state.flip<0?h:canvas.height})
        arrays(g.POINTS,0,7)
        g.depthMask(true)
        g.disable(g.BLEND)
      }
    }
    function marinePass(state,bodies,diving){
      marineWorld??={meshes:[]}
      if(diving)state.detailedWater=marine.detailedDive(state)
      state.bedReady=false
      state.bedAtlas=state.bedRange=0
      state.bedCone=marine.bedCone(state.forward[1],state.rightAxis[1],state.lens)
      const image=diving&&marine.diveArt(state,state.eye[1])
      if(image&&!marineWorld.image){
        marineWorld.image=image
        if(!image.complete){
          image.addEventListener('load',refresh,{once:true})
          release.push(()=>image.removeEventListener('load',refresh))
        }
      }
      if(image?.naturalWidth){
        // The banks and their mirror are finished. Borrow the land sampler
        // until the end of this pass, including during waterline blends.
        g.activeTexture(g.TEXTURE13)
        if(!marineWorld.atlas){
          marineWorld.atlas=create('Texture')
          g.bindTexture(g.TEXTURE_2D,marineWorld.atlas)
          g.texImage2D(g.TEXTURE_2D,0,g.RGBA,g.RGBA,g.UNSIGNED_BYTE,image)
          g.generateMipmap(g.TEXTURE_2D)
          g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR)
        }else g.bindTexture(g.TEXTURE_2D,marineWorld.atlas)
        g.activeTexture(g.TEXTURE1)
        state.bedReady=true
        state.bedAtlas=13
        state.bedRange=marine.bedRange(state)
      }
      try{drawMarine(state,bodies,diving)}
      finally{
        if(state.bedReady){
          g.activeTexture(g.TEXTURE13)
          g.bindTexture(g.TEXTURE_2D,landTexture||null)
          g.activeTexture(g.TEXTURE1)
        }
      }
    }
    function divePass(state){
      marineWorld??={meshes:[]}
      return hasFinish(state)?(marineWorld.lit??=program(shaders.skyVertex,finishShader(marine.submerged,true))):
        (marineWorld.water??=program(shaders.skyVertex,marine.submerged))
    }
    function lifePass(){
      marineWorld??={meshes:[]}
      return marineWorld.life??=program(marine.seaLifeVertex,marine.seaLifeFragment)
    }
    function drawMarine(state,bodies,diving){
      const {meshes}=marineWorld
      const water=diving&&divePass(state)
      const bounded=state.tankLife&&state.areaId===3
      if(diving){
        g.clear(g.DEPTH_BUFFER_BIT)
        if(state.mappedBed||state.bedReady&&state.habitat===0){
          g.enable(g.DEPTH_TEST)
          g.depthFunc(g.LEQUAL)
        }else g.disable(g.DEPTH_TEST)
        state.bedProjection=[-1,-.14]
        state.linearBed=linearBed&&!!depthGrid
        g.bindVertexArray(null)
        water(state)
        arrays(g.TRIANGLES,0,3)
        g.depthFunc(g.LESS)
        g.enable(g.DEPTH_TEST)
        propsPass(state,bodies)
        if(state.simpleBed)return
      }
      const life=lifePass()
      const attenuate=diving&&!bounded&&state.detailedWater
      if(attenuate){
        g.enable(g.BLEND)
        g.blendFuncSeparate(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA,g.ONE,g.ONE_MINUS_SRC_ALPHA)
      }
      if(state.bed!=='abyss'&&(!diving||marine.nearBed(state,state.eye[1]))){
        if(bounded){
          meshes[4]??=upload(marine.marineMesh(4))
          life({...state,species:4})
          meshes[4](1)
          if(state.coral){
            meshes[5]??=upload(marine.marineMesh(5))
            life({...state,species:5})
            meshes[5](18)
          }
        }
        if(state.bedReady){
          const batches=marineWorld.scans??=new Map()
          for(let i=0;i<marine.bedLayers(state.scene);i++){
            const copies=marine.bedCopies(state,i,state.bedRange)
            if(!copies)continue
            const mesh=marine.bedMesh(state.scene,i)
            if(!batches.has(mesh))batches.set(mesh,upload(mesh))
            life({...state,species:6+i})
            batches.get(mesh)(copies)
          }
        }else if(state.rocks){life({...state,species:2});(meshes[2]??=upload(marine.marineMesh(2)))(bounded?64:256)}
        if(state.plants){life({...state,species:1});(meshes[1]??=upload(marine.marineMesh(1)))(bounded?121:484)}
      }
      if(state.fish){life({...state,species:0});(meshes[0]??=upload(marine.marineMesh(0)))(state.fish)}
      if(attenuate)g.disable(g.BLEND)
      if(diving&&(state.particles||state.bubblePlume)){
        g.bindVertexArray(null)
        g.enable(g.BLEND)
        g.depthMask(false)
        g.blendFuncSeparate(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA,g.ONE,g.ONE_MINUS_SRC_ALPHA)
        life({...state,species:3})
        arrays(g.POINTS,0,marine.divePoints(state))
        g.depthMask(true)
        g.disable(g.BLEND)
      }
    }
    let merge,upper,lower,wetWall,tankImage,tankW,tankH
    release.push(()=>{if(tankImage)g.deleteTexture(tankImage)})
    function glassPass(glass){
      if(!glass)return wall??=program(wallVertex,wallFragment)
      const define=source=>source.replace('#version 300 es',
        '#version 300 es\n#define TANK_REFRACTION 1\n#define CAPTURED_CANVAS 1')
      return wetWall??=program(define(wallVertex),define(wallFragment))
    }
    function captureTank(){
      const {width,height}=canvas
      g.activeTexture(g.TEXTURE12)
      if(!tankImage){
        tankImage=g.createTexture()
        g.bindTexture(g.TEXTURE_2D,tankImage)
        g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR)
        for(const axis of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D,axis,g.CLAMP_TO_EDGE)
      }else g.bindTexture(g.TEXTURE_2D,tankImage)
      if(width!==tankW||height!==tankH){
        tankW=width
        tankH=height
        g.texImage2D(g.TEXTURE_2D,0,g.RGBA8,width,height,0,g.RGBA,g.UNSIGNED_BYTE,null)
      }
      g.copyTexSubImage2D(g.TEXTURE_2D,0,0,0,0,0,width,height)
      g.activeTexture(g.TEXTURE1)
    }
    function copyView(id,unit){
      g.activeTexture(g.TEXTURE0+unit)
      g.bindTexture(g.TEXTURE_2D,id)
      g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR)
      g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE)
      g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE)
      g.copyTexImage2D(g.TEXTURE_2D,0,g.RGBA,0,0,canvas.width,canvas.height,0)
      splitBytes=canvas.width*canvas.height*8
      g.activeTexture(g.TEXTURE1)
    }
    // Lens diffusion belongs to the final camera, never a reflection pass
    // or the host renderer. Keep only a quarter-resolution light pyramid
    // plus the resolved frame. Reuse storage until the viewport changes.
    let extract,scatter,lensTarget,sourceImage,highlights,lensW=0,lensH=0
    function resetLens(){
      if(sourceImage)g.deleteTexture(sourceImage)
      if(highlights)g.deleteTexture(highlights)
      sourceImage=highlights=null
      lensW=lensH=0
    }
    release.push(resetLens)
    function diffuse(strength){
      stage('bloom')
      extract??=program(shaders.skyVertex,shaders.brightPass)
      scatter??=program(shaders.skyVertex,shaders.diffusePass)
      lensTarget??=create('Framebuffer')
      const width=canvas.width,height=canvas.height
      const smallW=Math.ceil(width/4),smallH=Math.ceil(height/4)
      if(width!==lensW||height!==lensH){
        resetLens()
        const allocate=(unit,w,h,levels)=>{
          const tex=g.createTexture()
          g.activeTexture(unit)
          g.bindTexture(g.TEXTURE_2D,tex)
          g.texStorage2D(g.TEXTURE_2D,levels,g.RGBA8,w,h)
          g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,levels>1?g.LINEAR_MIPMAP_LINEAR:g.LINEAR)
          g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE)
          g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE)
          return tex
        }
        sourceImage=allocate(g.TEXTURE14,width,height,1)
        highlights=allocate(g.TEXTURE15,smallW,smallH,Math.min(8,1+Math.floor(Math.log2(Math.max(smallW,smallH)))))
        lensW=width
        lensH=height
      }
      g.activeTexture(g.TEXTURE14)
      g.copyTexSubImage2D(g.TEXTURE_2D,0,0,0,0,0,width,height)
      g.bindFramebuffer(g.FRAMEBUFFER,lensTarget)
      g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,highlights,0)
      g.viewport(0,0,smallW,smallH)
      g.disable(g.DEPTH_TEST)
      g.disable(g.BLEND)
      g.bindVertexArray(null)
      extract({image:14})
      arrays(g.TRIANGLES,0,3)
      g.bindFramebuffer(g.FRAMEBUFFER,null)
      g.activeTexture(g.TEXTURE15)
      g.generateMipmap(g.TEXTURE_2D)
      g.activeTexture(g.TEXTURE1)
      g.viewport(0,0,width,height)
      g.enable(g.BLEND)
      g.blendFuncSeparate(g.ONE_MINUS_DST_COLOR,g.ONE,g.ZERO,g.ONE)
      scatter({highlights:15,lensBloom:strength,radius:Math.max(.25,Math.log2(height/270))})
      arrays(g.TRIANGLES,0,3)
      g.disable(g.BLEND)
      g.enable(g.DEPTH_TEST)
    }
    function arrays(mode,offset,count){
      if(mode===g.POINTS)meter.count(0,count)
      else meter.count(count/3)
      g.drawArrays(mode,offset,count)
    }
    function neutral(settings){
      return {...settings,mode:'plain',land:false,boat:false,tankLife:false,
        sun:50,bearing:30,sunColor:'#ffffff',intensity:0,glitter:0,shimmer:0,reflection:0,
        clouds:0,cloudShadow:0,haze:0,stars:0,flash:false,rain:0,storm:0,mist:0,bloom:0,
        fish:0,rocks:0,plants:0,particles:0,bubblePlume:0,diveLamp:0,shafts:0,caustics:0,bed:'abyss',sprayAmount:0}
    }
    function draw(settings,waves,camera,t,impacts,bodies,host,quality){
      prepareField()
      if(flight&&(camera.eye[1]<.52||canvas.width!==flight.width||canvas.height!==flight.height))releaseFlight()
      if(sourceImage&&(!settings.lensBloom||settings.area==='tank'||
        quality==='low'||!['complete','included'].includes(settings.mode)))resetLens()
      // The neutral material preview hides the Studio landscape, including
      // its generated chart. A user-painted or imported bed is still water data.
      const chart=settings.neutralPreview&&host.depthGrid?.basin?null:host.depthGrid
      if((chart??null)!==depthGrid)uploadDepth(chart)
      // Both sides of a connected waterline share one history snapshot.
      uploadTrail(settings.neutralPreview?null:trailMap(waves,quality))
      // Inspection is a draw-time override. Keep the preset, weather clock,
      // spectrum and physics live so toggling back cannot reset the water.
      if(settings.neutralPreview){
        settings=neutral(settings)
        host={sky:'#778891',hasMap:false}
        bodies=[]
      }
      const [x,y,z]=camera.eye
      if(settings.crossing==='connected'&&y<.52&&(depthGrid||settings.shelf)&&depthAt(settings,depthGrid,x,z)<=0){
        render(settings,waves,camera,t,impacts,bodies,host,quality,true)
        return
      }
      // An orbit below the waterline can still be wholly outside the tank.
      const tankOutside=settings.area==='tank'&&(y<=-settings.bedDepth||
        Math.abs(x-settings.centerX)>settings.width*.5||Math.abs(z-settings.centerZ)>settings.length*.5)
      if(!settings.underwater||tankOutside||settings.crossing!=='connected'||Math.abs(y)>=.52){
        render(settings,waves,camera,t,impacts,bodies,host,quality,tankOutside)
        return
      }
      // A submerged lens only sees the air through refraction. The old
      // half-metre split composited dry scenery over fully submerged views.
      // Only blend the two views across the physical size of a small lens.
      const wetOptics=settings.area!=='tank'&&marine.detailedDive(settings)
      const centre=wetOptics?max(-.39,min(.39,sample(waves,x,z,t).height)):0
      const gap=y-centre
      if(wetOptics&&Math.abs(gap)>.054){
        const under=gap<0
        const lensY=under?min(y,-.035):max(y,.035)
        render(settings,waves,lensY===y?camera:{...camera,eye:[x,lensY,z]},t,impacts,bodies,host,quality)
        return
      }
      merge??=program(shaders.skyVertex,marine.transition)
      upper??=create('Texture')
      lower??=create('Texture')
      // Let the lens move through the interface. A pair of fixed cameras
      // separated by 1.04 m visibly freezes the bed in shallow water.
      const natural=settings.style==='natural'&&settings.area!=='tank'
      const clearance=wetOptics?.035:.52
      render(settings,waves,{...camera,eye:[x,max(clearance,y),z]},t,impacts,bodies,host,quality)
      copyView(upper,3)
      const below=(settings.bedFollowsDepth||depthGrid?.basin)&&(depthGrid||settings.shelf)&&settings.area!=='tank'
        ?Math.min(.52,depthAt(settings,depthGrid,x,z)*.65):.52
      render(settings,waves,{...camera,eye:[x,-min(below,max(clearance,-y)),z]},t,impacts,bodies,host,quality)
      copyView(lower,4)
      g.disable(g.DEPTH_TEST)
      g.bindVertexArray(null)
      const illustrated=settings.area!=='tank'
      const interfacePlane=marine.lensEdge((u,v)=>sample(waves,u,v,t).height,
        x,z,centre,camera.forward,camera.rightAxis,camera.upAxis,camera.lens)
      const wetLens=natural?min(.9,.27*settings.surfaceFilter+.92*settings.ripples):
        settings.style==='fantasy'&&['cove','swamp','falls'].includes(settings.scene)
        ?settings.filmGrade*Math.min(1,settings.ripples*3):0
      stage('waterline')
      merge({airView:3,waterView:4,level:wetOptics?gap/.054:y/.52,t,illustrated,...interfacePlane,wetLens,wetOptics,
        ink:settings.ink,
        lighting:Math.min(1,settings.intensity)*(1-.7*min(1,max(0,-settings.sun/8)))*(1-.57*settings.storm)})
      arrays(g.TRIANGLES,0,3)
    }
    // Plan without drawing or advancing the simulation. Both preloading
    // and live rendering use the same program key, including animated masks.
    function surfacePlan(s,waves,camera,quality,grid){
      const offshore=s.scene==='ocean'&&s.area!=='tank'
      const base=offshore?shaders.surfaceFeatures(s,waves):shaders.inlandFeatures(s)
      // The plain photographic ocean has a lightweight light input. Keep
      // one linked program when toggling glow. Painted regions and material
      // layers still require the full composition path.
      const direct=offshore&&(base&64)&&(quality==='balanced'||s.quality==='auto')&&!s.regions?.length&&!s.finishLayers?.length
      const features=base|(direct?8192:finishFeatures(s))|(waves.flume?1024:0)|(waves.peaks?2048:0)
      const detail=Number(offshore&&renderProfile(quality).detail===1)
      const facets=offshore&&s.facetResponse===1
      const zones=zoneUniforms(s)
      const local=zones.zoneCount>0&&zonesInView(zones,camera.eye,camera.forward,camera.rightAxis,camera.upAxis,camera.lens)
      const ramped=rampPath(s.colorRamp)
      const variant=features*64+detail+(facets?2:0)+(local?4:0)+(offshore?8:0)+ramped*16
      const sky=s.mode==='complete'||s.mode==='included'
      const free=!s.shelf&&!grid
      const flightTarget=offshore?free&&(features&64):
        s.scene==='cove'&&(s.style==='natural'||s.style==='fantasy')&&(free||!s.shelf&&grid?.strand)
      // An unmapped sea and the cove strand are opaque, even at the bank.
      const overhead=camera.eye[1]>=16&&camera.forward[1]+Math.abs(camera.rightAxis[1])*camera.lens[0]+
        Math.abs(camera.upAxis[1])*camera.lens[1]<-.09
      const horizon=offshore&&oceanResolve(quality,multisample,canvas.width,canvas.height,camera.eye[1],s.quality==='auto')
      const aerial=!!(flightTarget&&sky&&!waves.flume&&!local&&!ramped&&s.area==='infinite'&&s.opacity===1&&
        (overhead||horizon)&&!flightDisabled)
      return {variant,offshore,features,detail,facets,local,zones,ramped,aerial,sky}
    }
    function forwardPass({variant,features,detail,facets,local,offshore,ramped}){
      return surfaces[variant]??=program(shaders.surfaceVertex(features),
        shaders.waterShader(detail,facets,local,offshore,ramped,features),true)
    }
    // A link can outlive its selection. Wait only for programs the current
    // view will actually draw. A later edit can reuse an unfinished link,
    // including a geometry pass shared by two aerial lighting variants.
    function surfacePrograms(plan){
      if(plan.aerial)return flightPasses(plan).pending??[]
      return [forwardPass(plan).pass]
    }
    function preloadEffect(effect,s,waves,camera,host,quality){
      if(!parallel||waiting.size||camera.eye[1]<0)return false
      const plan=surfacePlan(s,waves,camera,quality,host.depthGrid)
      if(effect==='glow'&&(plan.features&8192))return false
      const extra=effect==='glow'?512:512|4096
      const next=(plan.features&~8192)|extra
      if(next===plan.features)return false
      plan.variant+=(next-plan.features)*64
      plan.features=next
      if(!surfacePrograms(plan).some(pass=>surfaceLinks.has(pass)))return false
      g.flush()
      return true
    }
    function progress(plan,active){
      // Submit links before synthesizing the texture. The worker driver
      // can compile while the CPU prepares the very same wave samples.
      if(!fieldTexture||plan.offshore&&!seaBands[+(!!(plan.features&32))]){
        if(parallel&&(waiting.size||active.some(pass=>surfaceLinks.has(pass))))g.flush()
        prepareField()
        if(plan.offshore)prepareBand(!!(plan.features&32))
      }
      if(!parallel)return 0
      for(const pass of waiting)if(g.getProgramParameter(pass,parallel.COMPLETION_STATUS_KHR))waiting.delete(pass)
      let remaining=waiting.size
      for(const pass of active)if(surfaceLinks.has(pass)){
        if(g.getProgramParameter(pass,parallel.COMPLETION_STATUS_KHR))surfaceLinks.delete(pass)
        else remaining++
      }
      return remaining
    }
    function prepare(s,waves,camera,host,quality,bodyCount,environmentEnabled){
      if(!environmentEnabled){
        s=neutral({...s,neutralPreview:true})
        if(host.depthGrid?.basin)host={...host,depthGrid:null}
        bodyCount=0
      }
      const [x,y,z]=camera.eye
      const tank=s.area==='tank'
      const outside=tank&&(y<=-s.bedDepth||Math.abs(x-s.centerX)>s.width*.5||Math.abs(z-s.centerZ)>s.length*.5)
      const crossing=!outside&&s.underwater&&s.crossing==='connected'&&Math.abs(y)<.52
      const below=!outside&&y<0
      if(bodyCount)model??=program(shaders.objectVertex,shaders.propFragment)
      if(crossing||below){
        divePass(s)
        if(!s.simpleBed)lifePass()
        if(crossing)merge??=program(shaders.skyVertex,marine.transition)
      }
      if(tank){
        const glass=s.tankRefraction>0&&s.transmission>0&&s.opacity>0&&
          (bodyCount||s.tankLife||s.mode==='complete'&&(s.boat||s.land))
        if(s.tankLife)lifePass()
        glassPass(glass)
      }
      const plan=surfacePlan(s,waves,camera,quality,host.depthGrid)
      const {offshore,sky}=plan
      const scene=s.mode==='complete',included=scene||s.mode==='current'
      const land=included&&s.land,boat=included&&s.boat
      const isolated=s.mode==='inherit'||s.mode==='plain'||s.mode==='current'&&!s.studioLight
      const mirror=!isolated&&!flatFinish(s)&&s.reflection>0
      const id=habitat.habitatId(s.scene)
      // Queue the most expensive work first. Never synchronously ask for
      // link status until the extension reports completion.
      const surface=!below||crossing
      const active=surface?surfacePrograms(plan):[]
      // Start the relevant embedded image while programs link. Otherwise
      // the first prepared frame builds a second, temporary landscape and
      // changes appearance a frame later when the scan arrives.
      if((land||boat)&&!offshore&&id!==6&&shaders.detailedWater(s))sheetImage()
      if(below||crossing)marine.diveArt(s,y)
      if(surface&&(sky||mirror)||below&&marine.throughWindow(s,camera.forward[1],camera.rightAxis[1],camera.upAxis[1],camera.lens)){
        if(surface)skyPass(offshore,s)
        if(boat||land&&id<3)worldPass(offshore)
        if(land&&offshore)depthPass()
        if(boat&&offshore&&s.bloom>0)lamps??=program(shaders.lampVertex,shaders.lampFragment)
      }
      if(id>=3&&id<=5){
        if(land){
          bank??=program(habitat.bankVertex,habitat.bankFragment)
          if(!isolated&&s.landShadows)cast??=program(habitat.shadowVertex,habitat.shadowFragment)
          if(scene&&s.motes>0)motes??=program(habitat.moteVertex,habitat.moteFragment)
        }
        if(id===3){
          falls??=program(habitat.fallsVertex,habitat.fallsFragment)
          if(s.mist)fog??=program(habitat.mistVertex,habitat.mistFragment)
        }
      }
      if(!surface)return progress(plan,active)
      if(offshore&&boat&&scene&&s.physics!=='off'&&s.wash>0&&s.sprayAmount>0&&(s.shipSpeed>.4||s.height>.13))
        bowSpray??=program(shaders.bowVertex,shaders.sprayFragment)
      if(shaders.crestCount(s,waves.rmsSlope,quality))spindrift??=program(shaders.crestVertex,shaders.sprayFragment)
      if(sky&&(s.rain>0||s.weather==='storm'||s.weather==='rain')&&s.rainStreaks>0)spray??=program(shaders.sprayVertex,shaders.sprayFragment)
      if(sky&&quality!=='low'&&s.area!=='tank'&&s.lensBloom>0){
        extract??=program(shaders.skyVertex,shaders.brightPass)
        scatter??=program(shaders.skyVertex,shaders.diffusePass)
      }
      if(waves.flume&&(s.flumeCurl||s.flumeFill))flumeSheet??=program(shaders.view+sheetVertex,shaders.view+sheetFragment)
      return progress(plan,active)
    }
    function render(settings,waves,camera,t,impacts,bodies,host,quality,dry=false){
      stage('setup')
      const profile=renderProfile(quality)
      const inheritSky=settings.mode==='inherit',plain=settings.mode==='plain'||settings.mode==='current'&&!settings.studioLight
      const isolated=inheritSky||plain
      const scene=settings.mode==='complete'
      const visual=inheritSky?{...settings,sun:host.sun,bearing:host.bearing,clouds:0,
        cloudShadow:0,sunColor:host.color,glitter:host.intensity?settings.glitter:0,intensity:host.intensity||.8,haze:host.haze,stars:0,flash:false}:settings
      const angle=shaders.skyElevation(visual),az=visual.bearing*rad
      const boat=(scene||settings.mode==='current')&&settings.boat
      const plan=surfacePlan(visual,waves,camera,quality,depthGrid)
      const {offshore,features}=plan
      if(flight&&!plan.aerial)releaseFlight()
      waves.course=settings.scene==='cove'&&settings.area!=='tank'?sailCourse(settings,t):null
      if(offshore)prepareBand(!!(features&32))
      uploadSpectrum(waves.fft,t)
      const ride=!offshore&&boat&&settings.physics!=='off'
      const bolt=shaders.stormPulse(visual,t,offshore)
      const state={
        trailTexture:trailTexture?11:0,trailBox,
        liquidContacts:waves.trails?.contacts||emptyContacts,contactCount:waves.trails?.count||0,
        fftGrid:waves.fft?9:0,fftLengths:waves.fft?.lengths||[0,0],fftOrbit:waves.fft?.orbit||0,fftRidge:waves.fft?.ridge||[0,0,0,0],phaseBend:waves.fft?.variation||0,
        lensClearance:settings.underwater&&settings.crossing==='connected'&&camera.eye[1]<.52&&camera.eye[1]>=0&&settings.area!=='tank'?.093:0,
        waterRows:waterRows(camera.eye[1],-camera.forward[1],camera.rightAxis[1],camera.upAxis[1],camera.lens),
        ...visual,...camera,offshore,detailedWater:shaders.detailedWater(visual),frontShape:shaders.frontShape(visual,offshore&&!isolated),habitat:habitat.habitatId(settings.scene),plain,externalLight:isolated,irradiance:shaders.skyFill(visual,isolated),rmsSlope:waves.rmsSlope,crestShape:waves.crestShape,ridgePinch:waves.pinch,packetRms:waves.packetRms,detail:profile.detail,areaLength:settings.length,areaId:['infinite','rectangle','ellipse','tank'].indexOf(settings.area),t,flip:-1,reflectionPass:offshore,impacts,field:0,windBand:offshore?7:0,mirror:1,mirrorScale:shaders.mirrorScale(visual),envMap:2,hostColor:rgb(host.sky),hasMap:host.hasMap,
        boat,land:(scene||settings.mode==='current')&&settings.land,inheritSky,bolt,night:min(1,max(0,-visual.sun/8)),
        cloudKind:['cumulus','cirrus','front'].indexOf(visual.cloudType),
        floorTint:rgb(visual.floorTint),shaftTint:rgb(visual.shaftTint),scatterTint:rgb(visual.scatterTint),mirrorTint:rgb(visual.mirrorTint),glintTint:rgb(visual.glintTint),shadowTint:rgb(visual.shadowTint),lightTint:rgb(visual.lightTint),
        gameTint:rgb(visual.gameTint),crestTint:rgb(visual.crestTint),foamTint:rgb(visual.foamTint),styleId:['natural','game','fantasy','anime'].indexOf(visual.style),
        bedKind:['sand','stone','crystal','abyss','mud'].indexOf(visual.bed),
        ...mooring(waves,t,ride),
        light:[sin(az)*cos(angle),sin(angle),cos(az)*cos(angle)],
        wind:[sin(settings.wind*rad),cos(settings.wind*rad)],
        wakeFrame:waves.userWake?.frame||waves.vessel?.frame||[0,0,0,1],wakeScale:waves.userWake?.scale||1,wakeNight:min(1,max(0,-visual.sun/8)),
        turnRate:waves.userWake?.state.turnRate||waves.vessel?.state.turnRate||0,
        shipSpeed:settings.neutralPreview?0:waves.userWake?.state.speed||waves.vessel?.state.speed||0,
        waves:waves.waves,phases:waves.phase,lag:waves.lag,foamPhase:waves.foamPhase,foamHistory:waves.foamHistory,drift:waves.drift
      }
      for(const k of ['deep','shoal','glow','skyTop','sunColor','objectColor','waterTint'])state[k]=rgb(visual[k])
      state.bandPeaks=waves.peaks||flatBands
      if(features&8192)Object.assign(state,lightUniforms(visual,waves,state.wakeNight,quality,bindField))
      else if(features&512)Object.assign(state,lightUniforms(visual,waves,state.wakeNight,quality,bindField),finishUniforms(settings))
      else if(effects.size){bindField('paint',null);bindField('light',null)}
      state.hydraulic=bindField('hydraulic',waves.flume?.surface)
      state.hydraulicBox=waves.flume?.surface.box
      state.profileAmount=offshore&&boat&&settings.physics!=='off'?settings.hullContact:0
      state.contactVelocity=contactVelocity
      if(offshore&&boat)Object.assign(state,pose(settings,waves,t,state.profileAmount?contactVelocity:null))
      if(state.profileAmount&&(state.styleId===2||state.styleId===0))sternProfile(waves,t,state,settings.draft,sternLevels)
      state.sternLevels=sternLevels
      state.contactProfile=state.profileAmount?hullProfile(waves,t,state,settings.draft):dryHull
      Object.assign(state,rampUniforms(settings.colorRamp),depthUniforms(settings,depthGrid,depthGrid?8:0))
      materials(state)
      if(state.land&&state.landShadows&&state.habitat>=3&&state.habitat<=5&&!isolated)stage('shadows')
      projectShade(state,profile)
      if(camera.eye[1]<0&&!dry){
        state.flip=1
        state.overheadLand=marine.throughWindow(settings,camera.forward[1],camera.rightAxis[1],camera.upAxis[1],camera.lens)
        state.overheadMap=0
        if(state.overheadLand){
          stage('window')
          // Reuse the dormant reflection buffer for an upward view. The
          // projection is world-aligned, so panning never invalidates it.
          const size=min(limit,profile.coastal)
          const [x,,z]=camera.eye
          const key=['skyward',x,z,state.scene,state.landscapeReady,state.boat,state.vegetation,state.fallsHeight,
            state.sun,state.storm,state.intensity,Math.floor(t*(state.habitat===3?24:10))].join(',')
          if(w!==size||h!==size||lastScene!==key||settings.force){
            g.bindFramebuffer(g.FRAMEBUFFER,frame)
            if(w!==size||h!==size)resize(size,size)
            g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR)
            g.viewport(0,0,size,size)
            backdrop({...state,eye:[x,.024,z],forward:[0,1,0],rightAxis:[1,0,0],upAxis:[0,0,1],
              lens:[marine.windowLens,marine.windowLens]},[],false)
            g.bindFramebuffer(g.FRAMEBUFFER,null)
            lastScene=key
          }
          state.overheadMap=1
        }
        g.viewport(0,0,canvas.width,canvas.height)
        stage('dive')
        marinePass(state,bodies,true)
        return
      }
      // Rough sky reflections are already filtered over neighbouring
      // texels. Spend the full resolution on the visible waves and glints.
      // Fully matte Game motifs discard the reflection sample. Keep the
      // sampler complete but skip the extra scene draw and mip chain.
      const mirrorOff=isolated||flatFinish(settings)
      const hasSky=scene||settings.mode==='included'
      if(hasSky||!mirrorOff&&settings.reflection>0){
        skyPass(offshore,visual)
        if(boat||state.land&&state.habitat<3)worldPass(offshore)
      }
      const filtered=offshore||(state.detailedWater&&settings.windGrain>0&&profile.detail>.5)
      const [mw,mh]=mirrorOff?[1,1]:mirrorSize(settings,quality,canvas.width,canvas.height,false,limit)
      // The camera and hull travel together. Reusing the last mirror for
      // a fraction of a metre is safe during steady tracking. Rotations,
      // jumps, waterline changes and edits still refresh immediately.
      const key=[...camera.forward,...camera.lens,state.mirrorScale,settings.mode,settings.preset,boat,state.land,offshore,filtered].join(',')
      const tracking=waves.vessel&&settings.followBoat&&state.shipSpeed>0
      const moved=!lastMirrorEye||camera.eye[1]!==lastMirrorEye[1]||
        Math.hypot(camera.eye[0]-lastMirrorEye[0],camera.eye[2]-lastMirrorEye[2])>(tracking?.47:0)
      const resizeNeeded=w!==mw||h!==mh
      const cadence=profile.cadence
      if(resizeNeeded||!mirrorOff&&settings.reflection>0&&(lastScene!==key||moved||mirrorFrame++%cadence===0||bolt>.05||settings.force)){
        stage('reflection')
        g.bindFramebuffer(g.FRAMEBUFFER,frame)
        if(resizeNeeded)resize(mw,mh)
        g.viewport(0,0,w,h)
        if(!mirrorOff&&settings.reflection>0){
          const capture=state.mirrorScale===1?state:{...state,lens:camera.lens.map(axis=>axis/state.mirrorScale)}
          backdrop(capture,bodies,true)
        }
        g.bindFramebuffer(g.FRAMEBUFFER,null)
        g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,filtered?g.LINEAR_MIPMAP_LINEAR:g.LINEAR)
        if(filtered)g.generateMipmap(g.TEXTURE_2D)
        mirrorLevels=filtered?32:1
        lastMirrorEye=camera.eye
      }
      lastScene=key
      g.viewport(0,0,canvas.width,canvas.height)
      state.flip=1
      state.reflectionPass=false
      const scenery=scene?state:{...state,boat:false,land:false}
      // In the main camera an opaque surface writes depth across most
      // of the screen. Let the depth test skip the hidden cloud layers.
      // A transparent export or a reflected camera still needs its sky first.
      // The inland depth path can be translucent on an imported shore.
      // Only defer the sky if every fragment written by water is opaque.
      const transparentBank=!depthGrid?.basin&&(settings.shelf||depthGrid)&&settings.shoreTransparency>0
      const deferSky=hasSky&&settings.opacity===1&&!state.wetFeather&&settings.area!=='tank'&&
        (offshore||!transparentBank)
      stage('scenery')
      backdrop(scenery,bodies,hasSky,deferSky,true)
      if(settings.area==='tank'&&settings.tankLife)marinePass(state,bodies,false)
      // The main framebuffer already contains the interior. Copy before the
      // top and side draws to avoid a feedback loop or redrawing the scene.
      const glass=settings.area==='tank'&&settings.tankRefraction>0&&settings.transmission>0&&
        settings.opacity>0&&(bodies.length>0||settings.tankLife||scenery.boat||scenery.land)
      if(glass){
        captureTank()
        state.tankImage=12
      }else if(tankImage){
        g.deleteTexture(tankImage)
        tankImage=null
        tankW=tankH=0
      }
      stage('surface')
      if(plan.local)Object.assign(state,plan.zones)
      if(plan.ramped===2){uploadDye(settings.colorRamp);state.rampTable=10}
      const grid=grids[quality]??=upload(oceanMesh(...profile.grid),2)
      const aerial=plan.aerial&&fly(state,grid,plan)
      if(!aerial)forwardPass(plan)(state)
      const tank=settings.area==='tank'
      if(settings.opacity<1||state.wetFeather>0||tank&&settings.transmission>0||(!offshore||isolated)&&settings.shoreTransparency>0&&!depthGrid?.basin&&(settings.shelf||depthGrid)){
        g.enable(g.BLEND)
        g.blendFuncSeparate(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA,g.ONE,g.ONE_MINUS_SRC_ALPHA)
      }
      if(!aerial)grid()
      if(deferSky){stage('sky');g.disable(g.BLEND);skyAndLamps(scenery,true)}
      if(waves.flume&&(state.flumeCurl||state.flumeFill)){
        stage('sheets')
        const props=sheetState(settings,waves,t)
        flumeSheet??=program(shaders.view+sheetVertex,shaders.view+sheetFragment)
        flumeGrid??=upload(oceanMesh(80,36),2)
        g.enable(g.BLEND)
        g.blendFuncSeparate(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA,g.ONE,g.ONE_MINUS_SRC_ALPHA)
        for(const jetPass of [false,true])if((jetPass?props.sheetJet:props.sheetWave)[3]>.005){
          flumeSheet({...state,...props,jetPass})
          flumeGrid()
        }
      }
      if(tank){
        stage('glass')
        const drawWall=glassPass(glass)
        const shellDraw=walls[quality]??=upload(shell(...profile.grid))
        g.enable(g.BLEND)
        g.blendFuncSeparate(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA,g.ONE,g.ONE_MINUS_SRC_ALPHA)
        // In a standalone aquarium the captured canvas contains the
        // entire background. The pane composes it in premultiplied RGBA.
        if(glass&&settings.tankLife&&state.detailedWater)g.disable(g.BLEND)
        drawWall(state)
        shellDraw()
      }
      g.disable(g.BLEND)
      g.bindVertexArray(null)
      stage('particles')
      if(state.habitat===3&&settings.mist){
        fog??=program(habitat.mistVertex,habitat.mistFragment)
        g.enable(g.BLEND)
        g.blendFuncSeparate(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA,g.ONE,g.ONE_MINUS_SRC_ALPHA)
        g.depthMask(false)
        fog(state)
        arrays(g.POINTS,0,quality==='low'?510:1280)
        g.depthMask(true)
        g.disable(g.BLEND)
      }
      if(scene&&state.land&&state.motes>0&&state.habitat>=3&&state.habitat<=5){
        motes??=program(habitat.moteVertex,habitat.moteFragment)
        g.enable(g.BLEND)
        g.depthMask(false)
        g.blendFuncSeparate(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA,g.ONE,g.ONE_MINUS_SRC_ALPHA)
        motes(state)
        arrays(g.POINTS,0,quality==='low'?163:364)
        g.depthMask(true)
        g.disable(g.BLEND)
      }
      if(state.offshore&&state.sprayAmount>0&&state.wash>0&&settings.physics!=='off'&&
        (state.shipSpeed>.4||state.boat&&settings.height>.13)&&(!state.boat||scene)){
        bowSpray??=program(shaders.bowVertex,shaders.sprayFragment)
        g.enable(g.BLEND)
        g.blendFuncSeparate(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA,g.ONE,g.ONE_MINUS_SRC_ALPHA)
        g.depthMask(false)
        bowSpray({...state,falling:false,bufferHeight:canvas.height})
        arrays(g.POINTS,0,quality==='low'?448:profile.detail===1?1568:1008)
        g.depthMask(true)
        g.disable(g.BLEND)
      }
      const particles=shaders.crestCount(state,waves.rmsSlope,quality)
      if(particles){
        spindrift??=program(shaders.crestVertex,shaders.sprayFragment)
        g.enable(g.BLEND)
        g.blendFuncSeparate(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA,g.ONE,g.ONE_MINUS_SRC_ALPHA)
        g.depthMask(false)
        spindrift({...state,falling:false,bufferHeight:canvas.height})
        arrays(g.POINTS,0,particles)
        g.depthMask(true)
        g.disable(g.BLEND)
      }
      const impactsVisible=impacts.some((value,i)=>i%4===2&&t-value<1.35)
      const drops=state.rain>0&&state.rainStreaks>0&&(scene||settings.mode==='included')
      if(drops||impactsVisible){
        spray??=program(shaders.sprayVertex,shaders.sprayFragment)
        g.enable(g.BLEND)
        g.depthMask(false)
        g.blendFuncSeparate(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA,g.ONE,g.ONE_MINUS_SRC_ALPHA)
        Object.assign(state,impactLevels(settings,waves,impacts,t,camera.eye,depthGrid))
        if(impactsVisible){
          if(state.splashCrown>0&&impacts.some((v,i)=>i%4===3&&v>.32&&t-impacts[i-1]<1.32)){
            crown??=program(shaders.crownVertex,shaders.crownFragment)
            crown(state)
            arrays(g.TRIANGLES,0,shaders.crownCount)
          }
          spray({...state,falling:false,bufferHeight:canvas.height,rainSide:1})
          arrays(g.POINTS,0,800)
        }
        if(drops){
          const rainSide=shaders.rainSide(quality)
          spray({...state,falling:true,bufferHeight:canvas.height,rainSide})
          arrays(g.POINTS,800,rainSide*rainSide)
        }
        g.depthMask(true)
        g.disable(g.BLEND)
      }
      if(!tank&&hasSky&&quality!=='low'&&settings.lensBloom>0&&canvas.width&&canvas.height)
        diffuse(settings.lensBloom)
    }
    function timedDraw(...args){return meter.measure(draw,...args)}
    function costs(){
      const textureBytes={}
      for(const [k,v] of effects)textureBytes[k]=v.source.data.byteLength
      // The three local rows preserve unquantized position and tangents.
      // Ocean fold history needs a fourth. Account for RGBA8 resolve too.
      if(flight)textureBytes.aerial=flight.width*(flight.channels*16*flight.rows+4*flight.height)
      if(w*h>1)textureBytes.reflection=rgbaBytes(w,h,mirrorLevels)
      if(depthGrid)textureBytes.depth=depthGrid.width*depthGrid.height*4
      if(trailTexture)textureBytes.trails=trailSize*trailSize*4
      if(fftData)textureBytes.spectrum=fftData.byteLength
      if(mapSize)textureBytes.shadows=mapSize*mapSize*4
      if(lensW)textureBytes.bloom=rgbaBytes(lensW,lensH)+rgbaBytes(Math.ceil(lensW/4),Math.ceil(lensH/4),8)
      if(tankImage)textureBytes.glass=rgbaBytes(tankW,tankH)
      if(splitBytes)textureBytes.waterline=splitBytes
      return {textureBytes,...meter.report()}
    }
    return {draw:timedDraw,prepare,preloadEffect,costs,profile:meter.profile,environment,dispose:clear,limit}
  }catch(e){clear();throw e}
}
