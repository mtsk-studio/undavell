import {test} from 'node:test'
import assert from 'node:assert/strict'
import {scenes,recipe,stylePatch,conditions,weatherPatch} from '../src/catalog.js'
import {resolve,choices,ranges} from '../src/surface.js'

test('Illustrated water keeps physical gravity and independent scene depths',()=>{
  const depths={ocean:42,cove:9,falls:4.5,oasis:2.6,swamp:1.2,tank:4}
  for(const scene of Object.keys(scenes))for(const key of Object.keys(conditions)){
    const s=recipe(scene,'anime',key)
    for(const [k,[min,,step]] of Object.entries(ranges)){
      const offset=(s[k]-min)/step
      assert.ok(Math.abs(offset-Math.round(offset))<1e-5,scene+' '+k+' can be set by slider')
    }
    assert.equal(s.physics,'physical')
    assert.equal(s.gravity,9.81)
    assert.equal(s.bedDepth,depths[scene])
    assert.equal(s.crossing,'connected')
    assert.deepEqual(resolve(JSON.parse(JSON.stringify(s))),s)
    if(['falls','oasis','swamp'].includes(scene))assert.equal(s.density,1000)
    if(scene==='oasis')assert.equal(s.rocks+s.fish+s.plants,0)
  }
  assert.equal(recipe('swamp','anime').bed,'mud')
  assert.equal(recipe('falls','anime').bed,'stone')
  assert.ok(choices.bed.includes('mud')&&ranges.bedDepth[0]<=1.2)
})

test('User physics, visibility and bed edits survive weather and finish changes',()=>{
  for(const physics of choices.physics){
    const s=recipe('swamp','anime','day',{bedDepth:1.8,bed:'stone',visibility:4,physics,gravity:7.6})
    const storm=resolve(weatherPatch(s,'day','storm',false,s).patch,s)
    const game=resolve(stylePatch(storm,'game'),storm)
    for(const v of [game,storm]){
      for(const k of ['bedDepth','bed','visibility','physics','gravity'])assert.equal(v[k],s[k])
    }
  }
})
