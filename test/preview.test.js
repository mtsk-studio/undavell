import test from 'node:test'
import assert from 'node:assert/strict'
import {readdir} from 'node:fs/promises'
import {agentFiles} from '../catalog.mjs'
import {previewPlan,previewRequest,previewHash,previewAddress,compactPreview} from '../studio/preview-spec.js'
import {presets,waterTypes,scenes,oceanLooks,gameLooks,conditions,ranges} from '../studio/undavell.js'

const request=url=>{
  const link=new URL(url,'https://example.org/')
  return previewPlan(previewRequest(link.search,link.hash))
}

test('public AI catalog uses the shipped renderer and links every starter and scene image',async()=>{
  const images=(await readdir(new URL('../studio/previews/',import.meta.url))).map(name=>'previews/'+name)
  const files=agentFiles(images)
  const catalog=files['ai.json']
  for(const [type,source] of Object.entries({presets,looks:oceanLooks,game:gameLooks})){
    assert.deepEqual(Object.keys(catalog[type]),Object.keys(source))
    for(const [key,entry] of Object.entries(catalog[type])){
      const file=files['ai/'+type+'/'+key+'.json']
      assert.ok(entry.settings.endsWith('/ai/'+type+'/'+key+'.json'))
      assert.deepEqual(request(entry.preview).settings,file)
      assert.deepEqual(previewPlan(JSON.parse(JSON.stringify(file))).settings,file)
    }
  }
  for(const type in waterTypes)for(const scene in scenes){
    assert.ok(images.some(path=>catalog.images[type][scene].endsWith('/'+path)))
  }
  const {fields}=files['controls.json']
  assert.deepEqual(Object.keys(fields),Object.keys(presets['blue-water']))
  assert.deepEqual(fields.height.range,ranges.height)
  assert.equal(fields.deep.type,'#RRGGBB')
  assert.equal(fields.boat.type,'boolean')
  assert.ok(fields.quality.choices.includes('balanced'))
})

test('edits survive the compact Studio link for each scene, style and lighting preset',()=>{
  for(const scene in scenes)for(const type in waterTypes)for(const condition in conditions){
    const plan=previewPlan({scene,type,condition,quality:'balanced',height:.27,foam:.21})
    const hash=previewHash(compactPreview(plan.settings,plan.camera))
    assert.ok(hash)
    assert.deepEqual(request(hash),plan)
    assert.equal(plan.settings.height,.27)
    assert.equal(plan.settings.style,type)
  }
})

test('readable links preserve colors, numbers, flags, camera, weather and playback',()=>{
  const spec={scene:'ocean',type:'cinematic',weather:'storm',hour:16.5,quality:'balanced',
    boat:false,deep:'#004488',foam:.2,angle:'drone',t:1.5}
  const address=previewAddress(spec)
  assert.ok(address.startsWith('?scene=ocean'))
  const plan=request(address)
  assert.deepEqual(plan,previewPlan(spec))
  assert.equal(plan.camera.altitude,58)
  assert.equal(plan.settings.weather,'storm')
  assert.equal(plan.settings.style,'fantasy')
  assert.equal(plan.settings.boat,false)
  assert.equal(plan.settings.deep,'#004488')
  assert.equal(plan.t,1.5)
  assert.equal(request('?look=northSea&deep=004488&height=.5').settings.deep,'#004488')
  assert.ok(request('?scene=cove&game=pixel&angle=dive').camera.altitude<0)
  assert.equal(request('?preset=acid-bath').camera,null)
})

test('compound values use a fragment, with an explicit fallback for oversized links',()=>{
  const plan=previewPlan({look:'northSea',angle:'waterline',t:.5})
  const spec=compactPreview(plan.settings,plan.camera,plan.t)
  const address=previewAddress(spec)
  assert.ok(address.startsWith('#water='))
  assert.deepEqual(request(address),plan)
  assert.equal(previewHash({data:'a'.repeat(16000)}),'')
  assert.equal(request('?height=.55'+address).settings.height,.55)
})

test('invalid or ambiguous preview requests fail before a render',()=>{
  for(const url of ['?height=12','?height=-0.01','?height=','?foam=.1&foam=.2','?boat=1','?t=9','?quality=bogus',
    '?foo=1','?__proto__=water','?constructor=a','?type=game&look=northSea','?look=northSea&scene=falls',
    '?game=bad','?scene=tank&angle=drone','?angle=dive&underwater=false','?type=game&preset=squall',
    '?preset=constructor','?angle=bad','?fov=100','?hour=0x10','#water=%','#water=null',
    '#water=[]','#water='+'a'.repeat(16000)]){
    assert.throws(()=>request(url),url)
  }
  for(const spec of [{height:'0.5'},{t:NaN},{condition:['day']},{boat:'true'},null,[]]){
    assert.throws(()=>previewPlan(spec))
  }
})
