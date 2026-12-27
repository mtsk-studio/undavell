import test from 'node:test'
import assert from 'node:assert/strict'
import {recipe,oceanLooks,waterPatch,waterTools,stylePatch} from '../src/index.js'
import {resolve,climate,spectrum,sample,waveChange} from '../src/surface.js'
import {waterShader,surfaceFeatures} from '../src/optics.js'
import {windMap,windModes} from '../src/world.js'
import {phaseRemainder} from '../src/fourier.js'
import {gridSampler} from '../src/mesh.js'

const sea=(over={},weather='day')=>climate(recipe('ocean','natural',weather,{
  ...oceanLooks.crossing,quality:'balanced',waveModel:'fft',...over
}),{clock:0,weather:{}},Infinity)

test('Wind packet phase corrections track deep water dispersion and preserve slope power',()=>{
  const modes=windModes(),tau=2*Math.PI
  assert.equal(modes.length,144)
  const before=[],after=[]
  for(const {x,z} of modes){
    const target=Math.sqrt(Math.hypot(x,z)/17)
    const carrier=(1+z/17)/2
    const n=phaseRemainder(x,z)
    assert.ok(Number.isInteger(n)&&Math.abs(n)<16)
    before.push(Math.abs(carrier/target-1))
    after.push(Math.abs((carrier+n/32)/target-1))
  }
  assert.ok(Math.max(...after)<.018)
  assert.ok(Math.max(...before)>10*Math.max(...after))
  const data=windMap(true)
  assert.equal(windMap().length,128*128*4)
  assert.equal(data.length,128*128*4*32)
  assert.equal(windMap(true),data)
  // Check the packed transform against an independent direct summation,
  // including the phase wrap and both horizontal directions.
  for(const t of [0,7,31,32])for(const [u,v] of [[0,0],[27,19],[66,127]]){
    const sum=[0,0,0,0]
    for(const {x,z,weight,phase} of modes){
      const w=tau*phaseRemainder(x,z)/32
      const a=phase+tau*(u*x+v*z)/128-w*t
      const norm=weight/Math.sqrt((2+Math.cos(w))/3)
      const c=norm*Math.cos(a),s=norm*Math.sin(a)
      sum[0]+=x*c;sum[1]+=z*c;sum[2]+=x*s;sum[3]+=z*s
    }
    const offset=((t%32*128+v)*128+u)*4
    sum.forEach((value,i)=>assert.ok(Math.abs(data[offset+i]/255-.5-value)<.002))
  }
})

test('Orbital fields converge toward crests without altering the height spectrum',()=>{
  const plain=spectrum(sea({orbitalChop:0}))
  const sharp=spectrum(sea(),plain)
  assert.notEqual(plain.fft,sharp.fft)
  const prev=plain.fft.update(2.41),tile=sharp.fft.update(2.41)
  assert.equal(tile.length,prev.length*2)
  assert.deepEqual(tile.subarray(0,prev.length),prev)
  let inward=0,pressure=0
  for(let i=0;i<prev.length;i+=4){
    inward+=prev[i+1]*tile[prev.length+i]+prev[i+2]*tile[prev.length+i+1]
    pressure+=prev[i]*prev[i+3]
  }
  assert.ok(inward>0&&pressure>0)
  const frozen=tile.slice()
  sharp.fft.update(9.8)
  assert.deepEqual(sharp.fft.update(2.41),frozen)
  const softer=spectrum(sea({orbitalChop:.51}),sharp)
  assert.equal(softer.fft,sharp.fft)
  const reset=spectrum(sea({orbitalChop:0}),softer)
  assert.deepEqual(reset.fft.update(2.41),prev)
})

test('World-space sample and displaced export grid agree in cross seas and storms',()=>{
  for(const settings of [sea(),sea({},'storm'),sea(oceanLooks.stormlight,'storm'),
    sea(oceanLooks.stormlight,'day'),sea({...oceanLooks.stormlight,waveModel:'standard'},'day'),
    sea({height:.96,scale:.56,shortWaves:1.54,chop:1,fftEnergy:1.52},'storm')]){
    const f=spectrum(settings),mesh=gridSampler(f,12,.49,-3,-3)
    for(const t of [2.4,7.74]){
      const {position:p,normal:n}=mesh(t)
      for(let i=0;i<p.length;i+=3){
        const hit=sample(f,p[i],p[i+2],t)
        assert.ok(hit.converged)
        assert.ok(Math.abs(hit.height-p[i+1])<1e-5)
        assert.ok(hit.normal.reduce((s,x,j)=>s+x*n[i+j],0)>.99999)
      }
    }
  }
})

