// Input samples lie on the bounds, including the final row and column.
// Keep a snapshot so host-side edits never get ahead of a GPU upload.
export function copyDepthMap(source){
  if(source===null)return null
  const {width,height,bounds,data}=source||{}
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||width>4096||height>4096)
    throw RangeError('Depth map dimensions must be integers from 1 to 4096')
  if(!(data instanceof Float32Array)||data.length!==width*height)
    throw TypeError('Expected a Float32Array with one depth per grid point')
  if(!(Array.isArray(bounds)||ArrayBuffer.isView(bounds))||bounds.length!==4)
    throw TypeError('Expected depth bounds [xMin, zMin, xMax, zMax]')
  const box=Array.from(bounds,n=>Number.isFinite(n)?Math.fround(n):NaN)
  if(!box.every(Number.isFinite)||box[2]<=box[0]||box[3]<=box[1]||
     !Number.isFinite(Math.fround(box[2]-box[0]))||!Number.isFinite(Math.fround(box[3]-box[1])))
    throw RangeError('Expected finite, increasing bounds at float precision')
  const samples=new Float32Array(data)
  for(let i=0;i<samples.length;i++){
    if(!Number.isFinite(samples[i])||samples[i]<0)throw RangeError('Expected nonnegative depths in metres')
  }
  return {width,height,bounds:box,data:samples}
}

// Unlike a transient host grid, a painted map is an immutable, JSON-safe
// part of a look. Limit size before allocation. Reusing a validated snapshot
// across an undo stack or a lighting change needs no further copies.
const validatedPaint=new WeakSet()
export function normalizePaint(source){
  if(source===null||validatedPaint.has(source))return source
  const {width,height,data,bounds}=source||{}
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<2||height<2||width>256||height>256)
    throw RangeError('Use a painted depth map between 2 and 256 samples on each side')
  if(!(Array.isArray(data)||data instanceof Float32Array)||data.length!==width*height)
    throw TypeError('Invalid depth paint data length')
  for(let i=0;i<data.length;i++)if(!Number.isFinite(data[i])||data[i]<0)throw RangeError('Invalid painted depth')
  const grid=copyDepthMap({width,height,bounds,data:new Float32Array(data)})
  const paint=Object.freeze({width,height,bounds:Object.freeze(grid.bounds),data:Object.freeze(Array.from(grid.data))})
  validatedPaint.add(paint)
  return paint
}
export function paintGrid(paint){
  return paint?{...paint,data:new Float32Array(paint.data)}:null
}

