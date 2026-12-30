import {playbackMeter} from './frame-cost.js'
import {timelineDriver,resetTimeline} from './timeline.js'
import {capturePlayback,validatePlayback,withSkyClock} from './transport.js'
import {waveReport} from './layers.js'
import {waterFlow,flumeDriver} from './flume.js'
import {flowAt} from './zones.js'
import {wakeTrails} from './trails.js'
import {resolve,sample,spectrum,waveChange,climate,rad,inside} from './surface.js'
import {sceneBanks,basinGrid,shoreline,copyDepthMap,depthAt,paintGrid,linkedBed,bedDepthAt,swampPace} from './bathymetry.js'
import {seaShot} from './shot.js'
import {voyage,pose,clearArm} from './maritime.js'
import {basinDepth,duneFloor,pool} from './terrain.js'
import {renderer,cameraFrame,canvasSize,frameInterval,autoBudget} from './renderer.js'
import {advance,drops,makeBody} from './dynamics.js'
export {waterMaterials,blendWater} from './blend.js'
export {rampColor,waterRamps} from './ramp.js'
export {waterTools} from './tools.js'
export {presets,ranges,choices,activeWaveModel,timelineKeys,timelineFrame} from './surface.js'

export const defaultView=Object.freeze({yaw:0,pitch:9.6,altitude:3.45,fov:50,x:0,z:0})
const clamp=(x,low,high)=>Math.max(low,Math.min(high,x))
export function frameTank(s,aspect,yaw=-24,pitch=18){
  const {centerX:x,centerZ:z,width:w,length:l,bedDepth:d}=s
  const fov=37
  if(s.tankView==='section'){
    const {lens}=cameraFrame({...defaultView,fov},aspect)
    const distance=Math.min(.445*w/lens[0],.55*d/lens[1])
    const front=(Math.atan(.132)+Math.atan((1-2*s.waterline)*lens[1]))/rad
    return {x,z:z-l*.5-distance,yaw:0,pitch:front,fov,altitude:.132*distance}
  }
  const {forward,rightAxis,upAxis,lens}=cameraFrame({...defaultView,yaw,pitch,fov},aspect)
  let distance=0
  for(const dx of [-w/2,w/2])for(const dz of [-l/2,l/2])for(const dy of [-d/2,d/2+s.height*.7]){
    const dot=v=>v[0]*dx+v[1]*dy+v[2]*dz
    distance=Math.max(distance,Math.max(Math.abs(dot(rightAxis))/(.79*lens[0]),Math.abs(dot(upAxis))/(.64*lens[1]))-dot(forward))
  }
  return {yaw,pitch,fov,x:x-distance*forward[0],z:z-distance*forward[2],altitude:-d*.5-distance*forward[1]}
}

