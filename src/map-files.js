// Linear data images for engines and compositors. No browser color transform,
// display transfer function, alpha premultiplication or canvas quantisation.
const crcTable=Uint32Array.from({length:256},(_,i)=>{
  let c=i
  for(let b=0;b<8;b++)c=c&1?0xedb88320^(c>>>1):c>>>1
  return c
})
export function checksum(bytes){
  let sum=0xffffffff
  for(let i=0;i<bytes.length;i++)sum=(sum>>>8)^crcTable[(sum^bytes[i])&255]
  return (sum^0xffffffff)>>>0
}

const mapChannels={
  displacement:['X offset (m)','Y offset (m)','Z offset (m)'],
  normal:['normal X','normal Z','normal Y (up)'],
  masks:['foam potential','depth (m)','wet coverage'],
  flow:['zone velocity X (m/s)','zone velocity Z (m/s)','roughness multiplier']
}
export function mapInfo(meta,kind,format='png'){
  if(!Object.hasOwn(mapChannels,kind))throw RangeError('Unknown water map channel')
  if(!['png','exr'].includes(format))throw RangeError('Choose png or exr')
  const {maxOffset,maxDepth}=meta||{}
  if(![maxOffset,maxDepth].every(v=>Number.isFinite(v)&&v>0))throw RangeError('Missing water map scale')
  const ranges={displacement:[-maxOffset,-maxOffset,-maxOffset],normal:[-1,-1,-1],masks:[1,maxDepth,1],flow:[-3,-3,2]}
  // Negative entries denote signed channels. Code 32768 represents a true
  // zero, avoiding lateral motion on a still surface. Use one transfer per
  // channel across every frame in a sequence, independent of its extrema.
  const rgb=format==='png'?ranges[kind]:[1,1,1]
  return {channels:[...mapChannels[kind]],scale:rgb.map(v=>v<0?-v*65535/32767:v),bias:rgb.map(v=>v<0?v*32768/32767:0)}
}

// A single uncompressed scanline part, with standard OpenEXR FLOAT channels.
// Applications expect planar scanlines sorted by channel name, even though
// the producer's memory and material sockets use interleaved RGB.
function scanlineEXR(n,values){
  const head=[]
  const byte=n=>head.push(n&255)
  const number=v=>{byte(v);byte(v>>>8);byte(v>>>16);byte(v>>>24)}
  const name=s=>{for(let i=0;i<s.length;i++)byte(s.charCodeAt(i));byte(0)}
  function attribute(key,type,size,write){
    name(key);name(type);number(size)
    const start=head.length
    write()
    if(head.length-start!==size)throw Error('EXR header length mismatch')
  }
  number(20000630);number(2)
  attribute('channels','chlist',55,()=>{
    for(const key of ['B','G','R']){
      name(key);number(2);number(0);number(1);number(1)
    }
    byte(0)
  })
  attribute('compression','compression',1,()=>byte(0))
  const frame=()=>{number(0);number(0);number(n-1);number(n-1)}
  attribute('dataWindow','box2i',16,frame)
  attribute('displayWindow','box2i',16,frame)
  attribute('lineOrder','lineOrder',1,()=>byte(0))
  const one=()=>number(0x3f800000)
  attribute('pixelAspectRatio','float',4,one)
  attribute('screenWindowCenter','v2f',8,()=>{number(0);number(0)})
  attribute('screenWindowWidth','float',4,one)
  byte(0)
  const start=head.length+8*n,span=12*n
  const bytes=new Uint8Array(start+n*(8+span))
  bytes.set(head)
  const data=new DataView(bytes.buffer)
  for(let j=0;j<n;j++){
    const at=start+j*(span+8)
    // The maximum image is 1024 square, so the high four bytes remain zero.
    data.setUint32(head.length+8*j,at,true)
    data.setInt32(at,j,true)
    data.setUint32(at+4,span,true)
    let ptr=at+8
    for(let ch=2;ch>=0;ch--)for(let i=0;i<n;i++){
      data.setFloat32(ptr,values[3*(j*n+i)+ch],true)
      ptr+=4
    }
  }
  return bytes
}

// A scanline can be stored without a compressor on older WebGL browsers.
// Each finalised block carries at most 65535 bytes and a one's-complement
// length. The trailing Adler sum covers the original scanline stream.
function storeStream(data){
  const out=new Uint8Array(6+data.length+Math.ceil(data.length/65535)*5)
  out.set([120,1])
  let a=1,b=0,p=2
  for(let i=0;i<data.length;){
    const n=Math.min(65535,data.length-i)
    out[p++]=i+n===data.length?1:0
    out[p++]=n;out[p++]=n>>>8
    out[p++]=~n;out[p++]=~n>>>8
    out.set(data.subarray(i,i+n),p)
    for(let end=i+n;i<end;i++){a=(a+data[i])%65521;b=(b+a)%65521}
    p+=n
  }
  new DataView(out.buffer).setUint32(p,(b<<16)|a)
  return out
}
async function linearPNG(n,values,{scale,bias}){
  const raw=new Uint8Array(n*(n*6+1))
  const inv=scale.map(x=>65535/x)
  for(let j=0,p=0,v=0;j<n;j++){
    p++ // filter 0
    for(let i=0;i<n;i++)for(let channel=0;channel<3;channel++){
      const q=Math.round((values[v++]-bias[channel])*inv[channel])
      if(q<0||q>65535)throw RangeError('Water map value exceeds the recorded scale')
      raw[p++]=q>>>8;raw[p++]=q
    }
  }
  let compressed
  if(typeof CompressionStream==='function'){
    const stream=new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))
    compressed=new Uint8Array(await new Response(stream).arrayBuffer())
  }else compressed=storeStream(raw)
  const bytes=new Uint8Array(57+compressed.length)
  const view=new DataView(bytes.buffer)
  bytes.set([137,80,78,71,13,10,26,10])
  let at=8
  function chunk(label,payload){
    view.setUint32(at,payload.length)
    const start=at+4
    for(let i=0;i<4;i++)bytes[start+i]=label.charCodeAt(i)
    bytes.set(payload,start+4)
    at=start+4+payload.length
    view.setUint32(at,checksum(bytes.subarray(start,at)))
    at+=4
  }
  chunk('IHDR',Uint8Array.of(0,0,n>>>8,n,0,0,n>>>8,n,16,2,0,0,0))
  chunk('IDAT',compressed)
  chunk('IEND',new Uint8Array())
  return bytes
}

export function encodeWaterMap(meta,frame,kind,format='png'){
  const info=mapInfo(meta,kind,format)
  const n=meta.resolution,v=frame?.[kind]
  if(!Number.isInteger(n)||n<4||n>1024||!(v instanceof Float32Array)||v.length!==n*n*3)
    throw TypeError('Use a water map frame and its matching resolution')
  for(let i=0;i<v.length;i++)if(!Number.isFinite(v[i]))throw TypeError('Water map samples must be finite')
  return format==='png'?linearPNG(n,v,info):Promise.resolve(scanlineEXR(n,v))
}
