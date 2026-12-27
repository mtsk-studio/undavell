import {flumeField} from './flume.js'
import {resolve} from './surface.js'
import {depthAt} from './bathymetry.js'

// UVF1. Header followed by 64 x 64 pairs of 32-bit surface heights and
// positive water depths per sample. The first sample is the initial state.
export function bakeFlume(options,progress=()=>{}){
  return (async()=>{
    const s=resolve(options)
    if(!s.flume||s.area==='tank')throw RangeError('Enable bounded water on an open surface first.')
    const sim=flumeField(s,(x,z)=>depthAt(s,s.depthPaint,x,z))
    const fps=12,count=Math.round((s.flumeLoop||6)*fps),size=64*64
    const buffer=new ArrayBuffer(32+count*size*8),head=new DataView(buffer)
    head.setUint32(0,0x55564631)
    head.setUint32(4,count,true);head.setUint32(8,fps,true);head.setUint32(12,64,true)
    for(const [i,n] of sim.surface.box.entries())head.setFloat32(16+4*i,n,true)
    const data=new Float32Array(buffer,32)
    for(let frame=0;frame<count;frame++){
      if(frame)sim.update(s,1/fps)
      for(let i=0;i<size;i++){
        const k=2*(frame*size+i)
        data[k]=sim.surface.data[4*i];data[k+1]=Math.max(0,sim.surface.data[4*i+1])
      }
      if(frame%4===0){progress(frame+1,count);await new Promise(done=>setTimeout(done,0))}
    }
    progress(count,count)
    return buffer
  })()
}
export function readVolume(buffer){
  const head=new DataView(buffer)
  if(buffer.byteLength<32||head.getUint32(0)!==0x55564631||head.getUint32(12,true)!==64)throw RangeError('Expected a UVF1 bake')
  const count=head.getUint32(4,true),fps=head.getUint32(8,true)
  if(!count||count>360||fps!==12||buffer.byteLength!==32+count*32768)throw RangeError('Invalid volume frame count')
  const bounds=Array.from({length:4},(_,i)=>head.getFloat32(16+4*i,true))
  if(!bounds.every(Number.isFinite)||bounds[2]<=0||bounds[3]<=0)throw RangeError('Invalid volume bounds')
  const values=new Float32Array(buffer,32)
  if(!values.every(Number.isFinite))throw RangeError('Non-finite volume data')
  if(Math.abs(bounds[2]*bounds[3]*64-1)>1e-5)throw RangeError('Inconsistent cell size')
  for(let i=1;i<values.length;i+=2)if(values[i]<0)throw RangeError('Negative water column')
  // Keep the original frame view for callers uploading directly to a GPU.
  // A reusable destination lets other hosts sample smoothly at display rate.
  function cursor(time,mode){
    if(!Number.isFinite(time)||!Number.isFinite(time*fps))throw TypeError('Enter seconds')
    const t=time*fps
    if(mode==='once')return Math.max(0,Math.min(count-1,t))
    if(mode==='repeat')return t%count+(t%count<0?count:0)
    if(mode!=='pingpong')throw RangeError('Unknown volume playback mode')
    const end=count-1
    return end?end-Math.abs(Math.abs(t)%(2*end)-end):0
  }
  return {count,fps,size:64,bounds,duration:count/fps,
    frame(time){
      const i=Math.floor(cursor(time,'repeat'))%count
      return values.subarray(i*8192,(i+1)*8192)
    },
    interpolate(time,dst=new Float32Array(8192),mode='repeat'){
      if(!(dst instanceof Float32Array)||dst.length!==8192||dst.buffer===buffer)
        throw TypeError('Use a separate 8192-float destination')
      const t=cursor(time,mode),i=Math.floor(t),a=i%count*8192,b=(i+1)%count*8192,f=t-i
      if(f===0)dst.set(values.subarray(a,a+8192))
      else for(let j=0;j<8192;j++)dst[j]=values[a+j]*(1-f)+values[b+j]*f
      return dst
    }
  }
}
