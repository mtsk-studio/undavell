import test from 'node:test'
import assert from 'node:assert/strict'
import {
  blendWater,oceanLooks,ranges,recipe,stylePatch,timelineFrame,timelineKeys,
  waterPatch,waterTools,waterTypes,weatherPatch
} from '../src/index.js'
import {resolve,waveChange,climate,spectrum,weatherProfiles,sample} from '../src/surface.js'

test('Stormlight preserves the weather, the route and manually edited lighting',()=>{
  const base=recipe('ocean','cinematic','storm',{hour:16.75,boat:false,land:false,heading:140})
  const sea=resolve(stylePatch(base,'cinematic',{condition:'storm',look:'stormlight'}),base)
  const preset=recipe('ocean','cinematic','storm',oceanLooks.stormlight)
  for(const k of ['waveSeed','height','glintScatter','lensBloom','rainStreaks','roughness']){
    assert.equal(sea[k],preset[k],k)
  }
  for(const k of ['weather','hour','boat','land','heading','quality','mode']){
    assert.ok(!(k in oceanLooks.stormlight),k)
    assert.equal(sea[k],base[k],k)
  }
  const locked=resolve(stylePatch(base,'cinematic',{condition:'storm',look:'stormlight',keepMotion:true}),base)
  for(const k of ['waveSeed','height','swellPeriod','shipSpeed','land'])assert.equal(locked[k],base[k])
  const custom=resolve({glintScatter:.47,lensBloom:.14},sea)
  const clear=resolve(weatherPatch(custom,'storm','clear').patch,custom)
  assert.equal(clear.glintScatter,.47)
  assert.equal(clear.lensBloom,.14)
  assert.equal(clear.hour,16.75)
  assert.equal(clear.weather,'clear')
  assert.equal(clear.waveSeed,sea.waveSeed)
  assert.ok(preset.lensBloom>recipe('ocean','cinematic','night').lensBloom)
})

test('Glint scatter travels with the water and lens diffusion stays with the camera',()=>{
  const finish={glintScatter:.85,lensBloom:.56}
  for(const style in waterTypes){
    const {glintScatter,lensBloom,...saved}=recipe('ocean',style,'storm')
    const base=resolve(saved)
    const next=resolve(finish,base)
    assert.equal(waveChange(base,next),false)
    for(const [key,value] of Object.entries(finish)){
      assert.equal(base[key],0)
      assert.ok(waterTools[key][2]&&timelineKeys.includes(key))
      assert.deepEqual(ranges[key],[0,1,.01])
      for(const invalid of [-.01,1.01,Infinity,NaN])assert.throws(()=>resolve({[key]:invalid},base),RangeError)
      const scope=key==='glintScatter'?'finish':'lighting'
      assert.equal(blendWater(base,next,.5,scope)[key],value/2)
      assert.equal(waterPatch(next,'motion')[key],undefined)
    }
    assert.equal(waterPatch(next).glintScatter,.85)
    assert.equal(waterPatch(next).lensBloom,undefined)
    const tracks=Object.entries(finish).map(([key,value])=>({key,points:[{time:0,value:0},{time:2,value}]}))
    const animated=resolve({timeline:{duration:2,mode:'once',tracks}},next)
    assert.deepEqual(waterPatch(JSON.stringify(animated),'scene'),animated)
    const frame=timelineFrame(animated.timeline,1)
    assert.equal(frame.glintScatter,.425)
    assert.equal(frame.lensBloom,.28)
  }
})

const stormlight=recipe('ocean','cinematic','day',{...oceanLooks.stormlight,quality:'balanced',hour:13})
const settle=cfg=>climate(cfg,{clock:0,weather:{}},Infinity)
const changeWeather=weather=>resolve(weatherPatch(stormlight,'day',weather).patch,stormlight)

