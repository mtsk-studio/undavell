import {trawler,channel,pose,hullProfile,mooring} from './maritime.js'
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
  const moving=state.vegetation>0&&state.storm>.1
  const gust=moving?Math.floor(t*(profile.detail<.6?3:profile.detail<1?6:10)):0
  return [size,state.scene,state.style,state.landscapeReady,state.gameStyle>0,state.fallsHeight,state.vegetation,gust,
    state.wind,Math.round(state.storm*8),...light.map(v=>Math.round(v*125))].join('/')
}
export function renderProfile(quality){
  return profiles[quality]||profiles.balanced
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

export function oceanMesh(cols,rows){
  const points=new Float32Array((cols+1)*(rows+1)*2)
  const indices=new Uint32Array(cols*rows*6)
  let k=0
  for(let y=0;y<=rows;y++) for(let x=0;x<=cols;x++){
    const i=y*(cols+1)+x
    points[2*i]=2*x/cols-1
    points[2*i+1]=y/rows
    if(x&&y){
      // Avoid allocating a temporary array for every quad on tier changes.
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
  const contactVelocity=new Float32Array(28)
  const g=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:true,preserveDrawingBuffer:false})
  if(!g)throw Error('WebGL 2 is unavailable. Enable hardware acceleration in your browser.')
  const limit=Math.min(g.getParameter(g.MAX_RENDERBUFFER_SIZE),g.getParameter(g.MAX_TEXTURE_SIZE),...g.getParameter(g.MAX_VIEWPORT_DIMS))
  const release=[]
  const create = type=>{
    const item=g['create'+type]()
    release.push(()=>g['delete'+type](item))
    return item
  }
  function program(vertex,fragment){
    const pass=create('Program')
    for(const [kind,text] of [[g.VERTEX_SHADER,vertex],[g.FRAGMENT_SHADER,fragment]]){
      const shader=g.createShader(kind)
      g.shaderSource(shader,text)
      g.compileShader(shader)
      g.attachShader(pass,shader)
      g.deleteShader(shader)
    }
    // Submit both stages together. Asking for compile results after each
    // stage stalls the main thread even when the following link succeeds.
    g.linkProgram(pass)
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
        [g.SAMPLER_2D]:v=>g.uniform1i(loc,v),[g.SAMPLER_3D]:v=>g.uniform1i(loc,v),[g.BOOL]:v=>g.uniform1i(loc,v),[g.INT]:v=>g.uniform1i(loc,v),
        [g.FLOAT_MAT3]:v=>g.uniformMatrix3fv(loc,false,v)
      })[type]
      if(!apply) throw Error('Unhandled uniform '+key)
      setters.push(state=>apply(state[key]))
    }
    return state=>{
      g.useProgram(pass)
      for(const set of setters)set(state)
    }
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
    const range=(first,n)=>g.drawElements(g.TRIANGLES,n,g.UNSIGNED_INT,first*4)
    return (instances=1,view)=>{
      g.bindVertexArray(vao)
      if(view&&groups?.length)groveRanges(groups,count,view,range)
      else g.drawElementsInstanced(g.TRIANGLES,count,g.UNSIGNED_INT,0,instances)
    }
  }
  const clear=()=>{while(release.length)release.pop()()}
  try{
    const sky=program(shaders.skyVertex,shaders.skyFragment)
    const world=program(shaders.objectVertex,shaders.objectFragment)
    const surfaces=[]
    const walls={}
    let lamps,wall,yacht,cruiser,trawl,marineWorld,mirrorFrame=0,lastScene=''
    let atlasImage,landTexture
    function materials(state){
      state.landscapeReady=false
      state.landscapeMap=0
      if(state.styleId!==0||state.offshore||state.habitat===6||!(state.land||state.boat))return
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
      const grove=state.landscapeReady?'scan':state.scene==='swamp'&&state.gameStyle>0
      return banks[state.scene+small+grove]??=upload(habitat.shoreMesh(state.scene,small,grove))
    }
    const impactLevels=impactSampler()
    let leaves,cast,atlas,target,zBuffer,mapSize=0,sunKey='',sunDir
    function projectShade(state,profile){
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
        draw(1,state)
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
    g.activeTexture(g.TEXTURE0)
    g.bindTexture(g.TEXTURE_2D,create('Texture'))
    g.texImage2D(g.TEXTURE_2D,0,g.RGBA,512,512,0,g.RGBA,g.UNSIGNED_BYTE,surfaceMap())
    g.generateMipmap(g.TEXTURE_2D)
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR_MIPMAP_LINEAR)
    g.activeTexture(g.TEXTURE1)
    const mirror=create('Texture')
    g.bindTexture(g.TEXTURE_2D,mirror)
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR)
    g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.LINEAR)
    for(const axis of [g.TEXTURE_WRAP_S,g.TEXTURE_WRAP_T])g.texParameteri(g.TEXTURE_2D,axis,g.CLAMP_TO_EDGE)
    const frame=create('Framebuffer'),depth=create('Renderbuffer')
    let w=0,h=0,lastMirrorEye=null
    function resize(width,height){
      w=width
      h=height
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
    function backdrop(state,bodies,visible,deferSky=false){
      g.clearColor(0,0,0,0)
      g.clear(g.DEPTH_BUFFER_BIT | g.COLOR_BUFFER_BIT)
      g.enable(g.DEPTH_TEST)
      nature(state,state.land)
      if(state.land&&state.habitat<3){
        world({...state,boat:false})
        const detail=state.detail
        const key=(state.landscapeReady?'scan':'plain')+detail
        const islands=state.offshore?(shore['channel'+detail]??=upload(channel(detail<.6))):(shore[key]??=upload(coastline(detail,state.landscapeReady)))
        islands()
      }
      if(state.boat){
        world(state)
        const hull=state.offshore?(trawl??=upload(trawler())):state.landscapeReady&&state.habitat===1?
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
        g.drawArrays(g.TRIANGLES,0,3)
        g.depthFunc(g.LESS)
      }
      if(state.offshore&&state.boat&&state.bloom>0){
        lamps??=program(shaders.lampVertex,shaders.lampFragment)
        g.enable(g.BLEND)
        g.blendFuncSeparate(g.SRC_ALPHA,g.ONE,g.ZERO,g.ONE)
        g.depthMask(false)
        g.bindVertexArray(null)
        lamps({...state,bufferHeight:state.flip<0?h:canvas.height})
        g.drawArrays(g.POINTS,0,7)
        g.depthMask(true)
        g.disable(g.BLEND)
      }
    }
    function marinePass(state,bodies,diving){
      marineWorld??={meshes:[]}
      if(diving)marineWorld.water??=program(shaders.skyVertex,marine.submerged)
      const {meshes,water}=marineWorld
      const bounded=state.tankLife&&state.areaId===3
      if(diving){
        g.clear(g.DEPTH_BUFFER_BIT)
        if(state.mappedBed){
          g.enable(g.DEPTH_TEST)
          g.depthFunc(g.LEQUAL)
        }else g.disable(g.DEPTH_TEST)
        state.bedProjection=[-1,-.14]
        state.linearBed=linearBed&&!!depthGrid
        g.bindVertexArray(null)
        water(state)
        g.drawArrays(g.TRIANGLES,0,3)
        g.depthFunc(g.LESS)
        g.enable(g.DEPTH_TEST)
        propsPass(state,bodies)
        if(state.simpleBed)return
      }
      const life=marineWorld.life??=program(marine.seaLifeVertex,marine.seaLifeFragment)
      const attenuate=diving&&!bounded&&state.styleId===0
      if(attenuate){
        g.enable(g.BLEND)
        g.blendFuncSeparate(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA,g.ONE,g.ONE_MINUS_SRC_ALPHA)
      }
      if(state.bed!=='abyss'){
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
        if(state.rocks){life({...state,species:2});(meshes[2]??=upload(marine.marineMesh(2)))(bounded?64:256)}
        if(state.plants){life({...state,species:1});(meshes[1]??=upload(marine.marineMesh(1)))(bounded?121:484)}
      }
      if(state.fish){life({...state,species:0});(meshes[0]??=upload(marine.marineMesh(0)))(state.fish)}
      if(attenuate)g.disable(g.BLEND)
      if(diving&&state.particles){
        g.bindVertexArray(null)
        g.enable(g.BLEND)
        g.depthMask(false)
        g.blendFuncSeparate(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA,g.ONE,g.ONE_MINUS_SRC_ALPHA)
        life({...state,species:3})
        g.drawArrays(g.POINTS,0,Math.round(1600*state.particles))
        g.depthMask(true)
        g.disable(g.BLEND)
      }
    }
    let merge,upper,lower,wetWall,tankImage,tankW,tankH
    release.push(()=>{if(tankImage)g.deleteTexture(tankImage)})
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
      g.activeTexture(g.TEXTURE1)
    }
    function draw(settings,waves,camera,t,impacts,bodies,host,quality){
      if((host.depthGrid??null)!==depthGrid)uploadDepth(host.depthGrid)
      // Both sides of a connected waterline share one history snapshot.
      uploadTrail(settings.neutralPreview?null:trailMap(waves,quality))
      // Inspection is a draw-time override. Keep the preset, weather clock,
      // spectrum and physics live so toggling back cannot reset the water.
      if(settings.neutralPreview){
        settings={...settings,mode:'plain',land:false,boat:false,tankLife:false,
          sun:50,bearing:30,sunColor:'#ffffff',intensity:0,glitter:0,shimmer:0,reflection:0,
          clouds:0,cloudShadow:0,haze:0,stars:0,flash:false,rain:0,storm:0,mist:0,bloom:0,
          fish:0,rocks:0,plants:0,particles:0,shafts:0,caustics:0,bed:'abyss',sprayAmount:0}
        host={sky:'#778891',hasMap:false}
        bodies=[]
      }
      const [x,y,z]=camera.eye
      if(settings.crossing==='connected'&&y<.52&&(depthGrid||settings.shelf)&&depthAt(settings,depthGrid,x,z)<=0){
        render(settings,waves,camera,t,impacts,bodies,host,quality,true)
        return
      }
      const tankOutside=settings.area==='tank'&&(Math.abs(x-settings.centerX)>settings.width*.5||Math.abs(z-settings.centerZ)>settings.length*.5)
      if(!settings.underwater||tankOutside||settings.crossing!=='connected'||Math.abs(y)>=.52){
        render(settings,waves,camera,t,impacts,bodies,host,quality)
        return
      }
      merge??=program(shaders.skyVertex,marine.transition)
      upper??=create('Texture')
      lower??=create('Texture')
      render(settings,waves,{...camera,eye:[x,.52,z]},t,impacts,bodies,host,quality)
      copyView(upper,3)
      const below=(settings.bedFollowsDepth||depthGrid?.basin)&&(depthGrid||settings.shelf)&&settings.area!=='tank'
        ?Math.min(.52,depthAt(settings,depthGrid,x,z)*.65):.52
      render(settings,waves,{...camera,eye:[x,-below,z]},t,impacts,bodies,host,quality)
      copyView(lower,4)
      g.disable(g.DEPTH_TEST)
      g.bindVertexArray(null)
      const illustrated=settings.area!=='tank'
      const edge=[0,0,0]
      if(illustrated){
        // Reconstruct the curved edge of the water on the near side of
        // the camera from the same displaced surface used by buoyancy.
        const {forward,rightAxis,lens}=camera
        for(let i=0;i<3;i++){
          const across=(i-1)*lens[0]*.45
          edge[i]=sample(waves,x+forward[0]*.45+rightAxis[0]*across,
            z+forward[2]*.45+rightAxis[2]*across,t).height
        }
      }
      merge({airView:3,waterView:4,level:y/.52,t,illustrated,edge,
        vertical:[camera.forward[1],camera.upAxis[1]*camera.lens[1]],ink:settings.ink,
        lighting:Math.min(1,settings.intensity)*(1-.7*min(1,max(0,-settings.sun/8)))*(1-.57*settings.storm)})
      g.drawArrays(g.TRIANGLES,0,3)
    }
    function render(settings,waves,camera,t,impacts,bodies,host,quality,dry=false){
      const profile=renderProfile(quality)
      const inheritSky=settings.mode==='inherit',plain=settings.mode==='plain'||settings.mode==='current'&&!settings.studioLight
      const isolated=inheritSky||plain
      const scene=settings.mode==='complete'
      const visual=inheritSky?{...settings,sun:host.sun,bearing:host.bearing,clouds:0,
        cloudShadow:0,sunColor:host.color,glitter:host.intensity?settings.glitter:0,intensity:host.intensity||.8,haze:host.haze,stars:0,flash:false}:settings
      const angle=Math.abs(visual.sun)*rad,az=visual.bearing*rad
      const boat=(scene||settings.mode==='current')&&settings.boat
      const offshore=settings.scene==='ocean'&&settings.area!=='tank'
      const features=shaders.surfaceFeatures(visual)
      if(offshore)prepareBand(!!(features&32))
      uploadSpectrum(waves.fft,t)
      const ride=!offshore&&boat&&settings.physics!=='off'
      const bolt=shaders.stormPulse(visual,t,offshore)
      const state={
        trailTexture:trailTexture?11:0,trailBox,
        liquidContacts:waves.trails?.contacts||emptyContacts,contactCount:waves.trails?.count||0,
        fftGrid:waves.fft?9:0,fftLengths:waves.fft?.lengths||[0,0],fftOrbit:waves.fft?.orbit||0,phaseBend:waves.fft?.variation||0,
        waterRows:waterRows(camera.eye[1],-camera.forward[1],camera.rightAxis[1],camera.upAxis[1],camera.lens),
        ...visual,...camera,offshore,frontShape:shaders.frontShape(visual,offshore&&!isolated),habitat:habitat.habitatId(settings.scene),plain,externalLight:isolated,irradiance:shaders.skyFill(visual,isolated),rmsSlope:waves.rmsSlope,crestShape:waves.crestShape,detail:profile.detail,areaLength:settings.length,areaId:['infinite','rectangle','ellipse','tank'].indexOf(settings.area),t,flip:-1,reflectionPass:offshore,impacts,field:0,windBand:offshore?7:0,mirror:1,envMap:2,hostColor:rgb(host.sky),hasMap:host.hasMap,
        boat,land:(scene||settings.mode==='current')&&settings.land,inheritSky,bolt,night:min(1,max(0,-visual.sun/8)),
        cloudKind:['cumulus','cirrus','front'].indexOf(visual.cloudType),
        floorTint:rgb(visual.floorTint),shaftTint:rgb(visual.shaftTint),scatterTint:rgb(visual.scatterTint),mirrorTint:rgb(visual.mirrorTint),glintTint:rgb(visual.glintTint),shadowTint:rgb(visual.shadowTint),lightTint:rgb(visual.lightTint),
        gameTint:rgb(visual.gameTint),crestTint:rgb(visual.crestTint),foamTint:rgb(visual.foamTint),styleId:['natural','game','fantasy','anime'].indexOf(visual.style),
        bedKind:['sand','stone','crystal','abyss','mud'].indexOf(visual.bed),
        ...mooring(waves,t,ride),
        light:[sin(az)*cos(angle),sin(angle),cos(az)*cos(angle)],
        wind:[sin(settings.wind*rad),cos(settings.wind*rad)],
        wakeFrame:waves.userWake?.frame||waves.vessel?.frame||[0,0,0,1],wakeScale:waves.userWake?.scale||1,
        turnRate:waves.userWake?.state.turnRate||waves.vessel?.state.turnRate||0,
        shipSpeed:settings.neutralPreview?0:waves.userWake?.state.speed||waves.vessel?.state.speed||0,
        waves:waves.waves,phases:waves.phase,lag:waves.lag,foamPhase:waves.foamPhase,foamHistory:waves.foamHistory,drift:waves.drift
      }
      for(const k of ['deep','shoal','glow','skyTop','sunColor','objectColor','waterTint'])state[k]=rgb(visual[k])
      state.profileAmount=offshore&&boat&&settings.physics!=='off'?settings.hullContact:0
      state.contactVelocity=contactVelocity
      if(offshore&&boat)Object.assign(state,pose(settings,waves,t,state.profileAmount?contactVelocity:null))
      state.contactProfile=state.profileAmount?hullProfile(waves,t,state,settings.draft):dryHull
      Object.assign(state,rampUniforms(settings.colorRamp),depthUniforms(settings,depthGrid,depthGrid?8:0))
      materials(state)
      projectShade(state,profile)
      if(camera.eye[1]<0&&!dry){
        state.flip=1
        state.overheadLand=marine.throughWindow(settings,camera.forward[1],camera.rightAxis[1],camera.upAxis[1],camera.lens)
        state.overheadMap=0
        if(state.overheadLand){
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
        marinePass(state,bodies,true)
        return
      }
      // Rough sky reflections are already filtered over neighbouring
      // texels. Spend the full resolution on the visible waves and glints.
      // Fully matte Game motifs discard the reflection sample. Keep the
      // sampler complete but skip the extra scene draw and mip chain.
      const mirrorOff=isolated||flatFinish(settings)
      const filtered=offshore||(settings.style==='natural'&&settings.windGrain>0&&profile.detail>.5)
      const [mw,mh]=mirrorOff?[1,1]:mirrorSize(settings,quality,canvas.width,canvas.height,false,limit)
      // The camera and hull travel together. Reusing the last mirror for
      // a fraction of a metre is safe during steady tracking. Rotations,
      // jumps, waterline changes and edits still refresh immediately.
      const key=[...camera.forward,...camera.lens,settings.mode,settings.preset,boat,state.land,offshore,filtered].join(',')
      const tracking=waves.vessel&&settings.followBoat&&state.shipSpeed>0
      const moved=!lastMirrorEye||camera.eye[1]!==lastMirrorEye[1]||
        Math.hypot(camera.eye[0]-lastMirrorEye[0],camera.eye[2]-lastMirrorEye[2])>(tracking?.47:0)
      const resizeNeeded=w!==mw||h!==mh
      const cadence=profile.cadence
      if(resizeNeeded||!mirrorOff&&settings.reflection>0&&(lastScene!==key||moved||mirrorFrame++%cadence===0||bolt>.05||settings.force)){
        g.bindFramebuffer(g.FRAMEBUFFER,frame)
        if(resizeNeeded)resize(mw,mh)
        g.viewport(0,0,w,h)
        if(!mirrorOff&&settings.reflection>0)backdrop(state,bodies,true)
        g.bindFramebuffer(g.FRAMEBUFFER,null)
        g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,filtered?g.LINEAR_MIPMAP_LINEAR:g.LINEAR)
        if(filtered)g.generateMipmap(g.TEXTURE_2D)
        lastMirrorEye=camera.eye
      }
      lastScene=key
      g.viewport(0,0,canvas.width,canvas.height)
      state.flip=1
      state.reflectionPass=false
      const scenery=scene?state:{...state,boat:false,land:false}
      const hasSky=scene||settings.mode==='included'
      // In the main camera an opaque surface writes depth across most
      // of the screen. Let the depth test skip the hidden cloud layers.
      // A transparent export or a reflected camera still needs its sky first.
      const deferSky=offshore&&hasSky&&settings.opacity===1&&!state.wetFeather
      backdrop(scenery,bodies,hasSky,deferSky)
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
      const levelOfDetail=Number(offshore&&profile.detail===1)
      const facets=offshore&&settings.facetResponse===1
      const zones=zoneUniforms(settings)
      const local=zones.zoneCount>0&&zonesInView(zones,camera.eye,camera.forward,camera.rightAxis,camera.upAxis,camera.lens)
      if(local)Object.assign(state,zones)
      const ramped=rampPath(settings.colorRamp)
      if(ramped===2){uploadDye(settings.colorRamp);state.rampTable=10}
      const variant=features*64+levelOfDetail+(facets?2:0)+(local?4:0)+(offshore?8:0)+ramped*16
      const shade=surfaces[variant]??=program(shaders.surfaceVertex(features),
        shaders.waterShader(levelOfDetail,facets,local,offshore,ramped,features))
      shade(state)
      const grid=grids[quality]??=upload(oceanMesh(...profile.grid),2)
      const tank=settings.area==='tank'
      if(settings.opacity<1||state.wetFeather>0||tank&&settings.transmission>0||(!offshore||isolated)&&settings.shoreTransparency>0&&!depthGrid?.basin&&(settings.shelf||depthGrid)){
        g.enable(g.BLEND)
        g.blendFuncSeparate(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA,g.ONE,g.ONE_MINUS_SRC_ALPHA)
      }
      grid()
      if(deferSky){g.disable(g.BLEND);skyAndLamps(scenery,true)}
      if(tank){
        if(glass){
          const define=source=>source.replace('#version 300 es',
            '#version 300 es\n#define TANK_REFRACTION 1\n#define CAPTURED_CANVAS 1')
          wetWall??=program(define(wallVertex),define(wallFragment))
        }else wall??=program(wallVertex,wallFragment)
        const shellDraw=walls[quality]??=upload(shell(...profile.grid))
        g.enable(g.BLEND)
        g.blendFuncSeparate(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA,g.ONE,g.ONE_MINUS_SRC_ALPHA)
        // In a standalone aquarium the captured canvas contains the
        // entire background. The pane composes it in premultiplied RGBA.
        if(glass&&settings.tankLife&&settings.style==='natural')g.disable(g.BLEND)
        if(glass)wetWall(state)
        else wall(state)
        shellDraw()
      }
      g.disable(g.BLEND)
      g.bindVertexArray(null)
      if(state.habitat===3&&settings.mist){
        fog??=program(habitat.mistVertex,habitat.mistFragment)
        g.enable(g.BLEND)
        g.blendFuncSeparate(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA,g.ONE,g.ONE_MINUS_SRC_ALPHA)
        g.depthMask(false)
        fog(state)
        g.drawArrays(g.POINTS,0,quality==='low'?510:1280)
        g.depthMask(true)
        g.disable(g.BLEND)
      }
      if(scene&&state.land&&state.motes>0&&state.habitat>=3&&state.habitat<=5){
        motes??=program(habitat.moteVertex,habitat.moteFragment)
        g.enable(g.BLEND)
        g.depthMask(false)
        g.blendFuncSeparate(g.SRC_ALPHA,g.ONE_MINUS_SRC_ALPHA,g.ONE,g.ONE_MINUS_SRC_ALPHA)
        motes(state)
        g.drawArrays(g.POINTS,0,quality==='low'?163:364)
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
        g.drawArrays(g.POINTS,0,quality==='low'?448:profile.detail===1?1568:1008)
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
        g.drawArrays(g.POINTS,0,particles)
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
            g.drawArrays(g.TRIANGLES,0,shaders.crownCount)
          }
          spray({...state,falling:false,bufferHeight:canvas.height,rainSide:1})
          g.drawArrays(g.POINTS,0,800)
        }
        if(drops){
          const rainSide=shaders.rainSide(quality)
          spray({...state,falling:true,bufferHeight:canvas.height,rainSide})
          g.drawArrays(g.POINTS,800,rainSide*rainSide)
        }
        g.depthMask(true)
        g.disable(g.BLEND)
      }
    }
    return {draw,environment,dispose:clear,limit}
  }catch(e){clear();throw e}
}
