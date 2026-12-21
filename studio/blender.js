// Studio-only, editable snapshot. Convert Studio's +Z forward to glTF -Z.
// Keep objects separate. A material is a starting point for Blender shading.
import * as module_mesh from '../src/mesh.js'
import * as module_world from '../src/world.js'
import * as module_terrain from '../src/terrain.js'
import * as module_maritime from '../src/maritime.js'
import * as module_surface from '../src/surface.js'
import * as module_dynamics from '../src/dynamics.js'

export function blenderScene(sea,aspect=16/9){
  const cfg=sea.conditions,t=sea.time
  const {scene,area,mode}=cfg,tank=area==='tank',ocean=scene==='ocean'
  const {sin,cos,min,max,exp,sqrt}=Math
  const clamp=x=>min(1,max(0,x)),ease=x=>clamp(x)**2*(3-2*clamp(x))
  const doc={asset:{version:'2.0',generator:'Undavell Water Studio'},scene:0,
    scenes:[{name:'Undavell '+scene,nodes:[],extras:{seconds:t,weather:cfg.weather,mode}}],
    nodes:[],meshes:[],materials:[],bufferViews:[],accessors:[]}
  const parts=[]
  let length=0
  function node(data){doc.scenes[0].nodes.push(doc.nodes.push(data)-1)}
  function add(data,type,n,extent={}){
    const index=type==='SCALAR'
    const array=index?new Uint32Array(data):new Float32Array(data)
    const bufferView=doc.bufferViews.push({buffer:0,byteOffset:length,byteLength:array.byteLength,target:index?34963:34962})-1
    parts.push(array)
    length+=array.byteLength
    return doc.accessors.push({bufferView,componentType:index?5125:5126,count:array.length/n,type,...extent})-1
  }
  function mesh(name,pos,indices,colors,uv,normals){
    if(!indices.length)return
    const low=[Infinity,Infinity,Infinity],high=low.map(x=>-x)
    for(let i=0;i<pos.length;i++){
      const j=i%3,value=Math.fround(pos[i])
      if(!Number.isFinite(value))throw Error('Invalid vertex in '+name)
      low[j]=min(value,low[j]);high[j]=max(value,high[j])
    }
    const attributes={POSITION:add(pos,'VEC3',3,{min:low,max:high}),COLOR_0:add(colors,'VEC3',3)}
    if(uv)attributes.TEXCOORD_0=add(uv,'VEC2',2)
    if(normals)attributes.NORMAL=add(normals,'VEC3',3)
    const material=doc.materials.push({name,doubleSided:true,pbrMetallicRoughness:{metallicFactor:0,roughnessFactor:uv?.23:.82}})-1
    const primitive={attributes,material,indices:add(indices,'SCALAR',1)}
    node({name,mesh:doc.meshes.push({name,primitives:[primitive]})-1})
  }
  const tint=hex=>[1,3,5].map(i=>(parseInt(hex.slice(i,i+2),16)/255)**2.2)
  const near=tint(cfg.shoal),deep=tint(cfg.deep)
  function grid(name,n,m,sample){
    const pos=[],uv=[],colors=[],normals=[],indices=[],wet=[]
    for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
      const u=i/n,v=j/m,k=wet.length
      const [x,y,z,rgb,normal,visible=true]=sample(u,v)
      pos.push(x,y,-z);uv.push(u,1-v);colors.push(...rgb);wet.push(visible)
      if(normal)normals.push(normal[0],normal[1],-normal[2])
      if(!i||!j)continue
      const a=k-n-2,b=a+1,c=k-1
      if(wet[a]&&wet[b]&&wet[c])indices.push(a,b,c)
      if(wet[b]&&wet[c]&&wet[k])indices.push(b,k,c)
    }
    mesh(name,pos,indices,colors,uv,normals.length?normals:null)
  }
  const bounded=area!=='infinite'
  const size=({ocean:360,cove:210,falls:68,swamp:80,oasis:46})[scene]||96
  const width=bounded?cfg.width:size,lengthZ=bounded?cfg.length:size
  const cx=bounded?cfg.centerX:0,cz=bounded?cfg.centerZ:ocean?78:scene==='cove'?46:scene==='falls'?13:8
  const X=u=>cx+width*(u-.5),Z=v=>cz+lengthZ*(v-.5)
  const n=tank?80:192
  grid('Water',n,n,(u,v)=>{
    const x=X(u),z=Z(v),p=sea.sample(x,z,t)
    const f=clamp(sea.depthAt(x,z)/max(.01,cfg.clarity))
    const color=near.map((a,i)=>a+(deep[i]-a)*f)
    return [x,p.height,z,color,p.normal,p.inside]
  })
  if(!doc.meshes.length)throw Error('No wet cells inside the export area. Check the water bounds and depth map.')
  if(tank){
    for(let i=0;i<4;i++)grid('Tank side '+(i+1),n,1,(u,v)=>{
      const x=X([u,1,1-u,0][i]),z=Z([0,u,1,1-u][i])
      return [x,v?-cfg.bedDepth:sea.sample(x,z,t).height,z,v?deep:near]
    })
    grid('Tank base',1,1,(u,v)=>[X(u),-cfg.bedDepth,Z(v),deep])
  }
  function model(name,{vertices:v,indices:ix},pose){
    const pos=[],colors=[],faces=[]
    for(let i=0;i<v.length;i+=6){
      let [x,y,z,r,g,b]=v.subarray(i,i+6)
      if(pose){
        const {basis:B,origin:O}=pose
        ;[x,y,z]=O.map((o,j)=>o+x*B[j]+y*B[3+j]+z*B[6+j])
        colors.push(...[r,g,b].map(a=>clamp(a%2)**2.2))
      }else{
        if(scene==='falls')y*=1+(cfg.fallsHeight/11-1)*ease((z-17)/6)
        const leaf=r>=2&&!ocean&&scene!=='cove'
        colors.push(...(leaf?[.1,.29,.055]:scene==='oasis'?[.8,.51,.23]:[.22,.24,.22]))
      }
      pos.push(x,y,-z)
    }
    for(let i=0;i<ix.length;i+=3)faces.push(ix[i],ix[i+2],ix[i+1])
    mesh(name,pos,faces,colors)
  }
  if(mode==='complete'&&cfg.land&&!tank){
    model('Banks',ocean?module_maritime.channel(true):scene==='cove'?module_world.coastline(.5):
      module_terrain.terrain(scene,true,cfg.gameStyle>0&&scene==='swamp'))
    if(scene==='falls'&&cfg.flow>0){
      // Sample the two river reaches and their ballistic sheets at this instant.
      const strength=cfg.flow*(1+cfg.storm*.42)
      const width=.54+.455*ease((strength-.02)/1.51)
      for(const side of [false,true])for(const river of [false,true]){
        grid((side?'Side ':'Main ')+(river?'river':'falls'),side?28:96,64,(u,v)=>{
          const run=river?v*(side?12:53):0
          const span=width+(.95+.048*sin(1.68*run+(u-.5)*3)-width)*ease(run/(side?5:8))
          const x=(side?-8.52:0)+(u-.5)*(side?2.43:11.85)*span
          const channel=exp(-3.8*(x+1.54)**2)+.84*exp(-2.74*(x-3.67)**2)
          const lip=(side?23.6:26)+.48*sin(x*1.01)+.18*cos(2.73*x)-.33*cos(1.81*x)+channel*.39-.83*ease((x-2.9)/1.7)
          const h=cfg.fallsHeight*(1-.016*cos(x*1.54))+.044*sin(4*x+t*1.87)
          if(river){
            const edge=ease((Math.abs(u-.5)-.387)/.113)*ease(run/.86)*cfg.fallsHeight*.097
            const bank=x+(side?9*v**3:0)
            const merge=side?.63*ease((bank+5.93*width)/1.3):0
            return [bank,h+module_terrain.spillRidge(x,run)*cfg.fallsHeight/11*ease(run/.53)-merge-edge,lip+run,near]
          }
          const flight=sqrt(2*(h+.64)/cfg.gravity)
          const speed=min(9/flight,2.6*strength)*(.96+.084*cos(x*1.76)+.052*sin(4.7*x))*(1.025-.24*channel)
          return [x+v*v*(u-.5)*(side?.9:1.83),h-v*v*(h+.64),lip-v*flight*speed,[.43,.72,.82]]
        })
      }
    }
  }
  if(mode==='complete'&&cfg.boat&&!tank){
    if(ocean){
      const field=module_surface.spectrum(cfg)
      if(sea.vessel)field.vessel={state:sea.vessel}
      model('Kestrel',module_maritime.trawler(),module_maritime.pose(cfg,field,t))
    }else model('Sailboat',module_world.sailboat(),{basis:[1,0,0,0,1,0,0,0,1],origin:[-15.3,sea.sample(-15.3,58.5,t).height,58.5]})
  }
  if(mode==='complete')for(const b of sea.bodies){
    const a=cos(b.yaw),s=sin(b.yaw),r=cos(b.roll),q=sin(b.roll)
    model(b.kind,module_dynamics.prop(b.kind),{origin:[b.x,b.y,b.z],basis:[a*r,q,-s*r,-a*q,r,s*q,s,0,a]})
  }
  const camera=sea.cameraBasis
  doc.cameras=[{type:'perspective',perspective:{aspectRatio:aspect,yfov:2*Math.atan(camera.lens[1]),znear:.025,zfar:5000}}]
  const axis=([x,y,z],s=1)=>[x*s,y*s,-z*s,0]
  node({name:'Studio view',camera:0,matrix:[...axis(camera.rightAxis),...axis(camera.upAxis),...axis(camera.forward,-1),...camera.eye.slice(0,2),-camera.eye[2],1]})
  // A directional key in the preview direction. Strength is a starting
  // exposure for editing rather than a photometric weather measurement.
  if((mode==='complete'||mode==='included')&&!tank&&cfg.intensity>0){
    const rad=Math.PI/180,yaw=cfg.bearing*rad,pitch=Math.abs(cfg.sun)*rad
    const s=sin(yaw),c=cos(yaw),p=sin(pitch),q=cos(pitch)
    const name=cfg.sun<0?'Moon':'Sun'
    const color=cfg.sun<0?[.48,.66,1]:tint(cfg.sunColor)
    const intensity=(cfg.sun<0?130:2100)*cfg.intensity*(1-.75*cfg.storm)
    doc.extensionsUsed=['KHR_lights_punctual']
    doc.extensions={KHR_lights_punctual:{lights:[{name,type:'directional',color,intensity}]}}
    node({name,extensions:{KHR_lights_punctual:{light:0}},
      matrix:[-c,0,-s,0,-s*p,q,c*p,0,s*q,p,-c*q,0,0,20,0,1]})
  }
  doc.buffers=[{byteLength:length}]
  return module_mesh.binaryScene(doc,parts,length)
}
