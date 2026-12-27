import test from 'node:test'
import assert from 'node:assert/strict'
import {recipe} from '../src/catalog.js'
import {climate,spectrum} from '../src/surface.js'
import {pose,voyage,waterplane} from '../src/maritime.js'
import {advance,makeBody} from '../src/dynamics.js'

const sea=(options={})=>climate(recipe('ocean','cinematic','storm',{boat:true,...options}),{weather:{},clock:0},Infinity)
const swell=(k,omega,x=0,z=1,offset=0)=>({
  waves:[x,z,k,.4],phase:[omega,offset],gravity:9.81,drift:0,crestShape:0
})
const at=(cfg,field,t=0,length=28)=>waterplane(cfg,field,t,0,0,0,length,length*8.38/28)
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' differs from '+b)

test('A hull follows long waves, rejects short chop and responds to wave direction',()=>{
  const cfg=sea()
  const risingBow=at(cfg,swell(.01,0))
  near(risingBow.roll,0)
  assert.ok(risingBow.pitch>.0039&&risingBow.pitch<.0041)
  const starboard=at(cfg,swell(.1,0,1,0)),port=at(cfg,swell(.1,0,-1,0))
  near(starboard.pitch,0)
  near(starboard.roll,-port.roll)
  assert.ok(starboard.roll>.035)
  const crest=k=>swell(k,0,0,1,Math.PI/2)
  assert.ok(at(cfg,crest(.004)).y>.399)
  assert.ok(Math.abs(at(cfg,crest(1.2)).y)<.04)
  assert.ok(at(cfg,crest(1.2),0,2).y>.28)
})

test('Encounter frequency controls the lag and higher stability damps roll',()=>{
  const cfg=sea(),crossing=swell(.16,1,1,0)
  // At a downward zero crossing the lagging hull is still above mean level.
  assert.ok(at(cfg,crossing).y>0)
  let loose=0,stable=0
  for(let i=0;i<48;i++){
    const t=i*Math.PI/24
    loose+=at({...cfg,stability:.25},crossing,t).roll**2
    stable+=at({...cfg,stability:3},crossing,t).roll**2
  }
  assert.ok(stable<loose*.5)
  const following=swell(.12,.72)
  following.userWake={state:{speed:6}}
  const first=at(cfg,following)
  for(const t of [1,3.4,10]){
    const ride=waterplane(cfg,following,t,0,6*t,0,28,8.38)
    near(ride.y,first.y)
    near(ride.pitch,first.pitch)
  }
})

test('Draft, disabled physics, deterministic seeking and no feedback from the trawler wake',()=>{
  const cfg=sea({shipSpeed:5.8,draft:1.4}),field=spectrum(cfg)
  const pilot=voyage()
  pilot.advance(cfg,field,9)
  const shot=pose(cfg,field,9)
  pose(cfg,field,1)
  pose(cfg,field,39)
  assert.deepEqual(pose(cfg,field,9),shot)
  const off={...cfg,physics:'off'}
  const fixed=pose(off,field,12)
  assert.deepEqual(fixed,pose(off,field,17))
  near(fixed.origin[1],-1.4)
  near(fixed.basis[4],1)
  const flat={...cfg,height:0},calm=spectrum(flat)
  pilot.advance(flat,calm,1)
  const underPower=pose(flat,calm,10)
  const load=flat.shipSpeed**2/(flat.gravity*14)
  near(underPower.origin[1],-1.4-.17*load)
  assert.ok(underPower.basis[7]>0&&underPower.basis[7]<.013)
  assert.deepEqual(pose({...flat,wakeStrength:0},{...calm,wakeStrength:0},10),underPower)
  pilot.advance({...flat,shipSpeed:0},calm)
  near(pose(flat,calm,10).origin[1],-1.4)
  near(pose(flat,calm,10).basis[4],1)
})

test('A local splash rocks a small hull and leaves no residual offset',()=>{
  const cfg=sea(),field=swell(0,0)
  field.impacts=Float32Array.of(.55,1.2,0,1)
  const hit=at(cfg,field,.18,4)
  assert.ok(Math.abs(hit.roll)>.001)
  field.impacts[0]*=-1
  near(at(cfg,field,.18,4).roll,-hit.roll)
  near(at(cfg,field,4.1,4).roll,0)
})

test('Physical float drag follows vertical water velocity without adding current speed twice',()=>{
  function velocity(sign,current){
    const cfg=sea({density:1000,bodyDensity:500,current,wind:90})
    const body=makeBody('ball',0,0,cfg)
    body.y=0
    const field=swell(.2,1.4+current*.2,1,0,sign>0?Math.PI:0)
    advance(body,cfg,field,0,.01,()=>{})
    return body.vy
  }
  assert.ok(velocity(1,0)>0)
  near(velocity(1,0),-velocity(-1,0))
  near(velocity(1,0),velocity(1,1.2))
})
