import {test} from 'node:test'
import assert from 'node:assert/strict'
import {timelineFrame,timelineKeys} from '../src/index.js'
import {resolve,climate,ranges,waveChange,spectrum} from '../src/surface.js'
import {resetTimeline,timelineDriver,advanceTimeline} from '../src/timeline.js'

const state=()=>({weather:{},clock:0})
const pair=(key,left,right,ease)=>({key,points:[{time:0,value:left,ease},{time:8,value:right}]})
const clip=(...tracks)=>({duration:8,tracks})
const height=pair('height',0,1)
const frame=(...tracks)=>timelineFrame(clip(...tracks),2)

test('editing a running ping-pong clip keeps the return direction across retiming',()=>{
  const env=state()
  const s=resolve({timeline:clip(height)})
  advanceTimeline(s,env,28,ranges)
  const next=resolve({timeline:{...clip(height),duration:16}})
  resetTimeline(env,s,next)
  const driver=timelineDriver(()=>next,env,()=>{})
  assert.equal(driver.timelineTime,8)
  advanceTimeline(next,env,1,ranges)
  assert.equal(driver.timelineTime,7)
  const loop=resolve({timeline:{...clip(height),duration:16,mode:'loop'}})
  resetTimeline(env,next,loop)
  assert.equal(env.sequenceTime,7)
})

test('timeline is immutable, sparse, JSON-safe and opt-in',()=>{
  const input=clip(pair('deep','#000000','#ffffff'),{...height,muted:true})
  const {timeline}=resolve({timeline:input})
  input.tracks[0].points[0].value='#722823'
  assert.ok(Object.isFrozen(timeline.tracks[1].points[1]))
  assert.equal(timeline.mode,'pingpong')
  assert.deepEqual(timeline,resolve({timeline:JSON.parse(JSON.stringify(timeline))}).timeline)
  assert.deepEqual(timelineFrame(timeline,4),{deep:'#bababa'})
  assert.equal(resolve().timeline,null)
  assert.equal(resolve({timeline:null},resolve({timeline})).timeline,null)
  assert.equal(resolve({timeline}).timeline,timeline)
  assert.ok(timelineKeys.includes('hour')&&timelineKeys.includes('shortWaves'))
  assert.ok(!timelineKeys.includes('speed')&&!timelineKeys.includes('quality')&&!timelineKeys.includes('wind'))
})

test('key easing belongs to the outgoing segment, clamps ends and takes the short arc',()=>{
  assert.deepEqual(frame(height,pair('chop',0,1,'linear'),pair('haze',0,1,'hold'),
    pair('foam',0,1,'easeIn'),pair('storm',0,1,'easeOut'),pair('bearing',170,-170,'linear')),
    {height:.15625,chop:.25,haze:0,foam:.0625,storm:.4375,bearing:175})
  const s=clip({key:'ink',points:[{time:1,value:0,ease:'hold'},{time:3,value:1},{time:5,value:.4}]})
  assert.deepEqual([0,1,2.9,3,4,8].map(t=>timelineFrame(s,t).ink),[0,0,0,1,.7,.4])
  assert.equal(frame({key:'height',points:[{time:3,value:.3}]}).height,.3)
})

test('timeline blocks unsafe data, unbounded clips, unsupported properties and unordered points',()=>{
  for(const obj of [false,0,{},[],{...clip(),tracks:Array(1)},clip({key:'height',points:[]}),
    clip({...height,extra:2}),clip({...height,key:'waveSeed'}),clip({...height,key:'__proto__'}),
    clip({...height,points:height.points.slice().reverse()}),clip(height,height),
    clip({...height,points:Array(65).fill({time:0,value:1})}),clip({...height,muted:1}),
    clip(pair('hour',-1,2)),clip(pair('skyTop','#abc','#ffffff')),
    clip(pair('height',NaN,1)),clip(pair('chop',0,1.2)),clip(pair('steps',2,2.1)),
    clip(pair('height',0,1,'cubic')),{...clip(),duration:0},{...clip(),duration:601},
    {...clip(height),duration:7},{...clip(),mode:'random'},{...clip(),enabled:'no'}])
    assert.throws(()=>resolve({timeline:obj}))
  for(const t of [NaN,Infinity,-1,8.1])assert.throws(()=>timelineFrame(clip(height),t))
})

test('loop, ping-pong, once, seek, mute, replay and rescale use a separate clock',()=>{
  const env=state()
  let s=resolve({timeline:clip(height)})
  const tick=dt=>advanceTimeline(s,env,dt,ranges)?.height
  const driver=timelineDriver(()=>s,env,()=>tick(Infinity))
  assert.equal(tick(Infinity),0)
  assert.equal(tick(12),.5)
  assert.equal(tick(4),0)
  driver.seekTimeline(4)
  assert.equal(driver.timelinePlaying,false)
  assert.equal(tick(12),.5)
  const next=resolve({timeline:{...clip(pair('height',0,1)),duration:16,mode:'once'}})
  resetTimeline(env,s,next)
  s=next
  assert.equal(driver.timelineTime,8)
  driver.playTimeline()
  assert.equal(tick(9),1)
  assert.equal(driver.timelinePlaying,false)
  driver.playTimeline()
  assert.equal(driver.timelineTime,0)
  assert.throws(()=>driver.seekTimeline(-1))
  s=resolve({timeline:{...clip(height),mode:'loop'}})
  assert.equal(tick(20),.5)
  s=resolve({timeline:{...clip(height),enabled:false}})
  assert.equal(tick(2),undefined)
  assert.equal(driver.playTimeline(),false)
})

test('timeline affects weather, day cycle and the underlying wave field while neutral stays unlit',()=>{
  const timeline=clip(pair('hour',6,18),pair('rain',0,1),pair('storm',0,1),pair('swellBalance',0,2))
  const s=resolve({scene:'ocean',weather:'clear',hour:9,cycle:30,height:.2,windResponse:1,stormSwell:1,timeline})
  const env=state()
  env.clock=9
  const a=climate(s,env,Infinity),b=climate(s,env,4)
  assert.equal(a.hour,6)
  assert.equal(b.hour,12)
  assert.equal(b.sun,s.sunPeak)
  assert.equal(b.rain,.5)
  assert.ok(b.height>a.height)
  assert.ok(waveChange(a,b))
  assert.notDeepEqual(spectrum(a).waves,spectrum(b).waves)
  assert.ok(!waveChange(a,{...a,deep:'#222222',opacity:0,absorbRed:1,skyTop:'#111111'}))
  for(const key of ['swellBalance','shortWaves','windPeak','fftEnergy','stormSwell','foamLife','wakeStrength'])
    assert.ok(waveChange(a,{...a,[key]:a[key]+.1}))
  const neutral=climate({...s,mode:'plain'},env,0)
  assert.equal(neutral.rain,0)
  assert.equal(neutral.storm,0)
  assert.equal(s.height,.2)
})
