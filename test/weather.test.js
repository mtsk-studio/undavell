import test from 'node:test'
import assert from 'node:assert/strict'
import {recipe,timePatch,weatherPatch,stylePatch,waterTypes,dayTimes} from '../src/catalog.js'
import {climate,choices,resolve} from '../src/surface.js'

test('Weather and time change independently for each Open Sea style',()=>{
  for(const style of Object.keys(waterTypes)){
    const initial=recipe('ocean',style,'gold',{hour:23+59/60,cycle:90,weatherCycle:true,wind:81})
    for(const weather of choices.weather){
      const {palette,patch}=weatherPatch(initial,'gold',weather)
      assert.ok(!Object.hasOwn(patch,'hour'),'weather cannot reset a running clock')
      const changed=resolve(patch,initial)
      assert.equal(changed.weather,weather)
      assert.equal(changed.weatherCycle,false)
      assert.equal(changed.hour,initial.hour)
      assert.equal(changed.cycle,90)
      assert.equal(changed.wind,81)
      for(const [name,[,hour]] of Object.entries(dayTimes)){
        const next=timePatch(changed,palette,name)
        const chosen=resolve(next.patch,changed)
        assert.equal(chosen.hour,hour)
        assert.equal(chosen.cycle,0)
        assert.equal(chosen.weather,weather)
        assert.equal(chosen.wind,81)
        const after=resolve(stylePatch(chosen,'fft',{condition:next.palette}),chosen)
        assert.equal(after.hour,hour)
        assert.equal(after.weather,weather)
      }
    }
  }
})

test('Storm keeps the Cinematic strait and route at any hour, unless the route is locked',()=>{
  const initial=recipe('ocean','cinematic','dawn',{hour:7+19/60})
  const storm=resolve(weatherPatch(initial,'dawn','storm').patch,initial)
  const reference=recipe('ocean','cinematic','storm')
  const midnight=resolve(timePatch(storm,'storm','midnight').patch,storm)
  assert.equal(midnight.hour,0)
  const locked=resolve(weatherPatch(initial,'dawn','storm',true).patch,initial)
  for(const key of ['land','shipSpeed','heading','shipX','shipZ']){
    assert.equal(storm[key],reference[key])
    assert.equal(midnight[key],reference[key])
    assert.equal(locked[key],initial[key])
  }
  const calm=resolve(weatherPatch(midnight,'storm','clear').patch,midnight)
  assert.equal(calm.land,true)
  assert.equal(calm.hour,0)
  assert.equal(calm.weather,'clear')
})

test('All six skies share the same Cinematic strait without resetting custom navigation',()=>{
  const cfg=recipe('ocean','cinematic','day')
  const keys=['land','boat','shipX','shipZ','heading','shipSpeed','sailingLimit','draft']
  assert.ok(cfg.land&&cfg.boat&&cfg.sailingLimit>0)
  const own={land:false,boat:false,heading:156,shipX:11,shipZ:29,shipSpeed:1,draft:.89,sailingLimit:150}
  let current=resolve(own,cfg),palette='day'
  for(const weather of ['breeze','windy','storm','rain','overcast','clear']){
    const change=weatherPatch(current,palette,weather)
    palette=change.palette
    current=resolve(change.patch,current)
    const fresh=recipe('ocean','cinematic',palette,{weather})
    for(const key of keys){
      assert.equal(fresh[key],cfg[key],weather+' '+key)
      assert.equal(current[key],own[key],weather+' custom '+key)
    }
  }
})

test('The settled weather has distinct breeze, wind, rain and storm states',()=>{
  const sample=weather=>climate(recipe('ocean','natural','day',{weather}),{clock:0,weather:{}},Infinity)
  const breeze=sample('breeze'),windy=sample('windy'),rain=sample('rain'),storm=sample('storm')
  assert.ok(windy.height>breeze.height)
  assert.equal(windy.rain,0)
  assert.equal(rain.storm,0)
  assert.ok(rain.rain>0)
  assert.ok(storm.height>windy.height&&storm.rain>rain.rain)
})

test('Noon honors Midday elevation, while manual elevation and weather stay independent',()=>{
  const light=cfg=>climate(cfg,{clock:0,weather:{}},Infinity)
  for(const scene of choices.scene){
    const initial=recipe(scene,'game','day',{sunPeak:43.5,weather:'windy',gameFinish:.17})
    const noon=resolve(timePatch(initial,'day','noon').patch,initial)
    assert.equal(noon.weather,'windy')
    assert.equal(light(noon).sun,43.5)
    assert.equal(light(resolve({hour:-1,sun:17},noon)).sun,17)
    const changed=resolve(stylePatch(noon,'anime'),noon)
    assert.equal(changed.gameFinish,.17)
    assert.equal(changed.sunPeak,43.5)
    assert.equal(changed.hour,12)
    assert.equal(changed.weather,'windy')
  }
})
