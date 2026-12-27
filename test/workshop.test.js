import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve,sample,spectrum,climate,timelineFrame} from '../src/surface.js'
import {bioRanges,readRegions,coverage,maskAt,paintAtlas,layerPoint} from '../src/fields.js'
import {readLayers,finishUniforms,bandLimits,nodeLimits,layerInputs,layerOutputs} from '../src/layers.js'
import {flumeField,flumeRanges,flumeDriver,waterFlow} from '../src/flume.js'
import {waterPatch} from '../src/integration.js'
import {ranges,choices,timelineKeys} from '../src/surface.js'
import {hullSections,sectionPlane} from '../src/maritime.js'
import {waveReport} from '../src/layers.js'
import {bakeFlume,readVolume,waterChannel,joinChannel} from '../src/bake.js'
import {wakeTrails} from '../src/trails.js'
import {inlandFeatures} from '../src/optics.js'
import {lightField,glowTime,hasFinish,readLight,sailCourse,lightUniforms} from '../src/bloom.js'

import {waveStudy,readWaveBank,writeWaveBank} from '../studio/effects.js'

test('Wave studies build distinct physical trains on the same neutral surface',()=>{
  const base=resolve({height:0,wind:174,scene:'ocean',style:'natural'})
  const heights=[]
  for(const name of ['calm','crossing','storm']){
    const patch=waveStudy(name,base)
    const model=resolve(patch,base)
    const frozen=readWaveBank(writeWaveBank(model))
    assert.deepEqual(frozen,patch)
    assert.equal(model.gravity,base.gravity)
    assert.ok(model.waveLayers.every(l=>Math.abs(l.direction)<=180))
    heights.push(waveReport(spectrum(model)).significantHeight)
    const tank=waveStudy(name,{...base,area:'tank',width:1,length:1})
    assert.ok(tank.waveLayers[0].height<patch.waveLayers[0].height)
  }
  assert.ok(heights[0]<.05&&heights[1]>.4&&heights[1]<1&&heights[2]>1.5)
  assert.throws(()=>waveStudy('missing',base))
})
test('Band strength animates amplitude independently of phase and never changes another project setting on import',()=>{
  const base=resolve({wind:33,height:.1})
  const study=waveStudy('storm',base)
  const clip={duration:10,tracks:[{key:'bandGain',points:[{time:0,value:0},{time:10,value:2}]}]}
  const values=[0,5,10].map(t=>resolve({...study,...timelineFrame(clip,t)},base))
  assert.deepEqual(values.map(v=>v.bandGain),[0,1,2])
  const fields=values.map(s=>spectrum(s))
  assert.ok(timelineKeys.includes('bandGain'))
  assert.deepEqual(fields[0].phase,fields[2].phase)
  assert.deepEqual(fields[0].waves.slice(48),fields[2].waves.slice(48))
  assert.equal(fields[0].waves[3],0)
  assert.ok(fields[1].waves[3]>0&&fields[1].waves[3]<fields[2].waves[3])
  assert.equal(waterPatch(values[2],'motion').bandGain,2)
  assert.ok(!('bandGain' in waterPatch(values[2],'finish')))
  const file=JSON.parse(writeWaveBank(values[2]))
  assert.deepEqual(readWaveBank(JSON.stringify({...file,gravity:1,scene:'oasis'})),{...study,bandGain:2})
  for(const bad of [{bandGain:-1},{bandGain:3},{waveLayers:[]},{waveLayers:[{height:-1}]},{format:'bad'}])
    assert.throws(()=>readWaveBank(JSON.stringify({...file,...bad})))
})

