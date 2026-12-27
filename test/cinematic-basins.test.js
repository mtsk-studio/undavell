import test from 'node:test'
import assert from 'node:assert/strict'
import {recipe,stylePatch,weatherPatch} from '../src/catalog.js'
import {climate,resolve,weatherProfiles} from '../src/surface.js'
import {detailedWater,mirrorScale,skyElevation} from '../src/optics.js'
import {throughWindow} from '../src/dive.js'

const outdoor=['cove','falls','swamp','oasis']
const live=s=>climate(s,{weather:{},clock:0},Infinity)

test('Open Sea keeps the original mirror projection in all weather',()=>{
  for(const weather in weatherProfiles){
    for(const hour of [13,22]){
      const sea=live(recipe('ocean','cinematic','day',{weather,hour}))
      assert.equal(mirrorScale(sea),1)
    }
  }
})

test('Cinematic basin mirrors keep off-axis facets in view without changing the host lens',()=>{
  for(const scene of [...outdoor,'tank']){
    const s=recipe(scene,'cinematic')
    const scale=mirrorScale(s)
    // A ray 12% past the edge of the main camera still hits the mirror.
    assert.ok(scale>0 && 1.12*scale<1,scene)
    assert.equal(mirrorScale({...s,filmGrade:0}),1)
    for(const mode of ['inherit','plain'])assert.equal(mirrorScale({...s,mode}),1)
    for(const type of ['natural','anime','game'])assert.equal(mirrorScale(recipe(scene,type)),1)
  }
})

test('Clock-driven basin moonlight follows one low arc without remapping manual lights',()=>{
  for(const scene of outdoor){
    for(const hour of [0,5.99,6,9,13,17.99,18.01,22]){
      const s=live(recipe(scene,'cinematic','day',{hour}))
      const el=Math.abs(s.sun)*Math.PI/180
      const expected=s.sun<0?.58:1
      assert.ok(Math.abs(Math.tan(skyElevation(s))-Math.tan(el)*expected)<1e-8)
      for(const override of [{hour:-1},{mode:'inherit'},{mode:'plain'},{filmGrade:0},{style:'natural'}])
        assert.equal(skyElevation({...s,...override}),el)
    }
  }
})

test('Cinematic palettes share local terrain, dive detail and physical settings with Real-world',()=>{
  const colors=new Set()
  for(const scene of [...outdoor,'tank']){
    const base=recipe(scene,'natural')
    const film=recipe(scene,'cinematic')
    colors.add(film.deep)
    assert.equal(detailedWater(film),true)
    assert.equal(throughWindow(film,.9,0,0,[1,1]),scene!=='tank')
    for(const k of ['bed','bedDepth','windResponse','density','chop','height','physics','fish','plants','rocks'])
      assert.equal(film[k],base[k],scene+' '+k)
    assert.deepEqual(resolve(stylePatch(base,'cinematic'),base),film)
    assert.deepEqual(resolve(stylePatch(film,'natural'),film),base)
    assert.deepEqual(resolve(JSON.parse(JSON.stringify(film))),film)
  }
  assert.equal(colors.size,5)
  for(const preset of ['violet-hour','living-light','acid-bath'])assert.equal(detailedWater(resolve({preset})),false)
  assert.equal(detailedWater(recipe('ocean','cinematic')),false)
})

test('Cloud cover softens glints and rain roughens the surface without lifting the swell',()=>{
  for(const scene of outdoor){
    const base=recipe(scene,'cinematic','day',{hour:14.75})
    const state={}
    for(const weather in weatherProfiles){
      const next=resolve(weatherPatch(base,'day',weather).patch,base)
      assert.equal(next.hour,14.75)
      for(const k of ['deep','shoal','bed','reflection','glitter','roughness'])assert.equal(next[k],base[k])
      state[weather]=live(next)
    }
    const {clear,breeze,windy,overcast,rain,storm}=state
    assert.equal(clear.height,rain.height)
    assert.ok(clear.height<breeze.height&&breeze.height<windy.height&&windy.height<storm.height)
    assert.ok(clear.glitter>overcast.glitter&&overcast.glitter>rain.glitter&&rain.glitter>storm.glitter)
    assert.ok(clear.roughness<rain.roughness&&clear.ripples<rain.ripples)
    if(scene==='swamp'||scene==='oasis')assert.ok(storm.foam<.05)
    if(scene==='falls')assert.ok(clear.foam>.4)
  }
})

test('Weather cycles respect disabled highlights, foam and authors’ custom water tints',()=>{
  const state={weather:{},clock:0}
  for(const scene of outdoor){
    const cfg=recipe(scene,'cinematic','day',{glitter:0,reflection:0,foam:0,crestLight:0,deep:'#235677',weatherCycle:true,cycle:24})
    for(let i=0;i<24;i++){
      state.clock=i
      const frame=climate(cfg,state,.5)
      for(const k of ['glitter','reflection','foam','crestLight','deep'])assert.equal(frame[k],cfg[k])
    }
  }
})
