import test from 'node:test'
import assert from 'node:assert/strict'
import {mountControls,recipe,blendWater,waterMaterials,waterTools,stylePatch,waterPatch} from '../src/index.js'
import {climate,resolve,spectrum,sample} from '../src/surface.js'
import {depthTemplate} from '../studio/brush.js'
import {editHistory} from '../studio/editor.js'
import * as lean from '../dist/undavell-water.js'
import {starterProject} from '../studio/studies.js'
import {workspaceJSON} from '../studio/project-file.js'

test('scoped transfers preserve world placement and separate water, waves, mapping and animation',()=>{
  const p=starterProject('channel')
  const source=workspaceJSON(p)
  const original=recipe('swamp','natural','night',{depth:7,quality:'low',mode:'inherit'})
  const patch=waterPatch(source)
  const changed=resolve(patch,original)
  for(const key of ['scene','mode','weather','hour','quality','boat','depth','depthPaint','zones','timeline','physics'])
    assert.equal(changed[key],original[key],key)
  assert.equal(changed.style,'game')
  assert.equal(changed.height,p.settings.height)
  assert.equal(changed.deep,p.settings.deep)
  assert.ok(!('height' in waterPatch(source,'finish')))
  assert.ok(!('style' in waterPatch(source,'motion')))
  assert.deepEqual(waterPatch(source,'map').depthPaint,p.settings.depthPaint)
  assert.deepEqual(waterPatch(source,'zones').zones,p.settings.zones)
  assert.deepEqual(waterPatch(source,'scene'),p.settings)
  assert.deepEqual(lean.waterPatch(source),patch)
  const clip=starterProject('squall').settings
  assert.deepEqual(waterPatch(clip,'timeline'),{timeline:clip.timeline})
  for(const bad of [null,[],{},'{','"bad"',{preset:'unknown'}, {...p.settings,height:1.2},{format:'undavell-studio',version:3,settings:p.settings}])
    assert.throws(()=>waterPatch(bad))
  for(const scope of ['map','zones','timeline','other','__proto__'])assert.throws(()=>waterPatch(original,scope))
})

test('Dive controls survive presets, JSON and water-only files',()=>{
  const values={shaftSpread:2.7,causticFocus:.66,bedGrain:1.8,particleDrift:-.21,schoolSpeed:1.1,schoolSpread:1.2}
  const keys=Object.keys(values)
  for(const scene of ['ocean','tank','cove','oasis','falls','swamp']){
    for(const type of ['natural','cinematic','game','anime']){
      const config=recipe(scene,type,'day',values)
      assert.deepEqual(config,resolve(JSON.parse(JSON.stringify(config))))
      assert.deepEqual(config,lean.recipe(scene,type,'day',values))
      for(const key of keys){
        assert.equal(config[key],values[key])
        assert.ok(waterTools[key])
        assert.throws(()=>resolve({[key]:99},config))
      }
    }
  }
})

test('Material tools are ordinary validated settings in the full and water-only builds',()=>{
  const initial=recipe()
  for(const key of Object.keys(waterTools))assert.ok(key in initial,key)
  for(const m of Object.values(waterMaterials)){
    const s=recipe('ocean','natural','day',m)
    assert.deepEqual(lean.recipe('ocean','natural','day',m),s)
    assert.deepEqual(resolve(JSON.parse(JSON.stringify(s))),s)
    assert.deepEqual(resolve(waterMaterials.clear,s),recipe('ocean','natural','day'))
  }
  assert.throws(()=>resolve({ior:0}))
  assert.throws(()=>resolve({scatterTint:'mist'}))
})

test('A/B mix blends light and waves independently, respects wrapping, discrete values and exclusions',()=>{
  const a=recipe('ocean','anime','day',{wind:178,bearing:171,deep:'#000000',steps:2})
  const b=recipe('falls','game','dusk',{wind:-178,bearing:-171,deep:'#ffffff',steps:11,...waterMaterials.amber})
  const patch=blendWater(a,b,.5)
  assert.equal(patch.wind,-180)
  assert.equal(patch.bearing,-180)
  assert.equal(patch.deep,'#bababa')
  assert.equal(patch.steps,7)
  for(const k of ['preset','area','style','scene','physics','depthPaint','weather','hour','mode','waveModel','boat','quality'])assert.ok(!(k in patch),k)
  assert.equal(blendWater(a,b,0).deep,a.deep)
  assert.equal(blendWater(a,b,1).deep,b.deep)
  assert.equal(blendWater(a,b,.3,'lighting').height,undefined)
  assert.equal(blendWater(a,b,.7,'motion').mirrorTint,undefined)
  assert.equal(blendWater(a,b,.4,'finish').wind,undefined)
  assert.throws(()=>blendWater(a,b,1.1))
  assert.throws(()=>blendWater(a,b,.4,'alll'))
  for(let i=0;i<=100;i++){
    const x=blendWater(a,b,i/100)
    assert.deepEqual(x,lean.blendWater(a,b,i/100))
    resolve(x,a)
  }
})

