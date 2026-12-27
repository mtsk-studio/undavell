import {test} from 'node:test'
import assert from 'node:assert/strict'
import {webmTrack,frameArchive,cameraBetween} from '../studio/movie.js'

test('camera move fits an orbit, takes the short yaw arc, and preserves endpoints',()=>{
  const a={scene:'ocean',area:'infinite',view:{yaw:175,altitude:2}}
  const b={...a,view:{yaw:-175,altitude:10}}
  assert.equal(cameraBetween(a,b,0),a)
  assert.equal(cameraBetween(a,b,1),b)
  assert.deepEqual(cameraBetween(a,b,.5).view,{yaw:180,altitude:6})
  const tank={scene:'tank',area:'tank',framing:{zoom:1,yaw:10,pitch:13}}
  assert.deepEqual(cameraBetween(tank,{...tank,framing:{zoom:2,yaw:24,pitch:23}},.5).framing,{zoom:1.5,yaw:17,pitch:18})
  assert.throws(()=>cameraBetween(tank,b,.5))
})
test('WebM track checks output order, first keyframe and expected frame count',()=>{
  const track=webmTrack({width:640,height:360,fps:25,codec:'vp8'})
  const delta={timestamp:0,type:'delta',byteLength:4,copyTo:()=>{}}
  assert.throws(()=>track.add(delta))
  track.add({...delta,type:'key'})
  assert.throws(()=>track.add(delta))
  track.add({...delta,timestamp:40000})
  assert.throws(()=>track.finish(3))
  assert.equal(track.finish(2).type,'video/webm')
})
test('frame sequence records correct names, standard CRC-32 and central directory offsets',async()=>{
  const sequence=frameArchive()
  for(const text of ['123456789','abc'])await sequence.add(new Blob([text]))
  const bytes=new DataView(await sequence.finish().arrayBuffer())
  const val=(offset)=>bytes.getUint32(offset,true)
  assert.equal(val(0),0x04034b50)
  assert.equal(val(14),0xcbf43926)
  const end=bytes.byteLength-22
  assert.equal(val(end),0x06054b50)
  assert.equal(bytes.getUint16(end+10,true),2)
  const offset=val(end+16)
  assert.equal(val(offset),0x02014b50)
  const n=bytes.getUint16(offset+28,true)
  assert.equal(new TextDecoder().decode(new Uint8Array(bytes.buffer,offset+46,n)),'water-00001.png')
  assert.equal(val(offset+46+n+42),30+n+9)
})
