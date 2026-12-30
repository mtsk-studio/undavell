import test from 'node:test'
import assert from 'node:assert/strict'
import {oceanLooks,recipe,stylePatch,timelineKeys,waterPatch,waterTools} from '../src/index.js'
import {resolve,climate,spectrum,sample,waveChange} from '../src/surface.js'
import {waterShader,surfaceFeatures} from '../src/optics.js'
import {waveReport} from '../src/layers.js'

test('North Sea keeps studio and host edits independent of its five wave bands',()=>{
  const ocean=recipe('ocean','natural','day',oceanLooks.windsea)
  const north=recipe('ocean','natural','day',oceanLooks.northSea)
  const opts={fromLook:'windsea',look:'northSea'}
  const back={fromLook:'northSea',look:'windsea'}
  const move=(current,o)=>resolve(stylePatch(current,'natural',o),current)
  assert.deepEqual(move(ocean,opts),north)
  assert.deepEqual(move(resolve(JSON.parse(JSON.stringify(north))),back),ocean)
  assert.equal(move(ocean,{...opts,keepMotion:true}).waveLayers,null)
  assert.equal(move(north,{...back,keepMotion:true}).waveLayers,north.waveLayers)
  const custom=move(resolve({mode:'inherit',boat:false,land:false,reflection:.74,bandGain:1.45},ocean),opts)
  for(const key of ['mode','boat','land','reflection','bandGain'])assert.equal(custom[key],({mode:'inherit',boat:false,land:false,reflection:.74,bandGain:1.45})[key])
  assert.deepEqual(waterPatch(north,'motion').waveLayers,north.waveLayers)
  assert.equal(waterPatch(north,'finish').skySoftness,.78)
  assert.ok(!('skySoftness' in waterPatch(north,'motion')))
  assert.ok(waterTools.skySoftness&&timelineKeys.includes('skySoftness'))
  assert.equal(waveChange(north,resolve({skySoftness:0},north)),false)
  for(const bad of [-.1,1.01,Infinity,NaN])assert.throws(()=>resolve({skySoftness:bad}),RangeError)
})

test('North Sea carriers cross the wind and preserve timing as FFT energy builds',()=>{
  const {waveLayers:layers}=oceanLooks.northSea
  assert.equal(layers.length,5)
  assert.ok(layers.every((l,i)=>!i||layers[i-1].wavelength>l.wavelength))
  assert.ok(Math.abs(layers[1].wavelength-42.1)<.25)
  assert.ok(layers.every(l=>l.direction!==31&&l.spread>0))
  for(const quality of ['low','balanced','high','ultra']){
    const field=weather=>spectrum(climate(recipe('ocean','natural','day',{...oceanLooks.northSea,quality,weather}),{clock:0,weather:{}},Infinity))
    const a=field('clear'),b=field('storm')
    assert.equal(a.fft.lengths.length,2)
    assert.ok(b.rmsSlope>a.rmsSlope)
    for(const f of [a,b]){
      assert.ok(waveReport(f).foldMargin>=0)
      for(const t of [0,.5,5.2,27])assert.ok(sample(f,10,-19,t).normal.every(Number.isFinite))
    }
    assert.deepEqual(a.phase.slice(0,30),b.phase.slice(0,30))
  }
})

test('The moving sky filter only adds shader work when used or animated',()=>{
  const sea=recipe('ocean','fantasy','storm',oceanLooks.stormlight)
  const key=s=>surfaceFeatures(s)
  const track={key:'skySoftness',muted:false}
  const queued={...sea,timeline:{tracks:[track]}}
  const enabled={...sea,skySoftness:.7}
  assert.equal(key(queued),key(enabled))
  track.muted=true
  assert.equal(key(queued),key(sea))
  for(const aerial of [false,true]){
    const source=s=>waterShader(false,true,false,true,false,key(s),aerial)
    assert.doesNotMatch(source(sea),/skySoftness|visibleSky=smoothstep|skyFootprint/)
    assert.match(source(enabled),/float vault=skySoftness/)
    assert.match(source(enabled),/float visibleSky=smoothstep/)
  }
})

test('Fixed ocean grades specialize without freezing animated or mixed finishes',()=>{
  const base=recipe('ocean','fantasy','storm',oceanLooks.stormlight)
  const code=patch=>waterShader(false,true,false,true,false,surfaceFeatures({...base,...patch}))
  assert.ok(code({filmGrade:1}).includes('const float filmGrade=1.;'))
  assert.ok(code({filmGrade:0}).includes('const float filmGrade=0.;'))
  assert.ok(code({filmGrade:.6}).includes('cloudInk,filmGrade,nightLift'))
  assert.ok(code({filmGrade:1,timeline:{tracks:[{key:'filmGrade'}]}}).includes('cloudInk,filmGrade,nightLift'))
})