const noBounds=[0,0,1,1]
const noShelf=[0,0,0,1]
const gridRanges=new WeakMap()
// A built-in basin uses the same metre grid as an authored or surveyed
// floor. Only the complete scenery owns these banks. A project supplying
// its own water plane, shelf or depth map always wins.
const basins=new Map()
const boundsByScene={
  cove:[-147,-81,116,161],falls:[-18,-24,18,32],
  swamp:[-20,-38,20,84],oasis:[-26,-20,26,36]
}
// Signed distance in metres, shared by the beach mesh and the dive chart.
// Negative on land, positive on the shelf. Keep the eastern bay sheltered.
export function coveShore(x,z){
  const u=x+43,v=(z-35)*.8
  const arc=Math.atan2(v,u)
  return Math.hypot(u,v)-20-2.25*Math.sin(3*arc+.3)-1.1*Math.cos(5*arc-1)
    +3.5*Math.exp(-.008*(u-17)**2-.019*(v+8)**2)+.43*Math.sin(.54*z+.21*x)
}
function shapeFloor(scene,x,z){
  const {min,max,sin,cos,abs,exp,hypot}=Math
  const smooth=x=>{const f=min(1,max(0,x));return f*f*(3-2*f)}
  const ridge=sin(.61*x+.28*z+sin(.53*z))*cos(.22*x-.48*z)
  if(scene==='oasis'){
    const q=z-8
    const bank=17.8-hypot(x,.89*q)-1.42*sin(.31*x+.14*q)-.67*cos(.43*x-.19*q)-.26*sin(.62*x-.49*q)
    return .98-smooth((bank+.18)/12)*(.94+.035*ridge)
  }
  if(scene==='swamp'){
    // The flooded shelves follow the tree line. The deepest thread takes
    // a shorter route around bends and narrows into a rounded V section.
    const across=x-3.6*sin(.073*z)
    const bank=8.6-abs(across)+1.3*cos(.39*z+Math.tanh(x))+.73*sin(.8*z)
    const offset=across+.96*sin(.29*z)+.43*sin(.7*z+.2)
    const width=3.65+.54*cos(.41*z)+.53*sin(.26*z)
    const channel=max(0,1-(hypot(offset,.23)-.23)/width)
    // Negative relief cuts pools below the nominal floor. Stagger the
    // deepest parts down the channel so the shallows remain passable.
    const pocket=(z0,x0,r)=>exp(-.49*(offset-x0)**2-((z-z0)**2)*r)
    const scour=pocket(5.8,1.15,.18)+.94*pocket(17,-.81,.14)+
      .86*pocket(-9,.44,.13)+1.13*pocket(32.7,1.15,.18)+.77*pocket(52,-.8,.08)
    const shelf=.49+.075*ridge+.046*cos(z*.28)
    return .98-smooth((bank+.2)/4.6)*(shelf+channel*(.64-.21*cos(.42*z))+.99*scour)
  }
  if(scene==='falls'){
    const bank=min(13.4-abs(x)+1.4*cos(z*.31+Math.sign(x)),26-z)
    // A scoured plunge pool below the curtain and a shallower outflow.
    const scour=exp(-.015*x*x-.024*(z-17)**2)
    return .98-smooth((bank+.34)/6)*(.51+.42*scour+.047*ridge)
  }
  // Follow the signed beach distance and the neighbouring headland.
  // The old ellipse centred on the camera made an isolated bright
  // shoal over the sailing channel. Keep that channel at full depth.
  const shore=coveShore(x,z)
  const headland=hypot(x+84,(z-99)*30/29)-30
  const distance=min(shore,headland+3)
  const width=28+1.6*sin(.13*z-.035*x)+1.15*cos(.17*x+.06*z)
  const bank=1-smooth((distance+2)/width)
  return min(.98,bank*(.98+.024*ridge*smooth(distance/6)))
}