test('With calm crests disabled the sharp storm ridge releases as the weather clears',()=>{
  const settings=sea({...oceanLooks.stormlight,calmCrests:0},'storm')
  const field=spectrum(settings),fft=field.fft
  assert.ok(fft.ridge[2]>0)
  const grid=gridSampler(field,64,.2,-6,-6)
  const original=grid(3)
  const clear=spectrum({...settings,storm:0},field)
  assert.equal(clear.fft,fft)
  assert.equal(fft.ridge[2],0)
  assert.deepEqual(clear.phase,field.phase)
  assert.deepEqual(gridSampler(spectrum(settings,clear),64,.2,-6,-6)(3),original)
  for(const change of [{crestFocus:0},{orbitalChop:0},{chop:0}]){
    const disabled=spectrum({...settings,...change})
    assert.equal(disabled.fft.ridge[2],0)
    assert.ok(Number.isFinite(sample(disabled,0,0,3).height))
  }
})

test('Empty Open Sea specializes only when neither a hull nor a host wake is present',()=>{
  const cfg=sea({...oceanLooks.stormlight,boat:false},'storm')
  const empty=(s,f)=>waterShader(false,true,false,true,false,surfaceFeatures(s,f))
    .includes('#define UNDAVELL_NO_HULL')
  assert.ok(empty(cfg,{}))
  assert.ok(!empty(cfg,undefined))
  assert.ok(!empty(cfg,{userWake:{state:{speed:0}}}))
  assert.ok(!empty(cfg,{vessel:{}}))
  assert.ok(!empty({...cfg,boat:true},{}))
})

test('The edge filter is reserved for focused crests and stays ready across weather changes',()=>{
  const cfg=sea(oceanLooks.stormlight,'storm')
  const filtered=cfg=>waterShader(false,true,false,true,false,surfaceFeatures(cfg))
    .includes('#define UNDAVELL_FOLD_EDGES')
  assert.ok(filtered(cfg))
  assert.ok(filtered({...cfg,storm:0}))
  for(const change of [{crestFocus:0},{orbitalChop:0},{scene:'cove'},{area:'tank'}]){
    assert.ok(!filtered({...cfg,...change}))
  }
})

test('Crest focus steepens storm silhouettes without overturning the surface',()=>{
  const curvature=crestFocus=>{
    const field=spectrum(sea({...oceanLooks.stormlight,crestFocus},'storm'))
    const grid=gridSampler(field,76,.2,-7,-7),stride=77*3,peaks=[]
    for(const t of [0,3,8]){
      const {position:p,normal:n}=grid(t)
      for(let i=stride+1;i<p.length-stride;i+=3){
        assert.ok(n[i]>0)
        const h=p[i],left=p[i-stride],right=p[i+stride]
        // Measure the drop on either side of local peaks, at a fixed
        // spacing in the wave lattice. Ignore low chop in troughs.
        if(h>.35&&h>left&&h>right)peaks.push(2*h-left-right)
      }
    }
    assert.ok(peaks.length>100)
    peaks.sort((a,b)=>a-b)
    return peaks[peaks.length>>1]
  }
  assert.ok(curvature(1)>1.4*curvature(0))
})

test('Open Sea motion and appearance export separately and older settings retain the lightweight path',()=>{
  const motion=['orbitalChop','rippleDispersion'],finish=['windGrain','rippleCoupling','glintBreakup','crestMix','crestTint']
  const cfg=recipe('ocean','natural','day',oceanLooks.crossing),old={...cfg}
  for(const group of [motion,finish]){
    const scope=group===motion?'motion':'finish'
    const partial=waterPatch(JSON.stringify(cfg),scope)
    for(const k of group){
      assert.ok(waterTools[k])
      assert.equal(partial[k],cfg[k])
      assert.equal(waterPatch(cfg)[k],cfg[k])
      assert.ok(!(k in waterPatch(cfg,scope==='motion'?'finish':'motion')))
      assert.throws(()=>resolve({[k]:k==='crestTint'?'invalid':1.01},cfg))
      delete old[k]
    }
  }
  const restored=resolve(old)
  assert.equal(restored.orbitalChop,0)
  assert.equal(restored.windGrain,0)
  assert.ok(cfg.windGrain>0)
  assert.ok(!waveChange(cfg,{...cfg,windGrain:0}))
  assert.equal(surfaceFeatures(restored)&32,0)
  assert.equal(surfaceFeatures(cfg)&32,32)
  assert.equal(surfaceFeatures({...cfg,area:'tank'}),0)
  assert.equal(surfaceFeatures({...cfg,scene:'cove'}),0)
  assert.ok(!waveChange(cfg,{...cfg,rippleDispersion:0,rippleCoupling:0,crestMix:0,glintBreakup:0}))
  assert.ok(waveChange(cfg,restored))
  const change=resolve(stylePatch(cfg,'anime',{keepMotion:true}),cfg)
  for(const k of motion)assert.equal(change[k],cfg[k])
})
