import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {advance,makeBody,drops,prop} from '../src/dynamics.js'
import {resolve,inside,climate,spectrum,sample,presets,ranges,choices} from '../src/surface.js'
import {shell} from '../src/volume.js'
import {frameTank} from '../src/index.js'
import {cameraFrame} from '../src/renderer.js'
import {marineMesh} from '../src/dive.js'
import * as esm from '../dist/undavell.js'

test('16 saved looks × 6 runtime modes and the style/physics cross-product',()=>{
  assert.equal(Object.keys(presets).length,16)
  assert.equal(typeof esm.addWater,'function')
  assert.equal(typeof esm.water,'function')
  for(const preset in presets)for(const mode of choices.mode)
    for(const style of choices.style)for(const physics of choices.physics){
      const s=resolve({preset,mode,style,physics})
      assert.deepEqual(resolve(JSON.parse(JSON.stringify(s))),s)
      assert.ok(Number.isFinite(sample(spectrum(s),0,0,3).height))
    }
  for(const key in choices)assert.throws(()=>resolve({[key]:'no-such-option'}))
  for(const [key,[low,high]] of Object.entries(ranges)){
    assert.doesNotThrow(()=>resolve({[key]:low}))
    assert.doesNotThrow(()=>resolve({[key]:high}))
    assert.throws(()=>resolve({[key]:low-1}))
  }
})
test('storm transitions ramp rain, swell, chop and foam, and clear again',()=>{
  const env={weather:{},clock:0}
  let s=resolve({weather:'clear'})
  const start=climate(s,env,Infinity)
  s=resolve({weather:'storm'},s)
  const middle=climate(s,env,1)
  const storm=climate(s,env,20)
  for(const k of ['rain','height','chop','foam','storm','clouds','haze']){
    assert.ok(middle[k]>start[k]&&storm[k]>middle[k],k)
  }
  assert.ok(climate(resolve({weather:'clear'},s),env,25).storm<.001)
})
function simulate(patch){
  const s=resolve({height:0,bodyDensity:400,density:1000,...patch})
  const f=spectrum(s)
  const body=makeBody('crate',0,0,s)
  let hits=0
  for(let i=0;i<2500;i++)advance(body,s,f,i*.01,.01,()=>hits++)
  return {...body,hits}
}
test('gravity, displacement, impact, settling, sinking, off and cartoon behavior',()=>{
  const wood=simulate({})
  assert.ok(Math.abs(wood.submerged-.4)<.001)
  assert.ok(wood.hits>0)
  assert.ok(Math.abs(simulate({bodyDensity:1800}).y+8.2)<.002)
  const frozen=simulate({physics:'off'})
  assert.equal(frozen.y,5.8)
  assert.equal(frozen.hits,0)
  assert.ok(simulate({physics:'cartoon'}).y>.47)
  assert.ok(simulate({physics:'game'}).y>0)
})
test('finite bounds affect buoyancy and tank props start over the liquid',()=>{
  const s=resolve({area:'ellipse',object:'crate',centerZ:0,centerX:0,width:10,length:8})
  assert.ok(inside(s,0,0))
  assert.ok(!inside(s,4,3))
  assert.ok(inside({...s,area:'rectangle'},4,3))
  const [body]=drops({...s,area:'tank'},{x:55,z:34,yaw:180})
  assert.deepEqual([body.x,body.z],[0,0])
  assert.equal(simulate({area:'rectangle',centerX:100}).hits,0)
})
test('original prop and marine geometry stays indexed and finite',()=>{
  for(const m of [shell(16,10),prop('crate'),prop('ball'),marineMesh(0),marineMesh(1),marineMesh(2)]){
    assert.ok(m.vertices.every(Number.isFinite))
    assert.equal(m.indices.length%3,0)
    assert.ok(m.indices.every(i=>i<m.vertices.length/6))
  }
})
test('offline module extraction matches build',async()=>{
  const load=path=>readFile(new URL('../dist/'+path,import.meta.url),'utf8')
  const page=await load('Undavell.html')
  const source=page.split('id="runtime">')[1].split('// Studio entry')[0]
  const loaded=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))
  assert.deepEqual(loaded.presets,esm.presets)
  assert.deepEqual(loaded.oceanLooks,esm.oceanLooks)
  assert.deepEqual(Object.keys(loaded),Object.keys(esm))

})

