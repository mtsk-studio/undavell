// A color ramp changes pigment before lighting. Reflections, foam, bed
// visibility and the active style still respond to the environment.
export const rampAxes=Object.freeze(['depth','height','slope','angle'])
export const rampModes=Object.freeze(['smooth','linear','bands'])
const saved=new WeakSet(),uniforms=new WeakMap()
export function normalizeRamp(source){
  if(source===null||saved.has(source))return source
  if(!source||typeof source!=='object')throw TypeError('Choose a water color ramp.')
  const {axis,mode,min,max,stops}=source
  if(Object.keys(source).some(k=>!['axis','mode','min','max','stops'].includes(k)))throw TypeError('Unknown ramp option.')
  if(!rampAxes.includes(axis)||!rampModes.includes(mode))throw RangeError('Unknown color ramp source or interpolation.')
  if(!Number.isFinite(min)||!Number.isFinite(max)||min< -1000||max>1000||max-min<.001-1e-10)
    throw RangeError('Use an increasing ramp range between −1000 and 1000.')
  if(!Array.isArray(stops)||stops.length<2||stops.length>8)throw RangeError('Use two to eight colors.')
  let previous=-1
  const list=Array.from(stops,(s,i)=>{
    if(s&&Object.keys(s).some(k=>k!=='at'&&k!=='color'))throw TypeError('Unknown color stop option.')
    if(!s||!Number.isFinite(s.at)||s.at<0||s.at>1||s.at-previous<.001-1e-10||
      i===0&&s.at!==0||i===stops.length-1&&s.at!==1)
      throw RangeError('Place ordered colors from 0 to 1, separated by at least 0.001.')
    if(typeof s.color!=='string'||!/^#[a-f\d]{6}$/i.test(s.color))throw TypeError('Choose a six-digit color.')
    previous=s.at
    return Object.freeze({at:s.at,color:s.color})
  })
  const ramp=Object.freeze({axis,mode,min,max,stops:Object.freeze(list)})
  saved.add(ramp)
  return ramp
}

function ramp(axis,mode,min,max,...colors){
  return normalizeRamp({axis,mode,min,max,stops:colors.map(([at,color])=>({at,color}))})
}
export const waterRamps=Object.freeze({
  lagoon:ramp('depth','smooth',0,11,[0,'#a5eed4'],[.09,'#54dfc3'],[.26,'#04bac0'],[.57,'#038ad6'],[1,'#074984']),
  estuary:ramp('depth','linear',0,7,[0,'#e2ca8d'],[.19,'#819e76'],[.56,'#267a70'],[1,'#103e53']),
  strait:ramp('height','smooth',-.6,.52,[0,'#011831'],[.36,'#063555'],[.68,'#186379'],[.9,'#479d9f'],[1,'#91ded0']),
  ink:ramp('slope','bands',0,.41,[0,'#224d98'],[.29,'#087ad5'],[.53,'#25bacd'],[.73,'#81e9e4'],[1,'#d3fffb']),
  prism:ramp('angle','smooth',0,1,[0,'#4ad3b9'],[.37,'#1f99b1'],[.74,'#344b9a'],[1,'#bd78b9'])
})
export function rampRange(s,axis){
  if(axis==='depth')return [0,Math.max(.001,s.area==='tank'?s.bedDepth:s.depth)]
  if(axis==='height'){
    const h=+Math.max(.15,s.height*1.7).toFixed(2)
    return [-h,h]
  }
  return [0,axis==='slope'?.5:1]
}
function mixHex(a,b,t){
  let v='#'
  for(let c=1;c<=5;c+=2){
    const x=parseInt(a.slice(c,c+2),16),y=parseInt(b.slice(c,c+2),16)
    v+=Math.round(x+(y-x)*t).toString(16).padStart(2,'0')
  }
  return v
}
// Evaluate the unlit pigment in the same RGB coordinates as shoal and
// deep. The UI samples this function and the GPU uses the same knots.
export function rampColor(ramp,amount){
  if(!Number.isFinite(amount))throw TypeError('Expected a finite ramp coordinate.')
  const {min,max,mode,stops}=normalizeRamp(ramp)
  const u=(amount-min)/(max-min)
  if(u<=0)return stops[0].color
  for(let i=1;i<stops.length;i++){
    const a=stops[i-1],b=stops[i]
    if(u>=b.at-1e-12)continue
    if(mode==='bands')return a.color
    let t=(u-a.at)/(b.at-a.at)
    if(mode==='smooth')t=t*t*(3-2*t)
    return mixHex(a.color,b.color,t)
  }
  return stops.at(-1).color
}

// Add knots without destroying the short ramp's original peaks. Split
// straight spans exactly. For smooth curves put the new knot next to a
// flat tangent to avoid introducing a flat patch halfway through the span.
function matchStops(ramp,count){
  const stops=ramp.stops.slice()
  while(stops.length<count){
    let right=1
    for(let i=2;i<stops.length;i++)
      if(stops[i].at-stops[i-1].at>stops[right].at-stops[right-1].at)right=i
    const a=stops[right-1],b=stops[right]
    const at=ramp.mode==='smooth'?a.at+.001:(a.at+b.at)/2
    const color=ramp.mode==='linear'?mixHex(a.color,b.color,.5):a.color
    stops.splice(right,0,{at,color})
  }
  return stops
}
// Blend matching tracks with their own coordinates. For different numbers
// of stops, sample both ramps at the larger ramp's normalized positions.
// Independent physical axes meet at the ungraded material.
export function blendRamps(a,b,t){
  const left=a.colorRamp,right=b.colorRamp
  const amount=a.rampAmount+(b.rampAmount-a.rampAmount)*t
  if(left===right||t===0||t===1)return {colorRamp:t===1?right:left,rampAmount:t===1?b.rampAmount:t===0?a.rampAmount:amount}
  if(!left||!right||left.axis!==right.axis){
    const blend=left&&right?t*2-1:left?t-1:t
    return {colorRamp:blend<0?left:right,rampAmount:Math.abs(blend)*(blend<0?a.rampAmount:b.rampAmount)}
  }
  const count=Math.max(left.stops.length,right.stops.length)
  const aStops=matchStops(left,count),bStops=matchStops(right,count)
  const stops=aStops.map((x,i)=>{
    const y=bStops[i]
    return {at:x.at+(y.at-x.at)*t,color:mixHex(x.color,y.color,t)}
  })
  const colorRamp=normalizeRamp({axis:left.axis,mode:t<.5?left.mode:right.mode,
    min:left.min+(right.min-left.min)*t,max:left.max+(right.max-left.max)*t,stops})
  return {colorRamp,rampAmount:amount}
}
const off=Object.freeze({rampCount:0,rampMode:0,rampDomain:new Float32Array(4),rampStops:new Float32Array(32)})
export function rampUniforms(ramp){
  if(!ramp)return off
  const prev=uniforms.get(ramp)
  if(prev)return prev
  const {min,max,axis,mode,stops}=ramp
  const data=new Float32Array(32)
  for(const [i,{at,color}] of stops.entries()){
    const n=parseInt(color.slice(1),16)
    data.set([(n>>16)/255,((n>>8)&255)/255,(n&255)/255,at],4*i)
  }
  // Pad with the final stop, so a constant-index shader can scan all
  // seven spans without a variable-length loop or dynamic array lookup.
  for(let i=stops.length;i<8;i++)data.copyWithin(4*i,4*(i-1),4*i)
  const result={rampCount:stops.length,rampStops:data,rampMode:rampModes.indexOf(mode),
    rampDomain:new Float32Array([min,1/(max-min),rampAxes.indexOf(axis),0])}
  uniforms.set(ramp,result)
  return result
}
export const rampGLSL=`
uniform vec4 rampStops[8],rampDomain;
uniform int rampCount,rampMode;
uniform float rampAmount;
vec4 pigment;
void waterPigment(float column,float height,vec3 n,vec3 viewer){
  pigment=vec4(0.);
  if(rampCount<2||rampAmount<=0.)return;
  float axis=rampDomain.z;
  float p=axis<.5?column:axis<1.5?height:axis<2.5?length(n.xz)/max(.04,abs(n.y)):1.-clamp(dot(n,viewer),.0,1.);
  float x=clamp((p-rampDomain.x)*rampDomain.y,.0,1.);
  vec4 left=rampStops[0],right=rampStops[1];
  if(x>=rampStops[1].w){left=rampStops[1];right=rampStops[2];}
  if(x>=rampStops[2].w){left=rampStops[2];right=rampStops[3];}
  if(x>=rampStops[3].w){left=rampStops[3];right=rampStops[4];}
  if(x>=rampStops[4].w){left=rampStops[4];right=rampStops[5];}
  if(x>=rampStops[5].w){left=rampStops[5];right=rampStops[6];}
  if(x>=rampStops[6].w){left=rampStops[6];right=rampStops[7];}
  float v=clamp((x-left.w)/max(.0001,right.w-left.w),.0,1.);
  if(rampMode==0)v=v*v*(3.-2.*v);
  if(rampMode==2)v=step(right.w,x);
  pigment=vec4(mix(left.rgb,right.rgb,v),rampAmount);
}
vec3 dyeWater(vec3 base){return mix(base,pigment.rgb,pigment.a);}
`

// Ordinary blends are sampled once per palette change. Retain direct
// evaluation for sharp bands and for intervals too narrow for interpolation.
// A half-float row keeps dark gradients smooth after lighting/exposure.
export const rampResolution=2048
export function rampPath(ramp){
  if(!ramp)return 0
  if(ramp.mode==='bands')return 1
  const stops=ramp.stops
  for(let i=1;i<stops.length;i++)if(stops[i].at-stops[i-1].at<.025)return 1
  return 2
}
let halfColors
function colorHalf(value){
  if(!halfColors){
    halfColors=new Uint16Array(8193)
    for(let i=1;i<=8192;i++){
      const value=i/8192,exp=Math.floor(Math.log2(value))
      halfColors[i]=(exp+14)*1024+Math.round(value*2**(10-exp))
    }
  }
  return halfColors[Math.round(value*8192)]
}
export function rampRow(ramp){
  const stops=rampUniforms(ramp).rampStops
  const data=new Uint16Array(4*rampResolution)
  let k=0
  for(let i=0;i<rampResolution;i++){
    const x=i/(rampResolution-1)
    while(k<4*(ramp.stops.length-2)&&x>=stops[k+7])k+=4
    let t=(x-stops[k+3])/(stops[k+7]-stops[k+3])
    if(ramp.mode==='smooth')t=t*t*(3-2*t)
    for(let c=0;c<3;c++)data[4*i+c]=colorHalf(stops[k+c]+t*(stops[k+c+4]-stops[k+c]))
    data[4*i+3]=0x3c00
  }
  return data
}
export const rampTableGLSL=`
uniform highp sampler2D rampTable;
uniform vec4 rampDomain;
uniform float rampAmount;
vec3 pigment;
void waterPigment(float column,float height,vec3 n,vec3 viewer){
  float axis=rampDomain.z;
  float p=axis<.5?column:axis<1.5?height:axis<2.5?length(n.xz)/max(.04,abs(n.y)):1.-clamp(dot(n,viewer),.0,1.);
  float x=clamp((p-rampDomain.x)*rampDomain.y,.0,1.);
  pigment=textureLod(rampTable,vec2((.5+x*${rampResolution-1}.)/${rampResolution}.,.5),0.).rgb;
}
vec3 dyeWater(vec3 base){return mix(base,pigment,rampAmount);}
`
