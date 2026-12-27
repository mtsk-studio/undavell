import {test} from 'node:test'
import assert from 'node:assert/strict'
import {blendWater,defaultView} from '../src/index.js'
import {climate,resolve} from '../src/surface.js'
import {cameraBookmark,readWorkspace,workspaceJSON} from '../studio/project-file.js'
import {motionStudy,freezeMotion,movePoint,scaleMotion,chartFor} from '../studio/keys.js'
import {clockPriority} from '../studio/library.js'
import {capturePlayback,validatePlayback} from '../src/transport.js'
import {voyage} from '../src/maritime.js'
import {starterProject,starterProjects} from '../studio/studies.js'

function setup(){
  const env={weather:{},clock:8.5}
  const baseline=resolve({scene:'ocean',hour:16,boat:true,shipSpeed:4,
    depthPaint:{data:[.1,.4,7,8],width:2,height:2,bounds:[-10,-10,10,10]}})
  const settings=resolve({deep:'#30819e',timeline:motionStudy('squall',baseline)},baseline)
  const s=climate(settings,env,4)
  const pilot=voyage()
  pilot.advance(s,{},3)
  return {
    settings,baseline,title:'Tidal study',playing:false,environment:true,keepMotion:false,
    pins:[['rain','Weather']],playback:capturePlayback(12,env,pilot.route),
    mix:{scope:'all',A:blendWater(settings,settings,0),B:null,percent:16},
    camera:cameraBookmark({settings,view:defaultView,framing:null}),views:[]
  }
}
const roundtrip=x=>JSON.parse(workspaceJSON(x))
test('example projects are editable files with valid independent cameras in every scene',()=>{
  const styles=new Set(),scenes=new Set()
  for(const id of Object.keys(starterProjects())){
    const p=starterProject(id,'balanced')
    const loaded=readWorkspace(roundtrip(p))
    assert.deepEqual(loaded,p)
    assert.equal(loaded.settings.quality,'balanced')
    assert.ok(loaded.views.length>1)
    assert.equal(loaded.views[0].scene,p.settings.scene)
    styles.add(p.settings.style)
    scenes.add(p.settings.scene)
  }
  assert.equal(styles.size,4)
  assert.equal(scenes.size,6)
  assert.throws(()=>starterProject('toString'),RangeError)
  assert.throws(()=>starterProject('unknown'),RangeError)
})
test('projects carry editor context once, preserve automatic route and share the reset grid',()=>{
  const workspace=setup()
  workspace.views=[{name:'My view',...workspace.camera}]
  const data=roundtrip(workspace)
  assert.equal(data.reset.depthPaint,undefined)
  assert.ok(!('depthPaint' in data.mix.A))
  const loaded=readWorkspace(data)
  assert.deepEqual(loaded,workspace)
  assert.equal(loaded.settings.depthPaint,loaded.baseline.depthPaint)
  const pilot=voyage()
  pilot.restore(loaded.playback.route)
  const hull=pilot.advance(loaded.settings,{},1)
  assert.equal(hull.distance,16)
  const {travelled,dx,dz}=loaded.playback.route
  assert.equal(travelled,12)
  assert.ok(Math.abs(Math.hypot(dx,dz)-travelled)<1e-8)
  assert.ok(Math.abs(hull.x-loaded.settings.shipX-4*dx/3)<1e-8)
  assert.ok(Math.abs(hull.z-loaded.settings.shipZ-4*dz/3)<1e-8)
})
test('validate every part of a file, including hidden or unused state',()=>{
  const data=roundtrip(setup())
  for(const bad of [
    {...data,format:'other'},{...data,version:2},{...data,reset:{storm:-.1}},
    {...data,mix:{...data.mix,B:{depthPaint:null}}},{...data,mix:{...data.mix,A:{height:2}}},
    {...data,pins:[['constructor','Surface']]},{...data,pins:[['zones','Zones']]},
    {...data,camera:{...data.camera,view:{...data.camera.view,fov:null}}},
    {...data,camera:{...data.camera,framing:{yaw:0,pitch:18,zoom:1}}},
    {...data,views:Array(13).fill({name:'C',...data.camera})},{...data,views:[null]},
    {...data,playback:{...data.playback,route:{travelled:0,dx:0,dz:Infinity}}}
  ])assert.throws(()=>readWorkspace(bad))
  assert.throws(()=>validatePlayback(null))
  assert.throws(()=>validatePlayback({...data.playback,weather:{storm:0}}))
})
test('motion studies, retiming, key clamping, clock handoff and static frame conversion',()=>{
  const {settings}=setup()
  for(const id of ['squall','tide','sunset']){
    const s=resolve({timeline:motionStudy(id,settings)},settings)
    const clip=s.timeline
    const compact=scaleMotion(clip,1)
    const track=compact.tracks[0]
    assert.equal(track.points.at(-1).time,1)
    const moved=movePoint(compact,track,1,{time:-4})
    assert.ok(moved.points[1].time>0&&moved.points[1].time<track.points[2].time)
    assert.equal(chartFor(compact,moved).values.length,97)
    const state={weather:{},clock:0}
    const before=climate(s,state,4.5)
    const frozen=resolve(freezeMotion(s,before,4.5),s)
    assert.equal(frozen.timeline,null)
    const after=climate(frozen,{weather:{},clock:0},Infinity)
    for(const k of ['deep','shoal','sun','height','intensity','clouds','rain','haze','storm','ripples','foam','chop'])
      assert.equal(after[k],before[k],id+' '+k)
  }
  const next=clockPriority(settings,{weather:'clear'})
  assert.equal(next.timeline.tracks[0].muted,true)
  assert.equal(next.timeline.tracks[4].muted,false)
  assert.equal(settings.timeline.tracks[0].muted,false)
  assert.deepEqual(clockPriority(settings,{hour:12}),{hour:12})
})
