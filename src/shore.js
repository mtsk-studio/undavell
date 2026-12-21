import {normalizePaint} from './bathymetry.js'

// One-time terrain bake. Rasterize the highest ground surface into the
// existing, portable depth format. No raycaster per pixel or GPU readback.
// Pass the floor / island group, excluding bridges, boats and water meshes.
export function terrainDepth(T,ground,options={}){
  if(!ground?.isObject3D||!ground.traverseVisible)throw TypeError('Select a Three.js terrain mesh or group')
  const {resolution=128,maxDepth=24,fillDepth=maxDepth}=options
  if(!Number.isFinite(maxDepth)||maxDepth<=0||maxDepth>1e5||
     !Number.isFinite(fillDepth)||fillDepth<0||fillDepth>maxDepth)
    throw RangeError('Use positive maximum depth and a gap depth between zero and that maximum')
  ground.updateWorldMatrix(true,true)
  let bounds=options.bounds
  if(bounds===undefined){
    const {min,max}=new T.Box3().setFromObject(ground)
    bounds=[min.x,min.z,max.x,max.z]
  }
  if(!Array.isArray(bounds)||bounds.length!==4||!bounds.every(Number.isFinite))
    throw TypeError('Terrain bounds must be [xMin, zMin, xMax, zMax]')
  const [left,near,right,far]=bounds.map(Math.fround)
  const span=right-left,run=far-near
  if(!(span>0&&run>0&&Number.isFinite(span+run)))throw RangeError('Select ground with nonzero width and length')
  let width,height
  if(Array.isArray(resolution)&&resolution.length===2)[width,height]=resolution
  else if(Number.isInteger(resolution)){
    width=span>=run?resolution:Math.max(2,Math.round((resolution-1)*span/run)+1)
    height=run>=span?resolution:Math.max(2,Math.round((resolution-1)*run/span)+1)
  }
  if(![width,height].every(n=>Number.isInteger(n)&&n>=2&&n<=256))
    throw RangeError('Choose 2 to 256 terrain samples per side')
  const data=new Float32Array(width*height).fill(Infinity)
  const scaleX=(width-1)/span,scaleZ=(height-1)/run
  const v=new T.Vector3()
  let touched=0
  function bake(mesh){
    if(!mesh.isMesh)return
    if(mesh.isBatchedMesh||mesh.isInstancedMesh&&mesh.morphTexture)
      throw TypeError('Select ordinary meshes or rigid instances for terrain depth')
    const {index,attributes,drawRange}=mesh.geometry
    const pos=attributes.position
    if(!pos?.count)return
    const count=index?index.count:pos.count
    const start=Math.max(0,Math.floor(drawRange.start))
    const end=Math.min(count,start+drawRange.count)
    const vertices=new Float64Array(pos.count*3),stamp=new Uint32Array(pos.count)
    const instances=mesh.isInstancedMesh?mesh.count:1
    const matrix=mesh.isInstancedMesh?new T.Matrix4():mesh.matrixWorld
    for(let instance=0;instance<instances;instance++){
      if(mesh.isInstancedMesh){
        mesh.getMatrixAt(instance,matrix)
        matrix.premultiply(mesh.matrixWorld)
      }
      function vertex(offset){
        const i=index?index.getX(offset):offset
        if(!Number.isInteger(i)||i<0||i>=pos.count)throw RangeError('Terrain index is out of range')
        if(stamp[i]===instance+1)return 3*i
        stamp[i]=instance+1
        if(mesh.getVertexPosition)mesh.getVertexPosition(i,v)
        else v.fromBufferAttribute(pos,i)
        v.applyMatrix4(matrix)
        if(!Number.isFinite(v.x+v.y+v.z))throw RangeError('Invalid terrain position')
        vertices[i*3]=(v.x-left)*scaleX
        vertices[i*3+1]=v.y
        vertices[i*3+2]=(v.z-near)*scaleZ
        return i*3
      }
      for(let i=start;i+2<end;i+=3)rasterTriangle(vertices,vertex(i),vertex(i+1),vertex(i+2))
    }
  }
  function rasterTriangle(v,a,b,c){
    const ax=v[a],az=v[a+2],bx=v[b],bz=v[b+2],cx=v[c],cz=v[c+2]
    const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx)-.0001))
    const x1=Math.min(width-1,Math.floor(Math.max(ax,bx,cx)+.0001))
    const z0=Math.max(0,Math.ceil(Math.min(az,bz,cz)-.0001))
    const z1=Math.min(height-1,Math.floor(Math.max(az,bz,cz)+.0001))
    if(x1<x0||z1<z0)return
    const ux=bx-ax,uz=bz-az,vx=cx-ax,vz=cz-az
    const area=ux*vz-uz*vx
    if(Math.abs(area)<1e-12)return // Vertical wall or zero-area face.
    const ay=v[a+1],uy=v[b+1]-ay,vy=v[c+1]-ay
    const du=vz/area,dv=-uz/area
    for(let z=z0;z<=z1;z++){
      let u=((x0-ax)*vz-(z-az)*vx)/area
      let t=((z-az)*ux-(x0-ax)*uz)/area
      for(let x=x0;x<=x1;x++,u+=du,t+=dv){
        // Both windings, with a small shared-edge tolerance at float precision.
        if(u<-.000005||t<-.000005||u+t>1.000005)continue
        const i=x+z*width
        const depth=Math.max(0,Math.min(maxDepth,-(ay+uy*u+vy*t)))
        if(depth<data[i]){
          if(data[i]===Infinity)touched++
          data[i]=depth
        }
      }
    }
  }
  ground.traverseVisible(bake)
  if(!touched)throw RangeError('No ground covered the selected area. Check the bounds and resolution.')
  for(let i=0;i<data.length;i++)if(data[i]===Infinity)data[i]=fillDepth
  return shapeBanks({width,height,bounds:[left,near,right,far],data},options.clearance,options.edgeWidth)
}