// A scene selects a water material. Only the full landscape owns a fixed
// shore. An imported chart or shelf always supplies its own contours.
export function sceneBanks(s,grid){
  return s.mode==='complete'&&s.land===true&&s.area==='infinite'&&!s.shelf&&(!grid||!!grid.basin)
}
export function basinGrid(s,grid){
  if(grid&&!grid.basin)return grid
  const bounds=boundsByScene[s.scene],gain=s.basinRelief
  if(!bounds||!gain||!sceneBanks(s,grid))return null
  const matches=g=>g?.bed===s.bedDepth&&g.gain===gain&&g.relief===s.bedRelief&&g.bounds===bounds
  if(matches(grid))return grid
  const cached=basins.get(s.scene)
  if(matches(cached))return cached
  const [left,near,right,far]=bounds
  const width=129,height=193,data=new Float32Array(width*height)
  // Cache the unit profile independently of the two editable depth scales.
  const shape=cached?.shape||new Float32Array(data.length)
  const texture=cached?.texture||new Float32Array(data.length)
  // Keep footprint edits independent of relief gain. Even a shallow
  // selected bed cannot allow a diver to swim under dry island ground.
  const strand=s.scene==='cove'?(cached?.strand||new Float32Array(data.length)):null
  for(let j=0,i=0;j<height;j++)for(let k=0;k<width;k++,i++){
    if(!cached){
      const x=left+(right-left)*k/(width-1),z=near+(far-near)*j/(height-1)
      const edge=Math.min(1,k/8,(width-1-k)/8,j/8,(height-1-j)/8)
      shape[i]=edge*edge*(3-2*edge)*shapeFloor(s.scene,x,z)
      if(strand){
        const metres=coveShore(x,z)
        const beach=Math.min(1,Math.max(0,(metres+1.15)/5))
        strand[i]=beach*beach*(3-2*beach)
      }
      texture[i]=edge*.024*Math.sin(2.65*x+1.6*z+.54*Math.cos(3.3*z))*Math.sin(1.8*z-.67*x)
    }
    const cut=s.scene==='swamp'?-1.25:0
    data[i]=s.bedDepth*(1-gain*Math.min(.98,Math.max(cut,shape[i]+s.bedRelief*texture[i])))
    if(strand&&strand[i]<1){
      // Join the wet sand to the chart at the outer edge of the run-up.
      data[i]=Math.min(data[i],strand[i]*.61)+strand[i]**2*Math.max(0,data[i]-.61)
    }
  }
  const result={width,height,data,bounds,basin:true,shape,texture,strand,bed:s.bedDepth,gain,relief:s.bedRelief}
  basins.set(s.scene,result)
  return result
}
export function linkedBed(settings,grid){
  return !!grid?.basin||settings.bedFollowsDepth&&settings.area!=='tank'&&!!(settings.shelf||grid)
}
// Optical depth remains independent by default. Enabling the link shares
// one height field across the camera, free bodies and the marine shaders.
export function bedDepthAt(settings,grid,x,z){
  if(!Number.isFinite(x)||!Number.isFinite(z))throw TypeError('Expected finite bed coordinates')
  return linkedBed(settings,grid)?depthAt(settings,grid,x,z):settings.bedDepth
}

// Match the integer hash in the meadow vertex shader. Fixed locations
// make a slow patch stay with its plants when the camera crosses a tile.
function meadowRandom(key){
  let h=Math.imul(key^(key>>>16),2246822519)
  h=Math.imul(h^(h>>>13),3266489917)
  return ((h^(h>>>16))&65535)/65536
}
export function swampPace(s,x,z,y,depth){
  if(s.scene!=='swamp'||s.mode!=='complete'||!s.land||s.simpleBed||s.area==='tank'||
     s.physics!=='physical'||y>0||s.bed==='abyss'||s.bed==='crystal')return 1
  const ramp=n=>Math.min(1,Math.max(0,n))
  const reeds=ramp((1.91-depth)/1.69)
  // A swimmer's shoulders catch more of the floating mat near the bank.
  const surface=s.bankCover*reeds*reeds*(3-2*reeds)*ramp(1+y/.54)*(1-.79*s.storm)
  let brush=0
  const clearance=depth+y
  if(s.plants&&clearance<1.1){
    const cell=.69,i=Math.floor(x/cell),j=Math.floor(z/cell)
    for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++){
      const k=(Math.imul(a-467,1664525)+Math.imul(b+173,1013904223))^374761393
      if(meadowRandom(k+190111)>=s.plants)continue
      const dx=x-cell*(a+.14+.72*meadowRandom(k+95631))
      const dz=z-cell*(b+.14+.72*meadowRandom(k+151047))
      const size=.51+.47*meadowRandom(k+245987)
      const contact=ramp(1-(dx*dx+dz*dz)/(.18+.14*size))
      brush=Math.max(brush,contact*contact*ramp((size+.11-clearance)/.43))
    }
  }
  return 1/(1+.39*brush+.37*surface)
}
function bedRange(settings,grid){
  const {depth}=settings
  if(!grid)return [Math.min(settings.shoreDepth,depth),depth]
  // Both persistent and host-supplied grids have already been copied.
  // Bounds outside the map take the unpainted optical depth.
  let span=gridRanges.get(grid)
  if(!span){
    let lo=Infinity,hi=0
    for(const n of grid.data){lo=Math.min(lo,n);hi=Math.max(hi,n)}
    gridRanges.set(grid,span=[lo,hi])
  }
  const outside=grid.basin?settings.bedDepth:depth
  return [Math.min(outside,span[0]),Math.max(outside,span[1])]
}
function shelfFrame(settings){
  const angle=settings.shelfAngle*Math.PI/180
  return [settings.centerX,settings.centerZ,Math.sin(angle),Math.cos(angle)]
}

