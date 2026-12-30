import test from 'node:test'
import assert from 'node:assert/strict'
import {blendWater} from '../src/blend.js'
import {recipe,scenes,waterTypes} from '../src/catalog.js'
import {waterPatch} from '../src/integration.js'
import {presets,ranges,resolve,timelineFrame,timelineKeys,waveChange} from '../src/surface.js'
import {waterTools} from '../src/tools.js'
import {starterProject} from '../studio/studies.js'
import {readWorkspace,workspaceJSON} from '../studio/project-file.js'

const defaults={tankRefraction:0,tankFade:0,surfaceSeal:0,bubbleSize:1,bubbleSpeed:1,marbling:0,contactFoam:0,splashSize:1,splashCrown:0,splashCohesion:0}
const edits={tankRefraction:.44,tankFade:1.2,surfaceSeal:.86,bubbleSize:2.5,bubbleSpeed:.6,marbling:.5,contactFoam:1.5,splashSize:2,splashCrown:1.32,splashCohesion:.84}
const keys=Object.keys(defaults)
const read=settings=>Object.fromEntries(keys.map(key=>[key,settings[key]]))

test('Legacy presets keep their appearance and tank edits preserve the wave field',()=>{
  for(const [name,settings] of Object.entries(presets)){
    const legacy={preset:name,...settings}
    for(const key of keys)delete legacy[key]
    assert.deepEqual(read(resolve(legacy)),defaults)
  }
  for(const style in waterTypes){
    const start=recipe('tank',style,'day')
    const result=resolve(edits,start)
    assert.equal(result.style,style)
    assert.equal(waveChange(start,result),false)
    assert.deepEqual(read(result),edits)
  }
  for(const key of keys){
    assert.ok(waterTools[key][2]&&timelineKeys.includes(key),key)
    const [lo,hi,step]=ranges[key]
    for(const value of [lo,hi])assert.equal(resolve({[key]:value})[key],value)
    for(const value of [lo-step,hi+step,NaN,Infinity])assert.throws(()=>resolve({[key]:value}),RangeError)
  }
})

test('Studio physics supplies adjustable splash crowns and cohesion in every scene and style',()=>{
  assert.deepEqual(ranges.splashCrown,[0,2,.01])
  assert.deepEqual(ranges.splashCohesion,[0,1,.01])
  for(const scene in scenes)for(const style in waterTypes){
    const start=recipe(scene,style,'day')
    assert.equal(start.splashCrown,.68)
    assert.equal(start.splashCohesion,.14)
    const legacy=resolve({splashCrown:0,splashCohesion:0},start)
    assert.equal(legacy.splashCrown,0)
    assert.equal(legacy.splashCohesion,0)
    const result=resolve({splashCrown:1.01,splashCohesion:.93},start)
    assert.equal(result.splashCrown,1.01)
    assert.equal(result.splashCohesion,.93)
    assert.equal(waveChange(start,result),false)
  }
})

test('Tank optics and bubble movement survive projects, pins and scoped imports',()=>{
  const project=starterProject('tank')
  project.baseline=resolve(project.settings)
  project.settings=resolve({...project.settings,...edits,bubbles:.64,transmission:.81,object:'crate'})
  project.pins=keys.map(k=>[k,k.startsWith('splash')?'Motion':'Surface'])
  const saved=workspaceJSON(project),restored=readWorkspace(JSON.parse(saved))
  assert.deepEqual(restored.pins,project.pins)
  assert.deepEqual(read(restored.baseline),{...defaults,splashCrown:.68,splashCohesion:.14,
    bubbleSize:.8,bubbleSpeed:.7,surfaceSeal:.44,tankFade:.19})
  assert.deepEqual(read(restored.settings),edits)
  assert.deepEqual(read(waterPatch(saved,'scene')),edits)
  const all=waterPatch(saved),finish=waterPatch(saved,'finish'),motion=waterPatch(saved,'motion')
  assert.deepEqual(read(all),edits)
  assert.equal(finish.transmission,.81)
  assert.equal(finish.bubbles,.64)
  for(const key of keys){
    const moving=key==='bubbleSpeed'||key==='splashCrown'||key==='splashCohesion'
    assert.equal((moving?motion:finish)[key],edits[key])
    assert.ok(!(key in (moving?finish:motion)))
  }
  for(const key of ['object','area','tankLife','width','bedDepth'])assert.ok(!(key in all))
})

test('Tank sliders can be animated and blended across styles',()=>{
  const first=resolve({preset:'glass-tank'}),last=resolve({preset:'cel-tank',...edits})
  const tracks=keys.map(key=>({key,points:[{time:0,value:first[key]},{time:4,value:last[key]}]}))
  const cfg=resolve({timeline:{duration:4,mode:'once',tracks}},first)
  const middle=read(blendWater(first,last,.5))
  assert.deepEqual(middle,{tankRefraction:.22,tankFade:.6,surfaceSeal:.43,bubbleSize:1.75,bubbleSpeed:.8,marbling:.25,contactFoam:.75,splashSize:1.5,splashCrown:.66,splashCohesion:.42})
  assert.deepEqual(timelineFrame(cfg.timeline,2),middle)
})
