import test from 'node:test'
import assert from 'node:assert/strict'
import {oceanGLB} from '../src/mesh.js'
import {mapGrid,waterMaps} from '../src/bake.js'
import {recipe,oceanLooks} from '../src/catalog.js'
import {climate,sample,spectrum} from '../src/surface.js'

// Read the actual GLB bytes independently of the writer. Offsets in a glTF
// accessor are relative to a buffer view, not the start of the GLB file.
function decode(bytes){
  assert.ok(bytes instanceof Uint8Array)
  const file=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  const word=i=>file.getUint32(i,true)
  assert.equal(word(0),0x46546c67)
  assert.equal(word(4),2)
  assert.equal(word(8),bytes.length)
  assert.equal(word(16),0x4e4f534a)
  const end=20+word(12)
  assert.equal(end%4,0)
  const doc=JSON.parse(new TextDecoder().decode(bytes.subarray(20,end)))
  assert.equal(doc.asset.version,'2.0')
  assert.equal(word(end+4),0x004e4942)
  assert.equal(word(end)%4,0)
  assert.equal(end+8+word(end),bytes.length)
  const [buffer]=doc.buffers
  assert.equal(buffer.uri,undefined)
  assert.ok(word(end)>=buffer.byteLength&&word(end)-buffer.byteLength<4)
  const node=doc.scenes[doc.scene??0].nodes[0]
  const mesh=doc.meshes[doc.nodes[node].mesh]
  const primitive=mesh.primitives[0]
  function read(index,type){
    const a=doc.accessors[index],v=doc.bufferViews[a.bufferView]
    assert.equal(v.buffer,0)
    assert.equal(a.type,type)
    const width=type==='VEC3'?3:type==='VEC2'?2:1
    const [method,size]={5121:['getUint8',1],5123:['getUint16',2],5125:['getUint32',4],5126:['getFloat32',4]}[a.componentType]
    const base=v.byteOffset??0,start=a.byteOffset??0,stride=v.byteStride??width*size
    assert.equal((base+start)%size,0)
    assert.ok(base+v.byteLength<=buffer.byteLength)
    assert.ok(start+stride*(a.count-1)+width*size<=v.byteLength)
    return Array.from({length:a.count*width},(_,i)=>
      file[method](end+8+base+start+Math.floor(i/width)*stride+(i%width)*size,true))
  }
  return {doc,node,mesh,primitive,read}
}

test('a map grid uses local metres and aligned UVs even at a distant world centre',()=>{
  const {metadata}=waterMaps({},{resolution:64,size:3,x:980000,z:-470000})
  const {doc,primitive,node,mesh,read}=decode(mapGrid(metadata))
  const pos=read(primitive.attributes.POSITION,'VEC3')
  const uv=read(primitive.attributes.TEXCOORD_0,'VEC2')
  assert.deepEqual(doc.nodes[node].translation,[980000,0,-470000])
  assert.ok(mesh.extras.flatGrid)
  assert.equal(pos.length,65*65*3)
  assert.equal(uv.length,65*65*2)
  for(let i=0;i<pos.length/3;i++){
    assert.equal(pos[i*3],(uv[i*2]-.5)*3)
    assert.ok(pos[i*3+1]===0)
    assert.equal(pos[i*3+2],(uv[i*2+1]-.5)*3)
  }
  assert.throws(()=>mapGrid(metadata,0))
  assert.throws(()=>mapGrid({...metadata,x:Infinity}))
})

function checkSurface(field,positions,normals,time){
  assert.equal(positions.length,normals.length)
  for(let i=0;i<positions.length;i+=3){
    const wave=sample(field,positions[i],positions[i+2],time)
    assert.ok(wave.converged)
    assert.ok(Math.abs(positions[i+1]-wave.height)<2e-5,'height at vertex '+i/3)
    for(let k=0;k<3;k++)assert.ok(Math.abs(normals[i+k]-wave.normal[k])<2e-5,'normal at vertex '+i/3)
  }
}

test('Crossing swells GLB includes lateral FFT displacement in positions, normals and morphs',()=>{
  const cfg=recipe('ocean','natural','day',{...oceanLooks.crossing,quality:'high'})
  const time=2.4,duration=.25,segments=14
  const {primitive,read}=decode(oceanGLB(cfg,{time,segments,size:13,duration,fps:4}))
  const f=spectrum(climate(cfg,{clock:time,weather:{}},Infinity))
  const p=read(primitive.attributes.POSITION,'VEC3'),n=read(primitive.attributes.NORMAL,'VEC3')
  assert.ok(f.fft.orbit>0)
  checkSurface(f,p,n,time)
  const dp=read(primitive.targets[0].POSITION,'VEC3'),dn=read(primitive.targets[0].NORMAL,'VEC3')
  checkSurface(f,p.map((v,i)=>v+dp[i]),n.map((v,i)=>v+dn[i]),time+duration)
})

