import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {recipe,scenes,stylePatch,oceanLooks} from '../src/index.js'
import {resolve,climate,spectrum,ranges} from '../src/surface.js'
import {artDirection,environmentMotion} from '../src/art-direction.js'
import * as lean from '../dist/undavell-water.js'

test('Game controls travel through Studio JSON and the small module without changing the waves',()=>{
  const look={gameStyle:.8,gameLines:.34,gameTint:'#44cfce',gameScale:1.25}
  const field=s=>spectrum(climate(s,{clock:0,weather:{}},Infinity))
  for(const scene in scenes){
    const base=recipe(scene,'game','day')
    assert.equal(base.gameStyle,1)
    assert.equal(recipe(scene,'anime','day').gameStyle,0)
    const settings=recipe(scene,'game','day',look)
    assert.deepEqual(resolve(JSON.parse(JSON.stringify(settings))),settings)
    assert.deepEqual(lean.recipe(scene,'game','day',look),settings)
    assert.deepEqual(field(settings),field(base))
    const legacy={...base}
    for(const key in look)delete legacy[key]
    assert.equal(resolve(legacy).gameStyle,0)
    const anime=resolve(stylePatch(base,'anime'),base)
    assert.deepEqual(anime,recipe(scene,'anime','day'))
  }
  assert.equal(recipe('ocean','game','day',oceanLooks.toon).gameStyle,0)
  assert.throws(()=>resolve({gameScale:0}),RangeError)
  assert.throws(()=>resolve({gameTint:'teal'}),RangeError)
})

test('Each local preset can be dialled in with the editor steps and Lagoon restores the starting finish',()=>{
  for(const scene in scenes){
    if(scene==='ocean')continue
    const motion=environmentMotion(scene)
    const checkSteps=settings=>{
      for(const [key,value] of Object.entries(settings)){
        if(typeof value!=='number')continue
        const [min,max,step]=ranges[key]
        const ticks=(value-min)/step
        assert.ok(value>=min&&value<=max&&Math.abs(ticks-Math.round(ticks))<1e-6,scene+' '+key)
      }
    }
    checkSteps(motion)
    for(const style in lean.waterTypes){
      const finish=artDirection(scene,style)
      checkSteps(finish)
      const base=recipe(scene,style)
      for(const [key,value] of Object.entries({...finish,...motion}))assert.equal(base[key],value,scene+' '+style+' '+key)
    }
    const lagoon=recipe(scene,'game')
    assert.equal(lean.gameLookKey(lagoon),'lagoon')
    for(const id in lean.gameLooks){
      const patch=lean.gamePatch(lagoon,id)
      checkSteps(patch)
      const selected=resolve(patch,lagoon)
      assert.deepEqual(resolve(lean.gamePatch(selected,'lagoon'),selected),lagoon)
    }
  }
})

test('Standalone design studies stay outside the four-style picker',async()=>{
  const studio=await readFile(new URL('../studio/index.html',import.meta.url),'utf8')
  assert.doesNotMatch(studio,/game-studies|scene-sheet|tides\.html|fft-trial|Weather applies|Anime gallery/i)
  assert.deepEqual(Object.keys(lean.waterTypes).sort(),['anime','fantasy','game','natural'])
})
test('All Game looks round trip in each scene and remain separate from Anime',()=>{
  for(const scene in scenes)for(const id of Object.keys(lean.gameLooks)){
    const base=recipe(scene,'game','day')
    const look=resolve(lean.gamePatch(base,id),base)
    assert.equal(lean.gameLookKey(look),id)
    assert.deepEqual(resolve(JSON.parse(JSON.stringify(look))),look)
    assert.deepEqual(resolve(stylePatch(look,'anime'),look),recipe(scene,'anime','day'))
    const custom=resolve({gameLines:.123},look)
    assert.equal(lean.gameLookKey(custom),undefined)
    assert.equal(resolve(stylePatch(custom,'anime'),custom).gameLines,.123)
  }
})
