import test from 'node:test'
import assert from 'node:assert/strict'
import {blendWater} from '../src/blend.js'
import {recipe,scenes,waterTypes} from '../src/catalog.js'
import {waterPatch} from '../src/integration.js'
import {climate,ranges,resolve,timelineFrame,timelineKeys,waveChange} from '../src/surface.js'
import {waterTools} from '../src/tools.js'
import {starterProject} from '../studio/studies.js'
import {readWorkspace,workspaceJSON} from '../studio/project-file.js'

const defaults={wakeTrail:1,wakeDuration:9,wakeSpread:1,wakeDrift:.35}
const custom={wakeTrail:0,wakeDuration:14.2,wakeSpread:1.8,wakeDrift:.65}
const keys=Object.keys(defaults)
const trail=s=>Object.fromEntries(keys.map(k=>[k,s[k]]))

test('Trail controls work without the preview boat in every style and scene',()=>{
  for(const scene in scenes)for(const style in waterTypes){
    const old={...recipe(scene,style,'day',{boat:false})}
    for(const k of keys)delete old[k]
    const cfg=resolve(old)
    assert.deepEqual(trail(cfg),defaults)
    const edited=resolve(custom,cfg)
    assert.deepEqual(trail(edited),custom)
    assert.equal(edited.boat,false)
    assert.equal(waveChange(cfg,edited),false)
  }
  for(const key of keys){
    assert.ok(waterTools[key][2]&&timelineKeys.includes(key))
    const [lo,hi,step]=ranges[key]
    for(const value of [lo,hi])assert.equal(resolve({[key]:value})[key],value)
    for(const value of [lo-step,hi+step,Infinity,NaN])assert.throws(()=>resolve({[key]:value}),RangeError)
  }
})

test('Trail settings blend as motion and can be keyed while physics is running',()=>{
  const start=recipe('ocean','cinematic','storm',{boat:false,mode:'inherit'})
  const end=resolve(custom,start)
  const tracks=keys.map(key=>({key,points:[{time:0,value:start[key]},{time:4,value:end[key]}]}))
  const cfg=resolve({timeline:{duration:4,mode:'once',tracks}},start)
  const middle=trail(blendWater(start,end,.5,'motion'))
  assert.deepEqual(middle,{wakeTrail:.5,wakeDuration:11.6,wakeSpread:1.4,wakeDrift:.5})
  assert.deepEqual(timelineFrame(cfg.timeline,2),middle)
  const state={clock:0,weather:{}}
  assert.deepEqual(trail(climate(cfg,state,2)),middle)
  assert.deepEqual(trail(climate(cfg,state,2)),custom)
  assert.deepEqual(trail(cfg),defaults)
})

test('Project pins and exported motion retain the trail controls without importing test objects',()=>{
  const project=starterProject('tank')
  project.baseline=resolve(project.settings)
  project.settings=resolve({...project.settings,...custom,object:'crate'})
  project.pins=keys.map(k=>[k,'Physics'])
  const saved=workspaceJSON(project)
  const loaded=readWorkspace(JSON.parse(saved))
  assert.deepEqual(loaded.pins,project.pins)
  assert.deepEqual(trail(loaded.settings),custom)
  assert.deepEqual(trail(loaded.baseline),defaults)
  for(const scope of ['water','motion']){
    const patch=waterPatch(saved,scope)
    assert.deepEqual(trail(patch),custom)
    for(const key of ['object','boat','physics','scene','area','zones','zoneDrift'])assert.ok(!(key in patch))
  }
  const finish=waterPatch(saved,'finish')
  for(const key of keys)assert.ok(!(key in finish))
})