test('Default GLB is a 48 m static patch and clearly identifies the geometry-only material',()=>{
  const settings=recipe('ocean','natural','gold',{height:0,deep:'#ff8000'})
  const {doc,mesh,primitive,read}=decode(oceanGLB(settings))
  assert.equal(doc.animations?.length??0,0)
  assert.equal(primitive.targets?.length??0,0)
  assert.equal(mesh.extras.geometryOnly,true)
  assert.equal(mesh.extras.bakedOptics,false)
  const positions=read(primitive.attributes.POSITION,'VEC3')
  assert.equal(positions.length,41*41*3)
  const uv=read(primitive.attributes.TEXCOORD_0,'VEC2')
  assert.deepEqual(uv.slice(0,2),[0,0])
  assert.deepEqual(uv.slice(80,82),[1,0])
  assert.deepEqual(uv.slice(-2),[1,1])
  assert.deepEqual(positions.slice(0,3),[-24,0,-24])
  assert.deepEqual(positions.slice(-3),[24,0,24])
  const material=doc.materials[primitive.material]
  assert.ok(material.doubleSided)
  const [r,g,b,a]=material.pbrMetallicRoughness.baseColorFactor
  assert.deepEqual([r,b,a],[1,0,1])
  assert.ok(Math.abs(g-.21586)<.00001,'8-bit sRGB converted to linear light')
})

test('Open Sea GLB is a standalone, upward-facing mesh with the sampled storm surface',()=>{
  const settings=recipe('ocean','cinematic','storm',{current:-.34})
  const time=3.875,segments=13
  const {doc,primitive,read}=decode(oceanGLB(settings,{time,segments,size:29,x:7,z:-5}))
  assert.equal(primitive.mode??4,4)
  const {POSITION,NORMAL}=primitive.attributes
  const pos=read(POSITION,'VEC3'),norm=read(NORMAL,'VEC3')
  assert.equal(pos.length,3*(segments+1)**2)
  const field=spectrum(climate(settings,{clock:time,weather:{}},Infinity))
  checkSurface(field,pos,norm,time)
  const bounds=doc.accessors[POSITION]
  for(let k=0;k<3;k++){
    const axis=pos.filter((_,i)=>i%3===k)
    assert.equal(Math.fround(bounds.min[k]),Math.min(...axis))
    assert.equal(Math.fround(bounds.max[k]),Math.max(...axis))
  }
  const indices=read(primitive.indices,'SCALAR')
  assert.equal(indices.length,segments*segments*6)
  for(let i=0;i<indices.length;i+=3){
    const a=3*indices[i],b=3*indices[i+1],c=3*indices[i+2]
    const up=(pos[b+2]-pos[a+2])*(pos[c]-pos[a])-(pos[c+2]-pos[a+2])*(pos[b]-pos[a])
    assert.ok(up>0,'in-range triangle with upward winding')
  }
})

test('Real-world GLB grid spans the requested world metres without index truncation',()=>{
  const calm=recipe('ocean','natural','gold',{height:0})
  const {primitive,read}=decode(oceanGLB(calm,{segments:256,size:32,x:5,z:17}))
  const positions=read(primitive.attributes.POSITION,'VEC3')
  assert.deepEqual(positions.slice(0,3),[-11,0,1])
  assert.deepEqual(positions.slice(-3),[21,0,33])
  const indices=read(primitive.indices,'SCALAR')
  assert.equal(indices.reduce((a,b)=>Math.max(a,b)),257**2-1)
})