test('the four tank walls share the top grid and waves stay within the footprint',()=>{
  const s=resolve({preset:'glass-tank',width:13,length:6.5,centerX:3,centerZ:6,height:1})
  const field=spectrum(s)
  assert.equal(field.drift,0)
  const {vertices}=shell(248,210)
  let count=0
  for(let i=0;i<vertices.length;i+=6){
    if(vertices[i+1]!==1)continue
    count++
    const x=vertices[i],z=vertices[i+2]
    assert.ok(Math.max(Math.abs(x),Math.abs(z))===.5)
    assert.ok(Math.abs((x+.5)*248-Math.round((x+.5)*248))<.00002)
    assert.ok(Math.abs((z+.5)*210-Math.round((z+.5)*210))<.00002)
    const pos=[s.centerX+s.width*x,s.centerZ+s.length*z]
    assert.ok(inside(s,...pos))
    assert.ok(sample(field,...pos,2.73).converged)
  }
  assert.equal(count,2*(249+211))
})

test('orbit framing keeps the tank corners in view across screen sizes',()=>{
  for(const aspect of [.45,1,1.8,2.4])for(const angle of [-60,0,38,142])for(const pitch of [-73,-25,0,18,73]){
    const s=resolve({preset:'glass-tank'})
    const f=cameraFrame(frameTank(s,aspect,angle,pitch),aspect)
    if(pitch<0)assert.ok(f.eye[1]< -s.bedDepth*.5)
    for(const x of [-6,6])for(const y of [-4,0])for(const z of [-3,3]){
      const dot=v=>[x,y,z].reduce((d,n,i)=>d+v[i]*(n-f.eye[i]),0)
      assert.ok(Math.abs(dot(f.rightAxis))<dot(f.forward)*f.lens[0])
      assert.ok(Math.abs(dot(f.upAxis))<dot(f.forward)*f.lens[1])
    }
  }
})

test('plain water ignores the studio weather, day cycle and glitter',()=>{
  const config=resolve({preset:'squall',mode:'plain',weather:'storm',cycle:60})
  const live=climate(config,{weather:{},clock:15},Infinity)
  assert.equal(live.height,config.height)
  for(const key of ['glitter','clouds','rain','haze','storm','stars','cloudShadow'])assert.equal(live[key],0)
  assert.equal(live.sun,50)
})

test('physical bodies settle at their displaced volume and heavier ones sink',()=>{
  const s=resolve({preset:'glass-tank',height:0,bodyDensity:700,density:1000})
  for(const shape of ['ball','crate']){
    const f=spectrum(s),body=makeBody(shape,0,0,s)
    for(let i=0;i<2500;i++)advance(body,s,f,i*.01,.01,()=>{})
    assert.ok(Math.abs(body.submerged-.7)<.001)
    const dense=resolve({bodyDensity:1700},s)
    for(let i=0;i<800;i++)advance(body,dense,f,i*.01,.01,()=>{})
    assert.ok(Math.abs(body.y+s.bedDepth-body.radius)<.01)
  }
})

test('front cutaway puts the mean waterline at the requested screen height',()=>{
  for(const aspect of [.48,1.5,2.4])for(const waterline of [.07,.38,.88]){
    const s=resolve({preset:'acid-bath',waterline})
    const f=cameraFrame(frameTank(s,aspect),aspect)
    const p=[s.centerX,0,s.centerZ-s.length/2]
    const dot=v=>p.reduce((d,n,i)=>d+v[i]*(n-f.eye[i]),0)
    const y=.5-.5*dot(f.upAxis)/(dot(f.forward)*f.lens[1])
    assert.ok(Math.abs(y-waterline)<1e-6)
  }
})

