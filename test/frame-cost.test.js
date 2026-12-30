import test from 'node:test'
import assert from 'node:assert/strict'
import {frameCost,rgbaBytes,playbackMeter} from '../src/frame-cost.js'
import {oceanMesh,renderProfile,oceanResolve} from '../src/renderer.js'
import {fullFront,skyFragment,stormSkyFragment,surfaceVertex,waterShader} from '../src/optics.js'

test('Only a fully covered photographic sky takes the shorter storm program',()=>{
  const front={filmGrade:1,storm:1,clouds:.99,cloudDepth:1.34,cloudTower:1.56,
    gameFinish:0,ink:0,gameStyle:0}
  assert.equal(fullFront(front),true)
  assert.equal(fullFront({...front,night:1,bolt:.72,cloudDepth:.61,cloudTower:.48}),true)
  assert.ok(stormSkyFragment.includes('#define UNDAVELL_FULL_FRONT'))
  assert.ok(!skyFragment.includes('#define UNDAVELL_FULL_FRONT'))
  for(const patch of [{filmGrade:.9},{storm:.97},{clouds:.98},{cloudDepth:.6},{cloudTower:.47},
    {gameFinish:.03},{ink:.1},{gameStyle:.01},{weather:'clear'},{weatherCycle:true},{timeline:{enabled:true}}])
    assert.equal(fullFront({...front,...patch}),false)
})

test('Only the open ocean resolve specializes out shore displacement',()=>{
  for(const flags of [0,2,2048,2050]){
    const general=surfaceVertex(flags),open=surfaceVertex(flags,true)
    assert.ok(general.includes('uniform bool hasDepthMap,shelf,sceneBanks;'))
    assert.ok(open.includes('const bool hasDepthMap=false,shelf=false,sceneBanks=false;'))
    assert.ok(open.includes('const bool offshore=true;'))
    assert.ok(open.includes('const float areaId=0.,habitat=0.;'))
    assert.equal(open.includes('#define UNDAVELL_LAYERS'),!!(flags&2048))
  }
})

test('Unpainted ocean lighting keeps contact and crest light without the paint graph',()=>{
  for(const aerial of [true,false]){
    const text=waterShader(false,true,false,true,false,8192|64|32|2,aerial)
    assert.ok(text.includes('float tapOnly=rings;'))
    assert.ok(text.includes('vec3 emit=seaLight('))
    assert.ok(!text.includes('vec3 composeFinish('))
    assert.ok(text.includes('if(bioPower.x>0.&&distanceToEye<720.)'))
  }
})

test('Horizon resolve preserves small previews, split lenses, single sample and non-Balanced tiers',()=>{
  for(const quality of ['low','balanced','high','ultra']){
    assert.equal(oceanResolve(quality,true,1158,901,5.7),quality==='balanced')
    assert.equal(oceanResolve(quality,true,901,1158,1.8),quality==='balanced')
    assert.equal(oceanResolve(quality,true,1158,901,.519),false)
    assert.equal(oceanResolve(quality,false,1158,901,5.7),false)
    assert.equal(oceanResolve(quality,true,320,180,5.7),false)
  }
})

test('The driver receives only the selected water finish, including in edited and aerial passes',()=>{
  for(const offshore of [true,false])for(const aerial of [true,false])for(const features of [0,64,512,512|1024|4096]){
    const source=waterShader(false,true,false,offshore,false,features,aerial)
    assert.equal(source.includes('vec4 openSea('),offshore)
    assert.equal(source.includes('color=openSea('),offshore)
    assert.equal(source.includes('uniform float bedKind,bedGrain;'),!offshore)
    assert.equal(source.includes('color=vec4(result,alpha);'),!offshore)
    assert.equal(source.includes('color.rgb=composeFinish('),!!(features&512))
    assert.equal(source.includes('vec4 hydraulicState=bedLayer(p)'),!!(features&1024))
    assert.equal(source.includes('#define UNDAVELL_AERIAL'),aerial)
    assert.ok(source.includes('if(wetFeather>0.)color.a*='))
  }
})
test('Only the opaque offshore resolve can elide chart and environment branches',()=>{
  for(const offshore of [true,false])for(const aerial of [true,false]){
    const body=waterShader(false,true,false,offshore,false,64,aerial)
    const specialized=aerial&&offshore
    assert.equal(body.includes('const bool hasDepthMap=false,shelf=false,sceneBanks=false;'),specialized)
    assert.equal(body.includes('const bool inheritSky=false,plain=false,externalLight=false;'),specialized)
    assert.equal(body.includes('uniform bool hasDepthMap,shelf,sceneBanks;'),!specialized)
  }
})