const wet=()=>true
const dot=(x,z,radius=2)=>({radius,points:[[x,z]]})
const paint=readRegions([{paths:[dot(4,5),dot(10,5)]}])
const make=(patch={})=>resolve({bioEnabled:true,bioLight:'always',...patch})
test('Public sliders and choices accept all endpoints and survive the JSON loader',()=>{
  for(const [key,[low,high,step]] of Object.entries(ranges)){
    for(const x of [low,low+Math.round((high-low)/2/step)*step,high]){
      const actual=resolve({[key]:x})
      assert.equal(actual[key],x,key)
      assert.equal(resolve(JSON.parse(JSON.stringify(actual)))[key],x,key)
    }
  }
  for(const [key,options] of Object.entries(choices)){
    for(const value of options)assert.equal(resolve({[key]:value})[key],value,key)
  }
  assert.ok(timelineKeys.includes('bioGain'))
})
test('Water transfer includes masks, lights and bands while keeping a host world intact',()=>{
  const s=make({regions:paint,waveLayers:[{name:'Long swell'}],finishLayers:[{group:'Mica',input:'noise'}]})
  const d=waterPatch(JSON.stringify(s))
  for(const key of ['regions','waveLayers','finishLayers','bioColor','bioArea','bioEnabled'])assert.deepEqual(d[key],s[key])
  assert.ok(!('land' in d)&&!('boat' in d)&&!('scene' in d))
  assert.ok(!('waveLayers' in waterPatch(s,'finish')))
  const report=waveReport(spectrum(s))
  assert.ok(report.foldMargin>0&&report.bands.length>=3&&report.significantHeight>0)
  assert.ok(report.bands.every(b=>Number.isFinite(b.frequency)))
})
test('A tributary joins the original river, keeping the deeper bed and merging flow zones',()=>{
  const bounds=[-8,-8,8,8],resolution=33
  const main=waterChannel({bounds,resolution,points:[{x:-6,z:0,width:3,depth:3},{x:6,z:0,width:3,depth:3}]})
  const branch={bounds,resolution,points:[{x:0,z:0,width:2,depth:1},{x:0,z:6,width:2,depth:1}]}
  const joined=joinChannel(branch,main)
  const h=(i,j)=>joined.depthPaint.data[i+33*j]
  assert.equal(h(16,16),3)
  assert.equal(h(16,25),1)
  assert.equal(h(26,25),0)
  assert.equal(joined.zones.length,2)
  assert.throws(()=>joinChannel({...branch,bounds:[0,-8,8,8]},main))
})
test('Asymmetric hull cross sections react to independent pitch, heave and roll on physical water',()=>{
  const sections=hullSections([[-3,1],[0,2],[3,.8]],6,2)
  const field=spectrum(make({height:.44,chop:.78}))
  const pose=t=>sectionPlane(field,t,0,0,.2,sections,wet)
  assert.ok(['roll','pitch','y'].every(k=>Number.isFinite(pose(3)[k])&&pose(3)[k]!==pose(4)[k]))
  assert.equal(sectionPlane(field,0,0,0,0,sections,()=>false),null)
  assert.throws(()=>hullSections([[0,2],[-2,1]],6,2))
  assert.throws(()=>hullSections([[0,7],[2,1]],6,2))
})
test('Solver snapshot recovers the same moving volume, resets cleanly and rejects invalid cells',()=>{
  const s=make({flume:true,flumeHead:1.25,flumeLink:.19,flumeVortex:1,flumeFill:1.1})
  const solver=flumeField(s,()=>0)
  solver.update(s,.66)
  const saved=JSON.parse(JSON.stringify(solver.capture()))
  solver.update(s,.2)
  const expected=solver.capture()
  solver.reset()
  solver.restore(saved)
  solver.update(s,.2)
  assert.deepEqual(solver.capture(),expected)
  saved.column[3]=NaN
  assert.throws(()=>solver.restore(saved))
})
test('No effects, atlas, course or history on an unedited surface',()=>{
  const s=resolve(),f={}
  const trails=wakeTrails(wet,()=>0)
  trails.sync(s,f)
  assert.equal(f.trails.light,null)
  assert.equal(hasFinish(s),false)
  assert.equal(paintAtlas(s.regions),null)
  assert.equal(sailCourse({...s,bioDemo:true},1),null)
  assert.deepEqual(trails.snapshot(),{})
})
test('Region paint, rotated lasso, erase, invert, fill and overlap agree on GPU atlas and CPU',()=>{
  const mask=readRegions([{x:20,z:10,turn:-90,scale:2,paths:[
    {closed:true,soft:0,points:[[0,0],[6,0],[6,6],[0,6]]},{...dot(3,3,1),erase:true}]}])
  assert.equal(paintAtlas(mask),paintAtlas(mask))
  for(const [x,z,v] of [[1,1,1],[3,3,0],[8,8,0],[5,5,1]]){
    const p=layerPoint(mask[0],x,z)
    assert.equal(coverage(mask,...p),v)
    assert.equal(maskAt(mask,...p),v)
  }
  for(const [blend,v] of [['max',.6],['intersect',.24],['subtract',.2],['add',1]]){
    const m=readRegions([{fill:.6},{fill:.6,inverted:true,blend},{hidden:true,fill:1}])
    assert.ok(Math.abs(maskAt(m,0,0)-v)<.005)
    assert.ok(Math.abs(coverage(m,0,0)-v)<1e-6)
  }
  assert.throws(()=>readRegions([{}].concat(Array(32).fill({}))))
  assert.throws(()=>readRegions([{paths:[dot(NaN,0)]}]))
  assert.throws(()=>readRegions([{paths:[{closed:true,points:[[0,0]]}]}]))
  assert.throws(()=>readRegions(mask[0].paths))
  assert.throws(()=>{paint[0].paths[0].points[0][0]=30})
})
test('Disturbance in two habitats excludes land, darkness between regions, stationary positions and teleports',()=>{
  const l=lightField((x,z)=>z>0)
  l.sync(make({bioArea:'paint',regions:paint,bioFade:1}))
  const move=x=>{l.begin(.05);l.move('boat',x,5,.4,1,.05,'boat')}
  for(let x=1;x<13;x+=.5)move(x)
  assert.ok(l.marks.some(([x])=>x<5))
  assert.ok(l.marks.some(([x])=>x>9))
  assert.ok(l.marks.every(([x])=>x<=6||x>=8))
  l.reset();move(4);move(4);move(10)
  l.touch(4,-2,1);l.touch(7,5,1)
  assert.equal(l.frame('low'),null)
  move(9.5)
  const f=l.frame('low')
  assert.ok(f.data.some(Boolean))
  assert.equal(f,l.frame('low'))
  assert.equal(l.frame('ultra').size,384)
  l.begin(1)
  assert.equal(l.frame('low'),null)
})
test('Multiple emitters, ID targeting, detached sources and glow-only snapshots',()=>{
  const t=wakeTrails(wet,()=>0),field={}
  const a={x:0,z:0},b={x:0,z:10}
  const settings=make({bioObject:true,wakeTrail:0,bioArea:'follow',bioSource:'tug'})
  t.sync(settings,field)
  const remove=t.add(a,{id:'tug'})
  assert.throws(()=>t.add(a,{id:'tug'}))
  t.add(b,{id:'ferry'})
  const tick=()=>{t.step(.1,field,[]);a.x+=.5;b.x-=.5}
  tick();tick()
  const snapshot=t.snapshot()
  assert.ok(!snapshot.trails&&snapshot.light.length)
  assert.ok(snapshot.light.every(m=>m[1]===0))
  assert.throws(()=>readLight([[0,0]]))
  t.clear();t.restore(undefined,snapshot.light)
  assert.deepEqual(t.snapshot(),snapshot)
  t.sync(make({bioObject:true,wakeTrail:0,bioArea:'whole'}),field)
  tick();tick()
  assert.ok(t.snapshot().light.some(m=>m[1]===10))
  assert.ok(t.snapshot().light.some(m=>m[1]===0))
  remove();t.sync(resolve(),field)
  assert.equal(field.trails.light,null)
})
test('Clock crosses midnight and schedule feather, night-only, always and daylight suppression are distinct',()=>{
  const value=hour=>glowTime(make({hour,bioLight:'schedule',bioOn:18,bioOff:6}),0)
  assert.deepEqual([18,18.25,22,0,5.75,6,13].map(value),[0,.5,1,1,.5,0,0])
  assert.equal(glowTime(make({bioLight:'night'}),0),0)
  assert.ok(glowTime(make({bioLight:'natural'}),0)<.03)
  assert.equal(glowTime(make(),0),1)
})
test('Numeric authoring controls accept both endpoints and the middle, and reject values outside them',()=>{
  for(const [name,limits] of Object.entries({settings:{...bioRanges,...flumeRanges},waveLayers:bandLimits,finishLayers:nodeLimits})){
    for(const [k,[lo,hi,step]] of Object.entries(limits)){
      const get=n=>name==='settings'?resolve({[k]:n})[k]:resolve({[name]:[{[k]:n}]})[name][0][k]
      for(const n of [lo,lo+Math.round((hi-lo)/(2*step))*step,hi])assert.equal(get(n),n,k)
      assert.throws(()=>get(lo-step),undefined,k)
      assert.throws(()=>get(hi+step),undefined,k)
    }
  }
})
test('Every band slider changes the sampled surface at a fixed time and serializes losslessly',()=>{
  const measure=p=>{
    const opt=make({waveLayers:[{name:'Cross',...p}]})
    assert.deepEqual(resolve(JSON.parse(JSON.stringify(opt))).waveLayers,opt.waveLayers)
    const f=spectrum(opt)
    return [0,1,2,3].map(x=>sample(f,x,3,.76).height)
  }
  for(const [k,[min,max]] of Object.entries(bandLimits)){
    const a=measure({[k]:min}),b=measure({[k]:max}),c=measure({[k]:Math.round((min+max)*50)/100})
    assert.notDeepEqual(a,c,k)
    assert.notDeepEqual(b,c,k)
  }
  assert.throws(()=>readLayers(Array(6).fill({}),true))
})
test('Material input/output encodings and disabled nodes survive JSON',()=>{
  for(const input of layerInputs)for(const output of layerOutputs){
    const s=make({finishLayers:[{enabled:false},{input,output,low:'#000000',high:'#ff2200',amount:.75}]})
    const a=finishUniforms(s)
    assert.equal(a.finishCount,1)
    assert.equal(a.finishSpec[0],layerInputs.indexOf(input))
    assert.equal(a.finishSpec[1],layerOutputs.indexOf(output))
    assert.equal(a.finishHigh[3],.75)
    assert.deepEqual(resolve(JSON.parse(JSON.stringify(s))).finishLayers,s.finishLayers)
  }
  assert.throws(()=>readLayers([{input:'unknown'}],false))
})
test('A drain maintains the chosen rate when the shallow rim runs dry and never takes more than is present',()=>{
  const s=resolve({flume:true,flumeHead:0,flumeDrain:6,flumeDepth:.35})
  const f=flumeField(s,(x,z)=>x>0?.0000001:.35,true)
  f.update(s,.05)
  assert.ok(Math.abs(f.stats().removed-.3)<1e-9)
  assert.ok(Math.abs(f.stats().error)<1e-9)
  const shallow=flumeField(s,()=>.000001,true)
  shallow.update(s,.05)
  assert.equal(shallow.stats().volume,0)
  assert.ok(Math.abs(shallow.stats().removed-shallow.stats().initial)<1e-10)
  assert.ok(shallow.capture().column.every(h=>h>=0))
})
test('Finite basin gate, painted island, inlet and outlet conserve water through wetting and drying',()=>{
  for(const link of [0,.5,1]){
    const s=resolve({flume:true,flumeLink:link,flumeFill:2,flumeDrain:.5,flumeVortex:.4,regions:[{kind:'barrier',paths:[dot(-7,7)]}]})
    const f=flumeField(s,()=>1)
    assert.equal(f.at(-7,7).depth,0)
    assert.equal(f.at(888,111).depth,0)
    const h=f.at(3,12).depth
    f.pulse(-4,12,.5);f.update(s,1.25)
    const m=f.stats()
    assert.ok(Math.abs(m.error)<1e-7)
    assert.ok(Math.abs(m.added-2.5)<1e-7)
    if(link)assert.ok(f.at(3,12).depth>h)
    assert.ok(f.surface.data.every((v,k)=>Number.isFinite(v)&&(k%4!==1||v>=0)))
    assert.ok(Number.isFinite(waterFlow({x:0,z:0,foam:0},{flume:f},0,12).x))
  }
  const driver=flumeDriver(()=>0),field={}
  driver(field,resolve({flume:true}));assert.ok(field.flume)
  driver(field,resolve());assert.equal(field.flume,null)
})
test('Bounded water UVF1 bake reproduces first sample, animation, loop and rejects corrupt headers',async()=>{
  const s=resolve({flume:true,flumeLoop:1,flumeLink:.5,flumeFill:2})
  const buffer=await bakeFlume(s),clip=readVolume(buffer)
  assert.equal(clip.count,12)
  assert.equal(clip.frame(0)[0],flumeField(s,()=>0).surface.data[0])
  assert.notDeepEqual(clip.frame(0),clip.frame(.75))
  assert.deepEqual(clip.frame(0),clip.frame(1))
  assert.equal(clip.duration,1)
  const dst=new Float32Array(8192)
  assert.equal(clip.interpolate(1/24,dst),dst)
  const first=clip.frame(0),second=clip.frame(1/12)
  for(let k=0;k<dst.length;k++)assert.equal(dst[k],Math.fround(.5*(first[k]+second[k])))
  assert.deepEqual(clip.interpolate(1,dst,'repeat'),clip.frame(0))
  assert.deepEqual(clip.interpolate(1,dst,'once'),clip.frame(11/12))
  assert.deepEqual(clip.interpolate(1,dst,'pingpong'),clip.frame(10/12))
  assert.deepEqual(clip.interpolate(-1/12,dst),clip.frame(11/12))
  assert.throws(()=>clip.interpolate(.2,clip.frame(0)))
  assert.throws(()=>clip.interpolate(.2,dst,'bad'))
  const broken=buffer.slice(0)
  new Float32Array(broken,32)[1]=-1
  assert.throws(()=>readVolume(broken))
  assert.throws(()=>readVolume(buffer.slice(0,-1)))
  await assert.rejects(bakeFlume({flume:false}))
})

