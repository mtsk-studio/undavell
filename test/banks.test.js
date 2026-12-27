import test from 'node:test'
import assert from 'node:assert/strict'
import {shapeBanks} from '../src/shore.js'
import {choices,ranges,resolve} from '../src/surface.js'
import {recipe,waterPatch} from '../src/index.js'

test('dry margins use metres on unequal axes, preserve shoals, and allow undo',()=>{
  const source={width:7,height:5,bounds:[0,0,6,8],data:Array(35).fill(4)}
  source.data[17]=0
  const result=shapeBanks(source,1,2)
  assert.equal(result.data[16],0)
  assert.equal(result.data[18],0)
  assert.equal(result.data[10],2)
  assert.equal(result.data[24],2)
  assert.equal(result.data[14],4)
  assert.equal(source.data[16],4)
  assert.throws(()=>shapeBanks(source,-1),RangeError)
  assert.throws(()=>shapeBanks(source,0,Infinity),RangeError)
  assert.deepEqual(shapeBanks({...source,data:Array(35).fill(.6)},0,5).data,Array(35).fill(Math.fround(.6)))
})

test('all simple settings round trip through scene JSON at boundaries',()=>{
  const base=recipe('ocean','anime','day')
  const check=(k,v)=>{
    const saved=JSON.stringify(resolve({[k]:v},base))
    assert.deepEqual(waterPatch(saved,'scene')[k],v,k)
  }
  for(const [k,[a,b]] of Object.entries(ranges)){check(k,a);check(k,b)}
  for(const [k,values] of Object.entries(choices))for(const v of values)check(k,v)
  for(const [k,v] of Object.entries(base)){
    if(typeof v==='boolean')check(k,!v)
    if(typeof v==='string'&&v.startsWith('#'))check(k,'#123456')
  }
})
