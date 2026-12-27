import test from 'node:test'
import assert from 'node:assert/strict'
import {recipe,scenes,waterTypes,stylePatch} from '../src/catalog.js'
import {sample,spectrum,resolve,climate,weatherProfiles} from '../src/surface.js'
import {advance,makeBody} from '../src/dynamics.js'
import {flowAt,plungeRun} from '../src/zones.js'
import {depthAt,basinGrid} from '../src/bathymetry.js'
import {mooring} from '../src/maritime.js'
import {waterMaps} from '../src/bake.js'

const live=s=>climate(s,{clock:0,weather:{}},Infinity)
const styles=Object.keys(waterTypes)
const setup=(scene,style,weather,extra)=>live(recipe(scene,style,'day',{weather,quality:'low',...extra}))

for(const scene of Object.keys(scenes)){
  test(scene+' shares physical motion and body response across all finishes and weather',()=>{
    function trial(style,weather){
      const s=setup(scene,style,weather),field=spectrum(s)
      assert.equal(s.physics,'physical')
      assert.equal(s.gravity,9.81)
      assert.equal(s.density,scene==='cove'||scene==='ocean'?1025:1000)
      const z=scene==='falls'?25-plungeRun(s):0
      const impacts=[]
      const bodies=['ball','crate'].map(k=>makeBody(k,0,z,s))
      for(let j=1;j<=160;j++)for(const b of bodies)
        advance(b,s,field,j*.01,.01,(...args)=>impacts.push([j,...args]))
      assert.ok(impacts.length>=2)
      for(const b of bodies)assert.ok(Number.isFinite(b.y+b.z+b.spin))
      return {impacts,bodies,gravity:s.gravity,swim:s.swimSpeed,depth:s.bedDepth,
        shore:field.shore?.grid?.data[729],height:sample(field,2,z,.37),flow:flowAt(s,0,z)}
    }
    for(const weather in weatherProfiles){
      const baseline=trial('natural',weather)
      for(const style of styles.slice(1))assert.deepEqual(trial(style,weather),baseline,style+' '+weather)
    }
  })
}

test('Spectral displacements and custom motion survive a change of finish',()=>{
  for(const scene in scenes){
    const a=recipe(scene,'natural','storm',{gravity:6.4,height:.195,bedDepth:3.2,windResponse:.79,
      scale:1.76,wind:93,current:.47,zoneDrift:.76,waveModel:'fft',quality:'low'})
    const probe=s=>sample(spectrum(live(s)),.2,1,1.7)
    const baseline=probe(a)
    for(const style of styles.slice(1)){
      const b=resolve(stylePatch(a,style),a)
      for(const k of ['height','wind','windResponse','scale','gravity','current','bedDepth','zoneDrift','waveModel'])
        assert.equal(b[k],a[k])
      assert.deepEqual(probe(b),baseline,scene+' '+style)
    }
  }
})

test('Uniform current, dispersion and floating props use a single velocity vector',()=>{
  const s=setup('oasis','game','clear',{current:1,wind:90,currentTurn:0,zoneDrift:1})
  const field=spectrum(s),still=spectrum({...s,current:0})
  for(let i=0;i<field.waves.length;i+=4){
    const delta=field.phase[i/2]-still.phase[i/2]
    assert.ok(Math.abs(delta-field.waves[i+2]*field.waves[i])<.00001)
  }
  const b=makeBody('ball',0,0,s)
  b.y=0
  for(let i=0;i<180;i++)advance(b,s,field,i*.01,.01,()=>{})
  assert.ok(b.x>.5&&b.x<1.8&&Math.abs(b.z)<1e-6)
  assert.equal(flowAt({...s,area:'tank'},0,0).x,0)
  assert.equal(flowAt({...s,currentTurn:90},0,0).z,-1)
})

test('The side chute, main jet and measured bed are present in world-space map exports',()=>{
  const source=recipe('falls','anime','day')
  const s=live(source)
  for(const [x,z] of [[0,25-plungeRun(s)],[-8.52,22.6-plungeRun(s)]]){
    const motion=flowAt(s,x,z)
    assert.ok(motion.z<-.1)
    const m=waterMaps(source,{x,z,resolution:5,size:5}).frame()
    assert.ok(Math.abs(m.flow[37]-motion.z)<1e-5)
    assert.ok(Math.abs(m.masks[37]-depthAt(s,basinGrid(s),x,z))<1e-5)
  }
})

test('The moored hull follows the wave without changing shape, and freezes with physics off',()=>{
  const field=spectrum(setup('cove','natural','windy'))
  const fixed=mooring(field,0,false)
  assert.deepEqual(fixed,mooring(field,3,false))
  assert.equal(fixed.origin[1],0)
  assert.notDeepEqual(mooring(field,0,true),mooring(field,3,true))
  for(const t of [0,.22,2,31]){
    const {basis:b}=mooring(field,t,true)
    for(let i=0;i<9;i+=3)for(let j=i;j<9;j+=3)
      assert.ok(Math.abs(b[i]*b[j]+b[i+1]*b[j+1]+b[i+2]*b[j+2]-(i===j?1:0))<1e-9)
  }
})
