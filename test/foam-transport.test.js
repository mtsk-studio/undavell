import test from 'node:test'
import assert from 'node:assert/strict'
import {recipe,oceanLooks} from '../src/catalog.js'
import {climate,spectrum} from '../src/surface.js'

const ocean=(options={})=>({...climate(recipe('ocean','natural','day',{
  ...oceanLooks.offshore,quality:'balanced',waveModel:'fft'
}),{weather:{},clock:0},Infinity),...options})

test('Each projected foam tap follows the earlier wind field along the drift trajectory',()=>{
  // Counter the wind drift with an equal opposing current. The parcel then
  // stays on a texel, making the earlier FFT a direct reference at every tap.
  for(const quality of ['balanced','high']){
    const cfg=ocean({quality,current:-.13,currentTurn:0,storm:0})
    const {fft,foamPhase}=spectrum(cfg)
    const weights=fft.foamHistory(cfg),now=fft.update(8.5).slice()
    assert.ok(weights instanceof Float32Array&&weights.length===24)
    for(let age=1;age<=3;age++){
      const earlier=fft.update(8.5-age*cfg.foamLife/3)
      for(const band of [0,1]){
        const [c,s,dx,dz]=foamPhase.subarray(4*band)
        const angle=Math.atan2(s,c)*age,co=Math.cos(angle),si=Math.sin(angle)
        const [h,x,z,k]=weights.subarray(band*12+(age-1)*4)
        let projected=0,narrow=0
        for(let i=band*now.length/2;i<(band+1)*now.length/2;i+=4){
          const fit=h*now[i]+x*now[i+1]+z*now[i+2]+k*now[i+3]
          const original=co*now[i+3]+si*(dx*now[i+1]+dz*now[i+2])
          projected+=(fit-earlier[i+3])**2
          narrow+=(original-earlier[i+3])**2
        }
        assert.ok(projected<.55*narrow,quality+' band '+band+' tap '+age)
      }
    }
  }
})

test('Backtracking cancels ambient current even when it crosses the surface wind',()=>{
  const cfg=ocean({current:0,storm:.42})
  const weights=spectrum(cfg).fft.foamHistory(cfg)
  for(const currentTurn of [-81,13,170]){
    const other={...cfg,current:1.63,currentTurn}
    const crossing=spectrum(other).fft.foamHistory(other)
    crossing.forEach((v,i)=>assert.ok(Math.abs(weights[i]-v)<1e-6))
  }
})

test('Storm and chop edits reuse the spectrum without altering earlier foam snapshots',()=>{
  const cfg=ocean({storm:.25})
  const {fft}=spectrum(cfg)
  const initial=fft.foamHistory(cfg),saved=initial.slice()
  assert.equal(fft.foamHistory(cfg),initial)
  const upper=fft.foamHistory({...cfg,storm:.375})
  const mid=fft.foamHistory({...cfg,storm:.3125})
  assert.notDeepEqual(upper,initial)
  mid.forEach((v,i)=>assert.ok(Math.abs(v-(upper[i]+initial[i])/2)<1e-6))
  const half=fft.foamHistory({...cfg,chop:cfg.chop/2})
  half.forEach((v,i)=>assert.equal(v,initial[i]*(i%4===3?1:.5)))
  assert.notDeepEqual(fft.foamHistory({...cfg,foamLife:2}),initial)
  assert.deepEqual(initial,saved)
  assert.deepEqual(fft.foamHistory(cfg),saved)
  assert.equal(fft.version,0)
})

test('No residue from disabled taps, zero chop or silent bands, and finite weights at narrow spreads',()=>{
  for(const options of [{foamLife:0},{chop:0},
    {oceanBand:0,rollerBand:0,windBandGain:0,chopBand:0,rippleBand:0}]){
    const cfg=ocean(options)
    assert.deepEqual(spectrum(cfg).fft.foamHistory(cfg),new Float32Array(24))
  }
  const cfg=ocean({quality:'low',fftSpread:0,crossSwell:.35,wind:0,swellTurn:90,
    scale:.4,foamLife:3,windPeak:2,storm:1})
  assert.ok(spectrum(cfg).fft.foamHistory(cfg).every(Number.isFinite))
})
