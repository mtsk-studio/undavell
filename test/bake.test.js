import test from 'node:test'
import assert from 'node:assert/strict'
import {inflateSync} from 'node:zlib'
import {climate,sample,spectrum,resolve} from '../src/surface.js'
import {waterMaps,encodeWaterMap,mapInfo} from '../src/bake.js'
import {checksum} from '../src/map-files.js'
import {starterProject,starterProjects} from '../studio/studies.js'
import {writeMaps,mapBudget} from '../studio/map-job.js'
import {frameArchive} from '../studio/movie.js'
import * as portable from '../dist/undavell-bake.js'

const near=(a,b,tol=2e-5)=>assert.ok(Math.abs(a-b)<tol,`${a} differs from ${b}`)
const input={...starterProject('squall','balanced').settings,timeline:null,weather:'breeze'}
for(const waveModel of ['standard','fft']){
  test(waveModel+' world maps match displaced water height and orientation including shore damping',()=>{
    const cfg=resolve({...input,waveModel,shelf:true,shoreDepth:.24,shelfWidth:8,centerX:4,centerZ:7})
    const start=2.16,elapsed=1.23
    const atlas=waterMaps(cfg,{filter:false,x:4,z:7,size:10,resolution:20,time:start})
    const field=spectrum(climate(cfg,{clock:start,weather:{}},0))
    const {displacement:d,normal:n}=atlas.frame(elapsed)
    for(let i=0;i<400;i+=7){
      const a=3*i
      const x=-1+(i%20+.5)*.5+d[a],z=2+(Math.floor(i/20)+.5)*.5+d[a+2]
      const probe=sample(field,x,z,start+elapsed)
      near(probe.height,d[a+1])
      for(const [k,m] of [[0,0],[1,2],[2,1]])near(probe.normal[k],n[a+m])
    }
  })
  test(waveModel+' periodic waves return in phase, including both slopes at the seam',()=>{
    const atlas=waterMaps({...input,waveModel},{tile:true,time:6,loop:4,size:48,resolution:64})
    const a=atlas.frame(0),atEnd=atlas.frame(4),before=atlas.frame(4-.0001),after=atlas.frame(.0001)
    assert.deepEqual(a,atEnd)
    assert.notDeepEqual(a.normal,atlas.frame(1).normal)
    for(const channel of ['displacement','normal']){
      for(let i=0;i<a[channel].length;i+=11){
        near(before[channel][i],after[channel][i],.0007)
        near(before[channel][i]+after[channel][i],a[channel][i]*2,2e-6)
      }
    }
    for(const length of atlas.metadata.fftLengths)near(48/length,Math.round(48/length))
    // Across the wrap, a one-cell step should be comparable to interior
    // one-cell steps, even though the first and last texels are distinct.
    let wrap=0,internal=0
    const d=a.displacement
    for(let y=0;y<64;y++)for(let x=0;x<64;x++){
      const h=d[3*(y*64+x)+1]
      const dx=h-d[3*(y*64+(x+1)%64)+1]
      const dz=h-d[3*((y+1)%64*64+x)+1]
      if(x===63)wrap+=dx*dx
      else internal+=dx*dx
      if(y===63)wrap+=dz*dz
      else internal+=dz*dz
    }
    assert.ok(wrap>0&&wrap*63/internal<3)
  })
}

test('local maps preserve dry cutouts, metric flow, depth and static coverage independently of looping',()=>{
  const {settings:s}=starterProject('channel')
  const cfg={...s,depthPaint:{bounds:[-2,-2,2,2],width:3,height:2,data:[0,0,4,0,0,4]},
    zones:[{...s.zones[0],x0:0,z0:0,x1:2,z1:0,radius:4,feather:.1,opacity:1,speed:2.5,roughness:1.42}]}
  const opts={x:0,z:0,size:4,resolution:4,loop:6}
  const plan=waterMaps(cfg,opts)
  const a=plan.frame()
  assert.deepEqual([...a.displacement.slice(0,3)],[0,0,0])
  assert.deepEqual([...a.normal.slice(0,3)],[0,0,1])
  assert.deepEqual([...a.masks.slice(0,3)],[0,0,0])
  assert.deepEqual([...a.masks.slice(7,9)],[1,1])
  near(a.flow[6],2.5)
  near(a.flow[8],1.42)
  a.flow[6]=0
  near(plan.frame(1).flow[6],2.5)
  const tile=waterMaps(cfg,{...opts,tile:true}).frame()
  near(tile.masks[1],s.depth)
  assert.deepEqual([...tile.flow.slice(6,9)],[0,0,1])
})

function pngRaw(bytes,n){
  const v=new DataView(bytes.buffer)
  assert.equal(v.getUint32(0),0x89504e47)
  assert.equal(v.getUint32(16),n)
  assert.equal(v.getUint32(20),n)
  assert.equal(v.getUint16(24),0x1002)
  for(let i=8;i<v.byteLength;){
    const length=v.getUint32(i)
    assert.equal(v.getUint32(i+length+8),checksum(bytes.subarray(i+4,i+length+8)))
    i+=length+12
  }
  return inflateSync(bytes.subarray(41,41+v.getUint32(33)))
}

