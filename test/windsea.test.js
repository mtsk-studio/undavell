import test from 'node:test'
import assert from 'node:assert/strict'
import {recipe, oceanLooks, waterTools, waterPatch} from '../src/index.js'
import {activeWaveModel, sample, spectrum, resolve, climate} from '../src/surface.js'
import {divePoints, lensEdge} from '../src/dive.js'
import {basinGrid, depthAt, coveShore} from '../src/bathymetry.js'
import {wakeTrails, trailMap} from '../src/trails.js'
import {voyage} from '../src/maritime.js'

const live=s=>climate(s,{clock:0,weather:{}},Infinity)
test('Wind sea and Stormlight keep both FFT bands, Gerstner drift and grouped crests across tiers',()=>{
  for(const look of [oceanLooks.windsea,oceanLooks.stormlight]){
    for(const quality of ['low','balanced','high','ultra']){
      const cfg=recipe('ocean',look.style,'storm',{...look,quality})
      const day=live({...cfg,weather:'clear'}),storm=live(cfg)
      const field=spectrum(storm),calm=spectrum(day,field)
      assert.equal(activeWaveModel(day),'fft')
      assert.equal(activeWaveModel({...storm,waveModel:'standard'}),'standard')
      assert.equal(field.fft,calm.fft)
      assert.ok(field.fft.lengths[0]>field.fft.lengths[1])
      assert.ok(field.drift>0&&field.pinch>0&&cfg.waveGroups>0)
      assert.ok(field.rmsSlope>calm.rmsSlope)
      assert.equal(field.fft.size,quality==='low'?32:quality==='balanced'?64:128)
    }
  }
})
test('Clear Wind sea carries crossing slopes and continuous moderate swell',()=>{
  const cfg=recipe('ocean','natural','day',{...oceanLooks.windsea,quality:'balanced',hour:13,boat:false})
  const day=live(cfg),field=spectrum(day)
  // Sample a 109 m by 99 m patch over several phases of the long swell.
  // The slope covariance detects a sea that collapses to parallel rows
  // even if the wind direction or starting phase changes.
  let xx=0,zz=0,xz=0,heights=0,mean=0,count=0
  // Sample each complete frame before advancing the shared FFT.
  const last=new Float64Array(17*21)
  for(const t of [0,5,10,15])for(const dt of [0,.05])for(let j=0;j<17;j++)for(let i=0;i<21;i++){
    const p=sample(field,(i-10)*5.45,1+j*6.17,t+dt)
    assert.ok(p.converged&&p.normal[1]>.7)
    if(dt){
      assert.ok(Math.abs(p.height-last[21*j+i])<.16)
      continue
    }
    last[21*j+i]=p.height
    const sx=p.normal[0]/p.normal[1],sz=p.normal[2]/p.normal[1]
    xx+=sx*sx
    zz+=sz*sz
    xz+=sx*sz
    heights+=p.height*p.height
    mean+=p.height
    count++
  }
  const significant=4*Math.sqrt(heights/count-(mean/count)**2)
  const anisotropy=Math.hypot(xx-zz,2*xz)/(xx+zz)
  assert.ok(significant>.55&&significant<1.2)
  assert.ok(anisotropy<.6)
  // Optical adjustments must preserve displacement and hull sampling.
  const matte=spectrum(live({...cfg,reflection:0,slopeMask:0,glitter:0,roughness:1.6}))
  assert.deepEqual(sample(field,-18,57,4),sample(matte,-18,57,4))
  assert.deepEqual(waterPatch(JSON.stringify(cfg),'scene'),cfg)
})

test('Phillips alignment rebuilds the spectrum deterministically without changing the carrier phases',()=>{
  const a=live(recipe('ocean','natural','day',{...oceanLooks.windsea,windAlignment:0,quality:'balanced'}))
  const f=spectrum(a),g=spectrum({...a,windAlignment:1},f)
  assert.notEqual(g.fft,f.fft)
  assert.deepEqual(g.phase,f.phase)
  const original=f.fft.update(2)
  const changes=g.fft.update(2).some((x,i)=>Math.abs(x-original[i])>1e-4)
  assert.ok(changes)
  assert.ok(g.fft.update(2).every(Number.isFinite))
})
test('Kelvin and narrow pressure fields agree with a host hull in the cove and respond to speed',()=>{
  const c=recipe('cove','natural','day',{height:0,boat:false})
  const v=voyage(),x=3.45+23/Math.sqrt(8),z=-31
  v.setWake({x:0,z:0,heading:0,length:28,speed:7})
  const probe=k=>{
    const f=spectrum({...c,kelvinWake:k})
    v.advance(c,f)
    return sample(f,x,z,1).height
  }
  assert.ok(Math.abs(probe(1))>.002)
  assert.ok(Math.abs(probe(0))<1e-5)
  v.setWake(null)
  assert.equal(probe(1),0)
})
test('Kelvin diverging ridges fade separately from the trail of a moving point',()=>{
  const cfg=recipe('cove','natural','day',{wakeTrail:1,wakeDuration:6,current:0})
  const tracks=wakeTrails(()=>true,()=>0),field={}
  const pos={x:0,z:0}
  tracks.add(pos)
  tracks.sync(cfg,field)
  for(let i=0;i<31;i++){pos.z+=.24;tracks.step(.05,field,[])}
  const channel=n=>trailMap(field,'balanced').data.some((v,i)=>i%4===n&&v>0)
  assert.ok(channel(0)&&channel(2))
  tracks.sync({...cfg,kelvinWake:0},field)
  assert.ok(channel(0)&&!channel(2))
  tracks.step(7,field,[])
  assert.equal(trailMap(field,'balanced'),null)
})
test('Lens edge follows the local wave and roll, independent of absolute height',()=>{
  const plane=lensEdge((x,z)=>4+.2*x+.1*z,0,0,4,[0,0,1],[1,.3,0],[0,1,0],[1,.6])
  assert.ok(Math.abs(plane.edge[0]+.045)<1e-6)
  assert.ok(Math.abs(plane.edge[2]-.135)<1e-6)
  assert.equal(plane.rollSlope,.3)
  assert.deepEqual(plane.vertical,[0,.6])
})
test('Shore, vents, lamp and wake controls survive export, with separate particle budgets',()=>{
  const s=recipe('cove','cinematic','day',{wakeGlow:.41,kelvinWake:.27})
  const g=basinGrid(s)
  assert.ok(coveShore(-43,35)<0&&coveShore(-3,35)>0)
  assert.equal(depthAt(s,g,-43,35),0)
  assert.ok(depthAt(s,g,-19,35)<depthAt(s,g,-3,35))
  for(const key of ['windAlignment','kelvinWake','wakeGlow','diveLamp','bubblePlume']){
    assert.ok(waterTools[key])
    assert.equal(waterPatch(JSON.stringify(s))[key],s[key])
    assert.throws(()=>resolve({[key]:-1}),RangeError)
  }
  const count=quality=>divePoints({...s,particles:0,quality})
  assert.ok(count('low')>0&&count('low')<count('balanced')&&count('balanced')<count('high')&&count('high')<count('ultra'))
  assert.equal(divePoints({...s,bubblePlume:0,particles:0}),0)
})
