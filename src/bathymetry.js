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
export function linkedBed(settings,grid){
  return settings.bedFollowsDepth&&settings.area!=='tank'&&!!(settings.shelf||grid)
}
// Optical depth remains independent by default. Enabling the link shares
// one height field across the camera, free bodies and the marine shaders.
export function bedDepthAt(settings,grid,x,z){
  if(!Number.isFinite(x)||!Number.isFinite(z))throw TypeError('Expected finite bed coordinates')
  return linkedBed(settings,grid)?depthAt(settings,grid,x,z):settings.bedDepth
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
  return [Math.min(depth,span[0]),Math.max(depth,span[1])]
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
  const wetFeather=(grid||settings.shelf)&&settings.area!=='tank'&&span[0]===0?settings.shoreFade:0
  return {
    mappedBed,bedSpan:mappedBed?span:[0,0],wetFeather,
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
    if(x<left||x>right||z<near||z>far)return depth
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
uniform bool hasDepthMap,shelf;
uniform vec4 depthBounds,shelfFrame;
uniform float shelfWidth,shelfOffset,shelfRoughness,shoreDepth,wetFeather;
float waterColumn(vec2 p,out vec2 gradient){
  // A single initialized return avoids divergent early returns in ANGLE.
  float columnDepth=depth;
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