test('Stormlight retains the swell without isolated spikes beside the ship',()=>{
  const field=spectrum(settle({...changeWeather('storm'),boat:false}))
  // Probe the undisturbed incoming waves at fixed stations in world
  // metres. Allow steep shoulders but reject near-vertical folds and
  // jumps between different solutions of the horizontal displacement.
  let energy=0,steep=0,count=0
  const previous=new Float64Array(176)
  for(let frame=0;frame<52;frame++){
    for(let i=0;i<previous.length;i++){
      const p=sample(field,-12+i%16*1.107,22+Math.floor(i/16)*1.311,4+frame/30)
      assert.ok(p.converged&&p.normal[1]>.49)
      if(frame)assert.ok(Math.abs(p.height-previous[i])<.23)
      if(p.normal[1]<.8)steep++
      previous[i]=p.height
      energy+=p.height*p.height
      count++
    }
  }
  assert.ok(Math.sqrt(energy/count)>.34)
  assert.ok(steep/count>.005&&steep/count<.05)
})

test('The same oblique folds persist at every wind level, with distinct rain and overcast lighting',()=>{
  const states={}
  let field=spectrum(settle(stormlight))
  const {phase,fft}=field
  for(const weather in weatherProfiles){
    const config=changeWeather(weather)
    const live=states[weather]=settle(config)
    field=spectrum(live,field)
    assert.deepEqual(field.phase,phase,weather)
    assert.equal(field.fft,fft)
    assert.ok(fft.ridge[2]>0,weather)
    const a=sample(field,3,11,2),b=sample(field,3,11,2.4)
    assert.ok(a.converged&&b.converged&&a.normal[1]>0&&b.normal[1]>0,weather)
    assert.notEqual(a.height,b.height)
    const night=settle({...config,hour:23})
    assert.equal(night.height,live.height)
    assert.equal(night.foam,live.foam)
    assert.equal(config.calmCrests,stormlight.calmCrests)
  }
  const {clear,breeze,windy,overcast,rain,storm}=states
  for(const k of ['height','foam']){
    assert.ok(clear[k]<breeze[k]&&breeze[k]<windy[k]&&windy[k]<storm[k],k)
    assert.equal(clear[k],rain[k],k)
  }
  assert.ok(rain.ripples>clear.ripples&&rain.roughness>overcast.roughness)
  assert.ok(overcast.roughness>breeze.roughness&&breeze.roughness>clear.roughness)
  assert.ok(clear.glitter>breeze.glitter&&breeze.glitter>overcast.glitter&&overcast.glitter>rain.glitter)
  const legacy=settle({...changeWeather('storm'),calmCrests:0,calmHeight:1})
  const before=spectrum(legacy),after=spectrum(storm)
  assert.deepEqual(before.waves,after.waves)
  assert.deepEqual(before.fft.ridge,after.fft.ridge)
})

test('Cinematic weather changes retain the fine wave band and restore the approved storm grade',()=>{
  let cfg=stormlight,grade='day'
  const conditions={}
  for(const weather of ['breeze','windy','overcast','rain','storm','clear']){
    const {patch,palette}=weatherPatch(cfg,grade,weather)
    cfg=resolve(patch,cfg)
    grade=palette
    const live=conditions[weather]=settle(cfg)
    assert.ok(live.ripples>=cfg.ripples,weather)
    assert.equal(live.facetResponse,1)
    assert.equal(live.waveSeed,stormlight.waveSeed)
    assert.deepEqual(waterPatch(JSON.stringify(cfg),'scene'),cfg)
    if(weather==='storm'){
      assert.deepEqual(cfg,recipe('ocean','cinematic','storm',{...oceanLooks.stormlight,quality:'balanced'}))
      assert.equal(cfg.mirrorTint,'#ffffff')
      assert.equal(cfg.deep,'#042f3c')
      assert.equal(cfg.glintLimit,.12)
      assert.equal(live.glitter,cfg.glitter)
    }
  }
  assert.deepEqual(cfg,stormlight)
  const {clear,breeze,windy,rain,overcast}=conditions
  assert.ok(clear.ripples<breeze.ripples&&breeze.ripples<windy.ripples)
  assert.ok(clear.glitter>windy.glitter&&windy.glitter>overcast.glitter)
  assert.equal(clear.rain,0)
  assert.ok(rain.rain>0&&rain.height===clear.height&&rain.roughness>clear.roughness)
})

