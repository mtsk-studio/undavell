import test from 'node:test'
import assert from 'node:assert/strict'
import {clipReflection} from '../src/three.js'

// Conventional WebGL perspective matrix, with an asymmetric lens.
function projection(near=.1,far=600){
  return [.82,0,0,0, 0,1.45,0,0, .11,-.17,(near+far)/(near-far),-1,
    0,0,2*near*far/(near-far),0]
}

test('reflection near plane clips submerged geometry without moving projected silhouettes',()=>{
  // The reflected camera is 4 m below the surface and looks 15 degrees up.
  const a=Math.PI/12,c=Math.cos(a),s=Math.sin(a)
  const frame=[1,0,0,0, 0,c,s,0, 0,-s,c,0, 0,-4,0,1]
  const p=projection(),before=p.slice()
  assert.equal(clipReflection(p,frame),true)
  for(let i=0;i<16;i++)if(i%4!==2)assert.equal(p[i],before[i])
  for(const distance of [7,25,100]){
    for(const h of [-1,0,3]){
      const y=(h+4-s*distance)/c
      const depth=(p[6]*y-p[10]*distance+p[14])/distance
      if(h<0)assert.ok(depth< -1)
      if(h===0)assert.ok(Math.abs(depth+1)<1e-10)
      if(h>0)assert.ok(depth> -1&&depth<1)
    }
  }
})

test('reflection preserves custom projections and avoids a singular waterline camera',()=>{
  const frame=[1,0,0,0, 0,1,0,0, 0,0,1,0, 0,-4,0,1]
  for(const [p,w] of [[projection(),frame.with(13,0)], [projection().with(2,.1),frame],
    [projection().with(10,1),frame], [projection(),frame.with(13,-900)]]){
    const before=p.slice()
    assert.equal(clipReflection(p,w),false)
    assert.deepEqual(p,before)
  }
})
