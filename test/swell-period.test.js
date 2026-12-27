import test from 'node:test'
import assert from 'node:assert/strict'
import {blendWater,oceanLooks,ranges,recipe,stylePatch,timelineKeys,waterPatch,waterTypes} from '../src/index.js'
import {climate,resolve,sample,spectrum,waveChange} from '../src/surface.js'

const sea=(options={},scene='ocean',style='natural')=>
  climate(recipe(scene,style,'day',{quality:'low',waveModel:'standard',current:0,...options}),
    {clock:0,weather:{}},Infinity)
const period=field=>2*Math.PI/field.phase[0]

test('Pacific daylight transfers the wave timing and optical filter separately',()=>{
  const base=recipe('ocean','natural','day')
  const pacific=recipe('ocean','natural','day',oceanLooks.pacific)
  assert.deepEqual(resolve(stylePatch(base,'natural',{look:'pacific'}),base),pacific)
  const {rippleFilter,...old}=base
  assert.equal(resolve(old).rippleFilter,0)
  assert.equal(rippleFilter,0)
  for(const n of [-.01,1.01,NaN])assert.throws(()=>resolve({rippleFilter:n},base),RangeError)
  assert.ok(timelineKeys.includes('rippleFilter'))
  assert.equal(waterPatch(pacific,'finish').rippleFilter,.35)
  assert.ok(!('rippleFilter' in waterPatch(pacific,'motion')))
  assert.equal(blendWater(base,pacific,.5,'finish').rippleFilter,.175)
  assert.equal(waterPatch(pacific,'motion').swellPeriod,10.8)
  assert.equal(waveChange(pacific,resolve({rippleFilter:1},pacific)),false)
  const held=stylePatch(pacific,'anime',{fromLook:'pacific',keepMotion:true})
  assert.equal(resolve(held,pacific).swellPeriod,10.8)
  for(const key of ['scene','boat','weather','waveModel','area','mode','quality','hour','land','followBoat'])
    assert.ok(!Object.hasOwn(oceanLooks.pacific,key))
})

test('Swell period is an optional motion control in old and new water projects',()=>{
  const cfg=recipe('ocean','natural','day',{swellPeriod:10.8})
  const {swellPeriod,...legacy}=cfg
  assert.equal(resolve(legacy).swellPeriod,0)
  assert.deepEqual(ranges.swellPeriod,[0,24,.1])
  for(const value of [-.1,24.1,NaN,Infinity,'10.8'])assert.throws(()=>resolve({swellPeriod:value},cfg),RangeError)
  const json=JSON.stringify(cfg)
  assert.deepEqual(resolve(JSON.parse(json)),cfg)
  for(const scope of ['motion','water','scene'])assert.equal(waterPatch(json,scope).swellPeriod,swellPeriod)
  assert.ok(!('swellPeriod' in waterPatch(json,'finish')))
  assert.ok(!timelineKeys.includes('swellPeriod'))
})

test('The longest carrier follows its still-water period and finite-depth dispersion',()=>{
  for(const style in waterTypes)for(const [gravity,bedDepth,scale] of [[9.81,42,1],[9.81,1,.4],[3.71,15,1],[24,60,2]]){
    const cfg=sea({gravity,bedDepth,scale,wind:0,swellPeriod:10.8,swellMix:.63},'ocean',style)
    const field=spectrum(cfg),k=field.waves[2]
    assert.ok(Math.abs(period(field)-10.8)<1e-5)
    assert.ok(Math.abs(gravity*k*Math.tanh(k*bedDepth)-(2*Math.PI/10.8)**2)<1e-6)
    // A following current changes the encounter frequency only.
    const flow=spectrum({...cfg,current:1,currentTurn:0})
    assert.deepEqual(flow.waves,field.waves)
    assert.ok(Math.abs(flow.phase[0]-field.phase[0]-k*field.waves[1])<1e-6)
  }
})

test('The period floor never shortens a natural swell or changes inland waves',()=>{
  for(const cfg of [sea(),sea({scale:3,gravity:.1,bedDepth:1}),sea({area:'tank'}),
    ...['cove','falls','oasis','swamp','tank'].map(scene=>sea({},scene))]){
    const original=spectrum({...cfg,swellPeriod:0})
    const floor=cfg.scene==='ocean'&&cfg.area!=='tank'?Math.min(24,period(original)*.99):24
    const changed=spectrum({...cfg,swellPeriod:floor})
    assert.deepEqual(changed.waves,original.waves)
    assert.deepEqual(changed.phase,original.phase)
    assert.deepEqual(changed.lag,original.lag)
  }
})

test('Extending the swell preserves ordered wave numbers, headings, phase seeds and short modes',()=>{
  for(const scale of [.4,3])for(const swellMix of [0,.5,1])for(const swellPeriod of [.1,10.8,24]){
    const cfg=sea({scale,swellMix,swellTurn:107,waveSeed:42,gravity:24,bedDepth:60,
      oceanBand:1,rollerBand:1,windBandGain:1,chopBand:1,rippleBand:1})
    const base=spectrum({...cfg,swellPeriod:0})
    const field=spectrum({...cfg,swellPeriod})
    assert.ok(Math.abs(period(field)-Math.max(period(base),swellPeriod))<1e-5)
    for(let i=0;i<field.waves.length;i+=4){
      if(i)assert.ok(field.waves[i+2]>field.waves[i-2],'distance cutoff requires ordered modes')
      assert.deepEqual(field.waves.subarray(i,i+2),base.waves.subarray(i,i+2))
      assert.equal(field.phase[i/2+1],base.phase[i/2+1])
      assert.equal(field.waves[i+3],base.waves[i+3])
    }
    assert.deepEqual(field.waves.subarray(8*4),base.waves.subarray(8*4))
    assert.deepEqual(field.phase.subarray(8*2),base.phase.subarray(8*2))
    assert.deepEqual(field.lag.subarray(8*2),base.lag.subarray(8*2))
  }
})

test('A live period edit updates buoyancy without rebuilding or retiming the wind tiles',()=>{
  const cfg=sea({waveModel:'fft',waveSeed:73,swellPeriod:0})
  const next={...cfg,swellPeriod:10.8}
  assert.ok(waveChange(cfg,next))
  const original=spectrum(cfg)
  const before=sample(original,7,-13,2)
  const version=original.fft.version
  const changed=spectrum(next,original),fresh=spectrum(next)
  assert.equal(changed.fft,original.fft)
  assert.notEqual(sample(changed,7,-13,2).height,before.height)
  assert.equal(changed.fft.version,version)
  for(const time of [0,2,10.8,75.3]){
    const point=sample(changed,7,-13,time)
    assert.deepEqual(point,sample(fresh,7,-13,time))
    assert.ok(point.converged&&Number.isFinite(point.height)&&point.normal.every(Number.isFinite))
    assert.ok(Math.abs(Math.hypot(...point.normal)-1)<1e-6)
  }
})
