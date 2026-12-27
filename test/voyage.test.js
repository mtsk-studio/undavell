import test from 'node:test'
import assert from 'node:assert/strict'
import {voyage,pose} from '../src/maritime.js'
import {recipe} from '../src/catalog.js'
import {climate,rad,resolve,sample,spectrum} from '../src/surface.js'

const ocean=edits=>recipe('ocean','cinematic','gold',{
  land:false,boat:true,heading:0,shipX:3,shipZ:30,shipSpeed:4,...edits
})
function near(actual,expected,tolerance=1e-6){
  assert.ok(Math.abs(actual-expected)<=tolerance,`${actual} should be within ${tolerance} of ${expected}`)
}

test('Open water uses metres, seconds and headings measured clockwise from +Z',()=>{
  for(const heading of [-90,0,35,90,180]){
    const cfg=ocean({heading}),field=spectrum(cfg),pilot=voyage()
    const initial={...pilot.advance(cfg,field)}
    assert.equal(initial.distance,0)
    assert.equal(initial.finished,false)
    for(let i=0;i<20;i++)pilot.advance(cfg,field,.125)
    const {state,frame}=field.vessel
    near(state.distance,10)
    near(state.speed,4)
    near(state.heading,heading)
    near(state.x,cfg.shipX+10*Math.sin(heading*rad))
    near(state.z,cfg.shipZ+10*Math.cos(heading*rad))
    near(frame[0],state.x,5e-6)
    near(frame[1],state.z,5e-6)
    near(frame[2],Math.sin(heading*rad))
    near(frame[3],Math.cos(heading*rad))
    const {origin}=pose(cfg,field,2.5)
    near(origin[0],state.x)
    near(origin[2],state.z)
    pilot.reset()
    assert.deepEqual(pilot.advance(cfg,field),initial)
  }
})

test('Speed and heading edits, disabled physics, and inactive views update the track',()=>{
  const cfg=ocean(),field=spectrum(cfg),pilot=voyage()
  pilot.advance(cfg,field,2)
  const faster=resolve({shipSpeed:7},cfg)
  const progress={...pilot.advance(faster,field,3)}
  near(progress.distance,29)
  near(progress.speed,7)
  for(const patch of [{shipSpeed:0},{physics:'off'}]){
    const stopped=pilot.advance(resolve(patch,faster),field,10)
    assert.deepEqual(stopped,{...progress,speed:0})
  }
  const turn=resolve({heading:90,mode:'current'},faster)
  const before={...pilot.advance(turn,field)}
  near(before.x,progress.x)
  near(before.z,progress.z)
  const after={...pilot.advance(turn,field,1)}
  near(after.heading,90)
  near(after.distance,36)
  near(after.x-before.x,7)
  near(after.z-before.z,0)
  for(const style of ['game','anime','natural','cinematic']){
    const look=resolve({style},turn)
    const position={...pilot.advance(look,field)}
    assert.deepEqual(position,after)
    assert.deepEqual(field.vessel.state,position)
  }
  for(const patch of [{boat:false},{mode:'included'},{mode:'inherit'},{mode:'plain'},{scene:'cove'},{area:'ellipse'}]){
    assert.equal(pilot.advance(resolve(patch,cfg),field,1),null)
    assert.equal(field.vessel,null)
    pilot.advance(cfg,field)
  }
  for(const shipSpeed of [-.1,12.1])assert.throws(()=>resolve({shipSpeed},cfg),RangeError)
})

test('Storm sailing encloses the islands, leaving the passage and turning room open',()=>{
  const cfg=recipe('ocean','cinematic','storm',{heading:0}),field={},pilot=voyage()
  assert.equal(cfg.sailingLimit,300)
  const channel=pilot.advance(cfg,field,1200/cfg.shipSpeed)
  near(channel.distance,1200)
  near(channel.speed,cfg.shipSpeed)
  const far={...pilot.advance(cfg,field,2000)}
  assert.ok(far.z>1450&&far.z<1510)
  assert.equal(far.finished,true)
  assert.equal(far.speed,0)
  assert.deepEqual(pilot.advance(cfg,field,100),far)
  const seek=voyage()
  const time=(far.distance-32)/cfg.shipSpeed+32/cfg.shipSpeed
  const halfway={...seek.advance(cfg,field,time)}
  near(halfway.z,far.z-8)
  near(halfway.speed,cfg.shipSpeed/2)
  const split=voyage()
  for(let i=0;i<120;i++)split.advance(cfg,field,time/120)
  near(split.advance(cfg,field).z,halfway.z)
  const back=pilot.advance({...cfg,heading:180},field,2)
  assert.equal(back.finished,false)
  near(back.z,far.z-2*cfg.shipSpeed)
  const wide=voyage().advance({...cfg,sailingLimit:600},field,2000)
  near(wide.z,far.z+300)
  const diagonal=voyage().advance({...cfg,heading:5},field,2000)
  assert.equal(diagonal.finished,true)
  assert.ok(diagonal.z>1400&&diagonal.z<=far.z+.01)
})