test('all scene, style and condition combinations are independent and round-trip',()=>{
  assert.deepEqual(Object.keys(esm.scenes),choices.scene)
  assert.deepEqual(Object.keys(esm.waterTypes).sort(),[...choices.style].sort())
  assert.deepEqual(Object.values(esm.scenes).flatMap(row=>row.slice(1)).sort(),Object.keys(presets).sort())
  assert.deepEqual(Object.fromEntries(Object.entries(esm.waterTypes).map(([id,row])=>[id,row[1]])),
    {natural:'Real-world',fantasy:'Cinematic',game:'Game',anime:'Anime'})
  let total=0
  for(const scene in esm.scenes)for(const style in esm.waterTypes)for(const key in esm.conditions){
    const cfg=esm.recipe(scene,style,key)
    assert.equal(cfg.scene,scene)
    assert.equal(cfg.style,style)
    assert.equal(cfg.hour,esm.conditions[key][1])
    assert.equal(cfg.weather,esm.conditions[key][2])
    assert.deepEqual(resolve(JSON.parse(JSON.stringify(cfg))),cfg)
    const field=spectrum(climate(cfg,{clock:0,weather:{}},Infinity))
    assert.ok(sample(field,1,3,4).converged)
    total++
  }
  assert.equal(total,192)
  const bands=physics=>Object.keys(esm.waterTypes).map(style=>spectrum(resolve({scene:'cove',style,physics})).phase[0])
  assert.equal(new Set(bands('physical')).size,1)
  assert.equal(new Set(bands('cartoon')).size,4)
})
test('full day, weather schedule, clock wrap and unlit mode',()=>{
  const cfg=esm.recipe('falls','natural','tempest',{cycle:24,weatherCycle:true})
  const frame=clock=>climate(cfg,{clock,weather:{}},Infinity)
  assert.ok(frame(0).sun<0&&frame(12).sun>59)
  assert.equal(frame(12).weather,'breeze')
  assert.equal(frame(24).hour,0)
  assert.equal(frame(24).storm,1)
  assert.equal(frame(9).rain,0)
  assert.equal(climate({...cfg,mode:'current',studioLight:false},{clock:0,weather:{}},Infinity).glitter,0)
})
test('fall channel and shore geometry are indexed, finite and deterministic',async()=>{
  const h=await import('../src/habitat.js')
  for(const data of [h.cataract(),...['falls','swamp','oasis'].map(id=>h.shoreMesh(id,true))]){
    assert.ok(data.vertices.every(Number.isFinite))
    assert.ok(data.indices.length>1000)
    assert.ok(data.indices.every(i=>i<data.vertices.length/6))
  }
  assert.deepEqual(h.shoreMesh('falls',true),h.shoreMesh('falls',true))
})

test('AI settings schema describes the complete public settings surface',async()=>{
  const schema=JSON.parse(await readFile(new URL('../dist/undavell.schema.json',import.meta.url),'utf8'))
  assert.equal(schema.additionalProperties,false)
  assert.deepEqual(Object.keys(schema.properties).sort(),Object.keys(esm.recipe()).sort())
  const colors=new RegExp(schema.properties.deep.pattern)
  assert.ok(colors.test('#010Afc')&&!colors.test('#010Afcx'))
  for(const [key,opts] of Object.entries(choices))assert.deepEqual(schema.properties[key].enum,opts)
  for(const [key,[min,max,step]] of Object.entries(ranges)){
    const p=schema.properties[key]
    assert.deepEqual([p.minimum,p.maximum,p.type],[min,max,step===1?'integer':'number'])
  }
})


