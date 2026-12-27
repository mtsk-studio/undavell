import test from 'node:test'
import assert from 'node:assert/strict'
import {voyage,islandContact,clearArm} from '../src/maritime.js'
import {recipe} from '../src/catalog.js'
import {spectrum} from '../src/surface.js'

function fixture(land=false){
  const cfg=recipe('ocean','cinematic','gold',{boat:true,heading:0,land,shipSpeed:0})
  const field=spectrum(cfg),pilot=voyage()
  const frame=dt=>({...pilot.advance(cfg,field,dt)})
  const command=input=>pilot.helm(input,cfg)
  return {cfg,field,pilot,frame,command,initial:frame(0)}
}

test('Helm accelerates, turns and coasts with stable substeps',()=>{
  const a=fixture(),b=fixture()
  for(const sim of [a,b])sim.command({view:'bridge',throttle:.55,rudder:.5})
  assert.equal(a.frame(0).turnRate,0)
  const early=a.frame(1)
  assert.ok(early.speed>0&&early.speed<2)
  let result
  for(let i=0;i<7;i++)result=a.frame(1)
  for(let i=0;i<480;i++)b.frame(1/60)
  assert.deepEqual(result,b.frame(0))
  assert.ok(result.turnRate>0&&result.heading>0&&result.x>a.initial.x)
  assert.ok(result.speed>4&&result.speed<=6.6)
  a.command({throttle:0,rudder:0})
  const coast=a.frame(1)
  assert.ok(coast.speed>0&&coast.speed<result.speed)
  const stopped=a.frame(45)
  assert.equal(stopped.speed,0)
  assert.equal(stopped.turnRate,0)
  a.command(null)
  assert.deepEqual(a.frame(0),a.initial)
})

test('Cruise takes over smoothly and full lock allows a complete turn either way',()=>{
  for(const rudder of [-1,1]){
    const {frame,command,pilot}=fixture(true)
    command({throttle:1,rudder})
    const previous=frame(7)
    command({manual:false})
    assert.deepEqual(frame(0),previous)
    assert.equal(pilot.navigation.rudder,0)
    frame(2)
    command({manual:true,rudder})
    let v,turn=0,reach=0
    for(let i=0;i<600;i++){
      v=frame(.1)
      turn=Math.max(turn,rudder*v.heading)
      reach=Math.max(reach,rudder*v.x)
      assert.equal(islandContact(v.x,v.z,v.heading),null)
    }
    assert.ok(turn>350&&reach>65)
    assert.equal(v.finished,false)
    assert.ok(v.speed>8)
  }
})

test('Both shores stop the bow, leave the seaward camera clear and allow steering away',()=>{
  for(const heading of [-22,29]){
    const cfg=recipe('ocean','cinematic','storm',{boat:true,heading,shipSpeed:8})
    const pilot=voyage(),field=spectrum(cfg)
    const advance=()=>{
      const v=pilot.advance(cfg,field,.1)
      assert.equal(islandContact(v.x,v.z,v.heading),null)
      return v
    }
    let hull=pilot.advance(cfg,field)
    pilot.helm({throttle:.8},cfg)
    for(let i=0;i<500;i++)advance()
    assert.ok(hull.speed<1&&hull.z>210)
    const x=hull.x,z=hull.z
    const dx=42*Math.sin(heading*Math.PI/180),dz=42*Math.cos(heading*Math.PI/180)
    assert.ok(clearArm(hull,dx,dz)<.5)
    assert.equal(clearArm(hull,-dx,-dz),1)
    pilot.helm({rudder:-Math.sign(heading)},cfg)
    for(let i=0;i<225;i++)advance()
    pilot.helm({rudder:0},cfg)
    for(let i=0;i<85;i++)advance()
    assert.ok(hull.speed>7&&Math.hypot(hull.x-x,hull.z-z)>45)
    const seek=voyage().advance(cfg,field,55)
    assert.equal(islandContact(seek.x,seek.z,seek.heading),null)
    assert.ok(seek.distance<440)
  }
})

test('Invalid navigation patches are atomic and resetting clears the helm',()=>{
  const {frame,pilot,command,initial}=fixture()
  command({view:'deck',throttle:.4})
  const prior={...pilot.navigation}
  for(const input of [{manual:1},{view:'invalid'},{rudder:NaN},{throttle:1.01},{bogus:0}]){
    assert.throws(()=>command(input))
    assert.deepEqual(pilot.navigation,prior)
  }
  frame(2)
  pilot.reset()
  assert.equal(pilot.navigation,null)
  assert.deepEqual(frame(0),initial)
})
