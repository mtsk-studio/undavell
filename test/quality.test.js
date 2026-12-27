import test from 'node:test'
import assert from 'node:assert/strict'
import {recipe} from '../src/catalog.js'
import {choices,resolve,spectrum,sample} from '../src/surface.js'
import {autoBudget,renderProfile,canvasSize,mirrorSize,frameInterval,oceanMesh} from '../src/renderer.js'

test('Auto keeps fast views sharp and gives overloaded basins a bounded reduction',()=>{
  assert.equal(autoBudget('balanced','ocean',980000,26),0)
  assert.equal(autoBudget('balanced','ocean',980000,16),650000)
  assert.equal(autoBudget('balanced','swamp',980000,8),420000)
  assert.equal(autoBudget('balanced','ocean',658000,4),280000)
  assert.equal(autoBudget('low','cove',650000,19),420000)
  assert.equal(autoBudget('low','cove',420000,18),0)
  assert.equal(autoBudget('low','cove',420000,12),280000)
  assert.equal(autoBudget('low','ocean',420000,18),280000)
  assert.equal(autoBudget('low','ocean',280000,9),0)
})

const ultra=recipe('ocean','natural','day',{quality:'ultra',boat:false})
const pixels=([a,b])=>a*b

test('Ultra preserves wave timing and appearance controls across a quality switch',()=>{
  assert.deepEqual(choices.quality,['auto','low','balanced','high','ultra'])
  const high=resolve({quality:'high'},ultra)
  const a=spectrum(high),b=spectrum(ultra)
  assert.equal(b.fft.size,128)
  for(const time of [0,1.43,6.2]){
    assert.deepEqual(sample(a,-1,9,time),sample(b,-1,9,time))
  }
  const custom=resolve({renderScale:.65,reflectionScale:.25,frameRate:'30'},ultra)
  assert.deepEqual(resolve(JSON.parse(JSON.stringify(custom))),custom)
  assert.throws(()=>resolve({renderScale:.49}))
  assert.throws(()=>resolve({reflectionScale:1.51}))
  assert.throws(()=>resolve({frameRate:'invalid'}))
})

test('Grids gain detail at each tier and keep both triangles in bounds',()=>{
  let prior=0
  for(const quality of ['low','balanced','high','ultra']){
    const {grid}=renderProfile(quality)
    const {vertices,indices}=oceanMesh(...grid)
    assert.ok(indices.length>prior)
    prior=indices.length
    assert.equal(vertices.length,2*(grid[0]+1)*(grid[1]+1))
    assert.equal(indices.length,pixels(grid)*6)
    assert.deepEqual(Array.from(indices.slice(0,6)),[0,1,grid[0]+2,grid[0]+2,grid[0]+1,0])
    assert.ok(indices.every(i=>i<vertices.length/2))
  }
  assert.ok(renderProfile('ultra').shadow>renderProfile('high').shadow)
  assert.equal(renderProfile('auto'),renderProfile('balanced'))
})

test('Supersampling and both resolution scales obey independent pixel and device limits',()=>{
  assert.deepEqual(canvasSize(ultra,'ultra',1920,1080,1),[2880,1620])
  assert.deepEqual(canvasSize({...ultra,renderScale:.5},'ultra',1920,1080,1),[1440,810])
  assert.deepEqual(canvasSize(ultra,'ultra',3840,2160,2),[3840,2160])
  const cheap={...ultra,reflectionScale:.5}
  for(const host of [true,false]){
    for(const scene of ['ocean','oasis']){
      const full=mirrorSize({...ultra,scene},'ultra',1280,720,host)
      const lower=mirrorSize({...cheap,scene},'ultra',1280,720,host)
      assert.deepEqual(lower,full.map(x=>Math.floor(x/2)))
      assert.ok(pixels(full)>pixels(mirrorSize({...ultra,scene},'high',1280,720,host)))
    }
  }
  for(const shape of [[2048,8192],[8192,2048],[1,1]]){
    for(const quality of choices.quality){
      const main=canvasSize(ultra,quality,...shape,3,420000,1024)
      const mirror=mirrorSize(ultra,quality,...shape,true,1024)
      assert.ok(pixels(main)<=420000)
      assert.ok([...main,...mirror].every(v=>v>=1&&v<=1024))
    }
  }
  assert.deepEqual(mirrorSize({...ultra,reflection:0},'ultra',1024,1024),[1,1])
})

test('The canvas frame cap can be edited independently from simulation quality',()=>{
  assert.equal(frameInterval(ultra),1000/60)
  assert.equal(frameInterval({...ultra,quality:'low'}),1000/30)
  assert.equal(frameInterval({...ultra,frameRate:'native'}),0)
  assert.equal(frameInterval({...ultra,frameRate:'30'}),1000/30)
  assert.equal(frameInterval({...ultra,quality:'low',frameRate:'60'}),1000/60)
  assert.equal(frameInterval({...ultra,quality:'auto'},'low'),1000/30)
})