test('Lasso softness matches geometric coverage on horizontal, vertical and sloping shores',()=>{
  for(const turn of [0,34,90,150]){
    const layers=readRegions([{turn,paths:[{radius:1,soft:1,closed:true,points:[[-2,-2],[2,-2],[2,2],[-2,2]]}]}])
    for(const a of [[0,-1.5],[1.5,0],[0,.5],[-2.1,1],[1.65,1.65]]){
      const p=layerPoint(layers[0],...a)
      assert.ok(Math.abs(maskAt(layers,...p)-coverage(layers,...p))<.025)
    }
  }
  for(const scale of [.01,1,100])for(const radius of [.05,80]){
    const layers=readRegions([{scale,paths:[dot(0,0,radius/scale)]}])
    assert.ok(coverage(layers,radius*.49,0)>.98)
    assert.equal(coverage(layers,radius*1.1,0),0)
  }
})
test('Timed fills split the last solver step at the loop, including more than one crossing',()=>{
  for(const duration of [0,.5,15,30]){
    const s=resolve({flume:true,flumeHead:0,flumeLoop:duration,flumeFill:2})
    const f=flumeField(s,()=>1)
    if(duration>1)f.restore({...f.capture(),elapsed:duration-.25})
    f.update(s,1.117)
    const target=duration>1?.867:duration?.117:1.117
    assert.ok(Math.abs(f.stats().elapsed-target)<1e-7)
    assert.ok(Math.abs(f.stats().added-2*target)<1e-7)
    assert.ok(Math.abs(f.stats().error)<1e-7)
  }
})
test('Transition time slows the same clear to storm transition',()=>{
  const results=[.1,4,8].map(weatherEase=>{
    const state={clock:0,weather:{}}
    climate(resolve({weather:'clear'}),state,Infinity)
    return climate(resolve({weather:'storm',weatherEase}),state,1).storm
  })
  assert.ok(results[0]>results[1]&&results[1]>results[2])
})