export function water(canvas,options={}){
  let config=resolve(options),view={...defaultView}
  let framed=config.area==='tank',yaw=-24,pitch=18,zoom=1
  function refit(){
    if(framed){
      view=frameTank(config,canvas.width/canvas.height,yaw,pitch)
      if(config.tankView!=='section')view.fov*=zoom
    }
  }
  const recorder=playbackMeter()
  let gpu=renderer(canvas,change)
  let t=0,playing=true,renderingEnabled=true,frame=0,previous=0,hidden=false,lost=false,disposed=false,dirty=true
  const env={weather:{},clock:0}
  let environmentEnabled=true
  let live=climate(config,env,Infinity),field=spectrum(live)
  const pilot=voyage()
  pilot.advance(live,field)
  const impacts=new Float32Array(32).fill(-1000)
  field.impacts=impacts
  const host={sun:55,bearing:0,sky:'#a1bcce',color:'#ffffff',intensity:0,haze:.12,hasMap:false}
  let map=null
  host.depthGrid=basinGrid(live,paintGrid(config.depthPaint))
  field.shore=shoreline(live,host.depthGrid)
  const floorAt=(x,z)=>field.flume?field.flume.at(x,z).depth-field.flume.at(x,z).height:bedDepthAt(live,host.depthGrid,x,z)
  const syncBasin=flumeDriver((x,z)=>depthAt(live,host.depthGrid,x,z))
  syncBasin(field,live)
  const columnAt=(x,z)=>field.flume?.at(x,z).depth??depthAt(live,host.depthGrid,x,z)
  const wet=(x,z)=>inside(config,x,z)&&columnAt(x,z)>.000001
  const trails=wakeTrails(wet,(x,z)=>sample(field,x,z,t).height)
  trails.sync(live,field)
  let bodies=[]
  let held=null
  const stats={fps:0,width:0,height:0,quality:'balanced'}
  let start=0,frames=0,auto='balanced',slow=0,validMs=0,samples=0,autoLimit=Infinity,deadline=0
  const events=new AbortController()
  const on=(target,name,callback)=>target.addEventListener(name,callback,{signal:events.signal})
  let pinnedWidth,pinnedHeight
  function resize(){
    // Detached previews own their pixel dimensions but still choose the
    // requested mesh density, shader variant and reflection budget.
    stats.quality=config.quality==='auto'?auto:config.quality
    const {clientWidth:w,clientHeight:h}=canvas
    if(!w||!h){
      stats.width=canvas.width
      stats.height=canvas.height
      return
    }
    const [width,height]=canvasSize(config,stats.quality,w,h,window.devicePixelRatio||1,autoLimit,gpu.limit)
    // With no CSS sizing, a canvas uses its drawing buffer as its layout
    // width. Avoid a ResizeObserver feedback loop when supersampling or
    // reducing resolution. Leave a host's responsive sizing untouched.
    const intrinsicW=canvas.width===w&&w!==width&&!canvas.style.width
    const intrinsicH=canvas.height===h&&h!==height&&!canvas.style.height
    if(canvas.width!==width)canvas.width=width
    if(canvas.height!==height)canvas.height=height
    if(intrinsicW&&canvas.clientWidth===width)canvas.style.width=pinnedWidth=w+'px'
    if(intrinsicH&&canvas.clientHeight===height)canvas.style.height=pinnedHeight=h+'px'
    stats.width=width
    stats.height=height
    refit()
  }
  const tracking=()=>field.vessel&&live.followBoat
  const available=()=>Boolean(field.vessel)&&live.mode==='complete'&&live.physics!=='off'&&view.altitude>=0
  let cabin=null,original=null,shotStart=null
  // Use the same simulation time and hull pose as this draw. A separate
  // camera timer would drift from physics on slow frames and during seeks.
  function trackBoat(enabled=true){
    if(typeof enabled!=='boolean')throw TypeError('Expected a boolean')
    if(enabled&&(!field.vessel||live.mode!=='complete'||pilot.navigation||view.altitude<0))return false
    if(enabled===(shotStart!==null))return true
    shotStart=enabled?t:null
    change()
    return true
  }
  function helm(input={}){
    if(input!==null&&!available())return false
    if(input!==null)shotStart=null
    const last=pilot.navigation
    pilot.helm(input,live)
    pilot.advance(live,field)
    const next=pilot.navigation
    if(!last&&next){
      original={...view}
      held=null
    }
    if(last?.view!==next?.view){
      cabin=next&&next.view!=='free'?{yaw:0,pitch:next.view==='chase'?12.6:next.view==='bow'?-.8:next.view==='deck'?11:6,fov:next.view==='chase'?52:60}:null
      if(!next&&original){view=original;original=null}
    }
    if(last&&!next)trails.clear()
    change()
    return true
  }
  function mountedCamera(aspect){
    const ship=field.vessel.state
    const mode=pilot.navigation.view
    if(mode==='bow'){
      // Film the bow from the unobstructed shoulder as the ship turns.
      const a=ship.heading*rad,s=Math.sin(a),c=Math.cos(a)
      let side=cabin.side??1
      const arm=10.3+clamp((1-aspect)*6,0,4)
      let reach=live.land?clearArm(ship,16*s+side*arm*c,16*c-side*arm*s):1
      if(reach<1&&clearArm(ship,16*s-side*arm*c,16*c+side*arm*s)===1){
        cabin.side=side=-side
        reach=1
      }
      const x=ship.x+reach*(16*s+side*arm*c),z=ship.z+reach*(16*c-side*arm*s)
      const yaw=Math.atan2(ship.x+8*s-x,ship.z+8*c-z)/rad
      const lift=Math.min(1,2*(1-reach))
      return cameraFrame({...cabin,yaw:yaw+cabin.yaw,x,z,altitude:2.1+13*lift,pitch:cabin.pitch+45*lift},aspect)
    }
    if(mode==='chase'){
      const bearing=(ship.heading+cabin.yaw)*rad
      const length=42+clamp((1-aspect)*32,0,20)
      const dx=-length*Math.sin(bearing),dz=-length*Math.cos(bearing)
      const f=live.land?clearArm(ship,dx,dz):1
      return cameraFrame({...cabin,yaw:bearing/rad,x:ship.x+f*dx,z:ship.z+f*dz,
        altitude:9.1+10*(1-f),pitch:cabin.pitch+46*(1-f)},aspect)
    }
    // Transform the eye and all three axes with the same heave, pitch and
    // roll as the hull. Looking around never changes the vessel heading.
    const {origin,basis:b}=pose(live,field,t)
    const rotate=([x,y,z])=>[b[0]*x+b[3]*y+b[6]*z,b[1]*x+b[4]*y+b[7]*z,b[2]*x+b[5]*y+b[8]*z]
    const frame=cameraFrame({...cabin,altitude:0},aspect)
    const offset=rotate(mode==='bridge'?[0,7.35,5.35]:[1.85,5.72,9.4])
    frame.eye=origin.map((x,i)=>x+offset[i])
    for(const key of ['forward','rightAxis','upAxis'])frame[key]=rotate(frame[key])
    return frame
  }
  // A follow camera stores a view relative to the voyage. Resolve it once
  // for both projection and depth tests, including the portrait pullback.
  function followOffset(){
    const ship=field.vessel.state,ratio=canvas.width/canvas.height
    const pullback=clamp((1.1-ratio)*35,0,29)
    return [ship.x-live.shipX+clamp((.97-ratio)*1.09,0,.66)*live.shipX,
      ship.z-live.shipZ-pullback]
  }
  function viewDepth(x,z){
    if(tracking()){
      const [dx,dz]=followOffset()
      x+=dx;z+=dz
    }
    if(live.area!=='tank'&&!wet(x,z))return 0
    return floorAt(x,z)
  }
  function camera(){
    if(cabin&&field.vessel&&pilot.navigation)return mountedCamera(canvas.width/canvas.height)
    const frame=cameraFrame(view,canvas.width/canvas.height)
    if(live.scene==='oasis'&&(live.style==='natural'||live.style==='fantasy')&&sceneBanks(live,host.depthGrid)&&
       live.area!=='tank'&&environmentEnabled&&view.altitude>=0&&pool(view.x,view.z)>.9){
      const floor=duneFloor(view.x,view.z,stats.quality==='low',live.style==='fantasy'&&live.filmGrade>0?'film':'scan')
      frame.eye[1]=Math.max(frame.eye[1],floor+.31)
    }
    if(tracking()){
      const [dx,dz]=followOffset()
      frame.eye[0]+=dx
      frame.eye[2]+=dz
    }
    // Follow orbital motion with a light touch. Fade out before the
    // crossing and floor. Scripted coordinates remain stable and editable.
    if(view.altitude<-.52&&live.area!=='tank'&&live.physics==='physical'&&environmentEnabled){
      const [x,y,z]=frame.eye
      const floor=viewDepth(view.x,view.z)
      const room=Math.min(-y-.52,floor+y-.30)
      if(room>0){
        const wave=sample(field,x,z,t)
        const force=clamp(live.storm*live.windResponse,0,1)
        const gain=(.083+.28*force)*Math.exp(y*(live.scene==='ocean'?.15:.49))
        frame.eye[1]+=clamp(wave.height*gain,-room*.5,room*.5)
      }
    }
    return frame
  }
  function draw(){
    if(!lost&&!disposed){
      if(shotStart!==null){
        if(!field.vessel||live.mode!=='complete'||pilot.navigation)shotStart=null
        else view=seaShot(t-shotStart,live,field.vessel.state,canvas.width/canvas.height)
      }
      if(view.altitude<0&&live.area!=='tank'){
        // A timeline, viewport resize or moving follow camera can change the
        // water column while the user isn't touching any navigation control.
        const dep=viewDepth(view.x,view.z)
        view.altitude=dep<.36?.55:Math.max(view.altitude,Math.min(.52,dep*.25)-dep)
      }
      try{
        gpu.draw({...live,neutralPreview:!environmentEnabled,force:dirty||!playing},field,camera(),t,impacts,bodies,host,stats.quality)
      }catch(error){
        // A reset can interrupt a synchronous shader link before the
        // browser dispatches webglcontextlost. Keep real shader errors.
        if(!canvas.getContext('webgl2')?.isContextLost())throw error
        lost=true
        return
      }
      dirty=false
    }
  }
  function ripple(x,z,amount=1){
    if(![x,z,amount].every(Number.isFinite))throw new TypeError('Invalid impact')
    if(!wet(x,z))return
    field.flume?.pulse(x,z,amount*config.impact)
    trails.touch(x,z,amount*config.impact)
    impacts.copyWithin(0,4)
    impacts.set([x,z,t,clamp(amount*config.impact,0,3)],28)
    if(!playing)dirty=true
    invalidate()
  }
  function step(dt,sourceDt=dt){
    env.clock+=dt
    evaluate(dt)
    syncBasin(field,live,dt)
    pilot.advance(live,field,dt)
    // All floating objects share the rendered spectral frame across
    // their smaller integration steps. Public time queries remain exact.
    if(field.fft&&bodies.length)field.fftFrame=t+dt
    const n=Math.ceil(dt*100)
    for(let i=0;i<n;i++){
      t+=dt/n
      for(const body of bodies)advance(body,live,field,t,dt/n,ripple,wet,floorAt)
    }
    if(field.fftFrame!==undefined){t=field.fftFrame;field.fftFrame=undefined}
    trails.step(dt,field,bodies,undefined,sourceDt,t,live.bioEnabled&&live.bioSwimmer?camera().eye:null)
  }
  let preparing=false,shaderCount=0
  function pendingShaders(){
    if(disposed||lost)return 0
    return gpu.prepare(live,field,camera(),host,stats.quality,bodies.length,environmentEnabled)
  }
  // Warm only the selected view. A second caller shares the renderer's
  // queue. Explicit render() and step() stay synchronous for offline export.
  async function prepare(onProgress){
    if(disposed)throw Error('Surface disposed')
    const token={}
    preparing=token
    try{
      for(;;){
        if(disposed||lost)throw Error('Water renderer unavailable')
        const count=pendingShaders()
        if(count!==shaderCount||!count)onProgress?.(count)
        shaderCount=count
        if(!count)return
        await new Promise(requestAnimationFrame)
      }
    }finally{
      if(preparing===token){preparing=false;shaderCount=0;resume()}
    }
  }
  function tick(now){
    frame=0
    if(preparing)return
    if(!renderingEnabled||document.hidden||hidden||lost||disposed||!playing&&!dirty)return
    if(dirty){
      shaderCount=pendingShaders()
      if(shaderCount){previous=0;invalidate();return}
    }
    const interval=frameInterval(config,auto)
    if(playing&&!dirty&&previous&&interval&&now+.5<deadline){invalidate();return}
    // Advance the deadline instead of rounding each interval to the next
    // display tick. This preserves the average rate on 90/144 Hz displays.
    // After a stall never chase missed frames with a burst of extra work.
    deadline=dirty||!deadline||now-deadline>=interval?now+interval:deadline+interval
    // A sleeping tab can get a one-second animation cadence. Keep the
    // real callback rate in stats but exclude interrupted windows from Auto.
    if(previous&&now>previous&&now-previous<=850){
      validMs+=now-previous
      samples++
    }
    if(playing&&previous)step(Math.min(.1,(now-previous)*.001)*config.speed)
    previous=now
    draw()
    if(playing&&config.speed>0)recorder.frame(now,stats)
    else recorder.cancel('Playback stopped. Start again while playing.')
    // The first frame starts the interval. Only count elapsed intervals.
    if(!start)start=now
    else frames++
    if(now-start>=1000){
      stats.fps=Math.round(frames*1000/(now-start))
      if(config.quality==='auto'&&playing&&config.speed>0){
        // A small display may already be below the next budget. Do not
        // sacrifice resolution for an isolated stall or a paused preview.
        // Drop single outliers such as shader compilation, without
        // ignoring a whole second of otherwise consistently slow frames.
        const budget=validMs>=660&&samples>=2?
          autoBudget(auto,config.scene,stats.width*stats.height,1000*samples/validMs):0
        slow=budget?slow+1:0
        if(slow>=2){
          auto='low'
          autoLimit=budget
          slow=0
          resize()
        }
      }
      start=now
      validMs=samples=0
      frames=0
    }
    if(playing&&config.speed>0)invalidate()
  }
  function invalidate(){
    if(renderingEnabled&&!frame&&!disposed&&!lost)frame=requestAnimationFrame(tick)
  }
  function change(){dirty=true;invalidate()}
  function resume(){
    start=previous=frames=slow=0
    validMs=samples=0
    change()
  }
  on(document,'visibilitychange',()=>{
    if(document.hidden)recorder.cancel('Studio was hidden during the measurement.')
    resume()
  })
  on(canvas,'contentvisibilityautostatechange',e=>{hidden=e.skipped;resume()})
  on(canvas,'webglcontextlost',e=>{
    e.preventDefault()
    lost=true
    recorder.cancel('WebGL context lost.')
    cancelAnimationFrame(frame)
    frame=0
    stats.fps=0
  })
  on(canvas,'webglcontextrestored',()=>{
    // Avoid recreating the same large framebuffers immediately after
    // a GPU reset. Do not change the selected waves or explicit tiers.
    if(config.quality==='auto'){
      auto='low'
      autoLimit=280000
      resize()
    }
    gpu=renderer(canvas,change)
    gpu.environment(map)
    lost=false
    resume()
  })
  const observer=new ResizeObserver(()=>{resize();change()})
  observer.observe(canvas)
  resize()
  resetBodies()
  function look(patch){
    if(pilot.navigation&&(cabin||patch.altitude!==undefined||patch.x!==undefined||patch.z!==undefined))helm(null)
    const next={...view,...patch}
    if(!Object.values(next).every(Number.isFinite))throw new TypeError('Invalid camera')
    shotStart=null
    const below=next.altitude<0&&config.underwater
    framed=false
    const tank=config.area==='tank'
    if(tank&&below){
      next.x=clamp(next.x,config.centerX-config.width*.499,config.centerX+config.width*.499)
      next.z=clamp(next.z,config.centerZ-config.length*.499,config.centerZ+config.length*.499)
    }
    const connected=config.crossing==='connected'&&config.underwater
    let floor=config.bedDepth
    if(below&&!tank&&(linkedBed(live,host.depthGrid)||viewDepth(next.x,next.z)===0)){
      floor=viewDepth(next.x,next.z)
      if(floor<.36){
        // Block a horizontal swim into a dry bank. A vertical dive over a
        // dry cell stays above water, even after a map import or undo.
        if(view.altitude<0&&viewDepth(view.x,view.z)>=.36){
          next.x=view.x
          next.z=view.z
          floor=viewDepth(next.x,next.z)
        }else{
          look({...next,altitude:Math.max(.55,view.altitude)})
          return
        }
      }
    }else if(below&&config.scene==='oasis'&&sceneBanks(live,host.depthGrid)&&config.bed!=='abyss'){
      floor=basinDepth(next.x,next.z,config.bedDepth)
      const limit=.36
      if(floor<limit){
        next.x=view.x
        next.z=view.z
        floor=basinDepth(next.x,next.z,config.bedDepth)
        if(floor<limit){
          look({...next,altitude:.55});return
        }
      }
    }
    view={yaw:next.yaw%360,pitch:clamp(next.pitch,below?-84:-24,75),
      altitude:below?clamp(next.altitude,Math.min(.52,floor*.25)-floor,connected?0:-.25):clamp(next.altitude,connected?0:tank?.01:.35,tank?5000:320),
      fov:clamp(next.fov,27,76),x:next.x,z:next.z}
    change()
  }
  function ray(x,y){
    const {rightAxis,upAxis,forward,lens}=camera()
    return forward.map((v,i)=>v+(2*x-1)*rightAxis[i]*lens[0]+(1-2*y)*upAxis[i]*lens[1])
  }
  function resetBodies(){
    held=null
    const eye=camera().eye
    bodies=drops(config,{...view,x:eye[0],z:eye[2]})
    impacts.fill(-1000)
    change()
  }
  function evaluate(dt){
    const before=live
    live=climate(config,env,dt)
    if(waveChange(before,live))field=spectrum(live,field)
    host.depthGrid=basinGrid(live,host.depthGrid)
    syncBasin(field,live,0,host.depthGrid)
    trails.sync(live,field)
    field.shore=shoreline(live,host.depthGrid)
    field.impacts=impacts
  }
  const playback=timelineDriver(()=>config,env,()=>{
    evaluate(Infinity)
    pilot.advance(live,field)
    change()
  })
  return withSkyClock({
    get timelineTime(){return playback.timelineTime},
    get timelinePlaying(){return playback.timelinePlaying},
    seekTimeline:playback.seekTimeline,playTimeline:playback.playTimeline,
    controls(){
      if(this.controlsEnabled)return this
      this.controlsEnabled=true
      let drag=null
      const style=canvas.style.touchAction
      canvas.style.touchAction='none'
      on(canvas,'pointerdown',e=>{
        if(drag||!e.isPrimary||e.button!==0)return
        const box=canvas.getBoundingClientRect()
        const point=event=>[(event.clientX-box.left)/box.width,(event.clientY-box.top)/box.height]
        const grabbing=this.grab(...point(e))
        canvas.setPointerCapture(e.pointerId)
        // Pointer deltas use screen pixels. Copy only the lens and angles
        // from the camera so world coordinates can never replace the anchor.
        const {yaw,pitch,fov}=cabin||view
        drag={pointer:e.pointerId,startX:e.clientX,startY:e.clientY,point,yaw,pitch,fov,moved:false,grabbing}
      })
      on(canvas,'pointermove',e=>{
        if(!drag||drag.pointer!==e.pointerId)return
        if(drag.grabbing){this.moveHeld(...drag.point(e));return}
        const dx=e.clientX-drag.startX,dy=e.clientY-drag.startY
        if(!drag.moved&&Math.hypot(dx,dy)<4)return
        drag.moved=true
        const scale=drag.fov/canvas.clientHeight
        if(cabin){
          cabin.yaw=(drag.yaw-dx*scale)%360
          cabin.pitch=clamp(drag.pitch-dy*scale,-42,62)
          change()
        }else if(framed&&config.tankView==='orbit'){
          yaw=(drag.yaw-dx*scale*2.4)%360
          pitch=clamp(drag.pitch-dy*scale,-73,73)
          refit()
          change()
        }else look({pitch:drag.pitch-dy*scale,yaw:drag.yaw-dx*scale})
      })
      const finish=e=>{
        if(!drag||drag.pointer!==e.pointerId)return
        drag=null
        this.release()
      }
      on(canvas,'pointerup',e=>{
        if(!drag||drag.pointer!==e.pointerId)return
        if(!drag.grabbing&&!drag.moved){
          const hit=this.pick(...drag.point(e))
          if(hit)ripple(...hit)
        }
        finish(e)
      })
      on(canvas,'pointercancel',finish)
      on(canvas,'lostpointercapture',finish)
      on(canvas,'wheel',e=>{
        e.preventDefault()
        if(cabin){
          cabin.fov=clamp(cabin.fov+Math.sign(e.deltaY)*2,38,78)
          change()
        }else if(framed&&config.tankView==='orbit'){
          zoom=clamp(zoom+Math.sign(e.deltaY)*.055,.38,1.8)
          refit()
          change()
        }else look({fov:view.fov+Math.sign(e.deltaY)*2})
      })
      events.signal.addEventListener('abort',()=>canvas.style.touchAction=style)
      return this
    },
    dive(){
      if(!config.underwater)return false
      const start=config.area==='tank'?{x:config.centerX,z:config.centerZ}:{}
      let depth=viewDepth(start.x??view.x,start.z??view.z)
      if(config.scene==='oasis'&&sceneBanks(live,host.depthGrid)&&
        !linkedBed(live,host.depthGrid)&&config.bed!=='abyss'){
        depth=Math.min(depth,basinDepth(view.x,view.z,config.bedDepth))
      }
      if(depth<.36)return false
      const open=config.area!=='tank'
      // Enter within the lighted part of the water column. The floor is
      // still reachable by swimming, including in deep offshore water.
      const entry=open?Math.min(3.6,.53*depth,.32*config.visibility):Math.min(depth*.7,Math.max(.25,depth-1))
      look({...start,altitude:-entry,pitch:open&&config.scene==='ocean'?-12:4,fov:65})
      return view.altitude<0
    },
    surface(){
      if(config.area==='tank'){framed=true;refit();change()}
      else look({altitude:defaultView.altitude,pitch:defaultView.pitch,fov:defaultView.fov})
    },
    frame(options={}){
      if(config.area!=='tank')return
      const next=[options.yaw??-24,options.pitch??18,options.zoom??1]
      if(!next.every(Number.isFinite)||next[2]<=0)throw TypeError('Invalid tank view')
      ;[yaw,pitch,zoom]=next
      framed=true
      refit()
      change()
    },
    get framing(){return framed?{yaw,pitch,zoom}:null},
    get settings(){return config},
    get environmentEnabled(){return environmentEnabled},
    setEnvironmentEnabled(enabled){
      if(typeof enabled!=='boolean')throw new TypeError('Environment visibility must be a boolean')
      if(environmentEnabled===enabled)return
      environmentEnabled=enabled
      change()
    },
    get conditions(){return {...live}},
    get bodies(){return bodies.map(b=>({...b}))},
    get view(){return {...view}},
    // A new basis on every read, including fitted tanks, follow offsets and
    // mounted views. Overlays project through the same lens as the renderer.
    get cameraBasis(){return camera()},
    setDepthMap(source){
      if(disposed)throw Error('Surface disposed')
      host.depthGrid=basinGrid(live,copyDepthMap(source))
      syncBasin(field,live,0,host.depthGrid)
      field.shore=shoreline(live,host.depthGrid)
      if(!framed&&view.altitude<0)look({})
      change()
    },
    flowAt:(x,z)=>waterFlow(flowAt(live,x,z),field,x,z),
    get volumeBalance(){return field.flume?.stats()??null},
    resetVolume(){field.flume?.reset();change()},
    depthAt:columnAt,
    bedDepthAt:floorAt,
    setWake(source){pilot.setWake(source);pilot.advance(live,field);if(!playing||!config.speed)change()},
    addTrail:trails.add,
    clearTrails(){trails.clear();change()},
    get vessel(){return field.vessel?{...field.vessel.state}:null},
    helm,trackBoat,
    get trackingBoat(){return shotStart!==null},
    get navigation(){
      return {available:available(),active:!!pilot.navigation,view:'free',manual:false,throttle:0,rudder:0,...pilot.navigation}
    },
    resetVessel(){if(pilot.navigation)helm(null);pilot.reset();trails.clear();pilot.advance(live,field);change()},
    get playing(){return playing},
    get stats(){return {...stats}},
    diagnostics(){return {...waveReport(field),...gpu.costs()}},
    profile(enable=true){return gpu.profile(!!enable)},
    get time(){return t},
    capturePlayback:()=>({...capturePlayback(t,env,pilot.route),...(!pilot.navigation&&trails.snapshot()),...field.flume&&{basin:field.flume.capture()}}),
    restorePlayback(snapshot){
      const {time,route,trails:history,light,basin,...saved}=validatePlayback(snapshot)
      if(pilot.navigation)helm(null)
      shotStart=null
      t=time
      previous=0
      Object.assign(env,saved)
      pilot.restore(route)
      evaluate(0)
      trails.restore(history,light)
      if(field.flume&&basin)field.flume.restore(basin)
      else field.flume?.reset()
      pilot.advance(live,field)
      resetBodies()
      change()
    },
    set(patch){
      const before=config
      const next=resolve(patch,config)
      if(pilot.navigation&&(patch.preset||['scene','area','land','boat','mode','heading','shipX','shipZ','shipSpeed'].some(k=>next[k]!==before[k])||next.physics==='off'))helm(null)
      if(patch.preset||next.scene!==config.scene||!next.boat||next.mode!=='complete'||next.area!=='infinite')shotStart=null
      if(before.depthPaint!==next.depthPaint||Object.hasOwn(patch,'depthPaint'))host.depthGrid=paintGrid(next.depthPaint)
      resetTimeline(env,before,next,patch.preset)
      config=next
      if(before.speed===0)previous=0
      if(before.cycle!==config.cycle||patch.hour!==undefined)env.clock=0
      evaluate(patch.preset!==undefined||!playing||!config.speed?Infinity:0)
      if(patch.preset||before.scene!==config.scene||before.land!==config.land||before.area!==config.area){
        pilot.reset()
        trails.clear()
      }
      pilot.advance(live,field)
      field.impacts=impacts
      if(patch.preset||patch.area!==undefined||patch.tankView!==undefined){
        if(config.area==='tank'){
          framed=true
          yaw=-24
          pitch=18
          zoom=1
        }else if(before.area==='tank'){
          framed=false
          view={...defaultView}
        }
      }
      if(patch.waterline!==undefined&&config.area==='tank'&&config.tankView==='section')framed=true
      refit()
      if(!framed&&view.altitude<0)look({})
      if(patch.preset||patch.area!==undefined||patch.object!==undefined||patch.physics!==undefined)resetBodies()
      if(before.quality!==config.quality||before.scene!==config.scene||before.renderScale!==config.renderScale){
        auto='balanced'
        autoLimit=Infinity
        slow=start=frames=0
        validMs=samples=0
        resize()
      }
      if(!framed&&view.altitude<0){
        if(config.underwater)look({altitude:view.altitude})
        else this.surface()
      }
      change()
    },
    bindEnvironment({sun=55,bearing=0,color='#ffffff',sky='#a1bcce',intensity=1,haze=.12,image=null}={}){
      resolve({sun,bearing,sunColor:color,skyTop:sky,intensity,haze})
      gpu.environment(image)
      map=image
      Object.assign(host,{sun,bearing,color,sky,intensity,haze,hasMap:!!image})
      change()
    },
    look,
    swim(forward,right,up=0){
      const a=view.yaw*rad
      if(live.scene==='swamp'&&view.altitude<=0){
        const pace=swampPace(live,view.x,view.z,view.altitude,floorAt(view.x,view.z))
        forward*=pace
        right*=pace
      }
      const target=view.altitude+up
      if(config.crossing==='connected'&&config.underwater&&(target<0)!==(view.altitude<0)){
        const [x,,z]=camera().eye
        ripple(x,z,.62)
      }
      if(config.crossing==='separate'&&view.altitude<0&&target>=-.25){look({altitude:-.25});return}
      look({x:view.x+forward*Math.sin(a)+right*Math.cos(a),z:view.z+forward*Math.cos(a)-right*Math.sin(a),altitude:view.altitude+up})
    },
    pause(){recorder.cancel('Playback paused.');playing=false;change()},
    play(){playing=true;resume()},
    get renderingEnabled(){return renderingEnabled},
    setRenderingEnabled(enabled){
      if(typeof enabled!=='boolean')throw TypeError('Expected a boolean')
      if(renderingEnabled===enabled)return
      renderingEnabled=enabled
      if(enabled)resume()
      else{
        recorder.cancel('Automatic rendering suspended.')
        cancelAnimationFrame(frame)
        frame=0
        stats.fps=0
      }
    },
    step(seconds=1/60){
      if(!Number.isFinite(seconds)||seconds<0||seconds>1)throw RangeError('Expected a frame duration between 0 and 1 second')
      if(disposed)throw Error('Surface disposed')
      recorder.cancel('Playback switched to manual stepping.')
      playing=false
      cancelAnimationFrame(frame)
      frame=0
      const count=Math.max(1,Math.ceil(seconds*30))
      const elapsed=seconds*config.speed
      for(let i=0;i<count;i++)step(elapsed/count,i===count-1?elapsed:0)
      draw()
    },
    sample(x,z,time=t){return {...sample(field,x,z,time),inside:wet(x,z)}},
    ripple,resetBodies,
    dropBody(kind,x,z){
      if(!['ball','crate'].includes(kind)||![x,z].every(Number.isFinite))throw new TypeError('Invalid body')
      if(bodies.length>=16)bodies.shift()
      const body=makeBody(kind,x,z,config)
      body.yaw=view.yaw*rad
      bodies.push(body)
      change()
    },
    grab(x,y){
      if(!environmentEnabled||config.physics==='off'||view.altitude<0)return false
      const dir=ray(x,y)
      const origin=camera().eye
      for(const body of bodies){
        const diff=[body.x-origin[0],body.y-origin[1],body.z-origin[2]]
        const d=diff.reduce((s,k,i)=>s+k*dir[i],0)/dir.reduce((s,k)=>s+k*k,0)
        if(d>0&&Math.hypot(...diff.map((k,i)=>k-dir[i]*d))<body.radius*1.15){
          held={body,depth:d}
          body.held=true
          body.vy=0
          body.submerged=0
          return true
        }
      }
      return false
    },
    moveHeld(x,y){
      if(!held)return
      const dir=ray(x,y),{body,depth}=held
      const eye=camera().eye
      body.x=eye[0]+dir[0]*depth
      body.z=eye[2]+dir[2]*depth
      body.y=Math.max(-floorAt(body.x,body.z)+body.radius,eye[1]+dir[1]*depth)
      change()
    },
    release(){if(held)held.body.held=false;held=null;change()},
    pick(x,y){
      const dir=ray(x,y)
      if(dir[1]>=-.028||view.altitude<0)return null
      const eye=camera().eye
      let d=-view.altitude/dir[1]
      for(let i=0;i<5;i++)d=(sample(field,eye[0]+d*dir[0],eye[2]+d*dir[2],t).height-view.altitude)/dir[1]
      const at=[eye[0]+d*dir[0],eye[2]+d*dir[2]]
      return wet(...at)?at:null
    },
    prepare,
    get pendingShaders(){return shaderCount},
    measurePlayback(seconds=10,signal){
      if(!renderingEnabled||!playing||!config.speed||lost||hidden||document.hidden||disposed)
        return Promise.reject(Error('Keep the water visible and playing, then try again.'))
      return recorder.measure(seconds,signal)
    },
    preloadEffect(effect){
      if(!['glow','material'].includes(effect))throw RangeError('Expected glow or material')
      if(lost||disposed||!environmentEnabled||preparing)return false
      return gpu.preloadEffect(effect,live,field,camera(),host,stats.quality)
    },
    render:draw,
    dispose(){
      if(disposed)return
      disposed=true
      recorder.cancel('Surface disposed.')
      cancelAnimationFrame(frame)
      observer.disconnect()
      events.abort()
      if(pinnedWidth&&canvas.style.width===pinnedWidth)canvas.style.width=''
      if(pinnedHeight&&canvas.style.height===pinnedHeight)canvas.style.height=''
      host.depthGrid=null
      trails.dispose()
      gpu.dispose()
    }
  },env,()=>{evaluate(0);pilot.advance(live,field);change()})
}
export {addWater} from './three.js'

export {recipe,stylePatch,oceanLooks,gameLooks,gamePatch,gameLookKey,scenes,waterTypes,conditions,conditionKey,weatherPatch,timePatch,dayTimes} from './catalog.js'
export {mountControls,inspectScene,waterPatch} from './integration.js'
export {terrainDepth,shapeBanks} from './shore.js'

export {oceanGLB} from './mesh.js'