export function depthUniforms(settings,grid,texture){
  const mappedBed=linkedBed(settings,grid)
  const span=grid||settings.shelf?bedRange(settings,grid):[0,0]
  // Blend only maps with a dry bank. A uniformly shallow tank or reef
  // retains its material opacity and its original render order.
  // The cove's opaque beach already covers dry samples. Enabling alpha
  // blending across the entire sea would also change its depth ordering.
  const wetFeather=!grid?.strand&&(grid||settings.shelf)&&settings.area!=='tank'&&span[0]===0?settings.shoreFade:0
  return {
    sceneBanks:sceneBanks(settings,grid),mappedBed,bedSpan:mappedBed?span:[0,0],wetFeather,basinDepth:grid?.basin?settings.bedDepth:0,
    hasDepthMap:!!grid,depthBounds:grid?grid.bounds:noBounds,depthField:texture,
    shelfFrame:settings.shelf&&!grid?shelfFrame(settings):noShelf
  }
}

export function depthAt(settings,grid,x,z,gradient){
  if(!Number.isFinite(x)||!Number.isFinite(z))throw TypeError('Expected finite depth coordinates')
  if(gradient)gradient[0]=gradient[1]=0
  const {depth}=settings
  if(grid){
    const {width,height,bounds:[left,near,right,far],data}=grid
    x=Math.fround(x)
    z=Math.fround(z)
    if(x<left||x>right||z<near||z>far)return grid.basin?settings.bedDepth:depth
    const u=(x-left)/(right-left)*(width-1),v=(z-near)/(far-near)*(height-1)
    const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j
    const i1=Math.min(i+1,width-1),j1=Math.min(j+1,height-1)
    const low=data[j*width+i]*(1-a)+data[j*width+i1]*a
    const high=data[j1*width+i]*(1-a)+data[j1*width+i1]*a
    if(gradient){
      const lowerX=data[j*width+i1]-data[j*width+i],upperX=data[j1*width+i1]-data[j1*width+i]
      gradient[0]=(lowerX*(1-b)+upperX*b)*(width-1)/(right-left)
      gradient[1]=(high-low)*(height-1)/(far-near)
    }
    return low*(1-b)+high*b
  }
  if(!settings.shelf)return depth
  const [cx,cz,s,c]=shelfFrame(settings)
  const {shelfWidth,shelfOffset,shelfRoughness,shoreDepth}=settings
  const along=((x-cx)*s+(z-cz)*c-shelfOffset)/shelfWidth
  const across=((x-cx)*c-(z-cz)*s)/shelfWidth
  const warp=.119*Math.sin(4.83*across)+.046*Math.sin(13.37*across)+.019*Math.sin(29.41*across)
  const a=Math.min(1,Math.max(0,along+shelfRoughness*warp))
  const minimum=Math.min(shoreDepth,depth)
  if(gradient&&a>0&&a<1){
    const m=6*a*(1-a)*(depth-minimum)/shelfWidth
    const dw=shelfRoughness*(.119*4.83*Math.cos(4.83*across)+.046*13.37*Math.cos(13.37*across)+.019*29.41*Math.cos(29.41*across))
    gradient[0]=m*(s+c*dw)
    gradient[1]=m*(c-s*dw)
  }
  return minimum+(depth-minimum)*a*a*(3-2*a)
}

