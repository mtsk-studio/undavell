import test from 'node:test'
import assert from 'node:assert/strict'
import {recipe,oceanLooks} from '../src/catalog.js'
import {climate,spectrum,sample} from '../src/surface.js'
import {hullProfile,pose,voyage,waterplane} from '../src/maritime.js'
import {halfBeam} from '../src/trawler.js'

const sea=(options={})=>climate(recipe('ocean','natural','day',{
  ...oceanLooks.offshore,quality:'balanced',waveModel:'fft',boat:true,land:false,
  height:.54,chop:.98,shortWaves:1.25,shipSpeed:5.5,...options
}),{weather:{},clock:0},Infinity)
const world=({origin,basis},x,y,z)=>origin.map((p,i)=>p+x*basis[i]+y*basis[3+i]+z*basis[6+i])

test('Each rail meets a passing wave at the water speed minus the local hull speed',()=>{
  const cfg=sea({hullInertia:1})
  const k=.29,omega=1.63,amp=.37,speed=3.1,angle=.46,t=.63
  const field={waves:[1,0,k,amp],phase:[omega,0],drift:0,crestShape:0,userWake:{state:{speed}}}
  const entry=new Float32Array(28),dt=.0001,s=Math.sin(angle),c=Math.cos(angle)
  const ride=(time,out)=>waterplane(cfg,field,time,speed*s*time,speed*c*time,angle,28,8.38,out)
  const before=ride(t-dt),after=ride(t+dt)
  assert.deepEqual(ride(t,entry),ride(t))
  for(let i=0;i<28;i++){
    const side=(i%2?1:-1)*halfBeam[i>>1],z=2*(i>>1)-13
    const rail=h=>h.y+Math.sin(h.pitch)*z+side*Math.sin(h.roll)*Math.cos(h.pitch)
    const theta=k*(s*(speed*t+z)+c*side)-omega*t
    const water=amp*(speed*s*k-omega)*Math.cos(theta)/(1+(.34*k)**2)
    assert.ok(Math.abs(entry[i]-(water-(rail(after)-rail(before))/(2*dt)))<1e-6)
  }
  assert.notEqual(entry[0],entry[1])
  field.userWake.state.speed=omega/(k*s)
  ride(t,entry)
  assert.ok(entry.every(v=>Math.abs(v)<1e-6),'riding the same wave causes no impact')
})

test('Crest response and contact velocities survive FFT seeks without readback or frame history',()=>{
  const cfg=sea({...oceanLooks.crossing,shipSpeed:5.4}),field=spectrum(cfg)
  voyage().advance(cfg,field)
  const v=new Float32Array(28)
  const initial=pose(cfg,field,3,v),saved=v.slice()
  assert.ok(saved.some(x=>Math.abs(x)>.13))
  assert.deepEqual(initial,pose(cfg,field,3))
  assert.notDeepEqual(initial,pose(cfg,{...field,crestShape:0},3))
  pose(cfg,field,24,v)
  assert.deepEqual(initial,pose(cfg,field,3,v))
  assert.deepEqual(v,saved)
  assert.equal(field.fft.version,0)
  pose({...cfg,physics:'off'},field,3,v)
  assert.deepEqual(v,new Float32Array(28))
})

test('A stationary hull lies exactly on a flat sea and a moving hull sees its own bow pressure',()=>{
  const cfg=sea({height:0,shipSpeed:0}),field=spectrum(cfg),pilot=voyage()
  pilot.advance(cfg,field)
  const profile=()=>hullProfile(field,0,pose(cfg,field,0),cfg.draft)
  assert.deepEqual(profile(),new Float32Array(14*4))
  pilot.advance({...cfg,shipSpeed:6},field)
  const moving=profile()
  assert.ok(moving[4*12]>.15&&moving[4*12+1]>.15)
  assert.ok(Math.abs(moving[4*12]-moving[4*12+1])<1e-5)
  assert.ok(moving[4*12+2]<0,'settlement under power')
})

test('Port and starboard probes follow a scaled host boat with yaw, pitch and roll',()=>{
  const cfg=sea({boat:false}),field=spectrum(cfg),pilot=voyage()
  const t=3.2,length=9,beam=3.4,draft=.35
  pilot.setWake({x:7,z:8,speed:4,length,heading:90})
  pilot.advance(cfg,field)
  const transform={origin:[7,-.29,8],basis:[-.0784,.2688,-.96, -.2688,.9216,.28, .96,.28,0]}
  const profile=hullProfile(field,t,transform,draft,length,beam)
  for(let i=0;i<14;i++)for(let j=0;j<2;j++){
    const x=(j?1:-1)*halfBeam[i]*beam/8.38,z=(i-6.5)*length/14
    const [u,y,v]=world(transform,x,draft,z)
    assert.equal(profile[4*i+j],Math.fround(sample(field,u,v,t).height))
    assert.equal(profile[4*i+j+2],Math.fround(y))
  }
  pilot.setWake(null)
  pilot.advance(cfg,field)
  assert.notDeepEqual(hullProfile(field,t,transform,draft,length,beam),profile)
})

test('The contact profile reuses the current spectrum and replays exactly after a seek',()=>{
  const cfg=sea(),field=spectrum(cfg),pilot=voyage()
  const profile=t=>{
    pilot.reset()
    pilot.advance(cfg,field,t)
    field.fft.update(t)
    const version=field.fft.version
    const result=hullProfile(field,t,pose(cfg,field,t),cfg.draft)
    assert.equal(field.fft.version,version)
    return result
  }
  const original=profile(3)
  assert.notDeepEqual(profile(7),original)
  assert.deepEqual(profile(3),original)
})

test('Interpolated waterline beats the 15-wave proxy between stations in steep seas',()=>{
  const cfg=sea(),field=spectrum(cfg),pilot=voyage()
  const {waves,phase}=field
  let legacy=0,interpolated=0,n=0
  for(let frame=0;frame<36;frame++){
    const t=frame/4
    pilot.advance(cfg,field,frame?.25:0)
    const hull=pose(cfg,field,t),profile=hullProfile(field,t,hull,cfg.draft)
    for(let i=0;i<13;i++)for(let j=0;j<2;j++){
      const half=(halfBeam[i]+halfBeam[i+1])*.5
      const [x,,z]=world(hull,j?half:-half,cfg.draft,2*i-12)
      const water=sample(field,x,z,t).height
      let proxy=0
      for(let k=0;k<15;k++){
        const angle=(x*waves[k*4]+z*waves[k*4+1])*waves[k*4+2]+phase[k*2+1]-t*phase[k*2]
        proxy+=waves[k*4+3]*Math.sin(angle)
      }
      const level=(profile[i*4+j]+profile[(i+1)*4+j])*.5
      legacy+=(proxy-water)**2
      interpolated+=(level-water)**2
      n++
    }
  }
  assert.ok(Math.sqrt(interpolated/n)<.1)
  assert.ok(interpolated<legacy*.25)
})
