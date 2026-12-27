import test from 'node:test'
import assert from 'node:assert/strict'
import {recipe,scenes,stylePatch,waterTypes,weatherPatch,timePatch} from '../src/catalog.js'
import {activeWaveModel,climate,sample,spectrum,resolve} from '../src/surface.js'
import {oceanGLB} from '../src/mesh.js'
import {waterplane} from '../src/maritime.js'

const weather=cfg=>climate(cfg,{clock:0,weather:{}},Infinity)
const fft=(options={})=>recipe('ocean','fft','day',{quality:'low',...options})

test('FFT is a generator across all four styles and six scenes, including inherited tanks',()=>{
  assert.equal(Object.keys(waterTypes).length,4)
  for(const scene in scenes)for(const style in waterTypes){
    const settings=recipe(scene,style,'day',{waveModel:'fft',mode:'inherit',quality:'low'})
    const serialized=resolve(JSON.parse(JSON.stringify(settings)))
    assert.deepEqual(serialized,settings)
    assert.equal(settings.style,style)
    assert.equal(activeWaveModel(settings),'fft')
    const field=spectrum(weather(settings)),base=spectrum(weather({...settings,waveModel:'standard'}))
    assert.equal(field.fft.size,32)
    const a=sample(field,1,-2,2.41),b=sample(field,1,-2,2.59)
    assert.ok(a.converged&&b.converged&&a.normal.every(Number.isFinite))
    assert.notEqual(a.height,b.height)
    assert.notEqual(a.height,sample(base,1,-2,2.41).height)
    const changed=resolve(stylePatch(settings,'game'),settings)
    assert.equal(changed.waveModel,'fft')
    const gale=resolve(weatherPatch(changed,'day','windy').patch,changed)
    assert.equal(resolve(timePatch(gale,'wind','night').patch,gale).waveModel,'fft')
    const disabled=spectrum(weather({...settings,fftEnergy:0}))
    assert.ok(!disabled.fft)
    assert.deepEqual(disabled,base)
  }
})

test('Automatic chooses from the requested quality and scene only',()=>{
  for(const scene in scenes)for(const style in waterTypes){
    for(const quality of ['low','auto','balanced','high','ultra']){
      const cfg=recipe(scene,style,'storm',{quality})
      assert.equal(cfg.waveModel,'auto')
      const always=quality==='high'||quality==='ultra'
      const expected=always||quality!=='low'&&scene==='ocean'?'fft':'standard'
      assert.equal(activeWaveModel(cfg),expected)
      assert.equal(activeWaveModel({...cfg,area:'tank'}),always?'fft':'standard')
      assert.equal(activeWaveModel({...cfg,fftEnergy:0}),'standard')
      assert.equal(activeWaveModel({...cfg,waveModel:'standard'}),'standard')
    }
  }
})

test('Previous FFT links and JSON become Real-world with FFT selected, old visual recipes keep standard waves',()=>{
  const cfg=recipe('ocean','natural','day',{waveModel:'fft'})
  const {waveModel,...old}=cfg
  assert.equal(resolve(old).waveModel,'standard')
  assert.deepEqual(resolve({...old,style:'fft'}),cfg)
  assert.deepEqual(recipe('ocean','fft','day'),cfg)
  assert.deepEqual(resolve(stylePatch(resolve(old),'fft'),resolve(old)),cfg)
  assert.throws(()=>resolve({waveModel:'noise'}),RangeError)
})

test('Tank fetch scales with its edge and invalidates the plan only on input changes',()=>{
  const cfg=weather(recipe('tank','anime','day',{waveModel:'fft',width:9,length:6}))
  const one=spectrum(cfg),two=spectrum({...cfg,width:15},one)
  assert.notEqual(one.fft,two.fft)
  assert.ok(two.fft.lengths[0]>one.fft.lengths[0])
  assert.equal(spectrum({...cfg,deep:'#030303'},one).fft,one.fft)
})

test('The live water sampler and exported FFT positions and normals agree over a morph',()=>{
  const cfg=fft({current:-.34,waveSeed:91})
  const field=spectrum(weather(cfg))
  const time=2.375,duration=.25,segments=5
  const bytes=oceanGLB(cfg,{time,segments,duration,fps:4,size:21,x:3,z:-8})
  const file=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  const end=20+file.getUint32(12,true)
  const doc=JSON.parse(new TextDecoder().decode(bytes.subarray(20,end)))
  assert.equal(doc.meshes[0].extras.waveModel,'fft')
  const primitive=doc.meshes[0].primitives[0]
  const read=(attrs,key)=>{
    const item=doc.accessors[attrs[key]],view=doc.bufferViews[item.bufferView]
    const offset=end+8+(view.byteOffset||0)+(item.byteOffset||0)
    return Array.from({length:item.count*3},(_,i)=>file.getFloat32(offset+i*4,true))
  }
  const p=read(primitive.attributes,'POSITION'),n=read(primitive.attributes,'NORMAL')
  const dp=read(primitive.targets[0],'POSITION'),dn=read(primitive.targets[0],'NORMAL')
  assert.equal(p.length,3*(segments+1)**2)
  assert.ok(dp.some(v=>Math.abs(v)>.05))
  for(const frame of [0,1])for(let i=0;i<p.length;i+=3){
    const point=sample(field,p[i]+frame*dp[i],p[i+2]+frame*dp[i+2],time+frame*duration)
    assert.ok(point.converged)
    assert.ok(Math.abs(point.height-(p[i+1]+frame*dp[i+1]))<2e-5)
    for(let j=i;j<i+3;j++)assert.ok(Math.abs(point.normal[j-i]-(n[j]+frame*dn[j]))<2e-5)
  }
  assert.equal(field.fft.version,2)
})

test('Boat integration samples spectral water once per instant and retains the physics switch',()=>{
  const cfg=weather(fft())
  const field=spectrum(cfg)
  const pose=(s,t)=>waterplane(s,field,t,1,7,.7,9,3)
  // Isolate the contribution beyond the analytical carrier.
  const carrier=waterplane(cfg,{...field,fft:null},1.7,1,7,.7,9,3)
  const moving=pose(cfg,1.7)
  for(const key of ['y','roll','pitch'])assert.ok(Math.abs(moving[key]-carrier[key])>1e-6)
  assert.deepEqual(moving,pose(cfg,1.7))
  assert.equal(field.fft.version,1)
  assert.notDeepEqual(moving,pose(cfg,2.1))
  assert.equal(field.fft.version,2)
  assert.deepEqual(pose({...cfg,physics:'off'},3),{y:0,pitch:0,roll:0})
  assert.equal(field.fft.version,2)
})

test('Changing sea energy reuses the plan while a new wind direction rebuilds it',()=>{
  const cfg=weather(fft()),first=spectrum(cfg)
  const point=sample(first,-.5,4,2)
  const second=spectrum({...cfg,fftEnergy:1.25},first)
  assert.equal(second.fft,first.fft)
  assert.notDeepEqual(point,sample(second,-.5,4,2))
  assert.equal(second.fft.version,2)
  const third=spectrum({...cfg,wind:-17},second)
  assert.notEqual(third.fft,second.fft)
  assert.notEqual(third.fft.data,second.fft.data)
})