test('Both wave models respond to wavelength shaping and keep height, normals and zero gain coherent',()=>{
  for(const waveModel of ['standard','fft']){
    const base=recipe('ocean','natural','day',{quality:'low',waveModel})
    const field=spectrum(base)
    const quiet=resolve({oceanBand:0,rollerBand:0,windBandGain:0,chopBand:0,rippleBand:0},base)
    const silent=spectrum(quiet,field)
    assert.equal(sample(silent,3,8,.4).height,0)
    for(const k of ['swellTurn','oceanBand','rollerBand','windBandGain','chopBand','rippleBand',...(waveModel==='fft'?['peakShape','windPeak']:[])]){
      const s=resolve({[k]:k==='swellTurn'?38:1.75},base)
      const altered=spectrum(s,field)
      assert.notEqual(sample(field,2,.4,7).height,sample(altered,2,.4,7).height,k)
      assert.ok(sample(altered,2,.4,7).normal.every(Number.isFinite))
      assert.equal(resolve(stylePatch(s,'anime',{keepMotion:true}),s)[k],s[k])
    }
  }
})

test('Custom weather schedules survive export, manual changes and zero wind response',()=>{
  const weatherTrack=['clear','breeze','rain','storm','overcast','windy','clear','rain']
  const s=recipe('ocean','game','day',{weatherTrack,weatherCycle:true,windResponse:0})
  assert.ok(Object.isFrozen(s.weatherTrack))
  for(const [i,weather] of weatherTrack.entries()){
    const live=climate({...s,hour:i*3},{clock:0,weather:{}},Infinity)
    assert.equal(live.weather,weather)
    assert.equal(live.height,s.height)
  }
  assert.throws(()=>resolve({weatherTrack:['clear']}))
  assert.throws(()=>resolve({weatherTrack:Array(8).fill('manual')}))
  assert.throws(()=>resolve({weatherTrack:Array(8)}))
  assert.deepEqual(resolve(JSON.parse(JSON.stringify(s))),s)
})

test('Depth paint is immutable, validated and portable at full resolution',()=>{
  const map=depthTemplate('channel',[-15,0,15,40],9)
  const s=recipe('ocean','game','day',{depthPaint:map})
  map.data[0]=0
  assert.equal(s.depthPaint.data[0],9)
  assert.ok(Object.isFrozen(s.depthPaint.data))
  assert.deepEqual(resolve(JSON.parse(JSON.stringify(s))),s)
  assert.deepEqual(lean.recipe('ocean','game','day',{depthPaint:s.depthPaint}),s)
  assert.equal(resolve({deep:'#000000'},s).depthPaint,s.depthPaint)
  assert.equal(resolve({depthPaint:null},s).depthPaint,null)
  for(const bad of [{width:700},{data:[]},{data:Array(map.data.length).fill(null)},{bounds:[2,3,2,3]}]){
    assert.throws(()=>resolve({depthPaint:{...map,...bad}},s))
  }
})

test('Inspector history coalesces drags and invalidates redo when editing after undo',()=>{
  const a=recipe(),b=resolve({foam:.5},a),c=resolve({foam:.6},a),d=resolve({clarity:12},a)
  const h=editHistory(2)
  h.record(a,a)
  h.record(b,a,'drag')
  h.record(c,a,'drag')
  assert.equal(h.undo().settings,a)
  assert.ok(!h.canUndo)
  assert.equal(h.redo().settings,c)
  h.end()
  h.record(b,b)
  assert.equal(h.undo().baseline,a)
  h.record(d,a)
  assert.ok(!h.canRedo)
  assert.equal(h.undo().settings,c)
})
test('Restoring the schedule before a refresh does not destroy redo history',()=>{
  const h=editHistory(),a=recipe(),b=resolve({weatherTrack:Array(8).fill('storm')},a)
  h.record(a,a)
  h.record(b,a)
  const restored=resolve(h.undo().settings,b)
  h.record(restored,a)
  assert.equal(h.redo().settings,b)
  assert.equal(resolve({weatherTrack:[...b.weatherTrack]},b).weatherTrack,b.weatherTrack)
})
test('Live host controls search by key, apply material and edit the daily track',t=>{
  function node(tag){
    const children=[]
    return {tag,children,style:{},value:'',options:children,firstChild:{},
      setAttribute(){},remove(){},append(child){children.push(child)},
      attachShadow(){return this.shadow=node('shadow')},
      replaceChildren(){children.length=0}}
  }
  const old=globalThis.document
  globalThis.document={createElement:node}
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document})
  const sea={settings:recipe('ocean','game','day'),set(p){this.settings=resolve(p,this.settings)}}
  const parent=node('body')
  const controls=mountControls(sea,parent)
  const panel=parent.children[0].shadow.children.find(e=>e.tag==='details')
  const fields=panel.children.find(e=>e.tag==='section')
  const search=panel.children.find(e=>e.className==='tools bar').children.find(e=>e.type==='search')
  const filter=value=>{
    search.value=value
    search.oninput()
    return fields.children.filter(e=>!e.hidden)
  }
  assert.equal(filter('absorbRed').length,1)
  const optical=filter('material')[0].children[0]
  optical.value='blue'
  optical.onchange()
  assert.equal(sea.settings.scatterTint,waterMaterials.blue.scatterTint)
  const cycle=filter('Auto weather')[0].children[0]
  cycle.checked=true
  cycle.oninput()
  const slots=filter('schedule')
  assert.equal(slots.length,8)
  const sunset=slots[6].children[0]
  sunset.value='windy'
  sunset.onchange()
  assert.equal(sea.settings.weatherTrack[6],'windy')
  controls.dispose()
})
