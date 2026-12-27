import {resolve,climate,spectrum,activeWaveModel,waveChange} from './surface.js'
import {shoreProfile,shoreline} from './bathymetry.js'

// Export a finite piece of the active surface. Positions are in world metres.
// The vertices follow their water parcels, so a crest can move laterally as
// well as vertically. Lighting, foam, interactions and scenery stay in WebGL.
export function oceanGLB(settings,options={}){
  return meshFile(settings,options)
}

// Keep the grid in local coordinates and place its origin at the centre
// through the scene node. This holds up even for small areas far offshore.
export function flatGrid(size,x,z,segments){
  const calm={scene:'ocean',area:'infinite',weather:'clear',waveModel:'standard',height:0}
  return meshFile(calm,{size,segments},[x,0,z])
}

function meshFile(settings,options,placement){
  const cfg=resolve(settings)
  if(cfg.flume)throw RangeError('Use a volume bake for simulated depths. GLB exports the procedural ocean only.')
  if(cfg.scene!=='ocean'||cfg.area==='tank'){
    throw new RangeError('Select Open Sea and a non-tank water shape')
  }
  if(!options||typeof options!=='object'||Array.isArray(options))throw new TypeError('Expected GLB options')
  for(const key of Object.keys(options)){
    if(!['time','sequenceTime','size','segments','duration','fps','x','z'].includes(key))throw new TypeError('Unknown GLB option '+key)
  }
  const {time=0,sequenceTime=time,size=48,segments=40,duration=0,fps=8,x=0,z=0}=options
  if(![time,sequenceTime,size,x,z,duration].every(Number.isFinite)||time<0||sequenceTime<0||size<=0||duration<0||duration>6){
    throw new RangeError('Use finite coordinates, positive size, nonnegative time and duration from 0 to 6 seconds')
  }
  if(!Number.isInteger(segments)||segments<1||segments>256)throw new RangeError('Use 1 to 256 segments per side')
  if(!Number.isInteger(fps)||fps<1||fps>30)throw new RangeError('Use an integer frame rate from 1 to 30')
  const count=(segments+1)**2,steps=Math.ceil(duration*fps)
  if(steps>64||count*(steps+1)>750000)throw new RangeError('GLB exceeds 64 targets or 750000 sampled vertices. Reduce segments, fps or duration.')
  const cell=size/segments
  for(const center of [x,z]){
    const edge=Math.abs(center)+size*.5
    if(!Number.isFinite(Math.fround(edge))||Math.fround(edge)===Math.fround(edge-cell))throw new RangeError('GLB grid exceeds float precision')
  }
  if(time+.001===time)throw new RangeError('GLB sample time exceeds millisecond precision')
  if(steps&&(!Math.fround(duration)||time+duration/steps===time))throw new RangeError('GLB animation interval is too small')

  // A held keyframe can have a different clock from the moving water.
  // Sample channel animation at each morph key and retain the FFT plan.
  const env={clock:time,sequenceTime,weather:{}}
  let live=climate(cfg,env,Infinity),field=spectrum(live)
  let evaluate=gridSampler(field,segments,cell,x-size*.5,z-size*.5)
  const indices=count<=65535?new Uint16Array(segments*segments*6):new Uint32Array(segments*segments*6)
  let n=0
  for(let j=0;j<segments;j++)for(let i=0;i<segments;i++){
    const a=j*(segments+1)+i,b=a+segments+1
    indices[n++]=a;indices[n++]=b;indices[n++]=a+1
    indices[n++]=a+1;indices[n++]=b;indices[n++]=b+1
  }
  const name=placement?'Undavell · Water map grid':'Undavell · Open sea · '+({natural:'Real-world',fantasy:'Cinematic',game:'Game',anime:'Anime'})[cfg.style]
  const parts=[],bufferViews=[],accessors=[]
  let byteLength=0
  // Every array occupies a multiple of four bytes, including the index buffer
  // which stores two triangles per cell. Bounds are measured after rounding.
  function add(data,type,target,bounds=false){
    const width=type==='VEC3'?3:type==='VEC2'?2:1
    const componentType=data instanceof Float32Array?5126:data instanceof Uint16Array?5123:5125
    const record={bufferView:bufferViews.length,componentType,type,count:data.length/width}
    if(bounds){
      record.min=Array(width).fill(Infinity)
      record.max=Array(width).fill(-Infinity)
      for(let i=0;i<data.length;i++){
        const axis=i%width
        record.min[axis]=Math.min(record.min[axis],data[i])
        record.max[axis]=Math.max(record.max[axis],data[i])
      }
    }
    bufferViews.push({buffer:0,byteOffset:byteLength,byteLength:data.byteLength,target})
    byteLength+=data.byteLength
    parts.push(data)
    return accessors.push(record)-1
  }
  function attributes(data){
    return {POSITION:add(data.position,'VEC3',34962,true),NORMAL:add(data.normal,'VEC3',34962)}
  }
  const base=evaluate(time,field.shore)
  const primitive={attributes:attributes(base),indices:add(indices,'SCALAR',34963),material:0,mode:4}
  // glTF's top-left image origin corresponds to the low-Z map row.
  // Keep texture coordinates fixed to water parcels through all morphs.
  const uv=new Float32Array(count*2)
  for(let j=0,o=0;j<=segments;j++)for(let i=0;i<=segments;i++){
    uv[o++]=i/segments
    uv[o++]=j/segments
  }
  primitive.attributes.TEXCOORD_0=add(uv,'VEC2',34962)
  const mesh={name,primitives:[primitive],extras:{geometryOnly:true,bakedOptics:false,time,duration,size,segments,x,z,weather:live.weather,waveModel:activeWaveModel(live)}}
  const tint=[1,3,5].map(i=>{
    const v=parseInt(live.deep.slice(i,i+2),16)/255
    return v<=.04045?v/12.92:((v+.055)/1.055)**2.4
  })
  const doc={
    asset:{version:'2.0',generator:'Undavell'},scene:0,scenes:[{nodes:[0]}],nodes:[{name,mesh:0}],meshes:[mesh],
    materials:[{name:'Deep water tint · geometry only',doubleSided:true,pbrMetallicRoughness:{
      baseColorFactor:[...tint,1],metallicFactor:0,roughnessFactor:.19
    }}],accessors,bufferViews
  }
  if(placement){
    doc.nodes[0].translation=placement
    mesh.extras={size,segments,x:placement[0],z:placement[2],geometryOnly:true,flatGrid:true}
  }
  if(steps){
    // The reference frame has zero weights. LINEAR blending between two
    // one-hot rows produces a blend of the two absolute sampled surfaces.
    const times=new Float32Array(steps+1),weights=new Float32Array((steps+1)*steps)
    mesh.weights=Array(steps).fill(0)
    primitive.targets=[]
    for(let key=1;key<=steps;key++){
      times[key]=duration*key/steps
      weights[key*steps+key-1]=1
      if(cfg.timeline?.enabled||cfg.weatherCycle){
        env.clock=time+times[key]
        const next=climate(cfg,env,times[key]-times[key-1])
        if(waveChange(live,next)){
          field=spectrum(next,field)
          evaluate=gridSampler(field,segments,cell,x-size*.5,z-size*.5)
        }
        live=next
        field.shore=shoreline(live,live.depthPaint)
      }
      const frame=evaluate(time+times[key],field.shore)
      for(let i=0;i<frame.position.length;i++){
        frame.position[i]-=base.position[i]
        frame.normal[i]-=base.normal[i]
      }
      primitive.targets.push(attributes(frame))
    }
    const input=add(times,'SCALAR',undefined,true),output=add(weights,'SCALAR')
    doc.animations=[{name:'Open sea swell',samplers:[{input,output,interpolation:'LINEAR'}],
      channels:[{sampler:0,target:{node:0,path:'weights'}}]}]
  }
  doc.buffers=[{byteLength}]
  return binaryScene(doc,parts,byteLength)
}

