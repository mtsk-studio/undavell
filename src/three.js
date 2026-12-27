import {sheetState,sheetVertex,sheetFragment} from './sheet.js'
import {waterFlow,flumeDriver} from './flume.js'
import {finishFeatures,lightUniforms,sailCourse} from './bloom.js'
import {finishUniforms,waveReport} from './layers.js'
import {finishShader} from './finish.js'
const flatBands=new Float32Array(16)
import {timelineDriver,resetTimeline} from './timeline.js'
import {withSkyClock} from './transport.js'
import {hullSections,sectionPlane,trawler,channel,pose,voyage,waterplane,hullProfile,sternProfile,mooring} from './maritime.js'
const dryHull=new Float32Array(56)
import * as habitat from './habitat.js'
import {shell,wallVertex,wallFragment} from './volume.js'
import * as marine from './dive.js'
import {advance,makeBody,drops,prop} from './dynamics.js'
// Optional bridge. The application owns THREE, the renderer, camera and render loop.
import {rampUniforms,rampPath,rampRow,rampResolution} from './ramp.js'
import {trailMap,wakeTrails} from './trails.js'
import {zoneUniforms,zonesInView,flowAt,hasFlow} from './zones.js'
import {terrainDepth} from './shore.js'
import {inside,climate,resolve,sample,spectrum,waveChange,rad} from './surface.js'
import {basinGrid,shoreline,copyDepthMap,depthAt,bedDepthAt,depthUniforms,paintGrid} from './bathymetry.js'
import {surfaceMap,windMap,coastline,sailboat} from './world.js'
import {sheetImage,cruisingBoat} from './scenery.js'
import {oceanMesh,waterRows,rgb,renderProfile,mirrorSize,impactSampler,flatFinish,shadowKey} from './renderer.js'
import * as shaders from './optics.js'

// In a reflected camera, world Y is the dot product of the camera point
// and row 1 of matrixWorld. Make that plane the near clip boundary. Keep
// X, Y and W rows intact so the perspective UVs and off-axis lens still agree.
export function clipReflection(projection,world){
  const p=projection,w=world
  if(w[13]>=-.02||p[11]!==-1||p[10]>-1||p[14]>=0||p[2]!==0||p[6]!==0)return false
  const farInv=(1+p[10])/p[14]
  const x=(Math.sign(w[1])+p[8])/p[0],y=(Math.sign(w[5])+p[9])/p[5]
  // Scale at the far corner furthest above water. A camera looking entirely
  // away from the surface has no stable positive corner.
  const reach=x*w[1]+y*w[5]-w[9]+farInv*w[13]
  if(!(reach>.001))return false
  const gain=2/reach
  p[2]=gain*w[1]
  p[6]=gain*w[5]
  p[10]=gain*w[9]+1
  p[14]=gain*w[13]
  return true
}

