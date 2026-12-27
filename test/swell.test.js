import test from 'node:test'
import assert from 'node:assert/strict'
import {windMap} from '../src/world.js'
import {recipe} from '../src/catalog.js'
import {climate,sample,spectrum,waveCount,rad} from '../src/surface.js'

// These are exact identities of the analytical wave train. The gridded
// generator has its own dispersion, slope, wrap and energy tests.
const ocean=(style,condition,extra={})=>
  climate(recipe('ocean',style,condition,{waveModel:'standard',...extra}),{clock:0,weather:{}},Infinity)

test('Offshore storms add swell energy without moving the phase origin',()=>{
  for(const style of ['natural','cinematic']){
    const calm=spectrum(ocean(style,'gold')),storm=spectrum(ocean(style,'storm'))
    assert.deepEqual(storm.phase,calm.phase)
    assert.equal(storm.waves.length,4*waveCount)
    let bound=0
    for(let i=0;i<storm.waves.length;i+=4){
      assert.deepEqual(storm.waves.slice(i,i+3),calm.waves.slice(i,i+3))
      assert.ok(storm.waves[i+3]>calm.waves[i+3])
      bound+=storm.waves[i+2]*storm.waves[i+3]*storm.drift
    }
    assert.ok(bound<1)
    const amplification=i=>storm.waves[i*4+3]/calm.waves[i*4+3]
    assert.ok(amplification(0)>amplification(waveCount-1))
  }
})

test('A current translates crossing waves together along the wind axis',()=>{
  const wind=32,current=-1.23
  for(const style of ['natural','cinematic']){
    const still=spectrum(ocean(style,'storm',{wind,current:0}))
    const flow=spectrum(ocean(style,'storm',{wind,current}))
    for(const t of [.5,4,15]){
      const x=8-current*t*Math.sin(wind*rad),z=13-current*t*Math.cos(wind*rad)
      const a=sample(still,x,z,t),b=sample(flow,8,13,t)
      assert.ok(Math.abs(a.height-b.height)<.00001)
    }
  }
})

test('Offshore height and normals agree with direct parametric displacement',()=>{
  for(const style of ['natural','cinematic']){
    const field=spectrum(ocean(style,'storm'))
    const {waves,phase,drift,crestShape}=field
    for(let i=0;i<120;i++){
      const u=2.79*i-40,v=.89*i+5,t=i*.57
      let x=u,z=v,y=0
      for(let j=0;j<waves.length;j+=4){
        const [a,b,k,h]=waves.subarray(j,j+4)
        const angle=k*(u*a+v*b)+phase[j/2+1]-t*phase[j/2]
        x+=drift*h*a*Math.cos(angle)
        z+=drift*h*b*Math.cos(angle)
        y+=h*Math.sin(angle)-h*Math.min(.14,crestShape*k*h)*Math.cos(2*angle)
      }
      const point=sample(field,x,z,t)
      assert.ok(point.converged)
      assert.ok(Math.abs(point.height-y)<.00001)
      for(const [axis,dx,dz] of [[0,.001,0],[2,0,.001]]){
        const rise=sample(field,x+dx,z+dz,t).height-sample(field,x-dx,z-dz,t).height
        assert.ok(Math.abs(rise/.002+point.normal[axis]/point.normal[1])<.003)
      }
    }
  }
})

test('Seeded offshore waves keep their dispersion and energies through quality and weather edits',()=>{
  for(const style of ['natural','cinematic']){
    const get=edits=>spectrum(ocean(style,'storm',edits))
    const base=get({waveSeed:781,quality:'low'})
    const other=get({waveSeed:42,quality:'high'})
    const replay=get({waveSeed:781,quality:'high',gustiness:0,mist:0})
    assert.deepEqual(base.waves,other.waves)
    assert.deepEqual(replay.phase,base.phase)
    for(let i=0;i<waveCount;i++){
      assert.equal(base.phase[2*i],other.phase[2*i])
      assert.notEqual(base.phase[2*i+1],other.phase[2*i+1])
      if(i>0)assert.ok(base.waves[4*i+2]>base.waves[4*i-2], 'mesh fade requires sorted wave numbers')
    }
    assert.notEqual(sample(base,2,10,1.5).height,sample(other,2,10,1.5).height)
    for(const patch of [{waveSeed:1.4},{waveSeed:1000},{gustiness:1.51},{mist:-.1}])assert.throws(()=>get(patch),RangeError)
  }
})

test('Short wind band has two centred quadrature gradients and directional spread',()=>{
  const map=windMap()
  assert.equal(map,windMap())
  assert.equal(map.length,128*128*4)
  const energy=[]
  for(let j=0;j<4;j++){
    let sum=0,power=0
    for(let i=j;i<map.length;i+=4){
      const value=map[i]/255-.5
      sum+=value
      power+=value*value
    }
    assert.ok(Math.abs(sum/(128*128))<.001)
    assert.ok(power>1)
    energy.push(power)
  }
  assert.ok(energy[1]>energy[0]*2)
  for(let i=0;i<2;i++)assert.ok(Math.abs(energy[i+2]/energy[i]-1)<.01)
})
