import test from 'node:test'
import assert from 'node:assert/strict'
import {inside,resolve} from '../src/surface.js'
import {wakeTrails,trailMap} from '../src/trails.js'

// Use a level surface above world zero to exercise the height query.
function tank(options={}){
  const field={}
  let config=resolve({preset:'glass-tank',contactFoam:1,wakeTrail:0,...options})
  const tracks=wakeTrails((x,z)=>inside(config,x,z),()=>.25)
  function set(patch){
    config=resolve(patch,config)
    tracks.sync(config,field)
  }
  set({})
  const contacts=()=>Array.from({length:field.trails.count},(_,i)=>
    Array.from(field.trails.contacts.subarray(4*i,4*i+4)))
  return {field,tracks,contacts,set,step:(props=[],floating)=>tracks.step(1/60,field,props,floating)}
}

test('A stationary tank contact survives many frames without producing a wake atlas',()=>{
  const {field,tracks,contacts,step}=tank()
  const detach=tracks.add({x:-1.5,y:.25,z:.5},{radius:.25,strength:1.5})
  for(let i=0;i<120;i++){
    step()
    assert.deepEqual(contacts(),[[-1.5,.5,.25,1.5]])
  }
  assert.equal(trailMap(field,'high'),null)
  assert.deepEqual(tracks.snapshot(),{})
  detach()
  step()
  assert.deepEqual(contacts(),[])
})

test('Invalid, distant, dry and zero-strength sources take no contact slots',()=>{
  const {tracks,contacts,step}=tank()
  const point={x:0,y:.25,z:0}
  for(const source of [()=>null,()=>({x:NaN,z:0}),{x:200,z:0},{x:1,z:1,y:1},{x:0,z:1,y:-.5}]){
    tracks.add(source,{radius:.5})
  }
  tracks.add({x:1,z:0},{strength:0})
  tracks.add(()=>point,{radius:.5})
  step()
  assert.deepEqual(contacts(),[[0,0,.5,1]])
  point.y=.625
  step()
  assert.ok(Math.abs(contacts()[0][3]-.6)<1e-6)
  point.y=.75
  step()
  assert.deepEqual(contacts(),[])
})

test('The eight visible contacts are shared by canvas, Three.js and custom emitters',()=>{
  const {tracks,contacts,step}=tank()
  const body={x:-2,z:0,radius:.5,submerged:.25}
  const props=[{...body,submerged:.02},{body},{...body,submerged:.98}]
  const floating=new Map([[{}, {body:{...body,x:-1,submerged:.5}}]])
  for(let i=0;i<10;i++)tracks.add({x:i*.5,z:1},{radius:.25})
  step(props,floating)
  assert.deepEqual(contacts(),[[-2,0,.5,.75],[-1,0,.5,1],
    ...Array.from({length:6},(_,i)=>[i*.5,1,.25,1])])
  step()
  assert.deepEqual(contacts(),Array.from({length:8},(_,i)=>[i*.5,1,.25,1]))
})

test('Changing physics, area or contact strength clears stale contacts before the next draw',()=>{
  const {tracks,contacts,set,step}=tank()
  tracks.add({x:.5,z:0})
  for(const off of [{physics:'off'},{area:'rectangle'},{contactFoam:0}]){
    step()
    assert.equal(contacts().length,1)
    set(off)
    assert.deepEqual(contacts(),[])
    step()
    assert.deepEqual(contacts(),[])
    set({physics:'physical',area:'tank',contactFoam:1})
  }
})

test('Contacts do not enter saved wake history and registered sources can repopulate after reset',()=>{
  const {tracks,contacts,set,step}=tank({wakeTrail:1})
  const source={x:0,z:0}
  tracks.add(source)
  step()
  for(let i=0;i<6;i++){
    source.x+=.05
    step()
  }
  const saved=tracks.snapshot()
  assert.ok(saved.trails.length>0)
  assert.deepEqual(Object.keys(saved),['trails'])
  assert.equal(contacts().length,1)
  tracks.clear()
  assert.deepEqual(contacts(),[])
  step()
  assert.equal(contacts().length,1)
  tracks.restore(saved.trails)
  assert.deepEqual(contacts(),[])
  assert.deepEqual(tracks.snapshot(),saved)
  set({contactFoam:0})
  step()
  assert.deepEqual(contacts(),[])
  assert.ok(tracks.snapshot().trails.length>0)
  set({contactFoam:1})
  step()
  assert.equal(contacts().length,1)
  tracks.dispose()
  assert.deepEqual(contacts(),[])
})

test('A paused frame updates contacts without stamping or aging the trail',()=>{
  const {tracks,field,contacts,step}=tank({wakeTrail:1})
  const p={x:0,z:0}
  const off=tracks.add(p,{radius:.25})
  step()
  for(let i=0;i<5;i++){p.x+=.05;step()}
  const before=tracks.snapshot()
  assert.ok(before.trails.length)
  p.z=.5
  tracks.step(0,field,[])
  assert.equal(contacts()[0][1],.5)
  off()
  tracks.step(0,field,[])
  assert.deepEqual(contacts(),[])
  assert.deepEqual(tracks.snapshot(),before)
})
