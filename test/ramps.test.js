import test from 'node:test'
import assert from 'node:assert/strict'
import {rampColor,waterRamps,blendWater,waterPatch,recipe,stylePatch,timelineFrame} from 'undavell'
import * as portable from 'undavell/standalone'
import * as lean from 'undavell/water'
import {normalizeRamp,rampUniforms,rampPath,rampRow,rampResolution} from '../src/ramp.js'
import {waterShader} from '../src/optics.js'
import {resolve} from '../src/surface.js'
import {depthUniforms} from '../src/bathymetry.js'
import {addRampStop,moveRampStop,flipRamp} from '../studio/ramp-editor.js'
import {starterProject} from '../studio/studies.js'
import {workspaceJSON,readWorkspace} from '../studio/project-file.js'

test('default surface excludes ramp calculations and ramp shader has constant slots',()=>{
  for(const offshore of [true,false])for(const local of [true,false]){
    const off=waterShader(true,false,local,offshore,false)
    const on=waterShader(true,false,local,offshore,true)
    assert.ok(!off.includes('rampStops'))
    assert.ok(on.includes('rampStops[7]'))
    assert.ok(!on.includes('rampStops[i]'))
  }
  for(const count of [2,4,6,8]){
    const ramp=normalizeRamp({axis:'depth',mode:'linear',min:0,max:4,stops:
      Array.from({length:count},(_,i)=>({at:i/(count-1),color:i===count-1?'#0000ff':'#ff0000'}))})
    const values=rampUniforms(ramp).rampStops
    for(let slot=count-1;slot<8;slot++)assert.deepEqual([...values.slice(slot*4,slot*4+4)],[0,0,1,1])
  }
})

const linear={axis:'height',mode:'linear',min:-1,max:1,stops:[{at:0,color:'#000000'},{at:.5,color:'#80c0f0'},{at:1,color:'#cceeaa'}]}
test('ramps have matching interpolation in source and portable entry points',()=>{
  for(const api of [{rampColor,waterRamps},portable,lean]){
    assert.deepEqual(api.waterRamps,waterRamps)
    assert.equal(api.rampColor(linear,-11),'#000000')
    assert.equal(api.rampColor(linear,-.5),'#406078')
    assert.equal(api.rampColor(linear,0),'#80c0f0')
    assert.equal(api.rampColor(linear,2),'#cceeaa')
    assert.equal(api.rampColor({...linear,mode:'smooth'},-.75),'#141e26')
    assert.equal(api.rampColor({...linear,mode:'bands'},-.001),'#000000')
    assert.equal(api.rampColor({...linear,mode:'bands'},0),'#80c0f0')
    assert.equal(api.rampColor({...linear,mode:'bands'},1),'#cceeaa')
  }
  const input=structuredClone(linear)
  const r=normalizeRamp(input)
  input.stops[1].color='#abcdef'
  assert.equal(r.stops[1].color,linear.stops[1].color)
  assert.ok(Object.isFrozen(r)&&Object.isFrozen(r.stops)&&Object.isFrozen(r.stops[0]))
  assert.equal(r,normalizeRamp(r))
  assert.equal(rampUniforms(r),rampUniforms(r))
  assert.deepEqual([...rampUniforms(r).rampDomain],[-1,.5,1,0])
  assert.ok(Math.abs(rampUniforms(r).rampStops[5]-192/255)<1e-6)
  assert.equal(rampUniforms(null).rampCount,0)
})

test('ramp stops, scale and pigment reject invalid input',()=>{
  const [a,b,c]=linear.stops
  for(const p of [{axis:'time'},{min:-1500},{max:NaN},{max:-1},{mode:'alpha'},{extra:4},
    {stops:[]},{stops:[a]},{stops:[a,a,c]},{stops:[a,c,b]},{stops:[b,c]},
    {stops:[a,{...b,at:.0005},c]},{stops:[a,{...b,color:'#ffeeaa11'},c]},
    {stops:[a,{...b,luma:true},c]},{stops:Array(9).fill(b)}])
    assert.throws(()=>resolve({colorRamp:{...linear,...p}}))
  assert.throws(()=>rampColor(linear,NaN))
  assert.throws(()=>resolve({rampAmount:1.01}))
  assert.throws(()=>resolve({shoreFade:-.01}))
})

test('insert, reverse and clamped drag preserve endpoint order and palette',()=>{
  const a=normalizeRamp(linear)
  const {ramp,index}=addRampStop(a,.25)
  assert.equal(index,1)
  assert.deepEqual(ramp.stops[1],{at:.25,color:'#406078'})
  assert.equal(moveRampStop(a,0,.2),a)
  assert.equal(moveRampStop(a,1,9).stops[1].at,.999)
  assert.equal(moveRampStop(ramp,2,-100).stops[2].at,.251)
  assert.deepEqual(flipRamp(flipRamp(a)),a)
  assert.throws(()=>addRampStop(a,.5))
  let full=ramp
  while(full.stops.length<8)full=addRampStop(full).ramp
  assert.throws(()=>addRampStop(full))
})