// Separate X and Z phases so even an animated patch needs only two rows
// of sine and cosine evaluations per wave, instead of a pair per vertex.
export function gridSampler({waves,phase,drift,crestShape,peaks,pinch,packetRms,fft},segments,step,left,near,relative=false){
  const width=segments+1,stride=phase.length
  const columns=new Float64Array(width*stride),row=new Float64Array(stride)
  const harmonic=new Float64Array(waves.length/4)
  for(let i=0;i<waves.length;i+=4){
    const k=waves[i+2]
    harmonic[i/4]=peaks?.[i/4]?peaks[i/4]-1:drift?Math.min(.14,crestShape*k*waves[i+3]):crestShape
    for(let col=0;col<width;col++){
      const p=col*stride+i/2,angle=k*waves[i]*(left+col*step)
      columns[p]=Math.sin(angle)
      columns[p+1]=Math.cos(angle)
    }
  }
  return (time,shore)=>{
    fft?.update(time)
    const position=new Float32Array(width*width*3),normal=new Float32Array(position.length)
    const compression=relative?new Float32Array(width*width):null
    let o=0
    for(let j=0;j<width;j++){
      const v=near+j*step
      for(let i=0;i<waves.length;i+=4){
        const t=waves[i+2]*waves[i+1]*v-phase[i/2]*time+phase[i/2+1]
        row[i/2]=Math.sin(t)
        row[i/2+1]=Math.cos(t)
      }
      for(let col=0;col<width;col++){
        let x=left+col*step,z=v,y=0,xx=1,xz=0,zz=1,yx=0,yz=0
        for(let i=0;i<waves.length;i+=4){
          const a=waves[i],b=waves[i+1],k=waves[i+2],h=waves[i+3],q=harmonic[i/4]
          const r=i/2,p=col*stride+r
          const s=columns[p]*row[r+1]+columns[p+1]*row[r]
          const c=h*(columns[p+1]*row[r+1]-columns[p]*row[r])
          x+=drift*c*a
          z+=drift*c*b
          y+=h*(s+q*(2*s*s-1))
          // Derivatives of displaced X,Y,Z with respect to the grid axes.
          const stretch=drift*k*h*s
          let slope=k*c*(1+4*q*s)
          if(pinch&&i<60){
            const radius=Math.sqrt(1.0009-s)
            y+=h*pinch*(.90147891-radius-.59869553*s)
            slope+=k*c*pinch*(.5/radius-.59869553)
          }
          xx-=stretch*a*a
          xz-=stretch*a*b
          zz-=stretch*b*b
          yx+=slope*a
          yz+=slope*b
        }
        if(pinch&&packetRms>0){
          const radius=Math.sqrt(y*y+.0625*packetRms**2)
          const gain=.55*pinch,slope=1+gain*y/radius
          y+=gain*(radius-.864*packetRms)
          yx*=slope
          yz*=slope
        }
        let zx=xz
        if(fft){
          const extra=fft.sample(left+col*step,v)
          y+=extra.height
          yx+=extra.dx
          yz+=extra.dz
          if(fft.orbit){
            x+=extra.ox
            z+=extra.oz
            xx+=extra.xx
            zz+=extra.zz
            xz+=extra.xz
            zx+=extra.zx??extra.xz
          }
          if(relative)compression[o/3]=extra.compression
        }
        if(shore){
          const a=shoreProfile(shore,x,z)
          if(a){
            yx=yx*a[0]+y*(xx*a[1]+zx*a[2])
            yz=yz*a[0]+y*(xz*a[1]+zz*a[2])
            y*=a[0]
          }
        }
        const nx=zx*yz-zz*yx,ny=xx*zz-xz*zx,nz=xz*yx-xx*yz
        const inv=1/Math.hypot(nx,ny,nz)
        // Keep millimetre-scale motion when the patch is far from the origin.
        // A map stores offsets from its lattice, a mesh uses full positions.
        if(relative)compression[o/3]+=1-ny
        position[o]=relative?x-(left+col*step):x
        position[o+1]=y
        position[o+2]=relative?z-v:z
        normal[o]=nx*inv;normal[o+1]=ny*inv;normal[o+2]=nz*inv
        o+=3
      }
    }
    return {position,normal,compression}
  }
}

// GLB 2.0 uses little-endian words and a UTF-8 JSON chunk padded with spaces.
export function binaryScene(doc,parts,length){
  const json=new TextEncoder().encode(JSON.stringify(doc))
  const jsonSize=(json.length+3)&~3
  const bytes=new Uint8Array(28+jsonSize+length)
  const header=new DataView(bytes.buffer)
  header.setUint32(0,0x46546c67,true)
  header.setUint32(4,2,true)
  header.setUint32(8,bytes.length,true)
  header.setUint32(12,jsonSize,true)
  header.setUint32(16,0x4e4f534a,true)
  bytes.set(json,20)
  bytes.fill(32,20+json.length,20+jsonSize)
  header.setUint32(20+jsonSize,length,true)
  header.setUint32(24+jsonSize,0x004e4942,true)
  const little=new Uint8Array(new Uint16Array([1]).buffer)[0]===1
  let offset=28+jsonSize
  for(const part of parts){
    const data=new Uint8Array(part.buffer,part.byteOffset,part.byteLength)
    if(little)bytes.set(data,offset)
    else for(let i=0;i<data.length;i++)bytes[offset+i]=data[i^(part.BYTES_PER_ELEMENT-1)]
    offset+=part.byteLength
  }
  return bytes
}
