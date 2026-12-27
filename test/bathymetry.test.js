import {test} from 'node:test'
import assert from 'node:assert/strict'
import {copyDepthMap,depthAt,depthUniforms,bedDepthAt,linkedBed} from '../src/bathymetry.js'
import {addWater} from '../src/three.js'
import {advance,makeBody} from '../src/dynamics.js'
import {resolve,spectrum} from '../src/surface.js'

const shelf={depth:27,shelf:true,centerX:5,centerZ:-15,shoreDepth:1,shelfWidth:20,
  shelfOffset:5,shelfAngle:0,shelfRoughness:0}
const example=()=>({width:3,height:2,bounds:[-10,-20,10,20],data:new Float32Array([0,4,8,10,18,30])})

test('bed linking is optional, shares water samples and ignores tank walls',()=>{
  const grid=copyDepthMap(example())
  const s=resolve({depth:18,bedDepth:7,bedFollowsDepth:true})
  assert.equal(linkedBed(s,null),false)
  assert.equal(bedDepthAt(s,null,5,0),7)
  assert.equal(bedDepthAt(s,grid,5,0),15)
  assert.equal(bedDepthAt(s,grid,16,2),18)
  assert.equal(bedDepthAt(s,grid,-10,-20),0)
  assert.equal(bedDepthAt({...s,bedFollowsDepth:false},grid,5,0),7)
  assert.equal(bedDepthAt({...s,area:'tank'},grid,5,0),7)
  assert.equal(bedDepthAt({...s,...shelf},null,5,0),14)
  assert.deepEqual(depthUniforms(s,grid,8).bedSpan,[0,30])
  assert.deepEqual(depthUniforms({...s,...shelf},null,0).bedSpan,[1,27])
  assert.throws(()=>bedDepthAt(s,null,NaN,0))
})

test('sinking props rest on a linked floor, independently of visual tint',()=>{
  const s=resolve({physics:'physical',height:0,bedFollowsDepth:true,bodyDensity:2800,bedDepth:8})
  const field=spectrum(s)
  const ball=makeBody('ball',4,5,s)
  const floorAt=(x,z)=>x*.25+z*.2
  for(let i=0;i<600;i++)advance(ball,s,field,i*.01,.01,()=>{},()=>true,floorAt)
  assert.ok(Math.abs(ball.y-(-2+ball.radius))<.001)
  for(let i=0;i<800;i++)advance(ball,{...s,bedFollowsDepth:false},field,i*.01,.01,()=>{},()=>true,floorAt)
  assert.ok(Math.abs(ball.y-(-8+ball.radius))<.001)
})

test('a mapped shelf uses row-major depths and bilinear interpolation including the final edges',()=>{
  const input=example(),grid=copyDepthMap(input)
  input.data.fill(90)
  input.bounds[0]=0
  assert.equal(depthAt(shelf,grid,-10,-20),0)
  assert.equal(depthAt(shelf,grid,10,20),30)
  assert.equal(depthAt(shelf,grid,10,0),19)
  assert.equal(depthAt(shelf,grid,-5,-20),2)
  assert.equal(depthAt(shelf,grid,-5,0),8)
  assert.equal(depthAt(shelf,grid,5,0),15)
  assert.equal(depthAt(shelf,grid,5,-10),10.5)
  assert.equal(depthAt(shelf,grid,11,-20),27)
  assert.equal(depthAt(shelf,grid,-10,-21),27)
  assert.equal(depthAt(shelf,copyDepthMap(null),5,-20),1)
})

test('a one-dimensional depth strip is constant across its singleton axis',()=>{
  const grid=copyDepthMap({...example(),width:1,data:new Float32Array([7,13])})
  assert.equal(depthAt(shelf,grid,-10,0),10)
  assert.equal(depthAt(shelf,grid,10,20),13)
  const point=copyDepthMap({...example(),height:1,width:1,data:new Float32Array([0])})
  assert.equal(depthAt(shelf,point,7,16),0)
})

test('shelf origin, direction and roughness match the frame supplied to the shader',()=>{
  assert.equal(depthAt(shelf,null,5,-10),1)
  assert.equal(depthAt(shelf,null,5,0),14)
  assert.equal(depthAt(shelf,null,5,10),27)
  const east={...shelf,shelfAngle:90}
  assert.equal(depthAt(east,null,20,-15),14)
  assert.equal(depthAt({...east,shelf:false},null,2,-15),27)
  assert.equal(depthAt({...east,shoreDepth:35},null,2,-15),27)
  const rough={...shelf,shelfRoughness:1}
  assert.equal(depthAt(rough,null,5,0),14)
  assert.notEqual(depthAt(rough,null,12,0),14)
  assert.deepEqual(depthUniforms(shelf,null,0).shelfFrame,[5,-15,0,1])
  const grid=copyDepthMap(example()),u=depthUniforms(shelf,grid,8)
  assert.equal(u.hasDepthMap,true)
  assert.equal(u.depthField,8)
  assert.deepEqual(u.depthBounds,grid.bounds)
})

test('bad dimensions, geometry or sample values are rejected before any texture upload',()=>{
  for(const patch of [{width:0},{height:1.2},{width:4097},{data:[1,2,3,4,5,6]},
    {data:new Float32Array(1)},{bounds:[-2,0,1]},{bounds:[0,1,0,2]},{bounds:[0,0,NaN,1]},
    {bounds:[1,0,1+1e-10,1]},{bounds:[0,0,1,1e300]}]){
    assert.throws(()=>copyDepthMap({...example(),...patch}))
  }
  for(const bad of [NaN,-1,Infinity]){
    const map=example()
    map.data[5]=bad
    assert.throws(()=>copyDepthMap(map),RangeError)
  }
  assert.throws(()=>depthAt(shelf,null,Infinity,0),TypeError)
})

