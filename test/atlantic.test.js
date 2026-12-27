import test from 'node:test'
import assert from 'node:assert/strict'
import {blendWater,oceanLooks,ranges,recipe,timelineKeys,waterPatch,waterTools,waterTypes} from '../src/index.js'
import {surfaceFeatures,surfaceVertex,waterShader} from '../src/optics.js'
import {climate,resolve,sample,spectrum} from '../src/surface.js'

const defaults={gustScale:1,crossRipples:0,cloudHeight:0}
const {atlantic}=oceanLooks

test('Atlantic daylight is a portable finish and wave recipe without scene dependencies',()=>{
  assert.equal(atlantic.style,'natural')
  for(const key of ['scene','boat','land','hour','weather','quality','area','mode','waveModel','followBoat'])
    assert.ok(!(key in atlantic),key)
  const cfg=recipe('ocean','natural','day',{...atlantic,hour:14.5,weather:'breeze'})
  const json=JSON.stringify(cfg)
  const finish=waterPatch(json,'finish')
  assert.equal(finish.crossRipples,cfg.crossRipples)
  assert.equal(finish.gustScale,cfg.gustScale)
  assert.equal(waterPatch(json).waveSeed,cfg.waveSeed)
  assert.ok(!('cloudHeight' in waterPatch(json)))
  assert.equal(waterPatch(json,'scene').cloudHeight,cfg.cloudHeight)
  const basic=resolve(defaults,cfg)
  assert.equal(blendWater(basic,cfg,.5,'lighting').cloudHeight,atlantic.cloudHeight/2)
  assert.equal(blendWater(basic,cfg,.5,'finish').crossRipples,atlantic.crossRipples/2)
  assert.ok(timelineKeys.includes('crossRipples'))
  for(const k of ['cloudHeight','gustScale'])assert.ok(!timelineKeys.includes(k))
})

test('Older settings keep independent shading and original wind detail in all four styles',()=>{
  for(const style of Object.keys(waterTypes)){
    const old={...recipe('ocean',style,'day')}
    for(const key in defaults)delete old[key]
    const s=resolve(old)
    for(const [key,neutral] of Object.entries(defaults)){
      assert.equal(s[key],neutral)
      assert.ok(waterTools[key][0])
      const [min,max,step]=ranges[key]
      for(const value of [min-step,max+step,NaN,Infinity])assert.throws(()=>resolve({[key]:value},s),RangeError)
    }
  }
})

test('Optical wind and lighting controls leave buoyancy and wave timing unchanged',()=>{
  const field=s=>spectrum(climate(s,{clock:0,weather:{}},Infinity))
  for(const waveModel of ['standard','fft']){
    const cfg=recipe('ocean','natural','day',{...atlantic,waveModel})
    const detailed=field(cfg),plain=field(resolve(defaults,cfg))
    for(const time of [0,2.7,19.3])assert.deepEqual(sample(detailed,4,17,time),sample(plain,4,17,time))
  }
})

test('Only compile the optical effects needed by this surface and its animation',()=>{
  const original=recipe('ocean','natural','day')
  const extra=resolve(atlantic,original)
  assert.equal(surfaceFeatures(original),0)
  assert.equal(surfaceFeatures(extra),3)
  assert.equal(surfaceFeatures(resolve({mode:'inherit'},extra)),1)
  assert.equal(surfaceFeatures(resolve({area:'tank'},extra)),0)
  assert.equal(surfaceFeatures(resolve({crossRipples:0},extra)),2)
  assert.equal(surfaceFeatures(resolve({timeline:{duration:2,tracks:[
    {key:'crossRipples',points:[{time:0,value:0},{time:2,value:1}]}
  ]}},original)),1)
  for(let i=0;i<4;i++){
    const surface=waterShader(true,false,false,true,false,i)
    assert.equal(surface.includes('#define UNDAVELL_DECK'),Boolean(i&2))
    assert.equal(surfaceVertex(i).includes('float shadeWater('),Boolean(i&2))
    assert.equal(surface.includes('#define UNDAVELL_CROSS_RIPPLES'),Boolean(i&1))
  }
})