test('At the limit the helm can turn back under power and open water remains unrestricted',()=>{
  const cfg=recipe('ocean','cinematic','storm',{heading:180}),field={},pilot=voyage()
  pilot.advance(cfg,field)
  pilot.helm({manual:true,throttle:1},cfg)
  const stopped={...pilot.advance(cfg,field,70)}
  assert.ok(stopped.finished&&stopped.speed===0)
  assert.ok(stopped.z< -300&&stopped.z>=-320.001)
  pilot.helm({rudder:1},cfg)
  const away=pilot.advance(cfg,field,20)
  assert.ok(!away.finished&&away.speed>3&&away.z>stopped.z+10)
  for(const patch of [{sailingLimit:0},{land:false}]){
    const open=voyage().advance({...cfg,...patch},field,1500)
    near(open.distance,1500*cfg.shipSpeed)
    assert.equal(open.finished,false)
  }
  for(const sailingLimit of [-1,1001])assert.throws(()=>resolve({sailingLimit},cfg),RangeError)
})

test('Rocky islands leave a clear passage and open water on either side',()=>{
  for(const [shipX,heading] of [[40,65],[-40,-65],[-7.5,6],[-7.5,0]]){
    const cfg=ocean({land:true,sailingLimit:0,shipSpeed:6,heading,shipX}),field=spectrum(cfg),pilot=voyage()
    const first={...pilot.advance(cfg,field)}
    near(first.x,shipX)
    for(let i=1;i<=220;i++){
      const ship=pilot.advance(cfg,field,1)
      near(ship.x,shipX+6*i*Math.sin(heading*rad))
      near(ship.z,cfg.shipZ+6*i*Math.cos(heading*rad))
      near(ship.distance,6*i)
      near(ship.speed,6)
      assert.equal(ship.finished,false)
    }
    const seek=voyage().advance(cfg,field,220)
    near(seek.x,first.x+1320*Math.sin(heading*rad))
    near(seek.z,first.z+1320*Math.cos(heading*rad))
    pilot.reset()
    assert.deepEqual(pilot.advance(cfg,field),first)
  }
})

// Evaluate the vertical wake directly in hull coordinates. The independent
// derivative check below uses world X/Z, including both rotations.
function wakeHeight(side,aft,speed){
  if(aft<=0||aft>=60)return 0
  const r=Math.sqrt(side*side+.35**2)-3.45-Math.tan(Math.asin(1/3))*aft
  const train=.092*Math.sin(2.15*r+.18*aft)+.057*Math.sin(1.47*r-.225*aft+.71)
  return Math.min(1,.19*speed)*Math.exp(-.145*r*r)*Math.exp(-.013*aft)*Math.sin(Math.PI*aft/60)*train
}

test('The sampled stern wake follows the rendered frame on both flanks',()=>{
  for(const heading of [-75,0,47,155])for(const shipSpeed of [0,2,9]){
    const cfg=ocean({height:0,shipSpeed,heading}),field=spectrum(cfg)
    voyage().advance(cfg,field,2)
    const [x,z,s,c]=field.vessel.frame
    for(const aft of [-3,4,12,25,43,58,64])for(const sign of [-1,1]){
      const side=sign*(3.83+Math.tan(Math.asin(1/3))*aft)
      const u=x+side*c-(aft+8)*s,v=z-side*s-(aft+8)*c
      const hit=sample(field,u,v,2)
      near(hit.height,wakeHeight(side,aft,shipSpeed),2e-6)
      for(const [axis,dx,dz] of [[0,.0001,0],[2,0,.0001]]){
        const rise=sample(field,u+dx,v+dz,2).height-sample(field,u-dx,v-dz,2).height
        near(-hit.normal[axis]/hit.normal[1],rise/.0002,1e-6)
      }
    }
  }
})

