import test from 'node:test'
import assert from 'node:assert/strict'
import {blendWater,oceanLooks,ranges,recipe,stylePatch,timelineKeys,waterPatch,waterTools,waterTypes} from '../src/index.js'
import {climate,resolve,spectrum,waveChange} from '../src/surface.js'

const changes={distantWaves:.72,foamCarry:.87,hullInertia:1}
const ocean=(options={})=>climate(recipe('ocean','natural','day',{
  ...oceanLooks.offshore,waveModel:'fft',quality:'balanced',current:0,...options
}),{weather:{},clock:0},Infinity)

test('Offshore daylight is a portable set of edits on top of Real-world',()=>{
  const base=recipe('ocean','natural','day')
  const pacific=recipe('ocean','natural','day',oceanLooks.pacific)
  const offshore=recipe('ocean','natural','day',oceanLooks.offshore)
  const swap=(cfg,fromLook,look)=>resolve(stylePatch(cfg,'natural',{fromLook,look}),cfg)
  assert.deepEqual(swap(pacific,'pacific','offshore'),offshore)
  assert.deepEqual(swap(offshore,'offshore','pacific'),pacific)
  assert.deepEqual(resolve(stylePatch(base,'natural',{look:'offshore'}),base),offshore)
  const held=resolve(stylePatch(offshore,'anime',{fromLook:'offshore',keepMotion:true}),offshore)
  assert.equal(held.hullInertia,1)
  assert.equal(held.foamCarry,.87)
  assert.equal(held.distantWaves,0)
  assert.deepEqual(resolve(JSON.parse(JSON.stringify(offshore))),offshore)
  for(const key of ['hour','weather','quality','land','boat','heading','shipSpeed','scene','area','mode','waveModel'])
    assert.equal(Object.hasOwn(oceanLooks.offshore,key),false)
})

test('Offshore tools have neutral defaults, validate, blend and transfer without rebuilding waves',()=>{
  for(const style in waterTypes){
    const base=recipe('ocean',style,'day')
    const next=resolve(changes,base)
    assert.equal(waveChange(base,next),false)
    for(const [key,value] of Object.entries(changes)){
      assert.ok(waterTools[key]&&timelineKeys.includes(key))
      assert.deepEqual(ranges[key],[0,1,.01])
      assert.equal(base[key],0)
      const {[key]:removed,...legacy}=next
      assert.equal(resolve(legacy)[key],0)
      const scope=key==='distantWaves'?'finish':'motion'
      assert.equal(waterPatch(next,'water')[key],value)
      assert.equal(waterPatch(next,scope)[key],value)
      assert.equal(waterPatch(next,scope==='finish'?'motion':'finish')[key],undefined)
      assert.equal(blendWater(base,next,.5,scope)[key],value/2)
      for(const bad of [-.001,1.1,NaN,Infinity])assert.throws(()=>resolve({[key]:bad},next),RangeError)
    }
  }
})

test('The first foam sample estimates earlier FFT compression in the two wind bands',()=>{
  const cfg=ocean(),field=spectrum(cfg),{fft,foamPhase}=field
  const now=fft.update(4).slice(),then=fft.update(4-cfg.foamLife/3)
  for(const band of [0,1]){
    const [c,s,x,z]=foamPhase.subarray(band*4)
    let predicted=0,unchanged=0
    for(let i=band*now.length/2;i<(band+1)*now.length/2;i+=4){
      const past=c*now[i+3]+s*(x*now[i+1]+z*now[i+2])
      predicted+=(past-then[i+3])**2
      unchanged+=(now[i+3]-then[i+3])**2
    }
    assert.ok(predicted<.4*unchanged)
  }
  const longer=spectrum({...cfg,foamLife:2},field)
  assert.equal(longer.fft,fft)
  assert.notDeepEqual(longer.foamPhase,foamPhase)
  assert.deepEqual(longer.waves,field.waves)
  assert.deepEqual(longer.phase,field.phase)
  for(const patch of [{foamLife:0},{waveModel:'standard'},{height:0}]){
    assert.ok(spectrum({...cfg,...patch}).foamPhase.every(v=>v===0))
  }
})