test('oasis defaults to bare sand and allows opt-in aquatic life',()=>{
  for(const type of Object.keys(esm.waterTypes)){
    const {fish,rocks,plants}=esm.recipe('oasis',type,'day')
    assert.deepEqual([fish,rocks,plants],[0,0,0])
  }
  assert.equal(esm.recipe('oasis','natural','day').bed,'sand')
  assert.equal(esm.recipe('oasis','natural','day',{fish:3}).fish,3)
})

test('wind has less room to build swell in sheltered scenes',()=>{
  const live=id=>climate(esm.recipe(id,'natural','storm',{height:.1}),{weather:{},clock:0},Infinity)
  for(const scene of ['oasis','swamp','falls']){
    assert.ok(live(scene).height>.1&&live(scene).height<live('ocean').height)
    assert.equal(live(scene).rain,1)
  }
})

test('surface sampling responds to impacts and recovers, including normals',()=>{
  const field=spectrum(resolve({height:0}))
  field.impacts=new Float32Array([0,0,0,1])
  assert.equal(sample(field,0,0,-1).height,0)
  assert.ok(sample(field,0,0,.076).height<-.09)
  assert.equal(sample(field,0,0,4.2).height,0)
  const normal=sample(field,.36,0,.17).normal
  const slope=(sample(field,.3601,0,.17).height-sample(field,.3599,0,.17).height)/.0002
  assert.ok(Math.abs(-normal[0]/normal[1]-slope)<.0001)
})

test('both falling sheets perturb the surface near their impact, with flow and gravity changing the throw',()=>{
  const falls=patch=>spectrum(esm.recipe('falls','natural','day',{height:0,...patch}))
  const pool=falls({})
  assert.ok(falls({flow:1.3}).cascade.run>pool.cascade.run)
  assert.ok(falls({gravity:15}).cascade.run<pool.cascade.run)
  for(const [x,z] of [[0,26],[-8.52,23.6]]){
    const land=z-pool.cascade.run
    const max=dz=>Math.max(...[.1,.2,.3,.4,.5].map(t=>Math.abs(sample(pool,x,land+dz,t).height)))
    assert.ok(max(0)>.05&&max(60)<.00001)
    const normal=sample(pool,x,land+.63,.2).normal
    const h=z=>sample(pool,x,z,.2).height
    assert.ok(Math.abs(-normal[2]/normal[1]-(h(land+.6301)-h(land+.6299))/.0002)<.0001)
  }
})

test('a partly immersed moving body emits a paired wake',()=>{
  const cfg=resolve({height:0,physics:'physical'})
  const body=makeBody('ball',0,0,cfg),field=spectrum(cfg),events=[]
  body.y=0
  const tick=t=>advance(body,cfg,field,t,.01,(...args)=>events.push(args))
  tick(0)
  tick(.2)
  assert.equal(events.length,0)
  body.x+=1
  tick(.3)
  assert.equal(events.length,2)
  assert.ok(events[0][1]*events[1][1]<0)
})

test('foliage has cached coverage, and detail changes leave the trunks in place',async()=>{
  const {fronds,terrain}=await import('../src/terrain.js')
  const data=fronds()
  assert.equal(data.length,512*512*4)
  assert.equal(fronds(),data)
  let opaque=0
  for(let i=3;i<data.length;i+=4)if(data[i])opaque++
  assert.ok(opaque>30000&&opaque<230000)
  for(const id of ['oasis','swamp','falls']){
    const stems=small=>{
      const {vertices:v,indices}=terrain(id,small)
      assert.ok(indices.length<1200000)
      const roots=new Set()
      for(let j=0;j<v.length;j+=6)if(v[j+3]>=6&&v[j+3]<7&&v[j+4]===0&&v[j+5]===1)roots.add(v[j+3])
      assert.ok(roots.size>24)
      return [...roots]
    }
    assert.deepEqual(stems(true),stems(false))
  }
})

