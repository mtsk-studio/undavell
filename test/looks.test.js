import test from 'node:test'
import assert from 'node:assert/strict'
import {recipe,conditions,stylePatch,conditionPatch,weatherPatch,oceanLooks} from '../src/catalog.js'
import {resolve,climate,spectrum,sample} from '../src/surface.js'
import {voyage,pose} from '../src/maritime.js'

const styles=['natural','fantasy','game','anime']
const ocean=(style,key,edits)=>recipe('ocean',style,key,edits)

test('Stormlight keeps its swell, foam history and hull settings during a host weather edit',()=>{
  const look=oceanLooks.stormlight
  let s=ocean('cinematic','storm',{...look,quality:'balanced'})
  const state=cfg=>climate(cfg,{clock:0,weather:{}},Infinity)
  const storm=state(s),origin=spectrum(storm)
  let previous='storm'
  for(const weather of ['clear','breeze','windy','overcast','rain','storm']){
    const {palette,patch}=weatherPatch(s,previous,weather)
    previous=palette
    s=resolve(patch,s)
    for(const key in look)assert.equal(s[key],look[key],key)
    const live=state(s),waves=spectrum(live)
    assert.deepEqual(waves.phase,origin.phase)
    if(weather==='clear'){
      assert.ok(live.height<storm.height&&live.chop<storm.chop)
      assert.ok(live.foam<storm.foam&&waves.rmsSlope<origin.rmsSlope)
    }
    if(weather==='storm')assert.deepEqual(waves.waves,origin.waves)
  }
})

test('Open Sea look controls are independent of condition and can be blended manually',()=>{
  for(const style of styles)for(const key of Object.keys(conditions)){
    const cfg=ocean(style,key)
    assert.equal(cfg.ink,style==='anime'?1:0)
    assert.equal(cfg.filmGrade,style==='fantasy'?1:0)
    const mixed=resolve({ink:.31,filmGrade:.79},cfg)
    assert.equal(mixed.ink,.31)
    assert.equal(mixed.filmGrade,.79)
    assert.equal(mixed.style,style)
    for(const name of ['ink','filmGrade'])for(const value of [-.01,1.01,NaN]){
      assert.throws(()=>resolve({[name]:value},cfg),RangeError)
    }
  }
})

test('The same offshore sea state produces identical wave motion, wake, pose and voyage in all looks',()=>{
  const physical=ocean('natural','storm',{waveSeed:187,current:.41,heading:23,
    land:false,shipSpeed:5.6,boat:true,shipX:-7,shipZ:39})
  function snapshot(style){
    const {ink,filmGrade}=ocean(style,'storm')
    const cfg=resolve({style,ink,filmGrade},physical)
    const live=climate(cfg,{clock:0,weather:{}},Infinity)
    const field=spectrum(live),pilot=voyage()
    const t=2.75
    const vessel=pilot.advance(live,field,t)
    assert.ok(vessel&&vessel.distance>0)
    const [x,z,s,c]=field.vessel.frame
    const hit=sample(field,x+10*c-28*s,z-10*s-28*c,t)
    assert.ok(hit.converged)
    assert.notEqual(hit.height,sample(spectrum(live),x+10*c-28*s,z-10*s-28*c,t).height)
    const {height,chop,foam,ripples}=live
    return {height,chop,foam,ripples,field,hit,pose:pose(live,field,t)}
  }
  const base=snapshot('natural')
  assert.ok(base.height>physical.height)
  for(const style of styles.slice(1))assert.deepEqual(snapshot(style),base,style)
})

test('Keep waves and course preserves offshore displacement, wake and pose across every recipe',()=>{
  function state(s){
    const live=climate(s,{clock:0,weather:{}},Infinity)
    const field=spectrum(live),pilot=voyage()
    pilot.advance(live,field,2.5)
    return {field,hull:pose(live,field,2.5),land:s.land}
  }
  for(const key of Object.keys(conditions))for(const from of styles){
    const cfg=ocean(from,key),before=state(cfg)
    for(const to of styles){
      const changed=resolve(stylePatch(cfg,to,{keepMotion:true}),cfg)
      assert.equal(changed.style,to)
      assert.equal(changed.ink,ocean(to,key).ink)
      assert.deepEqual(state(changed),before,from+' to '+to+' at '+key)
    }
  }
  const base=ocean('fantasy','day')
  const storm=resolve(conditionPatch(base,'day','storm',true),base)
  assert.equal(storm.land,true)
  assert.equal(storm.heading,base.heading)
  assert.equal(storm.weather,'storm')
  assert.notDeepEqual(state(storm).field.waves,state(base).field.waves)
})

test('Switching Open Sea styles matches a fresh recipe at the same time and weather',()=>{
  for(const key of Object.keys(conditions))for(const from of styles)for(const to of styles){
    const cfg=ocean(from,key)
    assert.deepEqual(resolve(stylePatch(cfg,to),cfg),ocean(to,key),from+' → '+to+' at '+key)
  }
})

test('Switching conditions updates every untouched field and stops the day cycle',()=>{
  for(const style of styles)for(const from of Object.keys(conditions))for(const to of Object.keys(conditions)){
    const cfg=ocean(style,from,{cycle:90,weatherCycle:true})
    const next=resolve(conditionPatch(cfg,from,to),cfg)
    assert.deepEqual(next,ocean(style,to),style+' at '+from+' → '+to)
  }
})

test('Manual paint, wave and staging edits survive look and condition changes',()=>{
  const edits={ink:.32,filmGrade:.87,wind:113,glintSize:1.67,deep:'#124865',skyTop:'#24587a',
    foamTint:'#ecfff4',waterChroma:.88,shipX:3.5,heading:-68,shipSpeed:4.1}
  const before=ocean('game','gold',edits)
  const film=resolve(stylePatch(before,'fantasy'),before)
  assert.deepEqual(film,ocean('fantasy','gold',edits))
  const strait=resolve(conditionPatch(film,'gold','storm'),film)
  assert.deepEqual(strait,ocean('fantasy','storm',edits))
  const painted=resolve(stylePatch(strait,'anime'),strait)
  assert.deepEqual(painted,ocean('anime','storm',edits))
})

test('Opening a saved sunset then choosing daylight recovers daytime colors',()=>{
  for(const style of styles){
    const saved=JSON.parse(JSON.stringify(ocean(style,'dusk',{shelf:true})))
    const day=resolve(conditionPatch(saved,null,'day'),saved)
    assert.deepEqual(day,ocean(style,'day',{shelf:true}))
    const scrubbed=resolve({hour:13},saved)
    const restyled=resolve(stylePatch(scrubbed,'game','dusk'),scrubbed)
    assert.deepEqual(restyled,ocean('game','dusk',{shelf:true,hour:13}))
  }
})

test('Every Open Sea slider can land exactly on all 32 recipes',async()=>{
  const {ranges}=await import('../src/surface.js')
  for(const style of styles)for(const key of Object.keys(conditions)){
    const s=ocean(style,key)
    for(const [name,[min,,step]] of Object.entries(ranges)){
      const position=(s[name]-min)/step
      assert.ok(Math.abs(position-Math.round(position))<1e-7,style+' '+key+' '+name+' '+s[name])
    }
  }
})