function simulation(supported=true){
  const live=new Set()
  let t=0
  const gl={
    getExtension(){return supported?{}:null},getParameter(){return this.disjoint},
    getQuery(){return this.running},QUERY_RESULT_AVAILABLE:1,QUERY_RESULT:2,
    createQuery(){const q={};live.add(q);return q},
    beginQuery(k,q){assert.ok(!this.running);this.running=q},
    endQuery(){assert.ok(this.running);this.running=null},
    deleteQuery(q){assert.ok(live.delete(q))},
    getQueryParameter(q,k){
      if(k===1)return !!q.ready
      assert.ok(q.ready)
      return 1500000
    }
  }
  return {gl,live,...frameCost(gl,()=>++t)}
}
test('Playback samples count completed draws and preserve stalls',async()=>{
  const meter=playbackMeter(),stats={width:640,height:360,quality:'balanced'}
  const sample=meter.measure(1)
  for(let i=0;i<=18;i++)meter.frame(i*40,stats)
  meter.frame(720,stats)
  meter.frame(830,stats)
  meter.frame(1000,stats)
  assert.deepEqual(await sample,{...stats,durationMs:1000,frames:20,fps:20,medianMs:40,p95Ms:110,worstMs:170})
})
test('Measurements cancel on size changes, interruption and shutdown',async()=>{
  const meter=playbackMeter()
  await assert.rejects(meter.measure(0),RangeError)
  const abort=new AbortController(),first=meter.measure(1,abort.signal)
  await assert.rejects(meter.measure(),/already/)
  abort.abort()
  await assert.rejects(first,/cancelled/)
  for(const key of ['quality','width','height']){
    const stats={quality:'low',width:800,height:500}
    const pending=meter.measure()
    meter.frame(0,stats)
    meter.frame(10,{...stats,[key]:1})
    await assert.rejects(pending,/Resolution/)
  }
  const final=meter.measure()
  meter.cancel('Surface disposed')
  await assert.rejects(final,/disposed/)
})

test('Pass measurements are opt-in. Aggregate only complete frames and repeated views.',()=>{
  const m=simulation()
  const draw=()=>{m.stage('surface');m.stage('sky');m.stage('surface');return 8}
  assert.equal(m.measure(draw),8)
  assert.deepEqual(m.report(),{gpuMs:null,gpuPassMs:null,submissionMs:{},geometry:null})
  assert.ok(m.profile(true))
  m.measure(draw)
  assert.equal(m.live.size,4)
  const first=[...m.live]
  first[0].ready=true
  m.measure(draw)
  assert.equal(m.report().gpuMs,null)
  first.forEach(q=>q.ready=true)
  m.measure(draw)
  assert.deepEqual(m.report().gpuPassMs,{setup:1.5,surface:3,sky:1.5})
  assert.equal(m.report().gpuMs,6)
  m.gl.disjoint=true
  m.measure(draw)
  assert.equal(m.report().gpuMs,null)
  m.profile(false)
  assert.equal(m.live.size,0)
})
test('Timer queue stays bounded, respects the host and closes on shader errors',()=>{
  const m=simulation()
  m.profile(true)
  m.gl.running='application'
  m.measure(()=>m.stage('glass'))
  assert.equal(m.live.size,0)
  assert.equal(m.gl.running,'application')
  m.gl.running=null
  assert.throws(()=>m.measure(()=>{m.stage('water');throw Error('link')}),/link/)
  assert.equal(m.live.size,0)
  assert.equal(m.gl.running,null)
  for(let i=0;i<24;i++)m.measure(()=>m.stage('sky'))
  assert.equal(m.live.size,8)
  m.reset()
  assert.equal(m.live.size,0)
})
test('A missing timer reports CPU submission separately, never a simulated GPU duration',()=>{
  const m=simulation(false)
  assert.equal(m.profile(true),false)
  m.measure(()=>{m.count(2);m.stage('reflection');m.count(130,12)})
  assert.deepEqual(m.report(),{gpuMs:null,gpuPassMs:null,submissionMs:{setup:1,reflection:1},geometry:{calls:2,triangles:132,points:12}})
})
test('Texture levels include the single-pixel tail. Grid indices avoid primitive restart at every tier.',()=>{
  assert.equal(rgbaBytes(13,3,8),4*(39+6+3+1))
  assert.equal(rgbaBytes(13,3,2),4*45)
  for(const tier of ['low','balanced','high','ultra']){
    const [w,h]=renderProfile(tier).grid
    const {indices,vertices}=oceanMesh(w,h)
    assert.equal(indices.BYTES_PER_ELEMENT,tier==='low'||tier==='balanced'?2:4)
    assert.equal(indices.at(-4),vertices.length/2-1)
    assert.ok(indices.every(i=>i<vertices.length/2&&i!==(indices.BYTES_PER_ELEMENT===2?65535:4294967295)))
  }
})

test('Auto can reuse its offshore resolve at each adaptive budget',()=>{
  for(const pixels of [650000,420000,280000]){
    const w=Math.floor(Math.sqrt(pixels*2)),h=Math.floor(w/2)
    assert.ok(oceanResolve('low',true,w,h,4,true))
    assert.ok(!oceanResolve('low',false,w,h,4,true))
    assert.ok(!oceanResolve('low',true,w,h,.2,true))
    assert.ok(!oceanResolve('low',true,w,h,4,false))
  }
})