test('dragging through the water can splash without taking control of a held object',()=>{
  const cfg=resolve({height:0}),field=spectrum(cfg)
  const body=makeBody('ball',0,0,cfg),events=[]
  body.held=true
  const tick=t=>advance(body,cfg,field,t,.01,(...args)=>events.push(args))
  tick(0)
  body.y=.2
  tick(.1)
  body.x=1
  tick(.35)
  assert.equal(events.length,3)
  assert.equal(body.y,.2)
  assert.equal(body.vy,0)
})

test('oasis bed rises toward the wet sand',async()=>{
  const {pool,basinDepth}=await import('../src/terrain.js')
  assert.ok(pool(0,8)<0)
  assert.ok(pool(26,8)>0)
  assert.equal(basinDepth(0,8,4),4)
  assert.ok(basinDepth(14,8,4)<3)
  assert.ok(basinDepth(22,8,4)<.1)
})

import {trawler,channel,pose} from '../src/maritime.js'

test('Cinematic aliases, storm staging and bounds survive the portable build',()=>{
  const gold=esm.recipe('ocean','cinematic','gold')
  assert.deepEqual(gold,esm.recipe('ocean','fantasy','gold'))
  assert.equal(gold.land,true)
  assert.equal(esm.recipe('ocean','natural','storm').land,false)
  assert.equal(esm.recipe('ocean','cinematic','storm').land,true)
  assert.equal(esm.recipe('ocean','cinematic','storm',{land:false}).land,false)
  assert.deepEqual(resolve(JSON.parse(JSON.stringify(gold))),gold)
  for(const k of ['glintSize','sunSpread','cloudDepth','exposure','shipX','shipZ','heading','wash']){
    assert.throws(()=>resolve({[k]:ranges[k][1]+1},gold),RangeError)
  }
})

test('Indexed maritime geometry is finite, cached and within bounds',()=>{
  for(const mesh of [trawler(),channel(true),channel(false)]){
    const {vertices,indices}=mesh
    assert.equal(vertices.length%6,0)
    assert.equal(indices.length%3,0)
    assert.ok(vertices.every(Number.isFinite))
    assert.ok(indices.every(i=>i<vertices.length/6))
  }
  assert.ok(trawler().indices.length>3000&&trawler().indices.length<75000)
  const points=trawler().vertices
  const axis=k=>Array.from({length:points.length/6},(_,i)=>points[6*i+k])
  assert.equal(Math.max(...axis(2))-Math.min(...axis(2))>=28,true)
  assert.ok(axis(3).some(v=>v>2)&&axis(4).some(v=>v>2))
  assert.equal(trawler(),trawler())
  assert.ok(channel(true).indices.length<channel(false).indices.length)
})

test('Hull follows the swell as a rigid frame and locks with physics off',()=>{
  const cfg=esm.recipe('ocean','cinematic','storm')
  const field=spectrum(cfg)
  assert.notDeepEqual(pose(cfg,field,0),pose(cfg,field,1))
  const fixed=resolve({physics:'off'},cfg)
  assert.deepEqual(pose(fixed,field,0),pose(fixed,field,1))
  for(const t of [0,1.5,4.7,7.2]){
    const {basis,origin}=pose(cfg,field,t)
    assert.ok(origin.every(Number.isFinite))
    for(let i=0;i<3;i++)for(let j=0;j<3;j++){
      let dot=0
      for(let k=0;k<3;k++)dot+=basis[3*i+k]*basis[3*j+k]
      assert.ok(Math.abs(dot-Number(i===j))<1e-6)
    }
  }
})

import {stylePatch} from '../src/catalog.js'
test('Live style changes stage the strait while preserving manual edits',()=>{
  const initial=esm.recipe('ocean','natural','storm',{shipX:4,glintSize:1.71})
  const next=resolve(stylePatch(initial,'fantasy'),initial)
  assert.equal(next.land,true)
  assert.equal(next.shipX,4)
  assert.equal(next.glintSize,1.71)
  assert.equal(next.heading,esm.recipe('ocean','cinematic','storm').heading)
  assert.deepEqual(resolve(stylePatch(next,'natural'),next),initial)
})