test('Opening, throttling and closing a gate preserves live flow time and stored volume',()=>{
  const driver=flumeDriver(()=>1),field={}
  const cfg=resolve({flume:true,flumeHead:1.3,flumeFill:.2,flumeLink:0})
  driver(field,cfg,.23)
  const simulation=field.flume,v=simulation.stats().volume
  assert.equal(simulation.at(0,12).depth,0)
  let elapsed=.23
  for(const link of [1,.34,.21,0,1,0]){
    const settings=resolve({flumeLink:link},cfg)
    const prev=simulation.stats()
    driver(field,settings)
    assert.equal(field.flume,simulation)
    assert.ok(Math.abs(simulation.stats().volume-prev.volume)<1e-8)
    driver(field,settings,.49)
    elapsed+=.49
    const now=simulation.stats()
    assert.ok(Math.abs(now.elapsed-elapsed)<1e-8)
    assert.ok(Math.abs(now.volume-v-.2*(elapsed-.23))<1e-8)
    assert.equal(simulation.at(0,12).depth>0,link>0)
    const reopened=flumeField(settings,()=>1)
    reopened.restore(simulation.capture())
    assert.deepEqual(reopened.stats(),now)
  }
})

test('A portable basin transfers banks, emitters and gravity-independent settings separately from light',()=>{
  const setup=make({regions:paint,flume:true,flumeHead:2,flumeLink:.41,flumeSize:18,flumeTension:.35,flumePulse:.68,
    flumeLoop:8,shelf:true,shelfAngle:36,shoreDepth:.15,flumeFill:.8,flumeSourceZ:14})
  const patch=waterPatch(setup,'flow')
  const host=resolve(patch,resolve({exposure:.82,style:'anime',gravity:8}))
  for(const key of [...Object.keys(flumeRanges),'regions','flume','shelfAngle'])assert.deepEqual(host[key],setup[key])
  assert.equal(host.exposure,.82)
  assert.equal(host.style,'anime')
  assert.equal(host.gravity,8)
  assert.deepEqual(waterPatch(setup,'regions'),{regions:paint})
  assert.throws(()=>waterPatch(resolve(),'flow'))
  assert.throws(()=>waterPatch(resolve(),'regions'))
  for(const value of [42,'x',[],{direction:60},{enabled:true,typo:1}])assert.throws(()=>readLayers([value],false))
})

