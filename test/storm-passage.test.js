import test from 'node:test'
import assert from 'node:assert/strict'
import {blendWater,recipe,oceanLooks,ranges,timelineFrame,timelineKeys,waterPatch,waterTools,waterTypes} from '../src/index.js'
import {climate,resolve,sample,spectrum} from '../src/surface.js'
import {frontShape} from '../src/optics.js'

const defaults={stormLift:0,stormWindow:1,stormTint:0,mistHeight:1}
const edit={stormLift:-4,stormWindow:.5,stormTint:.6,mistHeight:.4}
const live=s=>climate(s,{clock:0,weather:{}},Infinity)
const controls=Object.keys(defaults)

test('Open Sea storm controls are available to all styles and neutral in existing projects',()=>{
  for(const style in waterTypes){
    const old={...recipe('ocean',style,'storm')}
    for(const key of controls)delete old[key]
    const cfg=resolve(old)
    for(const key of controls){
      assert.equal(cfg[key],defaults[key])
      assert.ok(waterTools[key][2]&&timelineKeys.includes(key))
      const [a,b,step]=ranges[key]
      for(const v of [a-step,b+step,Infinity,NaN])assert.throws(()=>resolve({[key]:v},cfg),RangeError)
    }
    const custom=resolve(edit,cfg)
    assert.deepEqual(frontShape(live(cfg),true),[.186,1,0,1])
    assert.deepEqual(frontShape(live(custom),false),[.186,1,0,1])
    const a=spectrum(live(custom)),b=spectrum(live(cfg))
    for(const t of [0,1.5,5.1])assert.deepEqual(sample(a,-3,6,t),sample(b,-3,6,t))
    for(const k of controls){
      assert.equal(blendWater(cfg,custom,1,'lighting')[k],edit[k])
      assert.equal(waterPatch(custom,'scene')[k],edit[k])
      assert.ok(!(k in waterPatch(custom)))
    }
  }
})

test('Bright opening tracks storm strength, and the mist layer is independent',()=>{
  const [slope,power,tint,falloff]=frontShape({...edit,storm:1},true)
  assert.ok(Math.abs(Math.atan(slope)-Math.atan(.186)+4*Math.PI/180)<1e-6)
  assert.equal(power,4)
  assert.equal(tint,.6)
  assert.equal(falloff,2.5)
  for(const storm of [0,.25,.5,.75,1]){
    const factors=frontShape({...edit,storm},true)
    assert.equal(factors[1],1/(1-storm/2)**2)
    assert.equal(factors[2],storm*.6)
    assert.equal(factors[3],2.5)
  }
  for(const i of [0,1]){
    const params=Object.fromEntries(controls.map(k=>[k,ranges[k][i]]))
    assert.ok(frontShape({...params,storm:1},true).every(Number.isFinite))
  }
})

test('Silver passage has no preview dependencies and supports keyframed lighting',()=>{
  const look=oceanLooks.passage
  assert.equal(look.style,'fantasy')
  for(const key of ['hour','weather','cloudType','mode','boat','land','shipSpeed','quality','area','waveModel'])
    assert.ok(!(key in look),key)
  const cfg=recipe('ocean','cinematic','storm',{...look,mode:'inherit',boat:false,land:false,hour:22})
  const tracks=controls.map(key=>({key,points:[{time:0,value:defaults[key]},{time:2,value:edit[key]}]}))
  const animated=resolve({timeline:{duration:2,mode:'once',tracks}},cfg)
  const mid=timelineFrame(animated.timeline,1)
  for(const key of controls)assert.ok(Math.abs(mid[key]-(defaults[key]+edit[key])*.5)<.001)
  const restored=waterPatch(JSON.stringify(animated),'scene')
  assert.deepEqual(restored,animated)
  assert.equal(restored.hour,22)
  assert.equal(restored.mode,'inherit')
  assert.equal(restored.boat,false)
})
