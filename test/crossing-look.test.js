import test from 'node:test'
import assert from 'node:assert/strict'
import {oceanLooks,recipe,stylePatch,timelineKeys,waterPatch,waterTools} from '../src/index.js'
import {climate,resolve,spectrum,waveChange} from '../src/surface.js'
import {surfaceFeatures,waterShader} from '../src/optics.js'

test('Dispersive Open Sea removes paint work only while the finish is unpainted',()=>{
  const sea=recipe('ocean','natural','day',oceanLooks.crossing)
  const optimized=cfg=>waterShader(false,true,false,true,false,surfaceFeatures(cfg))
    .includes('#define UNDAVELL_UNPAINTED')
  assert.ok(optimized(sea))
  for(const key of ['ink','gameFinish','gameStyle']){
    assert.ok(!optimized({...sea,[key]:.1}))
    const track={key,points:[{time:0,value:0},{time:2,value:1}]}
    assert.ok(!optimized({...sea,timeline:{duration:2,tracks:[track]}}))
  }
  assert.ok(!optimized({...sea,scene:'cove'}))
  assert.ok(!optimized({...sea,rippleDispersion:0}))
})

test('Crossing swells round-trips through the Studio and scoped edits',()=>{
  const base=recipe('ocean','natural','day',oceanLooks.offshore)
  const look=recipe('ocean','natural','day',oceanLooks.crossing)
  const change=(cfg,fromLook,look)=>resolve(stylePatch(cfg,'natural',{fromLook,look}),cfg)
  assert.deepEqual(change(base,'offshore','crossing'),look)
  assert.deepEqual(change(look,'crossing','offshore'),base)
  assert.deepEqual(resolve(JSON.parse(JSON.stringify(look))),look)
  for(const [key,value] of Object.entries({waveGroups:.84,slopeMask:.74,foamTransport:1,hullContact:1})){
    assert.ok(waterTools[key])
    assert.equal(timelineKeys.includes(key),key!=='waveGroups')
    const {[key]:removed,...legacy}=look
    assert.equal(resolve(legacy)[key],0)
    assert.equal(base[key],0)
    assert.equal(waterPatch(look,'water')[key],value)
    assert.equal(waterPatch(look,key==='slopeMask'?'finish':'motion')[key],value)
    assert.equal(waveChange(base,{...base,[key]:value}),['waveGroups','foamTransport'].includes(key))
    assert.equal(waveChange(look,{...look,[key]:.33}),key==='waveGroups')
  }
})

test('Foam drift only projects active FFT seas with a positive lifespan',()=>{
  const cfg=climate(recipe('ocean','natural','day',{...oceanLooks.crossing,quality:'balanced',waveModel:'fft'}),
    {weather:{},clock:0},Infinity)
  const field=spectrum(cfg)
  assert.ok(field.foamHistory.some(v=>v!==0))
  assert.ok(field.foamHistory.every(Number.isFinite))
  for(const patch of [{foamTransport:0},{foamLife:0},{waveModel:'standard'}])
    assert.ok(spectrum({...cfg,...patch},field).foamHistory.every(v=>v===0))
})
