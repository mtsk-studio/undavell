import test from 'node:test'
import assert from 'node:assert/strict'
import {blendWater,ranges,recipe,stylePatch,timelineKeys,waterPatch,waterTools,waterTypes} from '../src/index.js'
import {climate,resolve,sample,spectrum,waveChange} from '../src/surface.js'

const sea=(settings={},scene='ocean')=>climate(recipe(scene,'natural','day',{
  waveModel:'standard',physics:'physical',quality:'low',...settings
}),{clock:0,weather:{}},Infinity)

test('Wave groups transfer as motion and older saves keep their original surface',()=>{
  assert.deepEqual(ranges.waveGroups,[0,1,.01])
  assert.ok(waterTools.waveGroups)
  assert.ok(!timelineKeys.includes('waveGroups'))
  for(const style in waterTypes){
    const base=recipe('ocean',style,'day',{waveGroups:0})
    const {waveGroups,...old}=base
    assert.equal(resolve(old).waveGroups,0)
    assert.deepEqual(spectrum(base).waves,spectrum(old).waves)
    const grouped=resolve({waveGroups:.82},base)
    const json=JSON.stringify(grouped)
    assert.deepEqual(resolve(JSON.parse(json)),grouped)
    for(const scope of ['motion','water','scene'])assert.equal(waterPatch(json,scope).waveGroups,.82)
    assert.ok(!('waveGroups' in waterPatch(json,'finish')))
    assert.equal(blendWater(base,grouped,.5,'motion').waveGroups,.41)
    const patch=stylePatch(grouped,style==='natural'?'anime':'natural',{keepMotion:true})
    assert.equal(resolve(patch,grouped).waveGroups,.82)
    for(const bad of [-.01,1.01,Infinity,NaN,'0.8'])assert.throws(()=>resolve({waveGroups:bad},base),RangeError)
  }
})

test('Grouped swells stay ordered and obey dispersion in oblique currents at any depth',()=>{
  for(const waveGroups of [.01,.53,1])for(const swellMix of [0,.5,1]){
    for(const [waveSeed,scale,swellTurn,current,bedDepth] of [[0,.4,180,1.7,1],[999,3,-180,-1.6,60]]){
      const cfg=sea({waveGroups,swellMix,waveSeed,scale,swellTurn,current,bedDepth,
        crossSwell:1.65,swellPeriod:17.4,wind:-56,currentTurn:72})
      const {waves,phase}=spectrum(cfg)
      const a=(cfg.wind+cfg.currentTurn)*Math.PI/180
      for(let i=0;i<waves.length;i+=4){
        const x=waves[i],z=waves[i+1],k=waves[i+2]
        assert.ok(Math.abs(Math.hypot(x,z)-1)<1e-6)
        if(i)assert.ok(k>waves[i-2],'mesh frequency cutoff needs ordered wavelengths')
        const rest=Math.sqrt(cfg.gravity*k*Math.tanh(k*cfg.bedDepth))
        const shift=k*cfg.current*(x*Math.sin(a)+z*Math.cos(a))
        assert.ok(Math.abs(phase[i/2]-rest-shift)<1e-5)
      }
    }
  }
})

test('The wave seed varies spacing and crossing angle while preserving the leading swell',()=>{
  const cfg=sea({waveGroups:1,swellPeriod:10.8,waveSeed:0})
  const base=spectrum({...cfg,waveGroups:0}),group=spectrum(cfg)
  const other=spectrum({...cfg,waveSeed:37})
  assert.deepEqual(group.waves,spectrum(cfg).waves)
  assert.deepEqual(group.waves.slice(0,4),base.waves.slice(0,4))
  assert.equal(group.phase[0],base.phase[0])
  // The second mode approaches the lead wavelength without merging into it.
  assert.ok(group.waves[2]<group.waves[6]&&group.waves[6]<base.waves[6])
  assert.notEqual(group.waves[6],other.waves[6])
  assert.notDeepEqual(group.waves.slice(4,6),other.waves.slice(4,6))
  for(let i=1;i<group.phase.length;i+=2)assert.equal(group.phase[i],base.phase[i])
})

test('A grouping edit keeps FFT buffers and gives identical physical samples on replay and reset',()=>{
  const cfg=sea({waveModel:'fft',waveSeed:87,waveGroups:0})
  const next={...cfg,waveGroups:.74}
  const initial=spectrum(cfg)
  const reference=sample(initial,6,13,3)
  const version=initial.fft.version
  assert.ok(waveChange(cfg,next))
  const changed=spectrum(next,initial)
  assert.equal(changed.fft,initial.fft)
  assert.notEqual(sample(changed,6,13,3).height,reference.height)
  assert.equal(changed.fft.version,version)
  const fresh=spectrum(next)
  for(const t of [3,30,.1,3]){
    const point=sample(changed,6,13,t)
    assert.ok(point.converged&&Number.isFinite(point.height)&&point.normal.every(Number.isFinite))
    assert.deepEqual(point,sample(fresh,6,13,t))
  }
  assert.deepEqual(sample(spectrum(cfg,changed),6,13,3),reference)
})

test('Transferring wave groups leaves inland and tank surfaces unchanged',()=>{
  for(const cfg of [sea({area:'tank'}),...['tank','cove','swamp','oasis','falls'].map(id=>sea({},id))]){
    const base=spectrum({...cfg,waveGroups:0}),group=spectrum({...cfg,waveGroups:1})
    assert.deepEqual(group.waves,base.waves)
    assert.deepEqual(group.phase,base.phase)
    assert.deepEqual(group.lag,base.lag)
    assert.equal(group.drift,base.drift)
  }
})
