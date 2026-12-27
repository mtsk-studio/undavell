// Editable world-space paths. Raster tiles and simulation history never enter a look.
const bounded=(n,a,b)=>Number.isFinite(n)&&a<=n&&n<=b
const valid=new WeakSet(),collections=new WeakSet()
const frozen=v=>{valid.add(v);return Object.freeze(v)}
const check=(ok,name)=>{if(!ok)throw new RangeError('Invalid '+name)}
const text=(s,n=48)=>typeof s==='string'&&s.trim()&&s.length<=n
const list=(v,n,name,read)=>{
  check(Array.isArray(v)&&v.length<=n,name)
  return frozen(Array.from(v,read))
}
export const fieldKinds=['habitat','turbidity','foam','glints','algae','calm','material','reservoir','barrier','jet','current','vortex']
export const bioDefaults={
  bioEnabled:false,bioArea:'whole',bioStyle:'auto',bioLight:'natural',bioSource:'boat',
  bioBoat:true,bioObject:false,bioSwimmer:false,bioTouch:true,bioRain:false,bioCrest:false,
  bioSwell:false,bioContinuous:false,bioDemo:false,bioContain:true,bioGradient:false,
  bioColor:'#08caff',bioTail:'#3165eb',bioGain:1,bioFade:6,bioFloor:0,bioAttack:.13,
  bioSensitivity:1,bioMinSpeed:.22,bioDrift:1,bioNoise:.55,bioDensity:.68,bioScale:1,bioSeed:17,
  bioProp:1,bioHull:.58,bioArms:.46,bioEdge:.75,bioBubbles:.48,bioDepth:.34,
  bioHalo:.5,bioLimit:.85,bioWidth:1,bioCurve:1.35,bioSteps:4,bioPixel:.18,bioSoft:.35,
  bioTempo:1,bioRadius:5,bioOn:18,bioOff:6,bioSpill:0,
  regions:null,waveLayers:null,finishLayers:null
}
export const bioChoices={bioArea:['whole','paint','follow'],bioStyle:['auto','natural','fantasy','game','anime'],bioLight:['natural','night','always','schedule']}
export const bioRanges={
  bioGain:[0,4,.01],bioFade:[.2,20,.1],bioFloor:[0,1,.01],bioAttack:[0,2,.01],
  bioSensitivity:[0,4,.01],bioMinSpeed:[0,15,.01],bioDrift:[0,2,.01],bioNoise:[0,1,.01],
  bioDensity:[0,1,.01],bioScale:[.1,6,.01],bioSeed:[0,999,1],bioProp:[0,2,.01],bioHull:[0,2,.01],
  bioArms:[0,2,.01],bioEdge:[0,2,.01],bioBubbles:[0,2,.01],bioDepth:[0,3,.01],bioHalo:[0,2,.01],
  bioLimit:[.05,2,.01],bioWidth:[.1,4,.01],bioCurve:[.25,5,.05],bioSteps:[2,12,1],
  bioPixel:[.02,1,.01],bioSoft:[.01,1,.01],bioTempo:[.1,4,.05],bioRadius:[.1,80,.1],
  bioOn:[0,23.99,.01],bioOff:[0,23.99,.01],bioSpill:[0,2,.01]
}
export function readSource(v){
  check(text(v)&&/^[\w.:-]+$/.test(v),'emitter ID')
  return v
}
export function readRegions(v){
  if(v===null||collections.has(v))return v
  let remaining=64000
  const layers=list(v,32,'paint layers',raw=>{
    if(valid.has(raw)&&raw.paths){remaining-=raw.paths.reduce((n,p)=>n+p.points.length,0);check(remaining>=0,'point budget');return raw}
    check(raw&&typeof raw==='object'&&!Array.isArray(raw)&&!('points' in raw),'region layer')
    const {name='Bay',kind='habitat',x=0,z=0,turn=0,scale=1,amount=1,hidden=false,locked=false,
      inverted=false,fill=0,blend='max',paths=[],heading=0,force=1}=raw
    check(bounded(heading,-180,180)&&bounded(force,-4,4),'current direction or acceleration')
    check(text(name)&&fieldKinds.includes(kind)&&[x,z].every(n=>bounded(n,-1e6,1e6))&&bounded(turn,-360,360)
      &&bounded(scale,.01,100)&&bounded(amount,0,1)&&bounded(fill,0,1)&&[hidden,locked,inverted].every(n=>typeof n==='boolean')
      &&['max','add','subtract','intersect'].includes(blend),'region')
    const strokes=list(paths,2048,'paths',p=>{
      const {radius=2,soft=.5,weight=1,erase=false,closed=false,points}=p
      check(bounded(radius,.0005,8000)&&bounded(soft,0,1)&&bounded(weight,0,1)&&typeof erase==='boolean'&&typeof closed==='boolean','brush')
      check(Array.isArray(points)&&points.length>=(closed?3:1)&&(remaining-=points.length)>=0,'point budget')
      if(valid.has(p))return p
      return frozen({radius,soft,weight,erase,closed,points:list(points,64000,'path',a=>{
        check(Array.isArray(a)&&a.length===2&&a.every(n=>bounded(n,-1e6,1e6)),'stroke point')
        return Object.freeze([...a])
      })})
    })
    return frozen({name,kind,x,z,turn,scale,amount,hidden,locked,inverted,fill,blend,paths:strokes,...(kind==='current'||kind==='vortex')&&{heading,force}})
  })
  collections.add(layers)
  return layers
}
export function layerPoint(layer,x,z,inverse=false){
  const a=layer.turn*Math.PI/180,c=Math.cos(a),s=Math.sin(a)
  if(inverse){
    x-=layer.x;z-=layer.z
    return [(x*c+z*s)/layer.scale,(z*c-x*s)/layer.scale]
  }
  return [layer.x+(x*c-z*s)*layer.scale,layer.z+(x*s+z*c)*layer.scale]
}
function strokeAt(path,x,z){
  const {points,closed,radius,soft,weight}=path
  let inside=false,d=Infinity,[a,b]=closed?points.at(-1):points[0]
  for(const [u,v] of points){
    if(closed&&(v>z)!==(b>z)&&x<(a-u)*(z-v)/(b-v)+u)inside=!inside
    const dx=u-a,dz=v-b
    const t=Math.min(1,Math.max(0,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)))
    d=Math.min(d,(x-a-t*dx)**2+(z-b-t*dz)**2)
    a=u;b=v
  }
  if(closed&&!inside)return 0
  const m=Math.min(1,Math.max(0,(closed?Math.sqrt(d):radius-Math.sqrt(d))/Math.max(.000001,radius*soft)))
  return weight*(soft===0&&closed?1:m*m*(3-2*m))
}
function combine(a,b,mode){
  if(mode==='add')return Math.min(1,a+b)
  if(mode==='subtract')return Math.max(0,a-b)
  return mode==='intersect'?a*b:Math.max(a,b)
}
export function coverage(layers,x,z,kind='habitat'){
  let v=0
  for(const layer of layers||[]){
    if(layer.hidden||layer.kind!==kind)continue
    const [u,w]=layerPoint(layer,x,z,true)
    let f=layer.fill
    for(const path of layer.paths){
      const k=strokeAt(path,u,w)
      f=path.erase?f*(1-k):Math.max(f,k)
    }
    v=combine(v,layer.amount*(layer.inverted?1-f:f),layer.blend)
  }
  return v
}
// Cache only occupied 32x32 tiles, rasterizing each segment within its own
// bounding box. A change to one layer reuses the other layers' rasterizations.
const atlasCache=new WeakMap(),tileCache=new WeakMap()
function layerTiles(layer,res,left,near,unit){
  const prior=tileCache.get(layer.paths),key=[res,left,near,unit,layer.x,layer.z,layer.turn,layer.scale,layer.fill].join('/')
  if(prior?.key===key)return prior.tiles
  const tiles=new Map()
  for(const p of layer.paths){
    const erased=p.erase?new Map():null
    const pts=p.points.map(([a,b])=>layerPoint(layer,a,b))
    const r=p.radius*layer.scale
    const visit=points=>{
      let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity
      for(const [x,z] of points){x0=Math.min(x,x0);x1=Math.max(x,x1);z0=Math.min(z,z0);z1=Math.max(z,z1)}
      const path={...p,points,radius:r}
      const low=Math.max(0,Math.floor((x0-left-r)/unit)),high=Math.min(res-1,Math.ceil((x1-left+r)/unit))
      const bottom=Math.max(0,Math.floor((z0-near-r)/unit)),top=Math.min(res-1,Math.ceil((z1-near+r)/unit))
      // Feather by perpendicular distance in world space, including
      // horizontal edges. Rasterize only the narrow strip along each edge.
      const width=r*p.soft
      let distance
      if(p.closed&&width>0){
        distance=new Float32Array(res*res).fill(1)
        let [a,b]=points.at(-1)
        for(const [u,v] of points){
          const dx=u-a,dz=v-b,len=dx*dx+dz*dz||1
          const row0=Math.max(bottom,Math.floor((Math.min(b,v)-near-width)/unit))
          const row1=Math.min(top,Math.ceil((Math.max(b,v)-near+width)/unit))
          for(let j=row0;j<=row1;j++){
            const z=near+(j+.5)*unit
            const t0=dz?Math.max(0,Math.min(1,(z-b-width)/dz)):0
            const t1=dz?Math.max(0,Math.min(1,(z-b+width)/dz)):1
            const xa=a+dx*t0,xb=a+dx*t1
            const first=Math.max(low,Math.floor((Math.min(xa,xb)-left-width)/unit))
            const last=Math.min(high,Math.ceil((Math.max(xa,xb)-left+width)/unit))
            for(let i=first;i<=last;i++){
              const x=left+(i+.5)*unit,idx=j*res+i
              const t=Math.min(1,Math.max(0,((x-a)*dx+(z-b)*dz)/len))
              const d=((x-a-t*dx)**2+(z-b-t*dz)**2)/(width*width)
              if(d<distance[idx])distance[idx]=d
            }
          }
          a=u;b=v
        }
      }
      // Scan closed paths in rows. Segment brushes never scan the full field.
      for(let j=bottom;j<=top;j++){
        const z=near+(j+.5)*unit
        let cuts=[]
        if(p.closed){
          let [a,b]=points.at(-1)
          for(const [u,v] of points){
            if((v>z)!==(b>z))cuts.push((a-u)*(z-v)/(b-v)+u)
            a=u;b=v
          }
          cuts.sort((a,b)=>a-b)
        }
        let h=0
        for(let i=low;i<=high;i++){
          const x=left+(i+.5)*unit
          let k
          if(p.closed){
            while(h<cuts.length&&x>cuts[h])h++
            if(!(h%2))continue
            const d=distance?Math.sqrt(distance[j*res+i]):1
            k=p.weight*d*d*(3-2*d)
          }else k=strokeAt(path,x,z)
          if(!k)continue
          const id=(j>>5)*32+(i>>5)
          let tile=tiles.get(id)
          if(!tile){tile=new Float32Array(1024).fill(layer.fill);tiles.set(id,tile)}
          const a=(j%32)*32+i%32
          if(p.erase){
            let e=erased.get(id)
            if(!e){e=new Float32Array(1024);erased.set(id,e)}
            e[a]=Math.max(e[a],k)
          }else tile[a]=Math.max(tile[a],k)
        }
      }
    }
    if(p.closed||pts.length===1)visit(pts)
    else for(let i=1;i<pts.length;i++)visit([pts[i-1],pts[i]])
    if(erased)for(const [id,weights] of erased){
      const tile=tiles.get(id)
      for(let i=0;i<1024;i++)tile[i]*=1-weights[i]
    }
  }
  tileCache.set(layer.paths,{key,tiles})
  return tiles
}
// Only the seven visual channels belong on the GPU. Flow-only layers
// are sampled by the hydraulic solver regardless of the visual atlas.
export function visibleField(l){
  const channel=fieldKinds.indexOf(l.kind)
  return !l.hidden&&channel>=0&&channel<7
}
export function paintAtlas(layers){
  if(!layers?.length)return null
  const cached=atlasCache.get(layers)?.deref()
  if(cached)return cached
  if(!layers.some(visibleField))return null
  let x0=Infinity,x1=-Infinity,z0=Infinity,z1=-Infinity
  for(const l of layers)if(visibleField(l))for(const p of l.paths)for(const [a,b] of p.points){
    const [x,z]=layerPoint(l,a,b),r=l.scale*p.radius
    x0=Math.min(x0,x-r);x1=Math.max(x1,x+r);z0=Math.min(z0,z-r);z1=Math.max(z1,z+r)
  }
  if(!Number.isFinite(x0))x0=x1=z0=z1=0
  const span=Math.max(.25,x1-x0,z1-z0)*1.03,size=512,unit=span/size
  const left=(x0+x1-span)*.5,near=(z0+z1-span)*.5
  const data=new Uint8Array(size*size*4*2)
  for(const l of layers)if(visibleField(l)){
    const channel=fieldKinds.indexOf(l.kind),base=(channel%4)+(channel>=4?4*size*size:0)
    const tiles=layerTiles(l,size,left,near,unit)
    for(let j=0;j<size;j++)for(let i=0;i<size;i++){
      const v=tiles.get((j>>5)*32+(i>>5))?.[(j%32)*32+i%32]??l.fill
      const a=base+4*(j*size+i)
      data[a]=Math.round(255*combine(data[a]/255,l.amount*(l.inverted?1-v:v),l.blend))
    }
  }
  const atlas={size,height:2*size,data,box:[left,near,1/span,1/size],version:1}
  // Undo histories retain paths, not a 2 MiB raster copy per slider step.
  atlasCache.set(layers,typeof WeakRef==='function'?new WeakRef(atlas):{deref:()=>atlas})
  return atlas
}
export function maskAt(layers,x,z){
  const a=paintAtlas(layers)
  if(!a)return 0
  const idx=(n,i)=>Math.max(0,Math.min(a.size-1,Math.floor((n-a.box[i])*a.box[2]*a.size)))
  return a.data[4*(idx(z,1)*a.size+idx(x,0))]/255
}
