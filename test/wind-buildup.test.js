import test from 'node:test'
import assert from 'node:assert/strict'
import {climate,jonswapBand,spectrum,sample} from '../src/surface.js'
import {oceanLooks,recipe} from '../src/catalog.js'
import {waterMaps} from '../src/bake.js'
import {pose,voyage} from '../src/maritime.js'

const settled=(look,weather)=>climate(
  recipe('ocean',look.style,'day',{...look,quality:'balanced',weather,hour:13}),
  {clock:0,weather:{}},Infinity)

test('The JONSWAP peak concentrates the long train without retiming the chop',()=>{
  assert.ok(Math.abs(jonswapBand(1,3.3)**2-3.3)<1e-10)
  assert.ok(jonswapBand(.7,3.3)<jonswapBand(1,3.3))
  assert.ok(jonswapBand(1.4,3.3)<jonswapBand(1,3.3))
  for(const look of [oceanLooks.windsea,oceanLooks.stormlight]){
    const cfg=settled(look,'windy')
    const a=spectrum({...cfg,windBuild:0}),b=spectrum(cfg)
    assert.deepEqual(a.phase,b.phase)
    assert.ok(b.packetRms>a.packetRms*1.15)
    assert.deepEqual(a.waves.slice(40),b.waves.slice(40))
    assert.ok(b.packetRms<spectrum(settled(look,'storm')).packetRms)
    const calm=settled(look,'clear')
    assert.deepEqual(spectrum(calm).waves,spectrum({...calm,windBuild:0}).waves)
  }
})

test('The longest Gerstner mode has a narrower crest than its trough',()=>{
  for(const look of [oceanLooks.windsea,oceanLooks.stormlight]){
    const f=spectrum(settled(look,'windy'))
    f.fft=null
    f.waves.fill(0,4)
    f.phase[1]=0
    const [dx,dz,k,h]=f.waves
    f.packetRms=h/Math.SQRT2
    const height=r=>sample(f,dx*r/k,dz*r/k,0).height
    const curve=r=>Math.abs(2*height(r)-height(r-.18)-height(r+.18))
    assert.ok(curve(Math.PI/2)>curve(-Math.PI/2)*3)
  }
})

test('Filtered map exports do not retain a crest offset after removing all wave energy',()=>{
  const cfg=recipe('ocean','cinematic','storm',oceanLooks.stormlight)
  const maps=waterMaps({...cfg,waveModel:'standard'},{size:4000,resolution:8})
  assert.ok(maps.frame(2).displacement.every(d=>Math.abs(d)<1e-6))
})

test('The unassisted storm hull follows the swell more strongly than in Windy',()=>{
  const travel=(look,weather)=>{
    const cfg=settled(look,weather),f=spectrum(cfg),v=voyage(),heave=[],roll=[]
    for(let i=0;i<120;i++){
      v.advance(cfg,f,.21)
      const hull=pose(cfg,f,i*.21)
      heave.push(hull.origin[1])
      roll.push(Math.asin(hull.basis[1]))
    }
    return [heave,roll].map(a=>Math.max(...a)-Math.min(...a))
  }
  for(const look of [oceanLooks.windsea,oceanLooks.stormlight]){
    const [rise,bank]=travel(look,'windy')
    const [heave,roll]=travel(look,'storm')
    assert.ok(heave>1.25&&heave>1.2*rise)
    assert.ok(roll>bank&&roll<.45)
  }
})