test('linear PNG16 decodes all four maps with half a quantisation step or less of error',async()=>{
  const plan=waterMaps(starterProject('channel').settings,{resolution:32})
  const frame=plan.frame(1.7)
  for(const kind of Object.keys(frame)){
    const a=frame[kind],{bias,scale}=mapInfo(plan.metadata,kind)
    const raw=pngRaw(await encodeWaterMap(plan.metadata,frame,kind),32)
    for(let row=0;row<32;row++){
      const start=row*(32*6+1)
      assert.equal(raw[start],0)
      for(let i=0;i<96;i++){
        const decoded=raw.readUInt16BE(start+1+i*2)/65535*scale[i%3]+bias[i%3]
        near(a[row*96+i],decoded,scale[i%3]/131070+1e-10)
      }
    }
  }
})

test('fallback PNG stream spans DEFLATE blocks without native compression',async()=>{
  const m=waterMaps({height:0},{resolution:128})
  const old=globalThis.CompressionStream
  try{
    globalThis.CompressionStream=undefined
    const raw=pngRaw(await encodeWaterMap(m.metadata,m.frame(),'normal'),128)
    assert.equal(raw.length,128*(6*128+1))
    assert.equal(raw.readUInt16BE(1),32768)
    assert.equal(raw.readUInt16BE(raw.length-2),65535)
  }finally{globalThis.CompressionStream=old}
})

test('EXR scanline table and channel planes preserve signed float32 without display conversion',async()=>{
  const plan=waterMaps(input,{resolution:22})
  const frame=plan.frame(1.7)
  const file=Buffer.from(await encodeWaterMap(plan.metadata,frame,'displacement','exr'))
  assert.equal(file.readUInt32LE(0),20000630)
  assert.equal(file.readUInt32LE(4),2)
  let p=8
  while(file[p]){
    p=file.indexOf(0,p)+1
    p=file.indexOf(0,p)+1
    p+=4+file.readUInt32LE(p)
  }
  p++
  for(let row=0;row<22;row++){
    const offset=Number(file.readBigUInt64LE(p+row*8))
    assert.equal(file.readUInt32LE(offset),row)
    assert.equal(file.readUInt32LE(offset+4),22*12)
    for(let ch=0;ch<3;ch++)for(let x=0;x<22;x++)
      assert.equal(file.readFloatLE(offset+8+(ch*22+x)*4),frame.displacement[3*(row*22+x)+2-ch])
  }
})

test('map module and portable build agree for every example, including keyed parameters and a tank',async()=>{
  for(const id of Object.keys(starterProjects())){
    const p=starterProject(id)
    const opts={resolution:12,time:4,sequenceTime:p.playback.sequenceTime,loop:4}
    const a=waterMaps(p.settings,opts),b=portable.waterMaps(p.settings,opts)
    assert.deepEqual(a.frame(2),b.frame(2))
    assert.deepEqual(a.metadata,b.metadata)
    for(const kind of Object.keys(a.frame()))await encodeWaterMap(a.metadata,a.frame(),kind,'png')
  }
})

test('archive names, manifest, single flow and frame timing agree',async()=>{
  const job={settings:input,channels:['normal','flow'],fps:8,options:{resolution:16,loop:2},format:'exr'}
  const {images}=mapBudget(job)
  assert.equal(images,17)
  let last
  const blob=await writeMaps(job,x=>{last=x})
  assert.equal(last.written,images)
  const bytes=Buffer.from(await blob.arrayBuffer())
  const files=new Map()
  for(let p=0;bytes.readUInt32LE(p)===0x04034b50;){
    const n=bytes.readUInt16LE(p+26),size=bytes.readUInt32LE(p+18)
    const name=bytes.toString('utf8',p+30,p+30+n)
    const content=bytes.subarray(p+30+n,p+30+n+size)
    assert.equal(bytes.readUInt32LE(p+14),checksum(content))
    files.set(name,content)
    p+=30+n+size
  }
  assert.equal(files.size,20)
  const manifest=JSON.parse(files.get('manifest.json'))
  assert.equal(manifest.frames,16)
  assert.ok(files.has('normal/normal-00016.exr'))
  assert.ok(files.has('flow.exr'))
  assert.equal(manifest.maps.flow.samples,1)
  assert.deepEqual(manifest.maps.normal.scale,[1,1,1])
})

test('refuse unsafe archive paths, bad values and unrealistic allocation requests',async()=>{
  for(const opts of [{x:NaN},{time:Infinity},{time:-1},{tile:'yes'},{size:0},{resolution:2048},
      {loop:.005},{foo:12},{weather:{rain:12}}])assert.throws(()=>waterMaps(input,opts))
  assert.throws(()=>mapBudget({options:{resolution:1024,loop:10},channels:['normal'],fps:24,format:'png'}))
  assert.throws(()=>mapBudget({options:{resolution:128,loop:2},channels:[],fps:8,format:'exr'}))
  const plan=waterMaps(input,{resolution:8})
  const fields=plan.frame()
  fields.normal[42]=NaN
  assert.throws(()=>encodeWaterMap(plan.metadata,fields,'normal'))
  await assert.rejects(()=>frameArchive().add(new Blob(), '../leak.zip'))
})
