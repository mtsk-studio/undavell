import test from 'node:test'
import assert from 'node:assert/strict'
import {wakeTrails,trailMap} from '../src/trails.js'
import {recipe} from '../src/catalog.js'
import {validatePlayback,capturePlayback} from '../src/transport.js'
import {sample,spectrum} from '../src/surface.js'
import {voyage} from '../src/maritime.js'

function pool(options={},wet=()=>true){
  const cfg=recipe('ocean','natural','day',{boat:false,wakeDuration:6,current:0,...options})
  const field=spectrum(cfg)
  const tracks=wakeTrails(wet,()=>.5)
  const set=patch=>tracks.sync({...cfg,...patch},field)
  set({})
  return {field,cfg,tracks,set,step:(dt=.05,props=[])=>tracks.step(dt,field,props),
    map:quality=>trailMap(field,quality),rows:()=>tracks.snapshot().trails||[]}
}

test('Fast wash persists after stopping, slow wash expires without diluting the live patch',()=>{
  const foam=(speed,age)=>{
    const {tracks,map}=pool({wakeDuration:17})
    tracks.restore([[0,0,0,1,2,speed,1,age,0,0,1]])
    return map()?.data.reduce((peak,v,i)=>i%4===0?Math.max(v,peak):peak,0)??0
  }
  assert.equal(foam(2,11),0)
  assert.ok(foam(9,11)>25)
  assert.ok(foam(9,15)<foam(9,11))
  assert.equal(foam(9,17),0)
})

test('A rudder reversal cannot rotate old foam. The engine can stop while the wake ages',()=>{
  const {tracks,step,field,map,rows}=pool()
  const frame=[0,0,0,1],state={speed:7}
  field.userWake={frame,state}
  step()
  for(let i=0;i<40;i++){frame[1]+=.35;step()}
  const initial=rows()
  assert.ok(initial.length>=15)
  for(let i=1;i<=20;i++){
    const a=i*.03
    frame[2]=Math.sin(a);frame[3]=Math.cos(a)
    frame[0]+=.35*frame[2];frame[1]+=.35*frame[3];step()
  }
  state.speed=0
  step()
  const after=rows()
  assert.deepEqual(after.slice(0,initial.length).map(r=>r.slice(0,7)),initial.map(r=>r.slice(0,7)))
  const a=map(),version=a.version
  assert.equal(map().version,version)
  const strength=a.data.reduce((max,v)=>Math.max(max,v),0)
  for(let i=0;i<65;i++)step()
  assert.ok(map().data.some(v=>v>0))
  assert.ok(map().data.every(v=>v<strength))
  assert.ok(rows().length<after.length)
  for(let i=0;i<62;i++)step()
  assert.equal(map(),null)
  assert.deepEqual(tracks.snapshot(),{})
})

test('Surface emitters reject jumps, dry land and airborne or submerged objects',()=>{
  const {tracks,step,rows,map}=pool({},x=>x>=0)
  let p={x:-1,z:1,y:.5}
  const remove=tracks.add(()=>p,{radius:.32})
  for(const x of [-1,0,220,220.2,220.4]){p.x=x;step()}
  const before=rows()
  assert.ok(before.length>0&&before.every(m=>m[0]>=220))
  for(const y of [-3,3]){p.y=y;p.x+=.12;step()}
  p=null;step()
  assert.equal(rows().length,before.length)
  assert.ok(remove())
  assert.equal(remove(),false)
  assert.ok(map())
  tracks.clear()
  assert.equal(map(),null)
  assert.throws(()=>tracks.add({x:0,z:0},{radius:0}),RangeError)
  assert.throws(()=>tracks.add({x:NaN,z:0}),TypeError)
  tracks.dispose()
  assert.throws(()=>tracks.add(()=>p),/disposed/)
})

test('Depth mask, current drift, paused edits, physics and old project defaults',()=>{
  const {tracks,map,step,set,rows}=pool({wind:90,current:2})
  const body={x:0,z:0,submerged:.5,radius:.5}
  for(let i=0;i<16;i++){body.z+=.15;step(.05,[body])}
  assert.ok(rows().every(m=>m[8]===2))
  for(let i=0;i<28;i++)step()
  set({wakeDrift:0})
  const still=map().box.slice()
  set({wakeDrift:1})
  assert.ok(map().box[0]>still[0]+1)
  set({wakeDuration:1})
  assert.equal(map(),null)
  set({wakeDuration:5})
  assert.ok(map().box.every(Number.isFinite))
  set({physics:'off'})
  assert.equal(map(),null)
  set({wakeTrail:0})
  for(let i=0;i<9;i++){body.z+=.12;step(.05,[body])}
  assert.deepEqual(rows(),[])
  tracks.restore(undefined)
  assert.equal(map(),null)
})

test('World history survives a project round trip, has finite bounded rows and cannot affect the hull solver',()=>{
  const a=pool({boat:true,shipSpeed:8,land:false})
  const ship=voyage()
  for(let i=0;i<40;i++){ship.advance(a.cfg,a.field,.05);a.step()}
  const base=capturePlayback(2,{clock:2,weather:{rain:0,storm:0,clouds:.4,haze:.1}},ship.route)
  assert.deepEqual(validatePlayback(base),base)
  const data={...base,...a.tracks.snapshot()}
  const next=pool()
  next.tracks.restore(validatePlayback(JSON.parse(JSON.stringify(data))).trails)
  const before=sample(a.field,1,12,2)
  for(const q of ['low','balanced','high','ultra'])assert.deepEqual(next.map(q).data,a.map(q).data)
  assert.deepEqual(sample(a.field,1,12,2),before)
  data.trails[0][0]=NaN
  assert.throws(()=>validatePlayback(data),RangeError)
  assert.ok(a.rows().every(m=>Number.isFinite(m[0])))
  assert.throws(()=>validatePlayback({...base,trails:new Array(769)}),RangeError)
  assert.throws(()=>validatePlayback({...base,trails:[[0,1,2]]}),RangeError)
})

test('The surface has one fixed atlas, even with sixteen active sources',()=>{
  const {step,tracks,rows,map}=pool({wakeDuration:20})
  const objects=Array.from({length:16},(_,x)=>({x,z:0}))
  for(const p of objects)tracks.add(p)
  assert.throws(()=>tracks.add(objects[0]),RangeError)
  for(let t=0;t<120;t++){
    for(const o of objects)o.z+=.24
    step()
  }
  assert.equal(rows().length,768)
  const a=map('low'),version=a.version
  assert.equal(a.data.byteLength,112**2*4)
  step(0)
  assert.equal(map('low').version,version)
  const b=map('balanced')
  assert.equal(b.data.byteLength,160**2*4)
  assert.ok(b.data.some(v=>v))
})

test('An application frame can span several boat solver steps without duplicating or skipping emitters',()=>{
  const {tracks,field,rows}=pool()
  const point={x:0,z:0}
  let reads=0
  tracks.add(()=>{reads++;return point})
  for(let j=0;j<10;j++){
    point.x+=.6
    for(let i=0;i<3;i++)tracks.step(1/30,field,[],undefined,i===2?.1:0)
  }
  assert.equal(reads,10)
  assert.ok(rows().length>=20)
  for(const m of rows())assert.ok(Math.abs(m[5]-6)<1e-6)
})