test('A local current changes direction and a painted vortex reverses without replacing the water',()=>{
  const cfg=resolve({flume:true,flumeHead:0,flumeSlope:0,flumeDepth:1})
  function run(kind,heading,force){
    const driver=flumeDriver(()=>1),field={}
    driver(field,cfg,.1)
    const previous=field.flume
    const next=resolve({regions:[{kind,heading,force,paths:[dot(0,12,6)]}]},cfg)
    driver(field,next,.07)
    const f=field.flume
    assert.equal(f,previous)
    assert.ok(Math.abs(f.stats().error)<1e-7)
    return [f.at(-2,12),f.at(2,12),f.at(10,12)]
  }
  const north=run('current',0,1),east=run('current',90,1)
  assert.ok(north[0].z>.04&&Math.abs(north[0].x)<.01)
  assert.ok(east[0].x>.04&&Math.abs(east[0].z)<.01)
  assert.ok(Math.abs(east[2].x)<1e-5)
  for(const sign of [-1,1]){
    const [a,b]=run('vortex',0,sign)
    assert.ok(a.z*sign<-.03&&b.z*sign>.03)
  }
  assert.throws(()=>run('vortex',0,5))
})

test('Hydraulic and hidden layers never allocate visual fields, including with light enabled',()=>{
  const regions=['reservoir','jet','barrier','vortex','current'].map(kind=>({kind,paths:[dot(1,3)]}))
  regions.push({kind:'habitat',hidden:true,paths:[dot(3,5)]})
  const s=resolve({regions})
  assert.equal(paintAtlas(s.regions),null)
  assert.equal(hasFinish(s),false)
  const bound={}
  const bind=(k,value)=>{bound[k]=value;return 0}
  const apply=s=>lightUniforms(s,{},1,'ultra',bind)
  const mask=make({regions:[...regions,{kind:'algae',paths:[dot(1,1)]}]})
  apply(mask)
  assert.equal(bound.paint.data.byteLength,2097152)
  apply(make({regions}))
  assert.equal(bound.paint,null)
  assert.equal(bound.light,null)
})
test('Inland endpoint specialization keeps animated and blended paint paths',()=>{
  for(const scene of ['cove','swamp','oasis','falls']){
    const base=resolve({scene,ink:0,gameStyle:0,gameFinish:0})
    assert.ok(inlandFeatures(base)&64)
    for(const key of ['ink','gameStyle','gameFinish']){
      assert.equal(inlandFeatures({...base,[key]:.01})&64,0)
      const track={key,points:[{time:0,value:0},{time:1,value:1}]}
      assert.equal(inlandFeatures({...base,timeline:{tracks:[track]}})&64,0)
      assert.ok(inlandFeatures({...base,timeline:{tracks:[{...track,muted:true}]}})&64)
    }
  }
})
test('Sparse glow tiles update and erase exactly the same pixels as a clean full frame',()=>{
  const settings=make({bioFade:1.2,bioAttack:0,bioHalo:.5})
  for(const tier of ['low','balanced','high','ultra']){
    const l=lightField(wet)
    l.sync(settings)
    let gpu,sparse=0
    for(let step=0;step<14;step++){
      l.begin(.23)
      l.touch(step<7?step*8:5,step===8?31:step%2,.6)
      const f=l.frame(tier)
      const fresh=lightField(wet)
      fresh.sync(settings);fresh.restore(l.marks)
      assert.deepEqual(f.data,fresh.frame(tier).data)
      if(!gpu)gpu=f.data.slice()
      else{
        let area=0
        for(const {x,y,w,h} of f.dirty){
          area+=w*h
          for(let j=y;j<y+h;j++){
            const offset=4*(j*f.size+x)
            gpu.set(f.data.subarray(offset,offset+w*4),offset)
          }
        }
        if(area<f.size*f.size*.65&&f.dirty.length<=6)sparse++
        assert.deepEqual(gpu,f.data)
      }
    }
    assert.ok(sparse>0,tier)
  }
})
test('Turning off foam leaves the glow intact and a lifted source stops lighting nearby water',()=>{
  const t=wakeTrails(wet,()=>0),field={},boat={x:0,z:2,y:0}
  const settings=make({wakeTrail:1,bioArea:'follow',bioSource:'test',bioObject:true})
  t.sync(settings,field)
  t.add(boat,{id:'test',hull:true})
  for(let i=0;i<5;i++){boat.z+=.65;t.step(.1,field,[])}
  const history=t.snapshot()
  assert.ok(history.trails?.length&&history.light?.length)
  t.sync({...settings,wakeTrail:0},field)
  assert.deepEqual(t.snapshot(),{light:history.light})
  assert.ok(field.trails.light.anchor)
  boat.y=2
  t.step(.05,field,[])
  assert.equal(field.trails.light.anchor,null)
  t.touch(boat.x,boat.z,1)
  assert.equal(t.snapshot().light.length,history.light.length)
  t.dispose()
})
test('Turn, reversal and source change keep light local at every quality tier',()=>{
  const field=lightField(wet)
  const s=make({bioSource:'first',bioArea:'follow',bioFade:2,bioAttack:0})
  field.sync(s)
  function pass(x,z,id='first'){
    field.begin(.05)
    field.move(id,x,z,.5,1,.05,'boat')
  }
  pass(0,0);pass(.4,0);pass(.4,.4);pass(.4,.05)
  assert.ok(field.marks.some(m=>m[7]>0))
  assert.ok(field.marks.some(m=>m[8]>0))
  assert.ok(field.marks.some(m=>m[8]<0))
  const history=field.marks.length
  const ref=field.frame('low').box
  for(const tier of ['low','balanced','high','ultra']){
    const {box,data}=field.frame(tier)
    assert.deepEqual(box,ref)
    assert.ok(data.some(Boolean))
  }
  pass(.4,.05)
  assert.equal(field.marks.length,history)
  field.sync({...s,bioSource:'second'})
  assert.equal(field.frame('low'),null)
  pass(1,.05)
  pass(80,90,'second')
  assert.equal(field.marks.length,0)
  pass(80,89.5,'second')
  assert.ok(field.marks.length&&field.marks.every(([x,z])=>x===80&&z>89))
  field.begin(2)
  assert.equal(field.frame('ultra'),null)
})