for(const waveModel of ['standard','fft'])test('Wake gradients follow horizontal swell displacement with '+waveModel+' waves',()=>{
  const cfg=ocean({shipSpeed:6,heading:31,height:.65,chop:.93,waveModel})
  const field=spectrum(cfg),bare=spectrum(cfg)
  voyage().advance(cfg,field,4)
  const [x,z,s,c]=field.vessel.frame
  for(const aft of [8,23,37])for(const sign of [-1,1]){
    const side=sign*(3.55+Math.tan(Math.asin(1/3))*aft)
    const u=x+side*c-(8+aft)*s,v=z-side*s-(8+aft)*c
    let px=u,pz=v
    for(let j=0;j<field.waves.length;j+=4){
      const [a,b,k,h]=field.waves.subarray(j,j+4)
      const theta=k*(a*u+b*v)+field.phase[j/2+1]-4*field.phase[j/2]
      px+=field.drift*a*h*Math.cos(theta)
      pz+=field.drift*b*h*Math.cos(theta)
    }
    const point=sample(field,px,pz,4)
    near(point.height-sample(bare,px,pz,4).height,wakeHeight(side,aft,6),3e-6)
    for(const [axis,dx,dz] of [[0,.001,0],[2,0,.001]]){
      // FFT normals interpolate the grid's smooth slope channel. Remove
      // the underlying wave to measure the wake derivative independently.
      const rise=o=>sample(o,px+dx,pz+dz,4).height-sample(o,px-dx,pz-dz,4).height
      const slope=o=>-o.normal[axis]/o.normal[1]
      if(waveModel==='standard')near(slope(point),rise(field)/.002,.003)
      near(slope(point)-slope(sample(bare,px,pz,4)),(rise(field)-rise(bare))/.002,.003)
    }
  }
})

test('Three foam history steps reconstruct waves on the drifting water parcel',()=>{
  for(const style of ['natural','cinematic','game','anime'])for(const condition of ['gold','storm']){
    const cfg=climate(recipe('ocean',style,condition,{wind:27,current:-.7}),{clock:0,weather:{}},Infinity)
    const base=spectrum(cfg)
    for(const foamLife of [0,.25,1.65,3]){
      const field=spectrum({...cfg,foamLife})
      assert.deepEqual(field.phase,base.phase)
      assert.deepEqual(field.waves,base.waves)
      const drift=cfg.current+.13+.23*cfg.storm
      for(let i=0;i<12;i++){
        const [x,z,k]=field.waves.subarray(i*4,i*4+3)
        const [omega,seed]=field.phase.subarray(i*2,i*2+2)
        const [cos,sin]=field.lag.subarray(i*2,i*2+2)
        near(cos*cos+sin*sin,1)
        const phase=k*(x*5+z*10)+seed-omega*7
        let a=Math.sin(phase),b=cos*a+sin*Math.cos(phase)
        for(let step=1;step<=3;step++){
          const age=foamLife*step/3
          const earlierX=5-age*drift*Math.sin(cfg.wind*rad)
          const earlierZ=10-age*drift*Math.cos(cfg.wind*rad)
          near(b,Math.sin(k*(x*earlierX+z*earlierZ)+seed-omega*(7-age)),2e-6)
          ;[a,b]=[b,2*cos*b-a]
        }
      }
    }
  }
})

test('External hulls scale displacement, preserve surface slope and release the wake',()=>{
  const pilot=voyage(),cfg=ocean({height:0,mode:'inherit'}),field=spectrum(cfg)
  for(const length of [2,7,28,56,112]){
    const scale=length/28
    pilot.setWake({x:4,z:26,length,speed:6,heading:90})
    assert.equal(pilot.advance(cfg,field),null)
    const side=10, aft=20
    const x=4-scale*(8+aft),z=26-scale*side
    const hit=sample(field,x,z,2)
    near(hit.height,scale*wakeHeight(side,aft,6),1e-5)
    const rise=(sample(field,x,z+.0001,2).height-sample(field,x,z-.0001,2).height)/.0002
    near(-hit.normal[2]/hit.normal[1],rise,1e-5)
    pilot.advance(resolve({physics:'off'},cfg),field)
    near(sample(field,x,z,2).height,0)
    pilot.setWake(null)
    pilot.advance(cfg,field)
    assert.equal(field.userWake,null)
    near(sample(field,x,z,2).height,0)
  }
  for(const edit of [{length:0},{speed:-1},{x:Infinity},{heading:NaN}]){
    assert.throws(()=>pilot.setWake({x:4,z:2,heading:0,speed:1,...edit}),RangeError)
  }
})
