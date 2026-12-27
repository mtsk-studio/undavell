import test from 'node:test'
import assert from 'node:assert/strict'
import {checkDepthImage} from '../studio/depth-files.js'

test('Check encoded map dimensions before allocating pixels',()=>{
  const png=new Uint8Array(33)
  const header=new DataView(png.buffer)
  header.setUint32(0,0x89504e47)
  header.setUint32(4,0x0d0a1a0a)
  header.setUint32(8,13)
  header.setUint32(12,0x49484452)
  header.setUint32(16,8192)
  header.setUint32(20,4096)
  assert.deepEqual(checkDepthImage(png),{width:8192,height:4096})
  header.setUint32(20,4097)
  assert.throws(()=>checkDepthImage(png),/megapixels/)
  header.setUint32(16,0)
  assert.throws(()=>checkDepthImage(png),/megapixels/)
  for(const bytes of [new Uint8Array(),new Uint8Array(128),Uint8Array.of(255,216,255,255,255,255,255)])
    assert.throws(()=>checkDepthImage(bytes),/valid PNG/)
})

test('Depth map input recognizes JPEG and the three supported WebP headers',()=>{
  const expected={width:320,height:160}
  for(const frame of [192,193,194]){
    const jpg=Uint8Array.of(255,216,255,224,0,4,0,0,255,frame,0,8,8,0,160,1,64,1)
    assert.deepEqual(checkDepthImage(jpg),expected)
  }
  const bytes=new Uint8Array(30),v=new DataView(bytes.buffer)
  v.setUint32(0,0x52494646)
  v.setUint32(8,0x57454250)
  v.setUint32(12,0x56503858)
  v.setUint32(24,319,true)
  bytes[27]=159
  assert.deepEqual(checkDepthImage(bytes),expected)
  v.setUint32(12,0x5650384c)
  bytes[20]=47
  v.setUint32(21,319+(159<<14),true)
  assert.deepEqual(checkDepthImage(bytes),expected)
  v.setUint32(12,0x56503820)
  bytes.set([157,1,42,64,1,160,0],23)
  assert.deepEqual(checkDepthImage(bytes),expected)
})