test('Changing sky preserves manually authored Cinematic tints, zero light and foam',()=>{
  const choices={mirrorTint:'#b5d9db',deep:'#122029',shadowTint:'#a0bddc',reflection:0,
    glitter:0,foam:0,crestLight:0,ripples:0,windResponse:0}
  let cfg=resolve(choices,stormlight),grade='day'
  for(const key of ['storm','overcast','clear','breeze','windy','rain']){
    const {palette,patch}=weatherPatch(cfg,grade,key)
    grade=palette
    cfg=resolve(patch,cfg)
    const live=settle(cfg)
    for(const [k,v] of Object.entries(choices)){
      assert.equal(cfg[k],v,key+' '+k)
      assert.equal(live[k],v,key+' live '+k)
    }
  }
})

test('Short ridge detail sharpens light-wind faces without changing storm, phase or range',()=>{
  const fair=settle(stormlight),windy=settle(changeWeather('windy'))
  const front=changeWeather('storm'),storm=settle(front)
  const off=settle({...stormlight,ridgeDetail:0})
  const still=settle({...stormlight,windResponse:0})
  const plainGrade=settle({...stormlight,filmGrade:0})
  for(const key of ['crestFocus','orbitalChop','shortWaves','rippleCoupling','microDetail']){
    assert.ok(fair[key]>windy[key]&&windy[key]>off[key],key)
    assert.equal(storm[key],front[key])
    assert.equal(still[key],off[key])
    assert.equal(plainGrade[key],fair[key])
    const max=ranges[key][1]
    assert.ok(settle({...stormlight,[key]:max-.01})[key]<max)
    assert.equal(settle({...stormlight,[key]:max})[key],max)
    assert.equal(settle({...stormlight,[key]:0})[key],0)
  }
  assert.equal(fair.height,off.height)
  assert.deepEqual(spectrum(fair).phase,spectrum(off).phase)
  assert.ok(waveChange(fair,off))
  const {ridgeDetail,...legacy}=stormlight
  assert.equal(resolve(legacy).ridgeDetail,0)
  assert.equal(waterPatch(stormlight,'motion').ridgeDetail,ridgeDetail)
  assert.equal(settle(recipe('ocean','natural','day')).ridgeDetail,0)
})

test('Stormlight responds continuously to manual and scheduled weather, without changing authored sliders',()=>{
  const custom=resolve({calmCrests:.55,calmHeight:.67,foam:0,glitter:0,crestLight:0},stormlight)
  const state={clock:0,weather:{}}
  const clear=climate(custom,state,Infinity)
  assert.equal(clear.height,custom.height*custom.calmHeight)
  const storm=resolve(weatherPatch(custom,'day','storm').patch,custom)
  const arriving=climate(storm,state,.2)
  assert.ok(arriving.height>clear.height&&arriving.height<settle(storm).height)
  const manual=settle({...storm,weather:'manual',clouds:arriving.clouds,rain:arriving.rain,storm:arriving.storm})
  for(const k of ['roughness','height','glitter','ripples'])assert.equal(arriving[k],manual[k])
  const cycle=settle({...custom,weatherCycle:true,hour:11,weatherTrack:Array(8).fill('rain')})
  for(const k of ['height','roughness','glitter','foam','ripples'])assert.equal(cycle[k],settle({...custom,weather:'rain'})[k])
  assert.equal(settle({...custom,windResponse:0}).height,custom.height)
  for(const cfg of [clear,arriving,manual,cycle])for(const k of ['foam','glitter','crestLight'])assert.equal(cfg[k],0)
  assert.equal(storm.calmCrests,custom.calmCrests)
  assert.equal(storm.calmHeight,custom.calmHeight)
  for(const key of ['calmCrests','calmHeight','ridgeDetail']){
    assert.ok(waterTools[key])
    assert.equal(waterPatch(JSON.stringify(custom),'motion')[key],custom[key])
    assert.equal(blendWater(custom,stormlight,.5,'motion')[key],(custom[key]+stormlight[key])/2)
    for(const invalid of [-.01,1.01])assert.throws(()=>resolve({[key]:invalid},custom),RangeError)
  }
  const {calmCrests,calmHeight,...old}=custom
  assert.equal(resolve(old).calmCrests,0)
  assert.equal(resolve(old).calmHeight,1)
})
