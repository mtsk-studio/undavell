import {checksum} from '../src/map-files.js'

// Single silent VP8 / VP9 track. The browser supplies compressed frames.
// Keep frame data in Blobs so assembling a movie does not require another
// contiguous copy of all the encoded bytes.
export function webmTrack({width,height,fps,codec}){
  const vp=codec==='vp8'?'V_VP8':codec.startsWith('vp09.')?'V_VP9':null
  if(!vp||![width,height,fps].every(n=>Number.isInteger(n)&&n>0))throw TypeError('Invalid video format')
  function uint(n){
    const bytes=[]
    do{bytes.unshift(n%256);n=Math.floor(n/256)}while(n>0)
    return Uint8Array.from(bytes)
  }
  function size(n){
    let flag=128,width=1
    while(n>=flag-1){flag*=128;width++}
    const result=new Uint8Array(width)
    const value=uint(n+flag)
    result.set(value,width-value.length)
    return result
  }
  function element(id,...parts){
    const payload=new Blob(parts)
    return new Blob([uint(id),size(payload.size),payload])
  }
  function number(id,n){return element(id,uint(n))}
  function real(id,n){
    const bytes=new DataView(new ArrayBuffer(8))
    bytes.setFloat64(0,n,false)
    return element(id,bytes)
  }
  const header=element(0x1a45dfa3,number(0x4286,1),number(0x42f7,1),number(0x42f2,4),
    number(0x42f3,8),element(0x4282,'webm'),number(0x4287,4),number(0x4285,2))
  const tracks=element(0x1654ae6b,element(0xae,
    number(0xd7,1),number(0x73c5,1),number(0x83,1),number(0x9c,0),
    element(0x86,vp),number(0x23e383,Math.round(1e9/fps)),
    element(0xe0,number(0xb0,width),number(0xba,height))))
  const clusters=[],times=[]
  let blocks=[],count=0,origin=0,last=-1
  function seal(){
    if(!blocks.length)return
    times.push(origin)
    clusters.push(element(0x1f43b675,number(0xe7,origin),...blocks))
    blocks=[]
  }
  function add(chunk){
    const key=chunk.type==='key',t=Math.round(chunk.timestamp/1000)
    if(!Number.isSafeInteger(t)||t<0||t<=last||!count&&!key)throw Error('Invalid encoded frame order')
    if(key){seal();origin=t}
    const delta=t-origin
    if(delta>32767)throw Error('Video keyframes are too far apart')
    const payload=new Uint8Array(4+chunk.byteLength)
    payload.set([0x81,delta>>8,delta&255,key?0x80:0])
    chunk.copyTo(payload.subarray(4))
    blocks.push(element(0xa3,payload))
    last=t
    count++
  }
  function finish(expected){
    if(!count||count!==expected)throw Error('The video encoder did not return every frame.')
    seal()
    const info=element(0x1549a966,number(0x2ad7b1,1000000),real(0x4489,1000*count/fps),
      element(0x4d80,'Undavell'),element(0x5741,'Undavell Water Studio'))
    let offset=info.size+tracks.size
    const links=clusters.map((cluster,i)=>{
      const link=element(0xbb,number(0xb3,times[i]),element(0xb7,number(0xf7,1),number(0xf1,offset)))
      offset+=cluster.size
      return link
    })
    const cues=element(0x1c53bb6b,...links)
    const segment=element(0x18538067,info,tracks,...clusters,cues)
    return new Blob([header,segment],{type:'video/webm'})
  }
  return {add,finish}
}

// Blend camera directions across the short arc. A fitted tank retains its
// responsive orbit instead of interpolating two device-specific positions.
export function cameraBetween(a,b,progress){
  if(a.scene!==b.scene||a.area!==b.area||a.area==='tank'&&a.tankView!==b.tankView||!!a.framing!==!!b.framing)
    throw RangeError('Choose compatible camera views')
  if(!Number.isFinite(progress))throw RangeError('Expected finite camera progress')
  if(progress<=0)return a
  if(progress>=1)return b
  const u=progress*progress*(3-2*progress)
  const from=a.framing||a.view,to=b.framing||b.view,pose={}
  for(const key of Object.keys(from)){
    let delta=to[key]-from[key]
    if(key==='yaw')delta=((delta%360+540)%360)-180
    pose[key]=from[key]+u*delta
  }
  return a.framing?{...a,framing:pose}:{...a,view:pose}
}

// PNGs are already compressed. ZIP's stored method keeps a frame sequence
// portable without loading another encoder or a second copy of the images.
export function frameArchive(){
  const packets=[],directory=[]
  let offset=0
  function header(signature,fields){
    const buffer=new DataView(new ArrayBuffer(4+fields.reduce((n,[bytes])=>n+bytes,0)))
    buffer.setUint32(0,signature,true)
    let at=4
    for(const [size,v] of fields){
      if(size===2)buffer.setUint16(at,v,true)
      else buffer.setUint32(at,v,true)
      at+=size
    }
    return buffer
  }
  async function add(blob,path='water-'+String(directory.length+1).padStart(5,'0')+'.png'){
    if(typeof path!=='string'||path.length>128||!/^([A-Za-z0-9_-]+\/)*[A-Za-z0-9_-]+\.[a-z0-9]+$/.test(path))
      throw RangeError('Expected a simple relative file name')
    if(offset+blob.size>384*1024*1024||directory.length>=65535)throw RangeError('Archive exceeds its limit. Use a shorter clip or a smaller size.')
    const data=new Uint8Array(await blob.arrayBuffer())
    const name=new TextEncoder().encode(path)
    const common=[[2,20],[2,0],[2,0],[2,0],[2,33],[4,checksum(data)],[4,blob.size],[4,blob.size],[2,name.length],[2,0]]
    const local=header(0x04034b50,common)
    const entry=header(0x02014b50,[[2,20],...common,[2,0],[2,0],[2,0],[4,0],[4,offset]])
    packets.push(local,name,blob)
    directory.push(new Blob([entry,name]))
    offset+=local.byteLength+name.length+blob.size
  }
  function finish(){
    const index=new Blob(directory)
    const end=header(0x06054b50,[[2,0],[2,0],[2,directory.length],[2,directory.length],[4,index.size],[4,offset],[2,0]])
    return new Blob([...packets,index,end],{type:'application/zip'})
  }
  return {add,finish}
}