export function shoreline(settings,grid){
  grid=basinGrid(settings,grid)
  if(grid?.basin){
    // The shape is independent of optical settings, even with damping off.
    const {bedDepth,shoreDamping,shoreRange}=settings
    return {settings:{bedDepth,shoreDamping,shoreRange},grid}
  }
  return settings.area!=='tank'&&settings.shoreDamping>0&&(settings.shelf||grid)?{settings,grid}:null
}
// Reduce vertical wave energy near land. The sampling path and the GPU
// evaluate on displaced world XZ, so horizontal inversion stays unchanged.
// Include the derivative of the amplitude envelope in the surface normal.
export function shoreProfile(shore,x,z){
  const {settings:s,grid}=shore,gradient=[0,0]
  const t=depthAt(s,grid,x,z,gradient)/s.shoreRange
  if(t>=1)return null
  const m=6*s.shoreDamping*t*(1-t)/s.shoreRange
  return [1-s.shoreDamping*(1-t*t*(3-2*t)),m*gradient[0],m*gradient[1]]
}

// Four explicit reads keep R32F interpolation available without requiring
// the optional floating-point linear-filtering extension. Row 0 is zMin.
export const depthGLSL=`
uniform highp sampler2D depthField;
uniform bool hasDepthMap,shelf,sceneBanks;
uniform vec4 depthBounds,shelfFrame;
uniform float shelfWidth,shelfOffset,shelfRoughness,shoreDepth,wetFeather;
uniform float basinDepth;
float waterColumn(vec2 p,out vec2 gradient){
  // A single initialized return avoids divergent early returns in ANGLE.
  float columnDepth=basinDepth>0.?basinDepth:depth;
  gradient=vec2(0.);
  if(hasDepthMap){
    if(all(greaterThanEqual(p,depthBounds.xy))&&all(lessThanEqual(p,depthBounds.zw))){
      ivec2 last=textureSize(depthField,0)-1;
      vec2 cell=clamp((p-depthBounds.xy)/(depthBounds.zw-depthBounds.xy),0.,1.)*vec2(last);
      ivec2 lo=ivec2(cell),hi=min(lo+1,last);
      vec2 f=fract(cell);
      vec2 lower=vec2(texelFetch(depthField,lo,0).r,texelFetch(depthField,ivec2(hi.x,lo.y),0).r);
      vec2 upper=vec2(texelFetch(depthField,ivec2(lo.x,hi.y),0).r,texelFetch(depthField,hi,0).r);
      float a=mix(lower.x,lower.y,f.x),b=mix(upper.x,upper.y,f.x);
      gradient=vec2(mix(lower.y-lower.x,upper.y-upper.x,f.y),b-a)*vec2(last)/(depthBounds.zw-depthBounds.xy);
      columnDepth=mix(a,b,f.y);
    }
  }else if(shelf){
    vec2 d=p-shelfFrame.xy;
    float along=(dot(d,shelfFrame.zw)-shelfOffset)/shelfWidth;
    float across=dot(d,vec2(shelfFrame.w,-shelfFrame.z))/shelfWidth;
    float warp=.119*sin(4.83*across)+.046*sin(13.37*across)+.019*sin(29.41*across);
    float f=clamp(along+shelfRoughness*warp,0.,1.);
    columnDepth=mix(min(shoreDepth,depth),depth,smoothstep(0.,1.,f));
    float dw=shelfRoughness*dot(vec3(.119,.046,.019)*vec3(4.83,13.37,29.41),cos(vec3(4.83,13.37,29.41)*across));
    gradient=6.*f*(1.-f)*max(0.,depth-shoreDepth)/shelfWidth*(shelfFrame.zw+vec2(shelfFrame.w,-shelfFrame.z)*dw);
  }
  return columnDepth;
}
float waterDepth(vec2 p){
  vec2 unused;
  return waterColumn(p,unused);
}
`