// Two passes over the static map. Distances are in metres even on a
// rectangular grid. Never deepen an existing shoal or mutate its samples.
export function shapeBanks(source,clearance=0,edgeWidth=0){
  const base=normalizePaint(source)
  if(!base)throw TypeError('Supply a painted depth map')
  if(![clearance,edgeWidth].every(n=>Number.isFinite(n)&&n>=0&&n<=1000))
    throw RangeError('Bank distances must be between 0 and 1000 metres')
  if(clearance===0&&edgeWidth===0)return base
  const {width:w,height:h,bounds:b}=base
  const dx=(b[2]-b[0])/(w-1),dz=(b[3]-b[1])/(h-1),diagonal=Math.hypot(dx,dz)
  const data=new Float32Array(base.data),distance=new Float32Array(data.length)
  for(let i=0;i<data.length;i++)distance[i]=data[i]===0?0:Infinity
  for(const step of [1,-1]){
    for(let i=step>0?0:data.length-1;i>=0&&i<data.length;i+=step){
      const x=i%w,j=i-w*step
      const back=x-step>=0&&x-step<w,next=x+step>=0&&x+step<w
      let d=distance[i]
      if(back)d=Math.min(d,distance[i-step]+dx)
      if(j>=0&&j<data.length){
        d=Math.min(d,distance[j]+dz)
        if(back)d=Math.min(d,distance[j-step]+diagonal)
        if(next)d=Math.min(d,distance[j+step]+diagonal)
      }
      distance[i]=d
    }
  }
  for(let i=0;i<data.length;i++){
    const d=distance[i]-clearance
    if(d<=1e-6)data[i]=0
    else if(d<edgeWidth){
      const u=d/edgeWidth
      data[i]*=u*u*(3-2*u)
    }
  }
  return normalizePaint({width:w,height:h,bounds:b,data})
}