export function addWater(T,scene,options={}){
  if(!T?.RawShaderMaterial||!scene?.isScene)throw new TypeError('Pass the host THREE namespace and scene')
  let settings=resolve({mode:'inherit',...options})
  const env={clock:0,weather:{}}
  let live=climate(settings,env,Infinity),field=spectrum(live),time=0,disposed=false
  const pilot=voyage()
  pilot.advance(live,field)
  const map=new T.DataTexture(surfaceMap(),512,512,T.RGBAFormat)
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true
  map.minFilter=T.LinearMipmapLinearFilter
  map.magFilter=T.LinearFilter
  map.needsUpdate=true
  let spectralMap,spectralVersion
  function uploadSpectrum(){
    const fft=field.fft
    if(!fft){
      spectralMap?.dispose()
      spectralMap=null
      return map
    }
    const data=fft.update(time)
    const rows=data.length/(4*fft.size)
    if(!spectralMap||spectralMap.image.width!==fft.size||spectralMap.image.height!==rows){
      spectralMap?.dispose()
      spectralMap=new T.DataTexture(data,fft.size,rows,T.RGBAFormat,T.FloatType)
      spectralMap.minFilter=spectralMap.magFilter=T.NearestFilter
      spectralMap.flipY=spectralMap.generateMipmaps=false
      spectralVersion=-1
    }
    if(spectralVersion!==fft.version||spectralMap.image.data!==data){
      spectralMap.image.data=data
      spectralMap.needsUpdate=true
      spectralVersion=fft.version
    }
    return spectralMap
  }
  let dyeTexture,lastDye
  function uploadDye(ramp){
    if(lastDye===ramp)return dyeTexture
    if(!dyeTexture){
      dyeTexture=new T.DataTexture(rampRow(ramp),rampResolution,1,T.RGBAFormat,T.HalfFloatType)
      dyeTexture.minFilter=dyeTexture.magFilter=T.LinearFilter
      dyeTexture.generateMipmaps=false
    }else dyeTexture.image.data=rampRow(ramp)
    dyeTexture.needsUpdate=true
    lastDye=ramp
    return dyeTexture
  }
  const emptyTrail=[0,0,0,0]
  let trailTexture,trailVersion
  function uploadTrail(history){
    if(!history){
      trailTexture?.dispose()
      trailTexture=null
      return map
    }
    const {data,size,version}=history
    if(!trailTexture||trailTexture.image.width!==size){
      trailTexture?.dispose()
      trailTexture=new T.DataTexture(data,size,size,T.RGBAFormat,T.UnsignedByteType)
      trailTexture.wrapS=trailTexture.wrapT=T.ClampToEdgeWrapping
      trailTexture.minFilter=trailTexture.magFilter=T.LinearFilter
      trailTexture.flipY=trailTexture.generateMipmaps=false
    }else if(trailVersion===version&&trailTexture.image.data===data)return trailTexture
    else trailTexture.image.data=data
    trailTexture.needsUpdate=true
    trailVersion=version
    return trailTexture
  }
  let priorBed=null
  const seaBands=[]
  let depthGrid=null,depthTexture=null
  const syncBasin=flumeDriver((x,z)=>depthAt(live,depthGrid,x,z))
  const columnAt=(x,z)=>field.flume?.at(x,z).depth??depthAt(live,depthGrid,x,z)
  const wet=(x,z)=>inside(live,x,z)&&columnAt(x,z)>.000001
  let spill=null
  // One shadowless point source for light-aware host materials. Keep the
  // light count stable as the hull leaves a habitat to avoid program relinks.
  function updateSpill(){
    const light=field.trails.light
    if(!light||!live.bioSpill||!T.PointLight){
      spill?.removeFromParent()
      spill=null
      return
    }
    if(!spill){
      spill=new T.PointLight(0,0)
      spill.name='Undavell • disturbance'
      scene.add(spill)
    }
    let best=0,mark
    for(const m of light.marks){
      const e=m[3]*(1-m[4]/live.bioFade)**live.bioCurve*Math.min(1,(m[4]+.025)/Math.max(.001,live.bioAttack))
      if(e>best){best=e;mark=m}
    }
    const power=uniforms.bioPower.value[0]*live.bioSpill*live.bioDensity*live.bioSensitivity
    spill.intensity=8*Math.min(live.bioLimit,power*best)
    if(!mark)return
    spill.color.set(live.bioColor)
    const [x,z,r]=mark
    spill.position.set(x,sample(field,x,z,time).height+.22,z)
    spill.distance=1.5+r*3*live.bioWidth
  }
  const effects=new Map()
  function bindField(key,source){
    let slot=effects.get(key)
    if(!source||slot&&slot.source.size!==source.size){
      slot?.texture.dispose()
      effects.delete(key)
      slot=null
      if(!source)return map
    }
    if(slot?.source===source&&slot.version===source.version)return slot.texture
    if(!slot){
      const fp=key==='hydraulic'
      const texture=new T.DataTexture(source.data,source.size,source.height||source.size,T.RGBAFormat,fp?T.FloatType:T.UnsignedByteType)
      texture.minFilter=texture.magFilter=fp?T.NearestFilter:T.LinearFilter
      texture.generateMipmaps=texture.flipY=false
      effects.set(key,slot={texture})
    }
    slot.source=source;slot.version=source.version
    slot.texture.image.data=source.data
    slot.texture.needsUpdate=true
    return slot.texture
  }
  function clearFields(){for(const key of effects.keys())bindField(key,null)}
  const trails=wakeTrails(wet,(x,z)=>sample(field,x,z,time).height)
  trails.sync(live,field)
  const floorAt=(x,z)=>field.flume?field.flume.at(x,z).depth-field.flume.at(x,z).height:bedDepthAt(live,depthGrid,x,z)
  function setDepthMap(source){
    if(disposed)throw Error('Surface disposed')
    installGrid(basinGrid(live,copyDepthMap(source)))
  }
  function installGrid(grid){
    if(grid===depthGrid)return
    if(!grid){
      depthTexture?.dispose()
      depthTexture=null
    }else{
      const {width,height,data}=grid
      if(depthTexture&&width===depthGrid.width&&height===depthGrid.height){
        depthTexture.image.data=data
      }else{
        depthTexture?.dispose()
        depthTexture=new T.DataTexture(data,width,height,T.RedFormat,T.FloatType)
        depthTexture.generateMipmaps=false
        depthTexture.minFilter=depthTexture.magFilter=T.NearestFilter
        depthTexture.flipY=false
      }
      depthTexture.needsUpdate=true
    }
    depthGrid=grid
    syncBasin(field,live,0,grid)
    field.shore=shoreline(live,grid)
    assign(depthUniforms(live,depthGrid,depthTexture||map))
  }
  function prepareBand(){
    const dispersed=!!(features&32)
    if(seaBands[+dispersed])return seaBands[+dispersed]
    const seaBand=seaBands[+dispersed]=dispersed?
      new T.Data3DTexture(windMap(true),128,128,32):new T.DataTexture(windMap(),128,128,T.RGBAFormat)
    if(dispersed)seaBand.wrapR=T.RepeatWrapping
    seaBand.wrapS=seaBand.wrapT=T.RepeatWrapping
    seaBand.generateMipmaps=true
    seaBand.minFilter=T.LinearMipmapLinearFilter
    seaBand.magFilter=T.LinearFilter
    seaBand.needsUpdate=true
    return seaBand
  }
  const capture=new T.WebGLRenderTarget(512,320)
  let tankCapture,tankClear
  const mirrorCamera=new T.PerspectiveCamera()
  // Draw the Studio's shoreline alone through the moving underwater
  // window. Borrow the mirror target and share the existing GPU geometry.
  let windowScene,windowCamera,windowClear
  function windowPass(renderer,camera,shore,curtain,vessel){
    if(!windowScene){
      windowScene=new T.Scene()
      windowClear=new T.Color()
      windowCamera=new T.PerspectiveCamera(360*Math.atan(marine.windowLens)/Math.PI,1,.07,4096)
      windowCamera.up.set(0,0,1)
    }
    const m=windowCamera
    m.position.set(eye.x,.024,eye.z)
    m.lookAt(eye.x,1,eye.z)
    m.updateMatrixWorld()
    let index=0
    for(const part of [shore,curtain,vessel]){
      if(!part)continue
      let item=windowScene.children[index++]
      if(!item){
        item=new T.Mesh(part.geometry,part.material)
        item.frustumCulled=false
        windowScene.add(item)
      }
      item.geometry=part.geometry
      item.material=part.material
      item.visible=true
    }
    for(;index<windowScene.children.length;index++)windowScene.children[index].visible=false
    const clear=renderer.getClearAlpha()
    renderer.getClearColor(windowClear)
    try{
      renderer.setClearColor(0,0)
      axes(m)
      drawPass(renderer,capture,windowScene,m)
    }finally{
      axes(camera)
      renderer.setClearColor(windowClear,clear)
    }
    assign({overheadLand:true,overheadMap:capture.texture})
  }
  const viewport=new T.Vector4(),scissor=new T.Vector4()
  let rendering=false
  // All offscreen passes must leave the caller's framebuffer intact even
  // when a host render hook throws. Never run a recursive scene capture.
  function drawPass(renderer,target,world,view){
    const old=renderer.getRenderTarget(),xr=renderer.xr.enabled
    const face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel()
    const shadows=renderer.shadowMap,auto=shadows?.autoUpdate,pending=shadows?.needsUpdate
    const test=renderer.getScissorTest()
    if(old)renderer.getCurrentViewport(viewport)
    else renderer.getViewport(viewport)
    renderer.getScissor(scissor)
    rendering=true
    try{
      renderer.xr.enabled=false
      if(shadows){shadows.autoUpdate=false;shadows.needsUpdate=false}
      renderer.setRenderTarget(target)
      if(target===capture||target===tankCapture||target===lensWater)renderer.clear()
      renderer.render(world,view)
    }finally{
      rendering=false
      renderer.xr.enabled=xr
      if(shadows){shadows.autoUpdate=auto;shadows.needsUpdate=pending}
      renderer.setRenderTarget(old,face,level)
      if(!old||!viewport.equals(old.viewport))renderer.setViewport(viewport)
      if(!old){renderer.setScissor(scissor);renderer.setScissorTest(test)}
    }
  }
  const levels=impactSampler()
  const impacts=new Float32Array(32).fill(-1000)
  field.impacts=impacts
  const contactVelocity=new Float32Array(28),sternLevels=new Float32Array(26)
  const uniforms={profileAmount:{value:0},contactProfile:{value:dryHull},contactVelocity:{value:contactVelocity}}
  const assign=o=>{
    for(const [k,v] of Object.entries(o)){
      if(!uniforms[k])uniforms[k]={value:v}
      else uniforms[k].value=v
    }
  }
  const parts=[]
  const strip=s=>s.replace('#version 300 es','')
  const fragment=s=>strip(s)
    .replace('uniform vec2 lens;', 'uniform vec2 lens,lensShift;')
    .replace('rightAxis*screen.x*lens.x+upAxis*screen.y*lens.y',
      'rightAxis*(screen.x+lensShift.x)*lens.x+upAxis*(screen.y+lensShift.y)*lens.y')
  const vertex=s=>strip(s).replace('precision highp float;', 'precision highp float;\nuniform mat4 projectionMatrix, viewMatrix;')
    .replace('return vec4(q.xy,q.z-.14,q.z);','return projectionMatrix*viewMatrix*vec4(p,1.);')
    .replace('normalize(forward.xz)','normalize(forward.xz+vec2(.000001,0.))')
  function make(geo,vs,fs,sets=uniforms){
    const mat=new T.RawShaderMaterial({uniforms:sets,vertexShader:vertex(vs),fragmentShader:fragment(fs),
      glslVersion:T.GLSL3,side:T.DoubleSide,toneMapped:false})
    const mesh=new T.Mesh(geo,mat)
    mesh.frustumCulled=false
    scene.add(mesh)
    parts.push(mesh)
    return mesh
  }
  let profile=renderProfile(settings.quality)
  let walls,previousTime
  function tankPass(renderer,camera,width,height){
    const enabled=!!(walls?.visible&&live.tankRefraction>0&&live.opacity>0&&live.transmission>0)
    if(!enabled&&!tankCapture)return
    if(!enabled){
      tankCapture.dispose()
      tankCapture=null
      delete walls.material.defines.TANK_REFRACTION
      walls.material.needsUpdate=true
      assign({tankImage:null})
      return
    }
    // Match the viewer's projection and aspect, with a separate pixel budget
    // independent of planar reflections. No second world pass at zero.
    const cap=Math.min(renderer.capabilities?.maxTextureSize||4096,profile.coastal*1.5)
    const scale=Math.min(1,cap/Math.max(width,height))
    const w=Math.max(1,Math.round(width*scale)),h=Math.max(1,Math.round(height*scale))
    if(!tankCapture){
      tankClear??=new T.Color()
      tankCapture=new T.WebGLRenderTarget(w,h)
      walls.material.defines.TANK_REFRACTION=1
      walls.material.needsUpdate=true
    }else if(w!==tankCapture.width||h!==tankCapture.height)tankCapture.setSize(w,h)
    const background=scene.background,alpha=renderer.getClearAlpha()
    renderer.getClearColor(tankClear)
    const hidden=[sea,walls,sky,spindrift,washSpray,spray,crown,rain,motes].filter(node=>node?.visible)
    try{
      for(const node of hidden)node.visible=false
      scene.background=null
      renderer.setClearColor(0,0)
      drawPass(renderer,tankCapture,scene,camera)
    }finally{
      scene.background=background
      renderer.setClearColor(tankClear,alpha)
      for(const node of hidden)node.visible=true
    }
    assign({tankImage:tankCapture.texture})
  }
  function surfaceGeometry(){
    const layout=oceanMesh(...profile.grid),g=new T.BufferGeometry()
    g.setAttribute('grid',new T.BufferAttribute(layout.vertices,2))
    g.setIndex(new T.BufferAttribute(layout.indices,1))
    return g
  }
  function sideGeometry(){
    const data=shell(...profile.grid),g=new T.BufferGeometry()
    const v=new T.InterleavedBuffer(data.vertices,6)
    g.setAttribute('pos',new T.InterleavedBufferAttribute(v,3,0))
    g.setAttribute('attr',new T.InterleavedBufferAttribute(v,3,3))
    g.setIndex(new T.BufferAttribute(data.indices,1))
    return g
  }
  // Reflecting forward and negating reflected up keeps the camera's screen
  // right vector. Only Y reverses. The lens shift is expressed in NDC.
  let local=zoneUniforms(settings).zoneCount>0
  let oceanPass=settings.scene==='ocean'&&settings.area!=='tank'
  let ramped=rampPath(settings.colorRamp),features=shaders.surfaceFeatures(settings,field)|finishFeatures(settings)
  const seaFragment=high=>shaders.waterShader(high&&oceanPass,false,local,oceanPass,ramped,features).replace(
    /vec2 st=mv\.xy\/[^;]+;/g,'$& st=vec2(st.x,1.-st.y)-.5*lensShift;')
  const sea=make(surfaceGeometry(),shaders.surfaceVertex(features),seaFragment(profile.detail===1))
  const sheets=new Map()
  function synchronizeSheets(dive){
    const state=field.flume&&!dive&&sheetState(live,field,time)
    if(state)assign(state)
    for(const jetPass of [false,true]){
      let mesh=sheets.get(jetPass)
      const enabled=!!state&&(jetPass?state.sheetJet:state.sheetWave)[3]>.005
      if(!mesh&&enabled){
        const data=oceanMesh(80,36),g=new T.BufferGeometry()
        g.setAttribute('grid',new T.BufferAttribute(data.vertices,2))
        g.setIndex(new T.BufferAttribute(data.indices,1))
        mesh=make(g,shaders.view+sheetVertex,shaders.view+sheetFragment,{...uniforms,jetPass:{value:jetPass}})
        mesh.material.transparent=true
        mesh.material.forceSinglePass=true
        sheets.set(jetPass,mesh)
      }
      if(mesh)mesh.visible=enabled
    }
  }
  const skyGeo=new T.BufferGeometry()
  skyGeo.setAttribute('position',new T.BufferAttribute(new Float32Array(9),3))
  const sky=make(skyGeo,shaders.skyVertex,shaders.skyFragment)
  sky.material.depthWrite=false
  sky.renderOrder=-1000
  const sun=new T.DirectionalLight()
  let coast,boat,cutter,workingBoat,legacyBoat,cruiser,landTexture,falls,mist,motes
  assign({landscapeMap:map,landscapeReady:false})
  const banks=new Map(),coasts=new Map()
  let leafMap,shadeTarget,shadowScene,shadowCaster,sunKey=''
  const sunDir=new T.Vector3()
  function projectShade(renderer,camera,node){
    if(!node){assign({shadeSize:0,shadeMap:map,shadeDir:direction});return}
    const size=Math.min(profile.shadow,renderer.capabilities?.maxTextureSize||4096)
    const key=shadowKey(live,profile,size,direction.toArray(),time)+uniforms.landscapeReady.value
    if(!leafMap){
      leafMap=new T.DataTexture(habitat.leafMap(),512,512,T.RGBAFormat)
      leafMap.generateMipmaps=true
      leafMap.minFilter=T.LinearMipmapLinearFilter
      leafMap.magFilter=T.LinearFilter
      leafMap.needsUpdate=true
      assign({canopyMap:leafMap})
    }
    if(!live.landShadows){assign({shadeSize:0,shadeMap:map,shadeDir:direction});return}
    if(!shadeTarget){
      shadeTarget=new T.WebGLRenderTarget(size,size,{magFilter:T.NearestFilter,minFilter:T.NearestFilter})
      shadowScene=new T.Scene()
      shadowScene.background=new T.Color(0xffffff)
      const material=new T.RawShaderMaterial({uniforms,vertexShader:strip(habitat.shadowVertex),
        fragmentShader:strip(habitat.shadowFragment),side:T.DoubleSide,glslVersion:T.GLSL3,toneMapped:false})
      shadowCaster=new T.Mesh(node.geometry,material)
      shadowCaster.frustumCulled=false
      shadowScene.add(shadowCaster)
    }
    if(key!==sunKey){
      sunDir.copy(direction)
      shadowCaster.geometry=node.geometry
      shadeTarget.setSize(size,size)
      assign({shadeDir:sunDir,shadeMap:map,shadeSize:0})
      drawPass(renderer,shadeTarget,shadowScene,camera)
      sunKey=key
    }
    assign({shadeDir:sunDir,shadeSize:size,shadeMap:shadeTarget.texture})
  }
  function landscape(data,vs,fs){
    const g=new T.BufferGeometry(),v=new T.InterleavedBuffer(data.vertices,6)
    g.setAttribute('pos',new T.InterleavedBufferAttribute(v,3,0))
    g.setAttribute('attr',new T.InterleavedBufferAttribute(v,3,3))
    g.setIndex(new T.BufferAttribute(data.indices,1))
    return make(g,vs,fs)
  }
  function scenery(data,isBoat){
    const g=new T.BufferGeometry()
    const v=new T.InterleavedBuffer(data.vertices,6)
    g.setAttribute('pos',new T.InterleavedBufferAttribute(v,3,0))
    g.setAttribute('attr',new T.InterleavedBufferAttribute(v,3,3))
    g.setIndex(new T.BufferAttribute(data.indices,1))
    return make(g,shaders.objectVertex,shaders.objectFragment,{...uniforms,boat:{value:isBoat}})
  }
  const right=new T.Vector3(),up=new T.Vector3(),forward=new T.Vector3(),eye=new T.Vector3()
  function axes(camera){
    right.setFromMatrixColumn(camera.matrixWorld,0).normalize()
    up.setFromMatrixColumn(camera.matrixWorld,1).normalize()
    camera.getWorldDirection(forward)
    camera.getWorldPosition(eye)
    const p=camera.projectionMatrix.elements
    const lens=[1/p[0],1/p[5]]
    assign({waterRows:waterRows(eye.y,-forward.y,right.y,up.y,lens,p[8],p[9]),rightAxis:right,upAxis:up,forward,eye,lens,lensShift:[p[8],p[9]],bedProjection:[p[10],p[14]]})
  }
  const floating=new Map()
  let binding=null
  const fleet=new Map()
  function hullResponse(entry,primary=false){
    const {object,length,beam,sections}=entry,{x,z}=object.position,a=object.rotation.y
    if(sections||field.flume){
      if(primary)contactVelocity.fill(0)
      const surface=sectionPlane(field,time,x,z,a,sections||[[-length*.4,beam*.4,1],[0,beam*.5,2],[length*.4,beam*.4,1]],wet)
      if(surface)return surface
    }
    return waterplane(live,field,time,x,z,a,length,beam,primary&&live.hullContact?contactVelocity:null)
  }
  function updateFleet(){
    for(const entry of fleet.values()){
      const {object,length,waterline}=entry
      const {x,z}=object.position,a=object.rotation.y
      if(!wet(x,z)||live.physics==='off'){entry.wake=null;continue}
      const surface=hullResponse(entry)
      object.position.y=surface.y+waterline
      object.rotation.set(-surface.pitch,a,surface.roll,'YXZ')
      entry.wake={x:x-.47*length*Math.sin(a),z:z-.47*length*Math.cos(a)}
    }
  }
  // The host steers the pivot in local +Z. Read heading before applying
  // pitch or roll. The YXZ order keeps yaw independent of both wave axes.
  function driveBoat(dt){
    const {object,length,beam,waterline}=binding
    const {x,z}=object.position,a=object.rotation.y
    const moving=!field.vessel&&live.physics!=='off'&&live.area!=='tank'&&
      wet(x,z)
    if(moving){
      if(dt>0){
        const travel=(x-binding.x)*Math.sin(a)+(z-binding.z)*Math.cos(a)
        const speed=travel/dt
        // Do not turn a teleport or a backwards tow into a forward wake.
        binding.speed=speed>0&&speed<=60?speed:0
      }
      pilot.setWake({x,z,heading:a/rad,speed:binding.speed,length})
    }else{
      binding.speed=0
      pilot.setWake(null)
    }
    binding.x=x
    binding.z=z
    pilot.advance(live,field)
    if(moving){
      const surface=hullResponse(binding,true)
      object.position.y=surface.y+waterline
      object.rotation.set(-surface.pitch,a,surface.roll,'YXZ')
    }
  }
  const display=[]
  let spindrift,washSpray,lamps,underwater,school=[],previousProps='',spray,crown,rain,silt
  function impact(x,z,amount,when){
    if(![x,z,amount].every(Number.isFinite))throw new TypeError('Invalid impact')
    if(!wet(x,z))return
    impacts.copyWithin(0,4)
    field.flume?.pulse(x,z,settings.impact*amount)
    trails.touch(x,z,settings.impact*amount)
    impacts.set([x,z,when,Math.max(0,Math.min(3,settings.impact*amount))],28)
  }
  function ripple(x,z,amount=1){
    impact(x,z,amount,time)
  }
  function resetBodies(){
    previousProps=''
    impacts.fill(-1000)
  }
  function refreshProps(){
    for(const {node} of display){
      node.removeFromParent()
      parts.splice(parts.indexOf(node),1)
      node.geometry.dispose()
      node.material.dispose()
    }
    display.length=0
    const yaw=Math.atan2(forward.x,forward.z)/rad
    for(const body of drops(live,{x:eye.x,z:eye.z,yaw})){
      const data=prop(body.kind),g=new T.BufferGeometry()
      const v=new T.InterleavedBuffer(data.vertices,6)
      g.setAttribute('pos',new T.InterleavedBufferAttribute(v,3,0))
      g.setAttribute('attr',new T.InterleavedBufferAttribute(v,3,3))
      g.setIndex(new T.BufferAttribute(data.indices,1))
      const local={...uniforms,boat:{value:true},origin:{value:[0,0,0]},basis:{value:[]}}
      const node=make(g,shaders.objectVertex,shaders.propFragment,local)
      display.push({body,node,local})
    }
  }
  function physics(dt){
    if(previousProps!==live.object+live.physics){
      refreshProps()
      previousProps=live.object+live.physics
    }
    if(!display.length&&!floating.size)return
    for(const [obj,entry] of floating){
      const {body,density}=entry
      // Unspecified density follows live edits. Explicit per-object overrides
      // are resolved once per update, outside the integration substeps.
      entry.config=density===undefined?live:{...live,bodyDensity:density}
      body.x=obj.position.x
      body.z=obj.position.z
      body.yaw=obj.rotation.y
      if(live.physics==='off'){
        body.y=obj.position.y
        body.roll=obj.rotation.z
        body.vy=body.spin=body.vx=body.vz=0
      }
    }
    const count=Math.ceil(dt*100)
    // Stamp impacts at their actual integration time. Subsequent substeps can
    // then sample the displaced water within this same rendering frame.
    let now=time-dt
    const splash=(x,z,amount)=>impact(x,z,amount,now)
    if(field.fft)field.fftFrame=time
    for(let i=0;i<count;i++){
      now=time-dt+(i+1)*dt/count
      for(const entry of display)advance(entry.body,live,field,now,dt/count,splash,wet,floorAt)
      for(const entry of floating.values())advance(entry.body,entry.config,field,now,dt/count,splash,wet,floorAt)
    }
    if(field.fft)field.fftFrame=undefined
    for(const [obj,{body}] of floating){
      if(live.physics==='off')continue
      if(live.zoneDrift&&(field.flume||hasFlow(live))){
        obj.position.x=body.x
        obj.position.z=body.z
      }
      obj.position.y=body.y
      obj.rotation.z=body.roll
    }
    for(const {body,local} of display){
      const u=Math.cos(body.roll),v=Math.sin(body.roll),a=-Math.cos(body.yaw),b=-Math.sin(body.yaw)
      local.origin.value=[body.x,body.y,body.z]
      local.basis.value=[a*u,v,-b*u,-a*v,u,b*v,b,0,a]
    }
  }
  function points(count,vs,fs,patch){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.BufferAttribute(new Float32Array(count*3),3))
    const material=new T.RawShaderMaterial({uniforms:{...uniforms,...patch},vertexShader:vertex(vs),fragmentShader:strip(fs),
      glslVersion:T.GLSL3,transparent:true,depthWrite:false,toneMapped:false})
    const node=new T.Points(g,material)
    node.frustumCulled=false
    node.renderOrder=10
    scene.add(node)
    parts.push(node)
    return node
  }
  function weatherPass(dive,included){
    const particles=dive?0:shaders.crestCount(live,field.rmsSlope,live.quality)
    if(particles&&!spindrift)spindrift=points(3072,shaders.crestVertex,shaders.sprayFragment,{falling:{value:false}})
    if(spindrift){
      spindrift.visible=particles>0
      spindrift.geometry.setDrawRange(0,particles)
    }
    const sprayOn=!dive&&live.wash>0&&live.sprayAmount>0&&live.physics!=='off'&&
      ((field.userWake?.state.speed||0)>.4||live.mode==='complete'&&!!field.vessel&&
        (field.vessel.state.speed>.4||live.height>.13))
    if(sprayOn&&!washSpray)washSpray=points(1568,shaders.bowVertex,shaders.sprayFragment,{falling:{value:false}})
    if(washSpray){
      washSpray.visible=sprayOn
      washSpray.geometry.setDrawRange(0,live.quality==='low'?448:profile.detail===1?1568:1008)
    }
    if(!spray)spray=points(800,shaders.sprayVertex,shaders.sprayFragment,{falling:{value:false}})
    spray.visible=!dive&&impacts.some((v,i)=>i%4===2&&time-v<1.4)
    const sheet=spray.visible&&live.splashCrown>0&&impacts.some((v,i)=>i%4===3&&v>.32&&time-impacts[i-1]<1.32)
    if(sheet&&!crown){
      const geo=new T.BufferGeometry()
      geo.setAttribute('position',new T.BufferAttribute(new Float32Array(shaders.crownCount*3),3))
      crown=make(geo,shaders.crownVertex,shaders.crownFragment)
      crown.material.transparent=true
      crown.material.depthWrite=false
      crown.material.forceSinglePass=true
      crown.renderOrder=9
    }
    if(crown)crown.visible=sheet
    const drops=!dive&&included&&live.rain>0&&live.rainStreaks>0
    if(drops&&!rain)rain=points(800+shaders.rainSide('high')**2,shaders.sprayVertex,shaders.sprayFragment,{falling:{value:true}})
    if(rain){
      rain.visible=drops
      rain.geometry.setDrawRange(800,shaders.rainSide(live.quality)**2)
    }
    if(dive&&!live.simpleBed&&(live.particles>0||live.bubblePlume>0)&&!silt)silt=points(1960,marine.seaLifeVertex,marine.seaLifeFragment,{species:{value:3}})
    if(silt){
      silt.visible=dive&&!live.simpleBed&&(live.particles>0||live.bubblePlume>0)
      silt.geometry.setDrawRange(0,marine.divePoints(live))
    }
  }
  const bedNodes=new Map()
  let bedTexture
  function marineNode(data,species){
    const g=new T.InstancedBufferGeometry()
    const v=new T.InterleavedBuffer(data.vertices,6)
    g.setAttribute('position',new T.InterleavedBufferAttribute(v,3,0))
    g.setAttribute('tint',new T.InterleavedBufferAttribute(v,3,3))
    g.setIndex(new T.BufferAttribute(data.indices,1))
    return make(g,marine.seaLifeVertex,marine.seaLifeFragment,{...uniforms,species:{value:species}})
  }
  function marineScene(dive){
    const bounded=live.area==='tank'&&live.tankLife
    const near=dive&&marine.nearBed(live,eye.y)
    const image=near&&marine.diveArt(live,eye.y)
    const bedReady=!!image?.naturalWidth
    if(bedReady&&!bedTexture){
      bedTexture=new T.Texture(image)
      bedTexture.flipY=false
      bedTexture.needsUpdate=true
    }
    const bedRange=bedReady?marine.bedRange(live):0
    const bedCone=marine.bedCone(forward.y,right.y,uniforms.lens.value,...uniforms.lensShift.value)
    assign({bedAtlas:bedTexture||map,bedReady,bedRange,bedCone})
    for(const node of bedNodes.values())node.visible=false
    if(bedReady){
      for(let lane=0;lane<marine.bedLayers(live.scene);lane++){
        const copies=marine.bedCopies(live,lane,bedRange)
        if(!copies)continue
        const key=live.scene+lane
        if(!bedNodes.has(key)){
          const node=marineNode(marine.bedMesh(live.scene,lane),6+lane)
          node.material.transparent=node.material.forceSinglePass=true
          bedNodes.set(key,node)
        }
        const node=bedNodes.get(key)
        node.geometry.instanceCount=copies
        node.visible=true
      }
    }
    if(dive&&!underwater){
      underwater=make(skyGeo.clone(),shaders.skyVertex,features&512?finishShader(marine.submerged,true):marine.submerged)
      underwater.material.depthWrite=false
      underwater.renderOrder=-990
    }
    const detailed=bounded||dive&&!live.simpleBed
    if(detailed&&!school.length){
      for(const species of [0,1,2,4,5]){
        school.push(marineNode(marine.marineMesh(species),species))
      }
    }
    if(underwater){
      underwater.visible=dive
      underwater.material.depthWrite=live.simpleBed||!!uniforms.mappedBed.value||bedReady&&live.scene==='ocean'
    }
    if(school.length){
      school.forEach((node,i)=>{
        const count=[live.fish,(bounded||near)&&live.plants&&live.bed!=='abyss'?(bounded?121:484):0,(bounded||near)&&!bedReady&&live.rocks&&live.bed!=='abyss'?(bounded?64:256):0,
          bounded&&live.bed!=='abyss'?1:0,bounded&&live.coral&&live.bed!=='abyss'?18:0][i]
        node.visible=detailed&&!!count
        node.material.transparent=dive&&!bounded&&marine.detailedDive(live)
        node.material.forceSinglePass=true
        node.geometry.instanceCount=count
      })
    }
  }
  // During a connected crossing, render only our underwater layers into
  // a private target. The host retains its own scene, sky, post and camera.
  let lensPlane,lensWater,lensWorld
  function compositeLens(renderer,camera,width,height,level,centre){
    if(!lensPlane){
      lensWorld=new T.Scene()
      lensWater=new T.WebGLRenderTarget(width,height)
      lensPlane=make(skyGeo.clone(),shaders.skyVertex,marine.lensOverlay,{})
      lensPlane.material.depthTest=lensPlane.material.depthWrite=false
      lensPlane.material.transparent=lensPlane.material.forceSinglePass=true
      lensPlane.renderOrder=10000
    }
    lensWater.setSize(width,height)
    lensPlane.visible=false
    const edge=marine.lensEdge((x,z)=>sample(field,x,z,time).height,eye.x,eye.z,centre,
      forward.toArray(),right.toArray(),up.toArray(),uniforms.lens.value,uniforms.lensShift.value)
    const wetLens=Math.min(1,.27*live.surfaceFilter+.92*live.ripples)
    const info={...edge,wetLens,level,waterView:lensWater.texture}
    const lensUniforms=lensPlane.material.uniforms
    for(const [key,value] of Object.entries(info)){
      if(lensUniforms[key])lensUniforms[key].value=value
      else lensUniforms[key]={value}
    }
    eye.y=-.035
    marineScene(true)
    weatherPass(true,false)
    // Reuse geometry and material, never reparent a host object.
    let slot=0
    for(const node of [underwater,...school,...bedNodes.values(),silt]){
      if(!node?.visible)continue
      let proxy=lensWorld.children[slot++]
      if(!proxy||!!proxy.isPoints!==!!node.isPoints){
        if(proxy)lensWorld.remove(...lensWorld.children.slice(slot-1))
        proxy=node.isPoints?new T.Points(node.geometry,node.material):new T.Mesh(node.geometry,node.material)
        proxy.frustumCulled=false
        lensWorld.add(proxy)
      }
      proxy.geometry=node.geometry
      proxy.material=node.material
      proxy.renderOrder=node.renderOrder
      proxy.visible=true
    }
    for(;slot<lensWorld.children.length;slot++)lensWorld.children[slot].visible=false
    try{
      drawPass(renderer,lensWater,lensWorld,camera)
    }finally{
      axes(camera)
    }
    lensPlane.visible=true
  }
  const skyColor=new T.Color(),ambientColor=new T.Color()
  const direction=new T.Vector3(),target=new T.Vector3()
  function update(renderer,camera,dt){
    if(disposed||rendering)return
    if(!camera.isPerspectiveCamera||!renderer.isWebGLRenderer)throw TypeError('Expected a WebGLRenderer and perspective camera')
    const stamp=performance.now()
    if(dt===undefined)dt=previousTime===undefined?0:(stamp-previousTime)*.001
    previousTime=stamp
    if(!Number.isFinite(dt)||dt<0)throw RangeError('deltaSeconds must be finite and nonnegative')
    const step=Math.min(.1,dt)*settings.speed
    time+=step
    env.clock+=step
    evaluate(step)
    syncBasin(field,live,step)
    pilot.advance(live,field,step)
    if(binding)driveBoat(dt)
    if(fleet.size)updateFleet()
    if(binding&&field.userWake)field.userWake.beam=binding.beam
    const inherit=live.mode==='inherit',plain=live.mode==='plain'||live.mode==='current'&&!live.studioLight
    const need=renderProfile(live.quality)
    const detailChange=(profile.detail===1)!==(need.detail===1)
    if(need!==profile){
      profile=need
      sea.geometry.dispose()
      sea.geometry=surfaceGeometry()
      if(walls){walls.geometry.dispose();walls.geometry=sideGeometry()}
    }
    const offshore=live.scene==='ocean'&&live.area!=='tank'
    // Account for postprocessing targets and split-screen viewports. The host
    // may render far fewer pixels than the full physical canvas contains.
    const screen=renderer.getCurrentViewport?.(viewport)
    const bufferHeight=screen?.w||renderer.domElement.height
    const bufferWidth=screen?.z||renderer.domElement.width||bufferHeight*camera.aspect
    const matte=flatFinish(live)
    const [texWidth,texHeight]=plain||matte?[1,1]:mirrorSize(live,live.quality,bufferWidth,bufferHeight,true,renderer.capabilities?.maxTextureSize)
    const filtered=offshore||(shaders.detailedWater(live)&&live.windGrain>0&&profile.detail>.5)
    if(capture.texture.generateMipmaps!==filtered){
      capture.dispose()
      capture.texture.generateMipmaps=filtered
      capture.texture.minFilter=filtered?T.LinearMipmapLinearFilter:T.LinearFilter
    }
    if(capture.width!==texWidth||capture.height!==texHeight)capture.setSize(texWidth,texHeight)
    const fixed=live.mode==='current'
    const included=live.mode==='complete'||live.mode==='included'
    const el=shaders.skyElevation(live),az=live.bearing*rad
    const dir=direction.set(Math.sin(az)*Math.cos(el),Math.sin(el),Math.cos(az)*Math.cos(el))
    let color=rgb(live.sunColor),intensity=live.intensity
    let irradiance=shaders.skyFill(live,inherit||plain),hostColor=[.65,.76,.84]
    if(inherit){
      // Use the host's strongest visible directional source and diffuse fill.
      let source=null
      ambientColor.setRGB(0,0,0)
      scene.traverseVisible(node=>{
        if(node===sun||!camera.layers.test(node.layers))return
        if(node.isDirectionalLight&&node.intensity>(source?.intensity??0))source=node
        if(node.isHemisphereLight||node.isAmbientLight)ambientColor.add(skyColor.copy(node.color).multiplyScalar(node.intensity))
      })
      if(source){
        dir.subVectors(source.getWorldPosition(direction),source.target.getWorldPosition(target)).normalize()
        intensity=source.intensity
        color=source.color.toArray()
      }else{
        intensity=0
        dir.set(.001,1,0)
      }
      if(scene.fog?.color||scene.background?.isColor)hostColor=skyColor.copy(scene.fog?.color||scene.background).convertLinearToSRGB().toArray()
      const fill=ambientColor.toArray()
      if(source||ambientColor.r+ambientColor.g+ambientColor.b>0){
        irradiance=fill.map((v,i)=>Math.min(1.62,.27+.44*Math.sqrt(Math.max(0,v))+.35*Math.sqrt(Math.max(0,color[i]*intensity))))
      }else if(scene.background?.isColor||scene.fog?.color){
        irradiance=hostColor.map(v=>Math.min(1.22,.16+1.04*v))
      }
    }
    if(included){
      sun.position.copy(dir).multiplyScalar(100)
      sun.intensity=intensity*(live.sun<0?.16:1)*(1-.65*live.storm)*(1-.55*live.rain*(1-live.storm))
      sun.color.set(live.sunColor)
      if(!sun.parent)scene.add(sun)
    }else sun.removeFromParent()
    camera.updateWorldMatrix(true,false)
    axes(camera)
    const zones=zoneUniforms(live)
    const active=zones.zoneCount>0&&zonesInView(zones,eye.toArray(),forward.toArray(),right.toArray(),up.toArray(),
      uniforms.lens.value,uniforms.lensShift.value)
    if(active)assign(zones)
    const palette=rampPath(live.colorRamp)
    const nextFeatures=shaders.surfaceFeatures(live,field)|finishFeatures(live)|(field.flume?1024:0)|(field.peaks?2048:0)
    field.course=live.scene==='cove'&&live.area!=='tank'?sailCourse(live,time):null
    if(underwater&&((features^nextFeatures)&512)){
      underwater.material.fragmentShader=fragment(nextFeatures&512?finishShader(marine.submerged,true):marine.submerged)
      underwater.material.needsUpdate=true
    }
    if(local!==active||offshore!==oceanPass||offshore&&detailChange||ramped!==palette||features!==nextFeatures){
      if((features^nextFeatures)&3074)sea.material.vertexShader=vertex(shaders.surfaceVertex(nextFeatures))
      features=nextFeatures
      ramped=palette
      local=active
      oceanPass=offshore
      sea.material.fragmentShader=fragment(seaFragment(need.detail===1))
      sea.material.needsUpdate=true
    }
    const ride=!offshore&&(included||live.mode==='current')&&live.boat&&live.physics!=='off'
    const envId=habitat.habitatId(live.scene)
    const linearBed=!!depthTexture&&!!renderer.extensions?.has?.('OES_texture_float_linear')
    if(depthTexture){
      const filter=linearBed?T.LinearFilter:T.NearestFilter
      if(depthTexture.magFilter!==filter){
        depthTexture.magFilter=depthTexture.minFilter=filter
        depthTexture.needsUpdate=true
      }
    }
    assign({linearBed})
    assign(depthUniforms(live,depthGrid,depthTexture||map))
    assign({fftGrid:uploadSpectrum(),fftLengths:field.fft?.lengths||[0,0],fftOrbit:field.fft?.orbit||0,fftRidge:field.fft?.ridge||[0,0,0,0],phaseBend:field.fft?.variation||0})
    assign(rampUniforms(live.colorRamp))
    if(ramped===2)assign({rampTable:uploadDye(live.colorRamp)})
    assign({...live,bandPeaks:field.peaks||flatBands,offshore,leafAA:false,detailedWater:shaders.detailedWater(live),frontShape:shaders.frontShape(live,offshore&&!inherit&&!plain),detail:profile.detail,habitat:envId,areaLength:live.length,areaId:['infinite','rectangle','ellipse','tank'].indexOf(live.area),
      bedKind:['sand','stone','crystal','abyss','mud'].indexOf(live.bed),waterTint:rgb(live.waterTint),objectColor:rgb(live.objectColor),field:map,windBand:offshore?prepareBand():map,mirror:capture.texture,mirrorScale:shaders.mirrorScale(live),envMap:map,hasMap:false,inheritSky:false,hostColor,irradiance,externalLight:inherit||plain,plain,rmsSlope:field.rmsSlope,crestShape:field.crestShape,ridgePinch:field.pinch,packetRms:field.packetRms,
      boat:(live.mode==='complete'||live.mode==='current')&&live.boat,...mooring(field,time,ride),
      bufferHeight,rainSide:shaders.rainSide(live.quality),reflectionPass:false,wakeFrame:field.userWake?.frame||field.vessel?.frame||[0,0,0,1],wakeScale:field.userWake?.scale||1,
      wakeNight:inherit?Math.max(0,Math.min(1,1-Math.max(...irradiance))):Math.min(1,Math.max(0,-live.sun/8)),
      turnRate:field.userWake?.state.turnRate||field.vessel?.state.turnRate||0,
      shipSpeed:field.userWake?.state.speed||field.vessel?.state.speed||0,
      waves:field.waves,phases:field.phase,lag:field.lag,foamPhase:field.foamPhase,foamHistory:field.foamHistory,drift:field.drift,impacts,t:time,flip:1,
      wind:[Math.sin(live.wind*rad),Math.cos(live.wind*rad)],light:dir,intensity:inherit&&!intensity?.8:intensity,glitter:inherit&&!intensity?0:live.glitter,sunColor:color,
      clouds:inherit?0:live.clouds,night:inherit?0:Math.min(1,Math.max(0,-live.sun/8)),
      bolt:inherit?0:shaders.stormPulse(live,time,offshore),
      floorTint:rgb(live.floorTint),shaftTint:rgb(live.shaftTint),scatterTint:rgb(live.scatterTint),mirrorTint:rgb(live.mirrorTint),glintTint:rgb(live.glintTint),shadowTint:rgb(live.shadowTint),lightTint:rgb(live.lightTint),
        gameTint:rgb(live.gameTint),crestTint:rgb(live.crestTint),foamTint:rgb(live.foamTint),styleId:['natural','game','fantasy','anime'].indexOf(live.style),
      cloudKind:['cumulus','cirrus','front'].indexOf(live.cloudType),
      deep:rgb(live.deep),shoal:rgb(live.shoal),skyTop:rgb(live.skyTop),glow:rgb(live.glow)})
    const studioHull=offshore&&(live.mode==='complete'||fixed)&&live.boat?pose(live,field,time,live.hullContact?contactVelocity:null):null
    if(studioHull)assign(studioHull)
    let contactProfile=dryHull
    if(offshore&&live.hullContact>0&&live.physics!=='off'){
      if(studioHull)contactProfile=hullProfile(field,time,studioHull,live.draft)
      else if(binding&&field.userWake){
        // The host pivot may sit above the true waterline. The tracked
        // object carries the same pitch/roll already applied by driveBoat.
        const {object,length,beam,waterline}=binding
        const {x,y,z}=object.position
        const m=binding.rotation??=new T.Matrix4()
        const e=m.makeRotationFromQuaternion(object.quaternion).elements
        const basis=[e[0],e[1],e[2],e[4],e[5],e[6],e[8],e[9],e[10]]
        contactProfile=hullProfile(field,time,{origin:[x,y,z],basis},-waterline,length,beam)
      }
    }
    if(studioHull&&contactProfile!==dryHull&&(live.style==='fantasy'||live.style==='natural'))sternProfile(field,time,studioHull,live.draft,sternLevels)
    assign({contactProfile,sternLevels,profileAmount:contactProfile===dryHull?0:live.hullContact})
    const sceneryOn=live.mode==='complete'||fixed
    const image=sceneryOn&&(live.land||live.boat)&&shaders.detailedWater(live)&&!offshore&&envId!==6?sheetImage():null
    const scanned=!!image?.naturalWidth
    if(scanned&&!landTexture){
      landTexture=new T.Texture(image)
      landTexture.flipY=false
      landTexture.needsUpdate=true
    }
    assign({landscapeMap:landTexture||map,landscapeReady:scanned,land:sceneryOn&&live.land})
    const grove=habitat.groveStyle(live,scanned)
    const bankKey=live.scene+(live.quality==='low'?' low':' full')+grove
    if(envId>=3&&envId<=5&&sceneryOn&&live.land&&!banks.has(bankKey))banks.set(bankKey,landscape(habitat.shoreMesh(live.scene,live.quality==='low',grove),habitat.bankVertex,habitat.bankFragment))
    for(const [key,node] of banks)node.visible=live.mode==='complete'&&live.land&&key===bankKey
    projectShade(renderer,camera,sceneryOn&&live.land&&!plain?banks.get(bankKey):null)
    if(envId===3&&!falls){
      falls=landscape(habitat.cataract(),habitat.fallsVertex,habitat.fallsFragment)
      mist=points(1280,habitat.mistVertex,habitat.mistFragment,{})
    }
    if(falls){
      falls.visible=envId===3
      mist.visible=envId===3&&live.mist>0
      mist.geometry.setDrawRange(0,live.quality==='low'?510:1280)
    }
    if(boat)boat.visible=false
    if(coast)coast.visible=false
    const low=live.quality==='low',coastKey=(offshore?'channel':scanned?'scanned':'coast')+(low?' low':' full')
    if(sceneryOn&&envId<3&&live.land&&!coasts.has(coastKey)){
      coasts.set(coastKey,scenery(offshore?channel(low):coastline(low?.4:.68,scanned),false))
    }
    if(sceneryOn&&live.boat){
      if(offshore&&live.style==='fantasy')workingBoat??=scenery(trawler(true,true),true)
      else if(offshore)cutter??=scenery(trawler(false,true),true)
      else if(scanned&&envId===1)cruiser??=scenery(cruisingBoat(),true)
      else legacyBoat??=scenery(sailboat(),true)
    }
    boat=offshore?(live.style==='fantasy'?workingBoat:cutter):scanned&&envId===1?cruiser:legacyBoat
    coast=coasts.get(coastKey)
    if(coast)coast.visible=envId<3&&live.mode==='complete'&&live.land
    if(boat)boat.visible=live.mode==='complete'&&live.boat
    sea.material.transparent=live.opacity<1||uniforms.wetFeather.value>0||live.area==='tank'&&live.transmission>0||
      (!offshore||inherit||plain)&&live.shoreTransparency>0&&!depthGrid?.basin&&(live.shelf||!!depthGrid)
    sea.material.forceSinglePass=true
    sky.renderOrder=offshore&&!sea.material.transparent?999:-1000
    sky.visible=included
    if(lensPlane)lensPlane.visible=false
    const connected=live.underwater&&live.crossing==='connected'&&live.area!=='tank'&&
      marine.detailedDive(live)&&Math.abs(eye.y)<.52&&wet(eye.x,eye.z)
    const centre=connected?Math.max(-.39,Math.min(.39,sample(field,eye.x,eye.z,time).height)):0
    const gap=eye.y-centre
    const crossing=connected&&Math.abs(gap)<=.054
    assign({lensClearance:connected&&gap>-.054?Math.min(.5,1.2*camera.near+.014):0})
    const dive=live.underwater&&!crossing&&(live.crossing==='separate'?live.underwaterView:gap<0&&eye.y>-floorAt(eye.x,eye.z)&&wet(eye.x,eye.z))
    const lit=offshore&&sceneryOn&&live.boat&&live.bloom>0&&!dive
    if(lit&&!lamps){
      lamps=points(7,shaders.lampVertex,shaders.lampFragment,{})
      // Preserve sky coverage in the mirror alpha channel when lamps glow.
      lamps.material.blending=T.CustomBlending
      lamps.material.blendSrc=T.SrcAlphaFactor
      lamps.material.blendDst=T.OneFactor
      lamps.material.blendSrcAlpha=T.ZeroFactor
      lamps.material.blendDstAlpha=T.OneFactor
    }
    if(lamps)lamps.visible=lit&&!fixed
    const pollen=!dive&&live.mode==='complete'&&envId>=3&&envId<=5&&live.land&&live.motes>0
    if(pollen&&!motes)motes=points(364,habitat.moteVertex,habitat.moteFragment,{})
    if(motes){
      motes.visible=pollen
      motes.geometry.setDrawRange(0,live.quality==='low'?163:364)
    }
    physics(step)
    assign(levels(live,field,impacts,time,live.colorRamp?.axis==='angle'?eye.toArray():null,depthGrid))
    trails.step(step,field,display,floating,step,time,live.bioEnabled&&live.bioSwimmer?eye.toArray():null)
    if(features&512)assign({...lightUniforms(live,field,uniforms.wakeNight.value,live.quality,bindField),...finishUniforms(live)})
    else if(effects.size){bindField('paint',null);bindField('light',null)}
    updateSpill()
    const hydraulic=bindField('hydraulic',field.flume?.surface)
    if(field.flume)assign({hydraulic,hydraulicBox:field.flume.surface.box})
    const history=trailMap(field,live.quality==='auto'?'balanced':live.quality)
    assign({trailTexture:uploadTrail(history),trailBox:history?.box||emptyTrail,
      liquidContacts:field.trails.contacts,contactCount:field.trails.count})
    assign({overheadLand:false,overheadMap:map,detailedWater:dive?marine.detailedDive(live):shaders.detailedWater(live)})
    if(crossing){
      assign({detailedWater:true})
      compositeLens(renderer,camera,bufferWidth,bufferHeight,gap/.054,centre)
      assign({detailedWater:shaders.detailedWater(live)})
    }
    marineScene(dive)
    weatherPass(dive,included)
    if(live.area==='tank'&&!walls){
      walls=make(sideGeometry(),wallVertex,wallFragment)
      walls.material.transparent=true
      walls.material.forceSinglePass=true
      walls.renderOrder=2
    }
    if(walls)walls.visible=!dive&&live.area==='tank'
    sea.visible=!dive
    synchronizeSheets(dive)
    if(tankCapture||live.tankRefraction>0&&walls?.visible)tankPass(renderer,camera,bufferWidth,bufferHeight)
    if(dive){
      if(capture.height>1&&marine.throughWindow(live,forward.y,right.y,up.y,uniforms.lens.value)){
        windowPass(renderer,camera,envId<3?coast:banks.get(bankKey),envId===3?falls:null,live.boat?boat:null)
      }
      for(const node of banks.values())node.visible=false
      if(falls)falls.visible=mist.visible=false
      if(coast)coast.visible=false
      if(boat)boat.visible=false
      sky.visible=false
      return
    }
    if(plain||matte||live.reflection<=0)return
    const m=mirrorCamera
    m.layers.mask=camera.layers.mask
    m.near=camera.near
    m.far=camera.far
    m.fov=camera.fov
    m.zoom=camera.zoom
    m.aspect=camera.aspect
    m.projectionMatrix.copy(camera.projectionMatrix)
    // Widen the mirror only. Keep the camera's off-axis shift intact
    // because the surface sampler subtracts it after projection.
    const scale=shaders.mirrorScale(live)
    m.projectionMatrix.elements[0]*=scale
    m.projectionMatrix.elements[5]*=scale
    m.position.copy(eye)
    m.position.y*=-1
    m.up.set(-up.x,up.y,-up.z)
    m.lookAt(m.position.x+forward.x,m.position.y-forward.y,m.position.z+forward.z)
    m.updateMatrixWorld()
    if(!renderer.capabilities?.logarithmicDepthBuffer&&!renderer.capabilities?.reversedDepthBuffer&&
      clipReflection(m.projectionMatrix.elements,m.matrixWorld.elements))m.projectionMatrixInverse.copy(m.projectionMatrix).invert()
    else if(scale!==1)m.projectionMatrixInverse.copy(m.projectionMatrix).invert()
    else m.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
    const hidden=[]
    const oldBackground=scene.background,oldOverride=scene.overrideMaterial
    const showCrests=spindrift?.visible,showDrops=washSpray?.visible,showRain=rain?.visible,showSpray=spray?.visible,showCrown=crown?.visible
    const shown=sea.visible
    if(lensPlane)lensPlane.visible=false
    try{
      axes(m)
      // The reflected camera already inverts Y. Only Studio fragments pack
      // their energy for this target. Native host fragments remain linear.
      assign({bufferHeight:capture.height,reflectionPass:offshore&&!inherit})
      if(fixed){
        for(const child of scene.children)if(child.visible&&!parts.includes(child)){hidden.push(child);child.visible=false}
        if(coast)coast.visible=envId<3&&live.land
        if(boat)boat.visible=live.boat
        if(lamps)lamps.visible=lit
        if(banks.has(bankKey))banks.get(bankKey).visible=live.land
        scene.background=null
        scene.overrideMaterial=null
      }
      sea.visible=false
      if(spindrift)spindrift.visible=false
      if(washSpray)washSpray.visible=false
      if(rain)rain.visible=false
      if(spray)spray.visible=false
      if(crown)crown.visible=false
      if(motes)motes.visible=false
      if(walls)walls.visible=false
      for(const part of school)part.visible=false
      if(inherit&&scene.environment?.isTexture&&!scene.background?.isTexture)scene.background=scene.environment
      sky.visible=!inherit
      drawPass(renderer,capture,scene,m)
    }finally{
      scene.background=oldBackground
      assign({bufferHeight,reflectionPass:false})
      if(fixed){
        if(lamps)lamps.visible=false
        scene.overrideMaterial=oldOverride
        for(const node of hidden)node.visible=true
        if(boat)boat.visible=false
        if(coast)coast.visible=false
        for(const node of banks.values())node.visible=false
      }
      if(spindrift)spindrift.visible=showCrests
      if(washSpray)washSpray.visible=showDrops
      if(rain)rain.visible=showRain
      if(spray)spray.visible=showSpray
      if(crown)crown.visible=showCrown
      if(motes)motes.visible=pollen
      if(walls)walls.visible=live.area==='tank'
      if(school.length)marineScene(false)
      sea.visible=shown
      if(lensPlane)lensPlane.visible=crossing
      sky.visible=included
      axes(camera)
    }
  }
  installGrid(basinGrid(live,paintGrid(settings.depthPaint)))
  syncBasin(field,live)
  function evaluate(dt){
    const before=live
    live=climate(settings,env,dt)
    if(waveChange(before,live))field=spectrum(live,field)
    installGrid(basinGrid(live,depthGrid))
    syncBasin(field,live)
    trails.sync(live,field)
    field.shore=shoreline(live,depthGrid)
    field.impacts=impacts
  }
  const playback=timelineDriver(()=>settings,env,()=>{
    evaluate(Infinity)
    pilot.advance(live,field)
  })
  return withSkyClock({
    get timelineTime(){return playback.timelineTime},
    get timelinePlaying(){return playback.timelinePlaying},
    seekTimeline:playback.seekTimeline,playTimeline:playback.playTimeline,
    mesh:sea,update,
    addTrail:trails.add,
    clearTrails:trails.clear,
    setDepthMap,
    setColliders(ground,options={}){
      if(disposed)throw Error('Surface disposed')
      if(ground===null){
        if(priorBed&&settings.depthPaint===priorBed.map)this.set(priorBed.settings)
        priorBed=null
        return null
      }
      if(ground===scene)throw TypeError('Select just the solid terrain group')
      if(settings.area==='tank')throw RangeError('Terrain banks require an open surface')
      // Leave wet samples beyond the last rock. A tightly fitted bounding box
      // would truncate the transition and ignore clearance on the outer faces.
      const {edgeWidth=.7,clearance=0}=options
      let {bounds}=options
      if(bounds===undefined&&ground?.isObject3D){
        ground.updateWorldMatrix(true,true)
        const {min,max}=new T.Box3().setFromObject(ground)
        const border=edgeWidth+clearance
        bounds=[min.x-border,min.z-border,max.x+border,max.z+border]
      }
      const map=terrainDepth(T,ground,{maxDepth:Math.max(settings.depth,settings.bedDepth),
        fillDepth:Math.min(settings.depth,options.maxDepth??settings.depth),...options,bounds,edgeWidth,clearance})
      const original=priorBed&&priorBed.map===settings.depthPaint?priorBed.settings:
        {depthPaint:settings.depthPaint,bedFollowsDepth:settings.bedFollowsDepth}
      this.set({depthPaint:map,bedFollowsDepth:true})
      priorBed={settings:original,map:settings.depthPaint}
      return map
    },
    flowAt:(x,z)=>waterFlow(flowAt(live,x,z),field,x,z),
    diagnostics(){
      const textureBytes={}
      for(const [k,v] of effects)textureBytes[k]=v.source.data.byteLength
      return {...waveReport(field),textureBytes}
    },
    get volumeBalance(){return field.flume?.stats()??null},
    resetVolume(){field.flume?.reset()},
    depthAt:columnAt,
    bedDepthAt:floorAt,
    setWake(source){
      if(binding)throw Error('Detach the tracked boat before setting a manual wake')
      pilot.setWake(source)
      pilot.advance(settings,field)
    },
    attachBoat(object,{length=8,beam=length*.29,waterline=0,id,sections}={}){
      if(disposed||binding?.object===object||binding&&id===undefined||fleet.has(object)||floating.has(object))throw Error('Choose an unbound hull and give additional boats a unique ID')
      if(!object?.isObject3D||object.parent!==scene||typeof object.rotation?.set!=='function'||
        ![length,beam,waterline,object.position.x,object.position.z,object.rotation.y].every(Number.isFinite)||
        length<2||length>112||beam<=0||beam>length)throw TypeError('Use a root-level hull, length 2–112 m, and beam up to its length')
      const stations=hullSections(sections,length,beam)
      if(id!==undefined){
        const entry={object,length,beam,waterline,sections:stations,wake:null}
        const stop=trails.add(()=>entry.wake,{id,radius:Math.min(16,Math.max(.05,beam*.5)),hull:true})
        fleet.set(object,entry)
        return ()=>{
          if(fleet.get(object)!==entry)return false
          stop()
          return fleet.delete(object)
        }
      }
      if(settings.boat&&['complete','current'].includes(settings.mode))throw Error('Set boat:false before attaching a custom boat')
      const entry={object,length,beam,waterline,sections:stations,x:object.position.x,z:object.position.z,speed:0}
      binding=entry
      pilot.setWake(null)
      pilot.advance(settings,field)
      return ()=>{
        if(binding!==entry)return false
        binding=null
        pilot.setWake(null)
        pilot.advance(settings,field)
        return true
      }
    },
    get vessel(){return field.vessel?{...field.vessel.state}:null},
    resetVessel(){pilot.reset();trails.clear();pilot.advance(settings,field)},
    get settings(){return settings},
    get conditions(){return {...live}},
    set(patch){
      const old=settings
      settings=resolve({mode:settings.mode,...patch},settings)
      if(old.depthPaint!==settings.depthPaint||Object.hasOwn(patch,'depthPaint'))setDepthMap(paintGrid(settings.depthPaint))
      if(patch.preset||old.scene!==settings.scene||old.land!==settings.land||old.area!==settings.area){
        pilot.reset()
        trails.clear()
      }
      if(patch.preset||patch.area!==undefined||patch.object!==undefined||patch.physics!==undefined)resetBodies()
      // A preset or day-preview restore is a snapshot. Ordinary weather
      // changes still ease in, unless the simulation clock is stopped.
      if(patch.hour!==undefined||patch.cycle!==undefined)env.clock=0
      const snapshot=patch.preset||patch.weatherCycle!==undefined&&patch.hour!==undefined||!settings.speed
      resetTimeline(env,old,settings,patch.preset)
      // sample() and conditions are valid immediately, before the host has
      // a chance to render again. Preserve active disturbances across edits.
      evaluate(snapshot?Infinity:0)
      pilot.advance(live,field)
    },
    sample:(x,z)=>({...sample(field,x,z,time),inside:wet(x,z)}),
    ripple,
    resetBodies,
    addBody(object,{radius=1,density,shape='crate'}={}){
      if(fleet.has(object)||binding&&binding.object===object)throw Error('Detach the tracked boat before adding it as a body')
      if(!['crate','ball'].includes(shape)||!object?.isObject3D||!Number.isFinite(radius)||radius<=0||
        density!==undefined&&(!Number.isFinite(density)||density<50))throw new TypeError('Expected a root scene object, radius and density')
      const body=makeBody(shape,object.position.x,object.position.z,settings)
      body.radius=radius
      body.y=object.position.y
      const entry={body,density}
      floating.set(object,entry)
      return ()=>floating.get(object)===entry&&floating.delete(object)
    },
    dispose(){
      if(disposed)return
      disposed=true
      for(const node of parts){node.removeFromParent();node.geometry.dispose();node.material.dispose()}
      floating.clear()
      fleet.clear()
      spill?.removeFromParent()
      clearFields()
      trails.dispose()
      binding=null
      pilot.setWake(null)
      sun.removeFromParent()
      spectralMap?.dispose()
      seaBands.forEach(texture=>texture.dispose())
      dyeTexture?.dispose()
      trailTexture?.dispose()
      trailTexture=null
      if(uniforms.trailTexture)uniforms.trailTexture.value=null
      depthTexture?.dispose()
      depthTexture=depthGrid=priorBed=null
      if(uniforms.depthField)uniforms.depthField.value=null
      map.dispose()
      shadowCaster?.material.dispose()
      shadeTarget?.dispose()
      leafMap?.dispose()
      landTexture?.dispose()
      bedTexture?.dispose()
      capture.dispose()
      lensWater?.dispose()
      tankCapture?.dispose()
    }},env,()=>{evaluate(0);pilot.advance(live,field)})
}
