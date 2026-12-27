import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {recipe,scenes,stylePatch,oceanLooks} from '../src/index.js'
import {resolve,climate,spectrum} from '../src/surface.js'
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
