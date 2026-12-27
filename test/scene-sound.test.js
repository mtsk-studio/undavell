import test from 'node:test'
import assert from 'node:assert/strict'
import {soundscape,localWater} from '../studio/audio.js'
import {recipe,oceanLooks} from '../src/catalog.js'
import {climate,sample,spectrum,weatherProfiles} from '../src/surface.js'
import {readFile} from 'node:fs/promises'

test('All recorded Studio layers are locally packaged and credited',async()=>{
  const {fieldRecordings}=await import('../studio/recordings.js')
  const credits=await readFile(new URL('../credits.txt',import.meta.url),'utf8')
  const keys='falls desert squall tank bow waves marsh rain wind strike dive beach birds lap rocks echo'.split(' ')
  assert.deepEqual(Object.keys(fieldRecordings).sort(),keys.sort())
  for(const name of keys){
    const sound=Buffer.from(fieldRecordings[name],'base64')
    assert.ok(sound.length>30000)
    assert.ok(credits.includes('('+name+', '),name)
  }
})

const settled=cfg=>climate(cfg,{weather:{},clock:0},Infinity)

test('Studio sound follows the live weather, independently of water style',()=>{
  const mixes=new Set()
  for(const scene of ['ocean','cove','oasis','falls','swamp']){
    for(const weather in weatherProfiles){
      const cfg=settled(recipe(scene,'cinematic','day',{weather}))
      const mix=soundscape(cfg)
      const {scene:name,...channels}=mix
      assert.equal(name,scene)
      assert.equal(mix.rain,cfg.rain)
      assert.equal(mix.wind,Math.min(1,cfg.storm*cfg.windResponse))
      mixes.add(JSON.stringify(channels))
      for(const style of ['anime','natural','game']){
        assert.deepEqual(soundscape({...cfg,style}),mix)
      }
    }
  }
  assert.equal(mixes.size,30)
  const tank=soundscape(settled(recipe('tank','cinematic','storm')))
  assert.ok(tank.tank&&!tank.ocean&&!tank.wind&&!tank.rain)
})

test('Nearby wave sound follows world position and the live displacement field',()=>{
  const cfg=settled(recipe('ocean','cinematic','storm',oceanLooks.stormlight))
  const field=spectrum(cfg)
  const listen=(x,t)=>localWater({sample:(u,v)=>sample(field,u,v,t)},cfg,[x,4,10])
  const a=listen(0,4)
  assert.notDeepEqual(a,listen(95,4))
  assert.notDeepEqual(a,listen(0,5))
  assert.deepEqual(a,listen(0,4))
  const flat=localWater({sample:()=>({height:0,normal:[0,1,0]})},{...cfg,height:0},[0,2,0])
  assert.deepEqual(flat,{roll:0,breakup:0})
})
