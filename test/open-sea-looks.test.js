import test from 'node:test'
import assert from 'node:assert/strict'
import {conditions,oceanLooks,ranges,recipe,stylePatch,waterTypes} from '../src/index.js'
import {resolve,climate,spectrum} from '../src/surface.js'
import {crestCount} from '../src/optics.js'

const live=cfg=>climate(cfg,{clock:0,weather:{}},Infinity)

test('Open Sea looks apply and undo as editable recipes under each lighting condition',()=>{
  assert.equal(oceanLooks.toon.style,'game')
  assert.equal(oceanLooks.swell.style,'natural')
  for(const [look,edit] of Object.entries(oceanLooks)){
    for(const condition in conditions)for(const style in waterTypes){
      const base=recipe('ocean',style,condition)
      const selected=resolve(stylePatch(base,edit.style,{look}),base)
      assert.deepEqual(selected,recipe('ocean',edit.style,condition,edit))
      assert.deepEqual(resolve(stylePatch(selected,style,{fromLook:look}),selected),base)
    }
    const host=recipe('ocean',edit.style,'storm',{...edit,mode:'inherit',boat:false,land:false})
    assert.equal(host.mode,'inherit')
    assert.equal(host.boat,false)
    assert.equal(host.land,false)
    assert.deepEqual(resolve(JSON.parse(JSON.stringify(host))),host)
  }
})

test('Switching looks preserves manual edits and optionally keeps waves and course',()=>{
  const source=recipe('ocean','natural','night',{...oceanLooks.swell,foam:.13,deep:'#102132'})
  const options={fromLook:'swell',look:'toon',keepMotion:true}
  const changed=resolve(stylePatch(source,'game',options),source)
  assert.equal(changed.foam,.13)
  assert.equal(changed.deep,'#102132')
  assert.equal(changed.ink,oceanLooks.toon.ink)
  assert.equal(changed.wakeSplit,oceanLooks.toon.wakeSplit)
  assert.deepEqual(spectrum(live(changed)),spectrum(live(source)))
  for(const key of ['shipX','shipZ','heading','shipSpeed'])assert.equal(changed[key],source[key])
})

test('Spray, wake and overhead filtering remain independently editable and serializable',()=>{
  const keys={crestSpray:2,wakeSplit:1,surfaceFilter:1}
  for(const [key,max] of Object.entries(keys)){
    // The cove shares the Real-world canopy filtering under the surface.
    // It still has neither offshore spindrift nor a split trawler wake.
    const cove=recipe('cove','cinematic','storm')
    assert.equal(cove[key],key==='surfaceFilter'?recipe('cove','natural','storm').surfaceFilter:0)
    assert.equal(resolve({[key]:0},cove)[key],0)
    assert.deepEqual(ranges[key].slice(0,2),[0,max])
    for(const value of [-.01,max+.01,NaN,Infinity])assert.throws(()=>resolve({[key]:value}),RangeError)
  }
  const original=recipe('ocean','cinematic','storm')
  for(const key in keys){
    const off=resolve({[key]:0},original)
    assert.deepEqual(off,{...original,[key]:0})
    assert.deepEqual(resolve(JSON.parse(JSON.stringify(off))),off)
  }
})

test('Crest spray follows wave energy and quality, skipping unused draws',()=>{
  const count=(s,quality='balanced')=>crestCount(s,spectrum(s).rmsSlope,quality)
  for(const condition of ['day','night'])assert.equal(count(live(recipe('ocean','cinematic',condition))),0)
  for(const condition of ['storm','tempest']){
    const sea=live(recipe('ocean','cinematic',condition))
    assert.deepEqual(['low','balanced','high'].map(q=>count(sea,q)),[1024,2048,3072])
    for(const change of [{crestSpray:0},{foam:0},{opacity:0},{physics:'off'},{neutralPreview:true},
      {area:'tank'},{scene:'cove'},{height:0},{ripples:0,storm:0}]){
      assert.equal(count({...sea,...change}),0,JSON.stringify(change))
    }
  }
})
