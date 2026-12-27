// Optional fragment stage shared by Studio, standalone, and the host adapter.
// Two fixed samplers keep material combinations independent of shader variants.
const fields=`
uniform sampler2D fieldPaint,lightHistory;
uniform vec4 paintBounds,glowBounds,bioAnchor,bioReaction,bioPower,bioCells,bioGrade,bioDive;
uniform vec3 bioTone,bioOld;
uniform int finishCount;
uniform vec4 finishSpec[12],finishLow[12],finishHigh[12],finishExtra[12];
vec4 brushField(vec2 p,float page){
  if(paintBounds.z<=0.)return vec4(0.);
  vec2 uv=clamp((p-paintBounds.xy)*paintBounds.z,vec2(paintBounds.w*.5),vec2(1.-paintBounds.w*.5));
  return textureLod(fieldPaint,vec2(uv.x,.5*(uv.y+page)),0.);
}
vec3 seaLight(vec2 p,float zone,float crest,float drops,float swell,float viewAngle,float sub){
  if(bioPower.x<=0.)return vec3(0.);
  float style=bioPower.w;
  float clock=t*bioDive.z;
  if(style==4.)p=(floor(p/bioGrade.w)+.5)*bioGrade.w;
  // Most fragments lie outside a narrow wake. Reject them before the
  // colony noise is evaluated. Use explicit LOD for the history lookup.
  vec2 uv=(p-glowBounds.xy)*glowBounds.z;
  vec3 m=vec3(0.);
  if(glowBounds.z>0.&&all(lessThan(abs(uv-.5),vec2(.5))))
    m=textureLod(lightHistory,uv,0.).rgb;
  float radius=bioAnchor.z;
  float local=bioAnchor.w==2.?float(radius>0.)*(1.-smoothstep(.65,1.,length(p-bioAnchor.xy)/max(.01,radius))):bioAnchor.w==1.?zone:1.;
  float contain=bioReaction.w>0.&&bioAnchor.w==1.?zone:1.;
  float activity=bioReaction.x*crest+bioReaction.y*drops+bioDive.w*swell;
  if((m.r+m.g)*contain+local*(activity+bioReaction.z)<=0.)return vec3(0.);
  vec2 q=p/bioCells.y+vec2(bioCells.w*.257,bioCells.w*.19);
  float shift=textureLod(field,q*.114+clock*vec2(.007,-.012),0.).a-.5;
  float flow=textureLod(field,q*.33+shift*.3-clock*vec2(.028,.017),0.).a;
  float dots=textureLod(field,q*1.32+flow*.5+clock*vec2(.029,-.031),0.).a;
  float body=mix(1.,smoothstep(.13,.88,.52*flow+.48*dots),bioCells.z);
  float occupied=smoothstep(.0,.32,bioCells.x)*smoothstep(.1,.47,flow*.75+dots*.25+bioCells.x-.62);
  float primary=m.r*contain+local*activity;
  float glow=primary*bioPower.y;
  if(style==0.)glow*=.25+1.8*smoothstep(.49,.82,dots);
  if(style==2.)glow=glow*(.84+.68*flow)+.61*sqrt(m.g)*contain*bioPower.y;
  if(style==3.){
    float brush=textureLod(field,vec2(q.x*.23+shift,q.y*.94-clock*.064),0.).a;
    glow*=smoothstep(.33,.35+bioGrade.z*.43,brush)*1.8;
  }
  if(style==5.)body=mix(.37,1.,step(.43,flow));
  if(style==7.)body*=.66+smoothstep(.54,.74,flow)*.84;
  if(style==6.)body*=.56+1.5*(1.-smoothstep(.02,.11,abs(dots-.51)));
  float x=(glow*body+m.g*contain*bioPower.y+bioReaction.z*local*(.63+body*.54))*occupied;
  if(style==1.||style>=3.)x=floor(x*bioGrade.y+.48)/bioGrade.y;
  if(sub>0.)x*=exp(-sub*bioDive.y)*(1.+bioDive.x*2.*smoothstep(.65,.83,dots));
  x*=bioPower.x*(.48+.52*viewAngle);
  return mix(bioTone,bioOld,m.b)*bioPower.z*(1.-exp(-x/bioPower.z));
}
`
const surface=`
vec3 composeFinish(vec3 c,vec2 p,float depth,float y,float slope,float face,float crest,float rainHit,float swell,float distanceM){
  vec4 mapA=brushField(p,0.),mapB=brushField(p,1.);
  float visibilityK=1.-smoothstep(105.,720.,distanceM);
  float cloud=grain(p*.18+vec2(t*.009,t*.017));
  vec3 result=c;
  if(mapA.g>0.)result=mix(result,vec3(.25,.29,.15)*(.22+.78*cloud)*(.22+min(1.,length(c))),mapA.g*.76);
  if(mapA.b>0.)result=mix(result,vec3(.71,.87,.87)*(.22+.78*min(1.,length(c))),mapA.b*smoothstep(.32,.72,grain(p*1.8+.15*cloud-t*.026)));
  result+=c*mapA.a*smoothstep(.17,.55,face+slope*.2)*(.2+cloud)*.91;
  if(mapB.r>0.)result=mix(result,vec3(.14,.28,.06)*(.46+cloud)*min(1.,length(c)+.15),mapB.r*smoothstep(.31,.63,cloud+grain(p*2.6)*.23));
  for(int j=0;j<12;j++){
    if(j>=finishCount)break;
    vec4 spec=finishSpec[j],low=finishLow[j],high=finishHigh[j],params=finishExtra[j];
    float inputK=spec.x,op=spec.y;
    float n=grain(p*params.x+vec2(.79,.61)*t*params.y);
    float d=inputK==0.?depth:inputK==1.?y:inputK==2.?slope:inputK==3.?face:inputK==4.?n:inputK==5.?mapB.b:
       inputK==6.?crest:inputK==7.?1.:inputK==8.?length(c)*.577:1.-smoothstep(.0,2.,depth);
    float v=spec.w==spec.z?step(spec.z,d):clamp((d-spec.z)/(spec.w-spec.z),0.,1.);
    float f=pow(mix(v,1.-v,params.z),low.a);
    vec3 tint=mix(low.rgb,high.rgb,f);
    float gain=high.a;
    if(op==0.)result=mix(result,tint,gain);
    else if(op==1.)result*=exp(-gain*(1.-tint)*min(8.,depth)*f);
    else if(op==2.)result=mix(result,tint*(.33+.47*cloud),gain*f);
    else if(op==3.)result+=gain*tint*f*(.33+.67*face)*result;
    else if(op==4.)result+=gain*tint*f;
    else if(op==5.)result+=gain*tint*f*(1.-smoothstep(.01,.09,abs(n-.52)))*exp(-.18*depth);
    else if(op==6.)result=mix(result,tint,f*gain*smoothstep(.28,.71,n));
  }
  vec3 light=seaLight(p,mapA.r,crest,rainHit,swell,1.-face,0.);
  return mix(c,result+light,visibilityK);
}
`
// Open Sea can accept light from a trail or swell without evaluating
// paint and layer graphs. Keep the idle path to a uniform branch.
export function oceanLightShader(source){
  return source.replace('void main(){',fields+'\nvoid main(){')
    .replace('  if(rain>0.&&rainImpact>0.){','  float tapOnly=rings;\n  if(rain>0.&&rainImpact>0.){')
    .replace('  if(wetFeather>0.)color.a*=',`
  if(bioPower.x>0.&&distanceToEye<720.){
    vec3 finishN=normalize(cross(tangentZ,tangentX)+vec3(slope.x,0.,slope.y));
    float capK=smoothstep(.08,.46,compression)*smoothstep(.0,.24,pos.y);
    float swellK=boat?(1.-smoothstep(.4,1.3,length((pos-origin).xz/max(1.,bioAnchor.z))))*capK:0.;
    vec3 emit=seaLight(p,0.,capK,max(.0,rings-tapOnly),swellK,clamp(dot(v,finishN),0.,1.),0.);
    color.rgb=mix(color.rgb,color.rgb+emit,1.-smoothstep(105.,720.,distanceToEye));
  }
  if(wetFeather>0.)color.a*=`)
}
export function finishShader(source,dive=false,materials=true){
  const head=source.replace('void main(){',fields+(dive?'':surface)+'\nvoid main(){')
  if(dive)return head.replace('color=vec4(diveExposure(scene),1.);',`
    float reach=max(.0,depthEye)/max(.03,ray.y);
    vec2 glowPoint=eye.xz+ray.xz*reach;
    vec4 above=brushField(glowPoint,0.);
    if(ray.y>.03&&!bank)scene+=seaLight(glowPoint,above.r,0.,0.,0.,ray.y,reach)*smoothstep(.03,.18,ray.y);
    scene=mix(scene,vec3(.09,.12,.048)*daylight,.49*brushField(eye.xz,0.).g);
    color=vec4(diveExposure(scene),1.);`)
  const surf=head.replace('  if(rain>0.&&rainImpact>0.){','  float tapOnly=rings;\n  if(rain>0.&&rainImpact>0.){')
    .replace('  float rings=0.;',`
  slope*=1.-.96*brushField(p,1.).g;
  for(int j=0;j<12;j++){
    if(j>=finishCount)break;
    if(finishSpec[j].y>=7.){
      vec2 offset=p*finishExtra[j].x+t*finishExtra[j].y;
      vec4 band=finishSpec[j];
      vec3 N=normalize(cross(tangentZ,tangentX)+vec3(slope.x,0.,slope.y));
      float signal=band.x==0.?column:band.x==1.?pos.y:band.x==2.?length(N.xz):
        band.x==3.?1.-clamp(dot(v,N),0.,1.):band.x==4.?grain(offset):band.x==5.?brushField(p,1.).b:
        band.x==6.?smoothstep(.08,.46,compression):band.x==7.?1.:
        band.x==8.?max(0.,dot(N,light)):1.-smoothstep(.0,2.,column);
      float mask=band.z==band.w?step(band.z,signal):clamp((signal-band.z)/(band.w-band.z),0.,1.);
      float strength=finishHigh[j].a*pow(mix(mask,1.-mask,finishExtra[j].z),finishLow[j].a);
      slope+=strength*(finishSpec[j].y==7.?micro(offset)*.44:micro(offset*.12)*.23);
    }
  }
  float rings=0.;`)
    .replace('  if(wetFeather>0.)color.a*=',`
  vec3 finishN=normalize(cross(tangentZ,tangentX)+vec3(slope.x,0.,slope.y));
  float capK=smoothstep(.08,.46,compression)*smoothstep(.0,.24,pos.y);
  float swellK=0.;
  if(boat)swellK=(1.-smoothstep(.4,1.3,length((pos-origin).xz/max(1.,bioAnchor.z))))*capK;
  color.rgb=composeFinish(color.rgb,p,column,pos.y,length(finishN.xz),1.-clamp(dot(v,finishN),0.,1.),
    capK,max(.0,rings-tapOnly),swellK,distanceToEye);
  if(wetFeather>0.)color.a*=`)
  if(materials)return surf
  const stripped=surf.replace(/  for\(int j=0;j<12;j\+\+\)\{\n    if\(j>=finishCount\)break;[\s\S]*?\n  \}\n/g,'')
  return stripped
}
