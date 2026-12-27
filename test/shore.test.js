import test from 'node:test'
import assert from 'node:assert/strict'
import {terrainDepth} from '../src/index.js'
import {resolve,sample,spectrum} from '../src/surface.js'
import {waterplane} from '../src/maritime.js'
import {resizeDepth,depthImage,imageDepth} from '../studio/depth-files.js'
import {depthAt} from '../src/bathymetry.js'

// Minimal public Three.js surface, no runtime dependency in the package.
const T={Vector3:class {
  applyMatrix4({x=0,y=0,z=0}){this.x+=x;this.y+=y;this.z+=z}
},Box3:class{
  setFromObject(root){return root.box}
}}
const mesh=(points,index)=>({
  isMesh:true,
  matrixWorld:{},
  getVertexPosition(i,p){[p.x,p.y,p.z]=points[i]},
  geometry:{attributes:{position:{count:points.length}},index:index&&{count:index.length,getX:i=>index[i]},
    drawRange:{start:0,count:Infinity}}
})
const group=(...children)=>({
  isObject3D:true,updateWorldMatrix(){},
  box:{min:{x:-2,z:-1},max:{x:2,z:1}},
  traverseVisible(fn){children.filter(o=>o.visible!==false).forEach(fn)}
})
const beach=()=>mesh([[-2,1,-1],[2,1,-1],[2,-3,1],[-2,-3,1]],[0,1,2,0,3,2])

test('shore bake handles both windings, negative coordinates and dry high ground',()=>{
  const map=terrainDepth(T,group(beach()),{resolution:9})
  assert.equal(map.width,9)
  assert.equal(map.height,5)
  for(let i=0;i<9;i++)assert.deepEqual([0,1,2,3,4].map(j=>map.data[j*9+i]),[0,0,1,2,3])
  assert.ok(Object.isFrozen(map.data))
  const s=resolve({depthPaint:JSON.parse(JSON.stringify(map))})
  assert.equal(depthAt(s,s.depthPaint,.22,.25),1.5)
})
test('merge topmost surfaces after world transforms, ignore hidden objects and allow dry gaps',()=>{
  const rock=mesh([[-1,-2,0],[1,-2,0],[0,-2,1]])
  rock.matrixWorld={x:1,y:3}
  const floor=beach()
  const opt={resolution:[5,3],bounds:[-2,-1,2,1],maxDepth:2,fillDepth:0}
  const a=terrainDepth(T,group(rock,floor),opt)
  assert.equal(a.data[8],0)
  assert.equal(a.data[11],2)
  assert.deepEqual(a,terrainDepth(T,group(floor,rock),opt))
  rock.visible=false
  assert.equal(terrainDepth(T,group(rock,floor),opt).data[8],1)
  floor.geometry.drawRange.count=3
  assert.equal(terrainDepth(T,group(floor),opt).data[10],0)
})
test('a terrain bake refuses invalid bounds, unsupported geometry or an empty footprint',()=>{
  for(const options of [{resolution:1},{resolution:[20,257]},{bounds:[0,1,0,3]},
    {bounds:[999,0,1010,10]},{maxDepth:-1},{maxDepth:1,fillDepth:2}])
    assert.throws(()=>terrainDepth(T,group(beach()),options))
  assert.throws(()=>terrainDepth(T,group()))
  assert.throws(()=>terrainDepth(T,group({...beach(),isBatchedMesh:true})))
  assert.throws(()=>terrainDepth(T,group(mesh([[0,0,1],[0,1,1],[0,2,1]]))))
})
test('PNG orientation, inverted calibration, dry pixels and map resizing remain consistent',()=>{
  const map={bounds:[-1,-1,1,1],width:2,height:2,data:new Float32Array([0,1,2,3])}
  for(const inverse of [false,true]){
    const image=depthImage(map,3,inverse)
    assert.equal(image[0],inverse?85:170)
    assert.deepEqual(imageDepth({...map,data:image},map.bounds,3,inverse),map)
  }
  const resampled=resizeDepth(map,9)
  assert.equal(resampled.data[40],1.5)
  assert.equal(resampled.data[80],3)
  assert.equal(resampled.data[0],0)
})
test('wave damping reduces physical samples and hull lift only over a mapped or analytic bed',()=>{
  const s=resolve({scene:'ocean',area:'infinite',style:'natural',height:.6,shoreDamping:1,shoreRange:2})
  const field=spectrum(s)
  const one=resolve({depthPaint:{width:2,height:2,bounds:[-32,-32,32,32],data:[1,1,1,1]}},s)
  const reduced=spectrum(one)
  assert.ok(!field.shore&&reduced.shore)
  const t=2.7
  assert.equal(sample(reduced,0,0,t).height,sample(field,0,0,t).height*.5)
  assert.equal(sample(reduced,50,40,t).height,sample(field,50,40,t).height)
  const full=waterplane(s,field,t,0,0,0,28,8.38),half=waterplane(one,reduced,t,0,0,0,28,8.38)
  assert.ok(Math.abs(half.y-full.y*.5)<.001)
  assert.equal(Math.tan(half.pitch),Math.tan(full.pitch)*.5)
  assert.ok(!spectrum(resolve({shoreDamping:0},one)).shore)
})
test('surface tilt includes the depth gradient for crossing shelves and a transformed field',()=>{
  for(const bed of [
    {shelf:true,shelfAngle:58,shoreDepth:.05,shelfOffset:-4,shelfWidth:10,shelfRoughness:.3},
    {depthPaint:{width:2,height:2,bounds:[-5,-5,5,5],data:[.1,2,1,3]}}
  ]){
    const field=spectrum(resolve({scene:'ocean',height:.55,chop:.3,depth:2,shoreRange:3,waveModel:'standard',...bed}))
    const {normal}=sample(field,1,1,2.55)
    const h=(x,z)=>sample(field,x,z,2.55).height
    const step=.001
    const dx=(h(1+step,1)-h(1-step,1))/(2*step),dz=(h(1,1+step)-h(1,1-step))/(2*step)
    assert.ok(Math.abs(normal[0]/normal[1]+dx)<.0002)
    assert.ok(Math.abs(normal[2]/normal[1]+dz)<.0002)
  }
})
