import test from 'node:test'
import assert from 'node:assert/strict'
import {fourier} from '../src/fourier.js'

const base={quality:'balanced',gravity:9.81,bedDepth:42,current:0,wind:0,waveSeed:27,
  scale:1,height:.31,chop:.82,storm:0,shortWaves:1,crossSwell:1,swellBalance:1,
  fftEnergy:1,fftSpread:.58}
function near(actual,expected,tolerance=1e-6){
  assert.ok(Math.abs(actual-expected)<tolerance,`${actual} differs from ${expected}`)
}

// Project an output tile back onto a single travelling cosine and sine.
// This direct sum is independent of the transform plan and random phases.
function mode(sea,band,kx,kz,channel){
  const n=sea.size
  let re=0,im=0
  for(let z=0;z<n;z++)for(let x=0;x<n;x++){
    const theta=2*Math.PI*(x*kx+z*kz)/n
    const v=sea.data[4*((z+band*n)*n+x)+channel]
    re+=v*Math.cos(theta)
    im-=v*Math.sin(theta)
  }
  return [re/(n*n),im/(n*n)]
}
test('Both FFT cascades advance independently with finite-depth dispersion and current',()=>{
  const settings={...base,bedDepth:3.3,current:.74}
  const sea=fourier(settings)
  const t=7.1,dt=.37
  for(const band of [0,1]){
    const k=2*Math.PI*6/sea.lengths[band]
    const omega=Math.sqrt(settings.gravity*k*Math.tanh(k*settings.bedDepth))+k*settings.current
    sea.update(t)
    const [r,i]=mode(sea,band,0,6,0)
    assert.ok(Math.hypot(r,i)>.0001)
    const [cr,ci]=mode(sea,band,0,6,3)
    near(cr,k*settings.chop*r)
    near(ci,k*settings.chop*i)
    sea.update(t+dt)
    const [r1,i1]=mode(sea,band,0,6,0)
    near(r1,r*Math.cos(omega*dt)+i*Math.sin(omega*dt))
    near(i1,i*Math.cos(omega*dt)-r*Math.sin(omega*dt))
  }
})

test('Grid heights retain their energy and the measured 2D slopes match the reported RMS',()=>{
  for(const [quality,n] of [['low',32],['balanced',64],['auto',64],['high',128],['ultra',128]]){
    const sea=fourier({...base,quality})
    assert.equal(sea.size,n)
    const data=sea.update(2.45)
    assert.equal(data.length,n*n*8)
    let sum=0,variance=0,slope=0
    for(let j=0;j<data.length;j+=4){
      sum+=data[j]
      variance+=data[j]**2
      slope+=data[j+1]**2+data[j+2]**2
    }
    near(sum/(2*n*n),0)
    near(Math.sqrt(variance)/n,base.height*Math.hypot(.45,.082))
    near(Math.sqrt(slope)/n,sea.rmsSlope)
    assert.ok(sea.rmsSlope>.07&&sea.rmsSlope<.15)
  }
})

test('Sampling follows the wrapped texture coordinates and sums both cascades',()=>{
  const sea=fourier({...base,wind:72})
  const data=sea.update(16)
  const n=sea.size,x=-.15,z=-.22
  const values=Object.values(sea.sample(x,z))
  for(let channel=0;channel<4;channel++){
    let expected=0
    for(const band of [0,1]){
      const w=-x*n/sea.lengths[band],h=-z*n/sea.lengths[band]
      const at=(i,j)=>data[4*(band*n*n+j*n+i)+channel]
      expected+=(1-w)*((1-h)*at(0,0)+h*at(0,n-1))+w*((1-h)*at(n-1,0)+h*at(n-1,n-1))
    }
    near(values[channel],expected)
  }
  const period=sea.lengths[0]*17
  Object.values(sea.sample(period+x,z-period)).forEach((v,i)=>near(v,values[i]))
})

test('Explicit seeking, weather changes and seed changes reuse isolated buffers correctly',()=>{
  const a=fourier(base),b=fourier({...base,waveSeed:28})
  const bytes=a.update(1.7),copy=bytes.slice()
  assert.notDeepEqual(bytes,b.update(1.7))
  assert.equal(bytes,a.update(1.7))
  assert.equal(a.version,1)
  assert.equal(bytes,a.update(2.8))
  assert.equal(a.version,2)
  assert.notDeepEqual(bytes,copy)
  assert.deepEqual(a.update(1.7),copy)
  const storm={...base,height:.5,chop:1,storm:1}
  assert.deepEqual(a.retune(storm).update(1.7),fourier(storm).update(1.7))
  assert.equal(a.version,4)
  assert.ok(a.rmsSlope>.17)
  for(const off of [{height:0},{fftEnergy:0}]){
    a.retune({...base,...off}).update(1.7)
    assert.ok(bytes.every(v=>v===0))
  }
  a.retune({...base,shortWaves:0}).update(1.7)
  assert.ok(bytes.subarray(bytes.length/2).every(v=>v===0))
  assert.deepEqual(a.retune(base).update(1.7),copy)
})

test('The short-crested directional fan broadens with spread and follows wind direction',()=>{
  function fraction(wind,fftSpread){
    const sea=fourier({...base,wind,fftSpread})
    const data=sea.update(5)
    let horizontal=0,vertical=0
    for(let j=0;j<data.length;j+=4){
      horizontal+=data[j+1]**2
      vertical+=data[j+2]**2
    }
    return horizontal/(horizontal+vertical)
  }
  assert.ok(fraction(0,0)<.08)
  assert.ok(fraction(90,0)>.92)
  assert.ok(fraction(0,1)>.2)
})