test('LINEAR morph weights reconstruct displaced positions and normals at each keyframe',()=>{
  const settings=recipe('ocean','natural','gold',{wind:41})
  const time=1.25,duration=.46,fps=8,count=Math.ceil(duration*fps)
  const {doc,node,primitive,read}=decode(oceanGLB(settings,{time,duration,fps,segments:8}))
  const [animation]=doc.animations,[channel]=animation.channels
  assert.equal(channel.target.node,node)
  assert.equal(channel.target.path,'weights')
  const sampler=animation.samplers[channel.sampler]
  assert.equal(sampler.interpolation??'LINEAR','LINEAR')
  const times=read(sampler.input,'SCALAR'),weights=read(sampler.output,'SCALAR')
  assert.equal(times.length,count+1)
  assert.equal(primitive.targets.length,count)
  assert.equal(weights.length,times.length*count)
  const field=spectrum(climate(settings,{clock:time,weather:{}},Infinity))
  function frames(key){
    const base=read(primitive.attributes[key],'VEC3')
    const deltas=primitive.targets.map(target=>read(target[key],'VEC3'))
    return frame=>base.map((x,i)=>deltas.reduce((v,delta,j)=>v+weights[frame*count+j]*delta[i],x))
  }
  const position=frames('POSITION'),normal=frames('NORMAL')
  for(const [i,dt] of times.entries()){
    assert.ok(Math.abs(dt-duration*i/count)<1e-6)
    checkSurface(field,position(i),normal(i),time+dt)
  }
})

test('GLB evaluates keyed wave energy and depth attenuation at a held offset, including ping-pong reversal',()=>{
  const timeline={duration:2,mode:'pingpong',tracks:[
    {key:'height',points:[{time:0,value:.08},{time:2,value:.62}]},
    {key:'shoreRange',points:[{time:0,value:1},{time:2,value:3}]}
  ]}
  for(const waveModel of ['standard','fft']){
    const settings=recipe('ocean','game','day',{timeline,waveModel,weather:'clear',shoreDamping:.9,
      depthPaint:{width:2,height:2,bounds:[-20,-20,20,20],data:[.2,.5,2.8,4.6]}})
    const time=17.5,sequenceTime=1.5
    const {primitive,read}=decode(oceanGLB(settings,{time,sequenceTime,segments:8,size:21,duration:1,fps:4}))
    const {POSITION,NORMAL}=primitive.attributes
    const seed=read(POSITION,'VEC3'),normal=read(NORMAL,'VEC3')
    const add=(input,key)=>read(key,'VEC3').map((n,i)=>input[i]+n)
    for(let i=0;i<=4;i++){
      const t=time+i/4
      const field=spectrum(climate(settings,{clock:t,sequenceTime:sequenceTime+i/4,weather:{}},Infinity))
      const frame=primitive.targets[i-1]
      checkSurface(field,i?add(seed,frame.POSITION):seed,i?add(normal,frame.NORMAL):normal,t)
    }
    assert.throws(()=>oceanGLB(settings,{sequenceTime:-1}))
  }
})
test('All Open Sea looks export the same animated geometry for identical physical settings',()=>{
  const settings=recipe('ocean','natural','storm',{waveSeed:77,current:.3})
  const options={time:2.75,segments:5,duration:.5,fps:4}
  let reference
  for(const [style,label] of Object.entries({natural:'Real-world',cinematic:'Cinematic',game:'Game',anime:'Anime'})){
    const {ink,filmGrade}=recipe('ocean',style,'storm')
    const {mesh,primitive,read}=decode(oceanGLB({...settings,style,ink,filmGrade},options))
    assert.equal(mesh.name,'Undavell · Open sea · '+label)
    const attributes=({POSITION,NORMAL})=>[read(POSITION,'VEC3'),read(NORMAL,'VEC3')]
    const geometry=[attributes(primitive.attributes),...primitive.targets.map(attributes)]
    assert.equal(geometry.length,3)
    if(!reference){
      const field=spectrum(climate(settings,{clock:options.time,weather:{}},Infinity))
      checkSurface(field,...geometry[0],options.time)
      reference=geometry
    }else assert.deepEqual(geometry,reference,label)
  }
})

test('GLB input validation rejects invalid geometry, oversized animation and unknown options',()=>{
  const settings=recipe('ocean','natural','gold')
  for(const options of [{time:-1},{size:0},{x:Infinity},{z:NaN},{segments:1.5},{segments:257},
    {x:1e10,size:.001},{duration:Number.MIN_VALUE},{time:Number.MAX_VALUE},{time:1e24,duration:.01},
    {fps:0},{fps:31},{duration:7},{duration:4,fps:20},{segments:256,duration:2,fps:8}]){
    assert.throws(()=>oceanGLB(settings,options),RangeError)
  }
  assert.throws(()=>oceanGLB(settings,{segment:5}),TypeError)
  assert.throws(()=>oceanGLB({...settings,style:'missing'}),RangeError)
  assert.throws(()=>oceanGLB(recipe('cove','natural','gold')),RangeError)
  assert.throws(()=>oceanGLB({...settings,area:'tank'}),RangeError)
})
