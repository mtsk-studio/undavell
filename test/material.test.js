import test from 'node:test'
import assert from 'node:assert/strict'
import {recipe,scenes,stylePatch,waterTypes} from '../src/catalog.js'
import {ranges,resolve,spectrum} from '../src/surface.js'
import {waterShader,crestCount,rainSide} from '../src/optics.js'

const paint={
  absorbRed:.155,absorbBlue:.015,absorbGreen:.045,scatterTint:'#42bcb4',scatterPower:.05,
  ior:1.52,fresnelPower:3.7,mirrorWarp:.86,mirrorTint:'#ddf8ff',glintTint:'#ffe986',glintLimit:.55,
  foamScale:.82,foamEdge:1.2,foamCover:.7,breakBias:.35,shadowTint:'#c2deff',lightTint:'#fff5e2',
  iridescence:.36,filmWidth:1.15
}

test('A saved surface treatment is independent of wave motion and stays editable across finishes',()=>{
  for(const scene in scenes){
    const base=recipe(scene,'natural','day',{waveModel:'standard'})
    const edited=resolve(paint,base)
    assert.deepEqual(spectrum(base),spectrum(edited))
    assert.deepEqual(resolve(JSON.parse(JSON.stringify(edited))),edited)
    for(const style in waterTypes){
      const other=resolve(stylePatch(edited,style),edited)
      for(const key in paint)assert.equal(other[key],paint[key],scene+' '+style+' '+key)
    }
  }
})

test('Material settings guard shader denominators and accept full-range colors',()=>{
  for(const [key,value] of Object.entries(paint)){
    if(typeof value==='string'){
      assert.throws(()=>resolve({[key]:'#111'}),RangeError)
      for(const swatch of ['#000000','#ffffff'])assert.equal(resolve({[key]:swatch})[key],swatch)
    }else{
      const [min,max]=ranges[key]
      for(const endpoint of [min,max])assert.equal(resolve({[key]:endpoint})[key],endpoint)
      for(const invalid of [min-.0001,max+.0001,Infinity,NaN])assert.throws(()=>resolve({[key]:invalid}),RangeError)
    }
  }
  for(const key of ['ior','fresnelPower','foamScale','foamEdge','filmWidth'])assert.ok(ranges[key][0]>0)
  assert.ok(ranges.ior[0]>=1)
  for(const key of ['absorbRed','absorbGreen','absorbBlue','scatterPower','glintLimit','iridescence']){
    assert.equal(ranges[key][0],0)
    assert.equal(resolve({})[key],0)
  }
})

test('Each water shader variant consumes the material inputs and keeps particle counts bounded on Ultra',()=>{
  for(const high of [true,false])for(const facets of [true,false]){
    const shader=waterShader(high,facets)
    for(const key in paint){
      const occurrences=shader.match(new RegExp('\\b'+key+'\\b','g'))||[]
      assert.ok(occurrences.length>=2,'Unused setting '+key)
    }
  }
  const setup=recipe('ocean','natural','day',{crestSpray:1,foam:.7,ripples:.9})
  assert.equal(crestCount(setup,.3,'ultra'),3072)
  assert.equal(rainSide('ultra'),rainSide('high'))
})