test('ramp changes stay editable in styles, timeline, projects, look transfer and A/B',()=>{
  const study=starterProject('channel')
  const a=resolve({colorRamp:waterRamps.lagoon,rampAmount:.8},study.settings)
  const b=resolve({colorRamp:waterRamps.estuary,rampAmount:.4},a)
  for(const type of ['anime','natural','fantasy','game']){
    const p=resolve(stylePatch(a,type),a)
    assert.deepEqual(p.colorRamp,a.colorRamp)
    assert.equal(p.rampAmount,.8)
  }
  const slots={A:blendWater(a,a,0),B:blendWater(b,b,0),scope:'finish',percent:60}
  const json=workspaceJSON({...study,settings:a,mix:slots})
  const loaded=readWorkspace(JSON.parse(json))
  assert.deepEqual(loaded.settings,a)
  assert.deepEqual(loaded.mix,slots)
  assert.deepEqual(waterPatch(json,'finish').colorRamp,a.colorRamp)
  assert.ok(!('colorRamp' in waterPatch(json,'motion')))
  const frames={duration:3,tracks:[{key:'rampAmount',points:[{time:0,value:0},{time:3,value:1}]}]}
  assert.equal(timelineFrame(frames,1.5).rampAmount,.5)
  for(let i=0;i<=50;i++){
    const blended=blendWater(a,b,i/50,'finish')
    assert.deepEqual(blended,lean.blendWater(a,b,i/50,'finish'))
    assert.doesNotThrow(()=>resolve(blended))
  }
  const off=recipe(),x=resolve({colorRamp:waterRamps.prism},b)
  assert.equal(blendWater(off,a,.25).rampAmount,.2)
  assert.equal(blendWater(a,x,.5).rampAmount,0)
  assert.equal(blendWater(a,b,0).colorRamp,a.colorRamp)
  assert.equal(blendWater(a,b,1).colorRamp,b.colorRamp)
})

test('shore feather leaves uniformly wet maps, tanks and deep water opaque',()=>{
  const s=resolve({shoreFade:.09})
  const dry={data:[0,1,1,1]},water={data:[.003,1,1,1]}
  assert.equal(depthUniforms(s,null,0).wetFeather,0)
  assert.equal(depthUniforms(s,water,0).wetFeather,0)
  assert.equal(depthUniforms(s,dry,0).wetFeather,.09)
  assert.equal(depthUniforms({...s,area:'tank'},dry,0).wetFeather,0)
  assert.equal(depthUniforms({...s,shoreFade:0},dry,0).wetFeather,0)
})
test('smooth palette table stays within one RGB unit and sharp transitions use exact shading',()=>{
  assert.equal(rampPath(null),0)
  assert.equal(rampPath(waterRamps.ink),1)
  assert.equal(rampPath(normalizeRamp({...waterRamps.lagoon,stops:[{at:0,color:'#000000'},{at:.002,color:'#ffff00'},{at:1,color:'#ff0000'}]})),1)
  for(const r of Object.values(waterRamps)){
    if(r.mode==='bands')continue
    assert.equal(rampPath(r),2)
    const row=rampRow(r)
    assert.equal(row.length,4*rampResolution)
    const half=b=>b?2**((b>>10)-15)*(1+(b&1023)/1024):0
    for(let i=0;i<4097;i++){
      const at=i/4096,desired=rampColor(r,r.min+at*(r.max-r.min))
      const f=(rampResolution-1)*at,k=Math.min(rampResolution-2,Math.floor(f))
      for(let c=0;c<3;c++){
        const actual=255*(half(row[4*k+c])*(1-(f-k))+half(row[4*k+c+4])*(f-k))
        assert.ok(Math.abs(actual-parseInt(desired.slice(1+2*c,3+2*c),16))<.64)
      }
    }
  }
})
test('differently sized ramps keep localized colors close to each mix endpoint',()=>{
  const a=resolve({colorRamp:{min:0,max:1,axis:'depth',mode:'linear',stops:[
    {at:0,color:'#000000'},{at:.03,color:'#ff0000'},{at:1,color:'#000000'}]}})
  const b=resolve({colorRamp:{min:0,max:1,axis:'depth',mode:'linear',
    stops:[0,.31,.66,1].map(at=>({at,color:'#000000'}))}})
  for(const ramp of [blendWater(a,b,.01,'finish'),blendWater(b,a,.99,'finish')]){
    const red=rampColor(ramp.colorRamp,.03)
    assert.ok(parseInt(red.slice(1,3),16)>223,red)
  }
})
