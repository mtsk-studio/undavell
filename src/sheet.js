// Separate parametric sheets allow an overhang while the mass budget and
// boat probes remain defined on the underlying single-valued free surface.
export function sheetState(s,field,t){
  if(!field.flume)return null
  const flow=field.flume,clock=flow.stats().elapsed
  const [x,z]=[s.flumeSourceX,s.flumeSourceZ],src=flow.at(x,z)
  const span=s.flumeSize
  const travel=(clock*.19)%1
  const at=s.flumeZ+span*(.25-.5*travel)
  const rise=s.flumeCurl*Math.sin(Math.PI*travel)**2
  const pour=s.flumeFill>0&&src.depth>.001&&!s.regions?.some(r=>r.kind==='jet'&&!r.hidden)
  return {sheetJet:[x,src.height,z,pour?Math.sqrt(s.flumeFill):0],sheetWave:[s.flumeX,at,span,rise],
    sheetClock:clock,sheetDrop:s.flumeDrop}
}
export const sheetVertex=`
layout(location=0) in vec2 grid;
uniform vec4 sheetJet,sheetWave;
uniform float sheetClock,sheetDrop;
uniform bool jetPass;
uniform highp sampler2D hydraulic;
uniform vec4 hydraulicBox;
out vec3 point;
out vec2 st;
out float edge;
void main(){
  float u=grid.x,v=grid.y;
  float a=sheetClock;
  st=grid;
  if(jetPass){
    float r=3.141593*u;
    float falling=v*v;
    float radius=sheetJet.w*.24*inversesqrt(1.+v*2.4)*(.94+.065*sin(9.*r-34.*v+13.*a));
    radius+=smoothstep(.84,1.,v)*sheetJet.w*.55;
    point=sheetJet.xyz+vec3(radius*cos(r),sheetDrop*(1.-falling)-.14*v,radius*sin(r));
    edge=smoothstep(.78,1.,v);
  }else{
    float x=sheetWave.x+u*sheetWave.z*.31;
    float z=sheetWave.y+.29*sin(4.*u+a)+.16*sin(u*12.);
    float pulse=sheetWave.w*(1.-smoothstep(.42,1.,abs(u)));
    float r=1.28*pulse*(.93+.08*sin(10.*u+2.*a)+.05*sin(27.*u));
    float theta=4.43*v;
    point.x=x;
    point.z=z+r*(sin(theta)*.56-.51*v)+.38*(1.-v);
    vec2 uv=(point.xz-hydraulicBox.xy)*hydraulicBox.z;
    vec2 level=textureLod(hydraulic,uv,0.).rg;
    point.y=level.x+r*(.93-cos(theta))-.13;
    if(level.y<.006)point.y-=4.;
    edge=smoothstep(.77,1.,v);
  }
  gl_Position=project(point);
}
`
export const sheetFragment=`
in vec3 point;
in vec2 st;
in float edge;
uniform float sheetClock;
uniform bool jetPass;
uniform vec3 shoal,deep,foamTint;
out vec4 color;
void main(){
  vec3 n=normalize(cross(dFdx(point),dFdy(point)));
  vec3 v=normalize(eye-point);
  if(dot(n,v)<0.)n=-n;
  vec2 coord=st*vec2(jetPass?1.1:3.8,.73)-vec2(0.,sheetClock*.69);
  float bubbles=grain(coord)+.43*grain(coord*vec2(2.2,1.4));
  float froth=clamp(edge*(.15+.84*bubbles)+.13*pow(bubbles,3.),0.,1.);
  float f=pow(1.-max(0.,dot(n,v)),3.);
  vec3 tone=mix(deep,shoal,.24+.44*st.y+.16*bubbles);
  float sheen=pow(max(0.,dot(reflect(-v,n),light)),16.);
  tone=mix(tone,foamTint,clamp(froth+.26*f+.61*sheen,0.,1.));
  tone*=mix(vec3(.96,1.,1.),vec3(.21,.31,.43),night)*(.76+.24*intensity);
  color=vec4(tone,min(1.,.73+.22*f+.31*froth)*opacity);
}
`