test('a crate with two dry corners displaces half as much as a fully supported one',()=>{
  const cfg=resolve({preset:'blue-water',height:0,shelf:true,shoreDepth:0,shelfAngle:0,shelfRoughness:0,centerZ:0})
  const field=spectrum(cfg)
  function measure(z){
    const body=makeBody('crate',0,z,cfg)
    body.y=0
    advance(body,cfg,field,0,.01,()=>{})
    return body.submerged
  }
  assert.equal(measure(1),.5)
  assert.equal(measure(.1),.25)
  assert.equal(measure(-1),0)
})

function mountHost(settings){
  class Stub{
    texture={}
    setAttribute(){}
    setIndex(){}
    setSize(){}
    set(){return this}
    setFromMatrixColumn(){return this}
    normalize(){return this}
    dispose(){this.released=true}
    removeFromParent(){}
  }
  class DataTexture extends Stub{
    constructor(data,width,height){super();this.image={data,width,height}}
  }
  class Mesh extends Stub{
    constructor(geometry,material){super();this.geometry=geometry;this.material=material}
  }
  class RawShaderMaterial extends Stub{
    constructor(options){super();this.uniforms=options.uniforms}
  }
  const T={DataTexture,Mesh,Points:Mesh,RawShaderMaterial,BufferGeometry:Stub,BufferAttribute:Stub,Vector3:Stub,
    Color:Stub,Vector4:Stub,DirectionalLight:Stub,WebGLRenderTarget:Stub,PerspectiveCamera:Stub}
  return addWater(T,{isScene:true,add(){}},settings)
}

test('host bodies and ripple sources use the live wet mask when a channel dries out',()=>{
  const host=mountHost({preset:'blue-water',mode:'plain',height:0,boat:false})
  const renderer={isWebGLRenderer:true,domElement:{width:256,height:128}}
  const camera={isPerspectiveCamera:true,aspect:2,projectionMatrix:{elements:[1,0,0,0,0,1]},
    updateWorldMatrix(){},getWorldDirection(){},getWorldPosition(v){v.y=4}}
  const source={width:1,height:1,bounds:[-8,-8,8,8],data:new Float32Array([0])}
  const ball={isObject3D:true,position:{x:0,y:1,z:0},rotation:{y:0,z:0}}
  try{
    host.setDepthMap(source)
    host.addBody(ball,{shape:'ball',radius:.67})
    host.ripple(0,0)
    for(let i=0;i<15;i++)host.update(renderer,camera,.1)
    const events=host.mesh.material.uniforms.impacts.value
    assert.ok(ball.position.y<-5)
    assert.ok(events.every(v=>v===-1000))
    source.data[0]=4
    host.setDepthMap(source)
    host.ripple(0,0)
    assert.ok(events[31]>0)
    for(let i=0;i<45;i++)host.update(renderer,camera,.1)
    assert.ok(Math.abs(ball.position.y)<.67)
  }finally{host.dispose()}
})

test('host updates reuse matching textures, invalidate dry cells and dispose replacements',()=>{
  const host=mountHost({depth:6,area:'infinite'})
  try{
    const source=example(),uniforms=host.mesh.material.uniforms
    host.setDepthMap(source)
    const texture=uniforms.depthField.value
    assert.equal(host.sample(-10,-20).inside,false)
    source.data[0]=4
    assert.equal(host.depthAt(-10,-20),0)
    host.setDepthMap(source)
    assert.equal(host.sample(-10,-20).inside,true)
    assert.equal(uniforms.depthField.value,texture)
    assert.equal(texture.image.data[0],4)
    assert.throws(()=>host.setDepthMap({...source,width:0}),RangeError)
    assert.equal(host.depthAt(-10,-20),4)
    host.setDepthMap({...source,width:1,height:1,data:new Float32Array([99])})
    assert.equal(texture.released,true)
    const second=uniforms.depthField.value
    assert.equal(host.depthAt(0,5),99)
    host.setDepthMap(null)
    assert.equal(second.released,true)
    assert.equal(host.depthAt(0,5),6)
    assert.equal(uniforms.hasDepthMap.value,false)
  }finally{host.dispose()}
  assert.throws(()=>host.setDepthMap(example()),/disposed/)
})
test('Three.js can mount, replace and clear a painted JSON map without extra setup',()=>{
  const depthPaint={width:2,height:2,bounds:[0,0,2,2],data:[0,2,2,4]}
  const sea=mountHost({depthPaint,depth:9})
  try{
    assert.equal(sea.depthAt(1,1),2)
    assert.equal(sea.bedDepthAt(1,1),sea.settings.bedDepth)
    sea.set({bedFollowsDepth:true})
    assert.equal(sea.bedDepthAt(1,1),2)
    assert.equal(sea.sample(0,0).inside,false)
    sea.set({scatterPower:.3})
    assert.equal(sea.depthAt(1,1),2)
    sea.set({depthPaint:{...depthPaint,data:[1,1,1,1]}})
    assert.equal(sea.depthAt(1,1),1)
    sea.set({depthPaint:null})
    assert.equal(sea.depthAt(1,1),9)
    assert.equal(sea.bedDepthAt(1,1),sea.settings.bedDepth)
  }finally{sea.dispose()}
})
