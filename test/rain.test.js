import test from 'node:test'
import assert from 'node:assert/strict'
import {rainSide,skyFill,stormPulse} from '../src/optics.js'
import {recipe,stylePatch,weatherPatch,waterTypes} from '../src/catalog.js'
import {blendWater} from '../src/blend.js'
import {impactSampler} from '../src/renderer.js'
import {climate,resolve,spectrum} from '../src/surface.js'

const settled=cfg=>climate(cfg,{clock:0,weather:{}},Infinity)

test('Lightning follows the storm state and replay clock on both rendering paths',()=>{
  for(const style of Object.keys(waterTypes)){
    const base=recipe('ocean',style,'day')
    const storm=settled({...base,weather:'storm'})
    const hit=stormPulse(storm,5.1,true)
    assert.ok(hit>0&&hit<1)
    assert.equal(stormPulse(storm,0,true),0)
    assert.equal(stormPulse(storm,5.1,true),hit)
    assert.equal(stormPulse({...storm,lightning:2},5.1,true),hit*2)
    assert.equal(stormPulse({...storm,lightning:0},5.1,true),0)
    assert.equal(stormPulse({...storm,flash:false},5.1,true),0)
    for(const weather of ['clear','rain','windy']){
      const start=climate({...base,weather},{weather:{clouds:1,rain:1,haze:.9,storm:1},clock:0},.01)
      assert.equal(stormPulse(start,5.1,true),0)
    }
  }
})

test('Sky fill respects host lighting and does not tint dry defaults',()=>{
  const cfg=recipe('cove','anime','day')
  const dry=settled(cfg),rain=settled({...cfg,weather:'rain'})
  assert.deepEqual(skyFill(dry,false),[1,1,1])
  const [r,g,b]=skyFill(rain,false)
  assert.ok(r<g&&g<b&&b<1)
  assert.ok(skyFill({...dry,skylight:.5},false)[0]<1)
  assert.deepEqual(skyFill({...rain,skylight:.5},true),[1,1,1])
  assert.equal(rainSide('balanced'),rainSide('auto'))
  assert.ok(rainSide('low')<rainSide('balanced'))
  assert.ok(rainSide('balanced')<rainSide('high'))
})

test('Precipitation and sky controls are independent of style, weather and saved settings',()=>{
  const edits={splashPigment:.29,rainSize:.75,rainStreaks:.67,rainImpact:1.4,lightning:0,skylight:1.11}
  const water=recipe('oasis','game','day',edits)
  const anime=resolve(stylePatch(water,'anime'),water)
  const rain=resolve(weatherPatch(anime,'day','rain').patch,anime)
  const saved=resolve(JSON.parse(JSON.stringify(rain)))
  for(const [key,v] of Object.entries(edits)){
    assert.equal(saved[key],v)
    assert.throws(()=>resolve({[key]:2.1},water),RangeError)
    assert.throws(()=>resolve({[key]:-.01},water),RangeError)
  }
})

test('Impact paint and drop size blend independently without changing motion',()=>{
  const from=recipe('ocean','game','day',{splashPigment:0,rainSize:.35})
  const to=recipe('cove','anime','storm',{splashPigment:1,rainSize:2})
  const paint=blendWater(from,to,.5,'finish')
  const weather=blendWater(from,to,.5,'lighting')
  assert.equal(paint.splashPigment,.5)
  assert.equal(weather.rainSize,1.175)
  assert.equal(paint.rainSize,undefined)
  assert.equal(weather.splashPigment,undefined)
  assert.throws(()=>resolve({rainSize:.34},from),RangeError)
  assert.throws(()=>resolve({splashPigment:1.01},from),RangeError)
  for(const version of [from,to]) {
    const settings=settled(version)
    assert.equal(settings.splashPigment,version.splashPigment)
    assert.equal(settings.rainSize,version.rainSize)
  }
})

test('Splash dye follows the active ramp, position and shifted event slot',()=>{
  const colorRamp={axis:'depth',mode:'linear',min:0,max:4,stops:[{at:0,color:'#ff0000'},{at:1,color:'#0000ff'}]}
  const cfg=recipe('ocean','game','day',{colorRamp,rampAmount:.5,depth:4})
  const waves=spectrum(cfg),hits=new Float32Array(32).fill(-1000)
  const read=impactSampler()
  const eye=[0,2,-3],grid={width:2,height:2,bounds:[0,0,2,2],data:[0,4,0,4]}
  hits.set([2,1,1,1],28)
  const a=read(cfg,waves,hits,1,eye,grid)
  assert.deepEqual([...a.impactDyes.slice(28)],[0,0,1,.5])
  const launch=a.impactLevels[15]
  hits.copyWithin(0,4)
  hits.set([0,1,1.25,1],28)
  const b=read(cfg,waves,hits,1.25,eye,grid)
  assert.equal(launch,b.impactLevels[13])
  assert.deepEqual([...b.impactDyes.slice(24)],[0,0,1,.5,1,0,0,.5])
  for(const axis of ['angle','height','slope']){
    const c=read(resolve({colorRamp:{...colorRamp,axis}},cfg),waves,hits,1.3,eye,grid)
    assert.ok(c.impactDyes.every(Number.isFinite))
    assert.equal(c.impactDyes[31],.5)
  }
  assert.ok(read({...cfg,rampAmount:0},waves,hits,1.4,eye,grid).impactDyes.every(x=>x===0))
  assert.ok(read(cfg,waves,hits,3,eye,grid).impactDyes.every(x=>x===0))
})
