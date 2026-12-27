import test from 'node:test'
import assert from 'node:assert/strict'
import {recipe,oceanLooks,waterTools,waterPatch,timelineKeys,blendWater} from '../src/index.js'
import {resolve,spectrum,waveChange} from '../src/surface.js'
import {waterMaps} from '../src/bake.js'

const sea=recipe('ocean','natural','day',{...oceanLooks.crossing,waveModel:'fft',quality:'balanced'})

test('Crest focus sharpens the swell without lifting the mean or changing the wind tile',()=>{
  const a=resolve({crestFocus:0},sea),b=resolve({crestFocus:1},sea)
  assert.ok(waterTools.crestFocus)
  assert.equal(waterPatch(b,'motion').crestFocus,1)
  assert.equal(blendWater(a,b,.5,'motion').crestFocus,.5)
  assert.ok(waveChange(a,b))
  const wave=spectrum(a),fft=wave.fft,n=fft.size**2
  const initial=fft.update(1.2).slice()
  assert.equal(spectrum(b,wave).fft,fft)
  const sharper=fft.update(1.2)
  assert.deepEqual(sharper.subarray(4*n,8*n),initial.subarray(4*n,8*n))
  let max=-Infinity,tall=-Infinity,change=0
  for(let i=0;i<n*4;i+=4){
    max=Math.max(max,initial[i])
    tall=Math.max(tall,sharper[i])
    change+=sharper[i]-initial[i]
  }
  assert.ok(tall>max*1.1)
  assert.ok(Math.abs(change/n)<1e-7)
  assert.deepEqual(fft.retune(a).update(1.2),initial)
})

test('Wave variation is an editable motion control, independent of the FFT plan',()=>{
  const {fftVariation,...old}=sea
  const periodic=resolve(old)
  assert.equal(periodic.fftVariation,0)
  assert.ok(fftVariation>0&&waterTools.fftVariation)
  // As with Wave groups, the spatial phase is fixed during playback.
  assert.equal(timelineKeys.includes('fftVariation'),false)
  assert.equal(waterPatch(sea,'motion').fftVariation,fftVariation)
  assert.equal(blendWater(periodic,sea,.5,'motion').fftVariation,.5*fftVariation)
  assert.ok(waveChange(periodic,sea))
  const field=spectrum(periodic)
  assert.equal(field.fft.variation,0)
  assert.equal(spectrum(sea,field).fft,field.fft)
  assert.equal(field.fft.variation,fftVariation)
  for(const scene of ['swamp','tank','cove','falls','oasis']){
    assert.equal(spectrum(recipe(scene,'natural','day',{fftVariation:1,waveModel:'fft'})).fft.variation,0)
  }
})

test('One full FFT tile no longer reproduces the same waves on either axis',()=>{
  const fft=spectrum({...sea,shortWaves:0}).fft
  const L=fft.lengths[0]
  for(const t of [1.7,15.2]){
    fft.update(t)
    for(const [u,v] of [[L,0],[0,L]]){
      let energy=0,cross=0
      for(let i=-18;i<=18;i++)for(let j=-18;j<=18;j++){
        const x=8.51*i,z=7.23*j
        const a=fft.sample(x,z).height,b=fft.sample(x+u,z+v).height
        energy+=a*a+b*b
        cross+=2*a*b
      }
      assert.ok(Math.abs(cross/energy)<.22)
    }
  }
})

test('The phase mapping has positive area and analytical derivatives at negative and positive coordinates',()=>{
  const fft=spectrum({...sea,fftVariation:1}).fft
  const e=.001
  for(let x=-350;x<=350;x+=31)for(let z=-350;z<=350;z+=27){
    const m=fft.domain(x,z)
    assert.ok(m.xx*m.zz-m.xz*m.zx>.48)
    for(const [axis,a,b] of [['x',e,0],['z',0,e]]){
      const hi=fft.domain(x+a,z+b),lo=fft.domain(x-a,z-b)
      for(const key of ['x','z'])assert.ok(Math.abs((hi[key]-lo[key])/(2*e)-m[key+axis])<1e-7)
    }
  }
})

test('Only seamless exports suppress the spatial phase variation',()=>{
  const field=(tile,fftVariation)=>waterMaps({...sea,fftVariation},{tile,time:4,size:60,resolution:16}).frame(0)
  assert.deepEqual(field(true,1),field(true,0))
  assert.notDeepEqual(field(false,1).normal,field(false,0).normal)
})
