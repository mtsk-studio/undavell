import {view,spectralSurface,rainfall,causticGLSL,sedimentGLSL} from './optics.js'
import {waveCount} from './surface.js'
import {depthGLSL} from './bathymetry.js'
import {landingGLSL} from './zones.js'

// The seabed is world-anchored. Its two wave textures use the same coordinates
// as the surface pass. Distance and depth attenuate the red channel first.
const aquatic=view+`
uniform float bedRelief,habitat,coral,rainImpact,windResponse,areaId;
uniform float bedDepth,visibility,shafts,caustics,particles,bedKind,plants,rocks,swim;
uniform vec3 waterTint,shaftTint,floorTint;
uniform float overheadGain,diveFalloff,particleSize;
uniform float shaftSpread,bedGrain,particleDrift,schoolSpeed,schoolSpread;
uniform float width,areaLength,centerX,centerZ;
uniform bool tankLife,mappedBed;
uniform float depth;
uniform float ior,absorbRed,absorbGreen,absorbBlue,scatterPower;
${depthGLSL}
// Integer cell keys give the floor and the instanced geometry an identical
// anchor, even for negative coordinates. The first two lanes are position,
// the third sets coverage and the fourth sets the size of the cluster.
vec4 reefSeed(ivec2 cell){
  uvec2 pair=uvec2(cell);
  uint k=(pair.x*1664525u+pair.y*1013904223u)^374761393u;
  uvec4 h=k+uvec4(95631u,151047u,190111u,245987u);
  h=(h^(h>>16u))*2246822519u;
  h=(h^(h>>13u))*3266489917u;
  return vec4((h^(h>>16u))&65535u)/65536.;
}
vec2 reefAnchor(ivec2 tile,vec4 sampleData,float cell){
  return (vec2(tile)+.14+.72*sampleData.xy)*cell;
}
float outcrop(float size){return .18+1.24*size*size;}
// Large outcrops cantilever over the steep lip at the back of the plunge
// pool. Keep only small embedded cobbles on this part of the built-in bed.
float rockScale(vec2 centre){
  if(styleId!=0.||basinDepth<=0.)return 1.;
  if(habitat==3.)return 1.-.81*smoothstep(20.,24.2,centre.y);
  return habitat==4.?.35:1.;
}
float relief(vec2 p){
  if(mappedBed)return bedDepth-waterDepth(p);
  if(bedKind==3.)return 0.;
  if(areaId==3.){
    if(!tankLife)return 0.;
    vec2 s=(p-vec2(centerX,centerZ))/vec2(width,areaLength);
    float dunes=.52+.24*sin(12.*s.x+4.*s.y)+.13*cos(15.*s.y-6.*s.x)+.08*sin(23.*s.x+17.*s.y);
    return .032+min(.7,.135*bedDepth)*bedRelief*dunes;
  }
  if(habitat==5.){
    vec2 q=p-vec2(0.,8.);
    float d=17.8-length(q*vec2(1.,.89))-1.42*sin(.31*q.x+.14*q.y)-.67*cos(.43*q.y-.19*q.x)-.26*sin(.62*q.x-.49*q.y);
    float slope=1.-smoothstep(-.8,10.,d);
    float sand=.48*sin(1.13*p.x+1.43*p.y+sin(p.y*.93))+.52*cos(.62*p.y-.73*p.x);
    return bedDepth*.99*slope+.14*bedRelief*sand*(1.-slope);
  }
  float ridge=.49+.25*sin(p.x*.43+p.y*.27+sin(.54*p.y))+.19*sin(p.y*.57-p.x*.26);
  return min(1.65,bedDepth*.18)*bedRelief*(ridge-.54)+.037*sin(p.x*5.+p.y*3.);
}
vec3 diveExposure(vec3 c){
  if(gameStyle>0.){
    c=gamePaint(c);
    if(!externalLight&&areaId!=3.)c+=gameStyle*nightLift*night*.14*sqrt(max(c,.0))*vec3(.46,.76,1.);
  }
  if(styleId!=3.||night<=0.||externalLight||areaId==3.)return c;
  float reach=exp(-max(.0,-eye.y)*.047);
  vec3 dim=max(c,vec3(.0));
  vec3 lifted=.76*sqrt(dim)*vec3(.77,1.04,1.33)+waterTint*(.11*reach);
  return mix(c,mix(.36*dim,lifted,nightLift),night*ink);
}
vec3 mist(float h){
  if(styleId==0.){
    float penetration=exp(-h*(.68/max(1.,visibility)+.11*absorbRed));
    vec3 diffuse=mix(vec3(.14,.33,.48),vec3(.97,1.03,.99),penetration);
    if(habitat==4.)diffuse=mix(vec3(.42,.39,.26),vec3(1.27,1.18,.84),penetration);
    return waterTint*diffuse*(.65+.35*max(0.,light.y))*(1.-.76*night)*(.98-.36*weather());
  }
  if(gameStyle>0.){
    float lightLoss=1.-exp(-.93*h/max(3.,visibility));
    vec3 color=mix(waterTint,gameTint,.38*gameStyle);
    color=mix(color,color*vec3(.18,.34,.59),lightLoss);
    return color*(.85+.16*light.y)*(1.-.61*night)*(1.-.38*weather());
  }
  if(styleId==3.&&ink>0.){
    float reach=habitat==0.?21.:max(2.,visibility*.69);
    vec3 duskTint=mix(waterTint,waterTint*vec3(.19,.39,.62),smoothstep(.0,reach*1.9,h));
    float canopy=habitat==4.?1.09:1.;
    return duskTint*canopy*(.87+.16*light.y)*mix(1.,.32,night)*(1.-.32*weather());
  }
  return waterTint*(.43+.48*exp(-h*.084)+.11*max(0.,light.y))*mix(1.,.42,night);
}
// Sunlight entering the water bends toward the normal. Projecting this
// direction to the surface keeps the light pattern registered across a rock,
// the sand beneath it and a fish moving between them.
uniform vec3 scatterTint;
${causticGLSL}
${sedimentGLSL}
vec3 waterPath(float distanceInWater){
  float silt=habitat==4.?.89:habitat==5.?.48:.31;
  float metres=max(0.,distanceInWater)*diveFalloff*(1.+silt*agitation(-eye.y));
  vec3 absorption=vec3(absorbRed,absorbGreen,absorbBlue);
  // Distance visibility supplies the base haze. Artist absorption is
  // additional, with only one application on each distinct leg of the ray.
  return exp(-min(vec3(60.),metres*(vec3(1.85/visibility)+.45*absorption+.33*scatterPower)));
}
vec3 scatteredWater(vec3 fog){
  return mix(fog,fog*(.39+scatterTint*.97),1.-exp(-3.*scatterPower));
}
float net(vec2 p){
  float drift=t*causticSpeed;
  vec2 uv=p*(.123/causticScale);
  vec2 wiggle=texture(field,uv*.26+drift*.006).rg-.5;
  float x=texture(field,uv+wiggle*.038+vec2(.021,-.013)*drift).b;
  float y=texture(field,uv.yx*1.33-wiggle*.036+vec2(-.012,.017)*drift).b;
  return (x+y)*(x+y)*caustics;
}
`
// Only the top portion of Snell's window can show scenery. Conservative
// angular bound, including a little margin for an inclined surface.
export function throughWindow(s,forwardY,rightY,upY,lens){
  return s.style==='natural'&&s.mode==='complete'&&s.land&&s.scene!=='tank'&&
    s.scene!=='ocean'&&!s.simpleBed&&forwardY+Math.abs(rightY*lens[0])+Math.abs(upY*lens[1])>.42
}
export const windowLens=5
// The bubble plume lies between the eye and both the floor and any
// intervening objects. Match the same volume in both draw passes.
const plungeCloud=`
${landingGLSL}
float entrainedAir(vec3 ray,float path,out vec3 point,out float along){
  float run=min(9.,2.47*flow*(1.+.42*storm)*sqrt(2.*fallsHeight/gravity));
  float plunge=airDepth(bedDepth,flow*(1.+.42*storm),fallsHeight,gravity);
  vec3 centre=vec3(0.,-.49*plunge,25.3-run);
  vec3 scale=vec3(.157,1.14/max(.15,plunge),.52);
  vec3 axis=ray*scale;
  along=clamp(dot(axis,(centre-eye)*scale)/dot(axis,axis),0.,path);
  point=eye+along*ray;
  vec3 offset=(point-centre)*scale;
  offset.z-=(landing(point.x,run).x-26.+run)*scale.z;
  float d=exp(-1.94*dot(offset,offset));
  vec3 branch=vec3(-8.52,centre.y*.77,22.94-run);
  vec3 bScale=scale*vec3(3.9,1.34,1.18);
  vec3 dir=ray*bScale;
  float b=clamp(dot(dir,(branch-eye)*bScale)/dot(dir,dir),0.,path);
  vec3 delta=(eye+b*ray-branch)*bScale;
  float side=.79*exp(-1.94*dot(delta,delta));
  if(side>d){along=b;point=eye+b*ray;}
  return max(d,side)*smoothstep(.0,1.3,path);
}
`
export const submerged=aquatic+`
in vec2 screen;
uniform bool offshore,simpleBed;
uniform bool overheadLand;
uniform sampler2D overheadMap;
uniform float gravity;
${rainfall}
${spectralSurface}
uniform float surfaceFilter,grainScale,rippleSpeed,ripples;
uniform float flow,fallsHeight,shoreDamping,shoreRange,windGrain,microDetail;
${plungeCloud}
uniform float detail;
uniform vec2 bedSpan,bedProjection;
uniform bool linearBed;
uniform vec4 waves[${waveCount}];
uniform vec2 phases[${waveCount}];
out vec4 color;
float bankDepth(vec2 p){
  // If float filtering is available one filtered sample replaces four
  // reads in the search. The final surface and gradient remain exact.
  if(!linearBed)return waterDepth(p);
  vec2 uv=(p-depthBounds.xy)/(depthBounds.zw-depthBounds.xy);
  if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.))))return basinDepth>0.?basinDepth:depth;
  vec2 size=vec2(textureSize(depthField,0));
  return textureLod(depthField,(uv*(size-1.)+.5)/size,0.).r;
}
// Return the first submerged bank seen along a viewing ray. Clip the
// search to the map's vertical range, including the unpainted perimeter.
// Concentrate samples near the viewer. Beyond the extinction distance
// another march would have less than one percent influence on the color.
bool bankHit(vec3 ray,out float distanceToBed){
  float farFog=min(1800.,2.65*visibility/diveFalloff);
  distanceToBed=farFog;
  float start=0.,stop=farFog;
  if(ray.y<-.00001){
    start=max(0.,(bedSpan.x+eye.y)/(-ray.y));
    stop=min(stop,(bedSpan.y+eye.y+.003)/(-ray.y));
  }else if(ray.y>.00001){
    stop=min(stop,(-bedSpan.x-eye.y)/ray.y);
  }
  if(stop<=start)return false;
  float lo=start,hi=start;
  float a=bankDepth(eye.xz+start*ray.xz)+eye.y+start*ray.y;
  if(a<=0.){distanceToBed=start;return true;}
  float b=a;
  int n=detail<.55?12:detail<.98?20:28;
  for(int i=1;i<=28;i++){
    float u=float(i)/float(n);
    hi=mix(start,stop,u*(.24+.76*u));
    b=bankDepth(eye.xz+hi*ray.xz)+eye.y+hi*ray.y;
    if(b<=0.)break;
    if(i>=n)return false;
    lo=hi;a=b;
  }
  for(int i=0;i<5;i++){
    float mid=(lo+hi)*.5;
    float gap=bankDepth(eye.xz+mid*ray.xz)+eye.y+mid*ray.y;
    if(gap>0.){lo=mid;a=gap;}else{hi=mid;b=gap;}
  }
  distanceToBed=mix(lo,hi,a/max(.000001,a-b));
  return true;
}
uniform vec3 mirrorTint;
uniform float roughness,mirrorWarp,glintLimit,fresnelPower,crestShape,drift;
uniform bool hasMap;
uniform sampler2D envMap;

// Estimate the actual interface at this point. Long-wave slopes are shared
// with the surface and boat. Sub-pixel wind structure fades at grazing angles.
vec3 ceilingNormal(vec2 pos,float metres,float footprint,out float elevation){
  vec2 slope=vec2(.0);
  elevation=.0;
  for(int i=0;i<8;i++){
    if(i>=4&&detail<.55)break;
    vec4 w=waves[i];
    float angle=dot(w.xy,pos)*w.z+phases[i].y-t*phases[i].x;
    float s=sin(angle);
    float q=drift>0.?min(.14,crestShape*w.z*w.w):crestShape;
    float amp=w.w*(1.-smoothstep(.88,2.9,footprint*w.z));
    slope+=w.xy*(w.z*amp*cos(angle)*(1.+4.*q*s));
    elevation+=amp*(s+q*(2.*s*s-1.));
  }
  if(fftLengths.x>0.){
    vec3 sea=fftAt(pos,metres).xyz;
    elevation+=sea.x;
    slope+=sea.yz*(1.-smoothstep(.16,.74,footprint));
  }
  float damping=1.;
  if(basinDepth>0.){
    vec2 grad;
    float f=clamp(waterColumn(pos,grad)/shoreRange,0.,1.);
    damping=1.-shoreDamping*(1.-f*f*(3.-2.*f));
    slope=slope*damping+grad*elevation*6.*shoreDamping*f*(1.-f)/shoreRange;
    elevation*=damping;
  }
  // Rotate the ripple basis separately in each band. Also rotate the
  // sampled gradients back into the world basis to avoid aligned streaks.
  vec2 q=(pos-.59*slope)/grainScale;
  float phase=t*rippleSpeed;
  float lod=clamp(log2(max(1.,footprint*65./grainScale)),0.,6.);
  mat2 a=mat2(.796,.605,-.605,.796),b=mat2(.42,-.908,.908,.42);
  vec2 c=textureLod(field,a*(q*.066-.019*phase*wind),lod).rg-.5;
  vec2 f=textureLod(field,b*(q*.164+.24*c-.031*phase*wind.yx),lod+.82).rg-.5;
  vec2 small=(c*a)*.29+(f*b)*.115;
  if(basinDepth>0.)small*=damping*(.78+.29*windGrain*microDetail);
  slope+=small*ripples*(.8+.24*roughness)*(.74+.26*mirrorWarp)*(1.-smoothstep(3.,6.,lod));
  return normalize(vec3(-slope.x,1.,-slope.y));
}
vec3 diveCeiling(vec3 ray,vec3 aqua,float eyeDepth,float pixel,float daylight){
  float metres=eyeDepth/max(ray.y,.03);
  float footprint=metres*pixel/max(.15,ray.y);
  vec2 surface=eye.xz+ray.xz*metres;
  float elevation;
  vec3 normal=ceilingNormal(surface,metres,footprint,elevation);
  float cosI=clamp(dot(ray,normal),0.,1.);
  float eta=max(1.,ior);
  float discriminant=1.-eta*eta*(1.-cosI*cosI);
  // Snell's window is evaluated per moving facet. The grazing region is
  // naturally reflective. A filtered transition reduces shimmer at distance.
  float edge=.017+.03*roughness+.11*clamp(footprint,.0,1.);
  float window=smoothstep(-edge,edge,discriminant);
  float cosT=sqrt(max(0.,discriminant));
  vec3 transmitted=eta*ray+(cosT-eta*cosI)*normal;
  transmitted*=inversesqrt(max(.00001,dot(transmitted,transmitted)));
  float reflectance=(eta-1.)/(eta+1.);
  reflectance*=reflectance;
  float pass=window*(1.-reflectance)*(1.-pow(1.-max(.04,cosT),fresnelPower));
  vec3 internal=reflect(ray,normal);
  float path=max(.05,metres+clamp(elevation/max(.22,cosI),-1.8,1.8));
  float radius=clamp(dot(transmitted,light),0.,1.);
  float axis=max(0.,transmitted.y);
  float cover=sunlightAt(vec3(surface.x,elevation,surface.y),.0015);
  vec3 sky=externalLight?hostColor:mix(horizon(radius),skyTop,sqrt(axis)*.84);
  if(hasMap){
    vec2 uv=vec2(.5+atan(transmitted.x,transmitted.z)/6.283185,.5-asin(clamp(transmitted.y,-1.,1.))/3.14159);
    sky=textureLod(envMap,uv,0.).rgb;
  }else if(!externalLight&&detail>.54){
    vec2 uv=transmitted.xz*(.098/(.25+axis))/cloudScale;
    vec2 timing=wind*(cloudSpeed*t*.0017);
    float vapour=textureLod(field,uv+timing,1.2).a;
    vapour+=.38*textureLod(field,uv*2.87+timing*1.6,1.35).a;
    float cloudsHere=smoothstep(.68-.44*clouds,1.1-.45*clouds,vapour)*clouds;
    sky=mix(sky,horizon(.61)*(.89-.48*storm),cloudsHere);
  }
  float power=(1.-radius)/max(.07,sunSize*sunSize);
  float disk=exp(-power*840.)+.25*exp(-power*68.);
  float available=(1.-weather()*.91)*smoothstep(.015,.27,light.y)*cover;
  float spot=disk*available;
  vec3 sun=sunTint()*(spot*2.2/(1.+spot*(.72+glintLimit)));
  // Use a weak concentration term where a wave turns towards the sun.
  // Rougher water breaks the disk into narrower facet highlights.
  float solarFacet=clamp(dot(normal.xz,light.xz)*2.25,-.34,.34);
  vec3 ahead=sky*(.47+.63*cover)*(.92+.37*solarFacet)*daylight;
  vec3 specular=sun*(1.58+.36*surfaceFilter);
  ahead+=specular*daylight;
  ahead+=aqua*(.14+.07*storm);

  // Internal reflection sees the water column, with a muted return from
  // sandy ground underneath. Avoid sampling a scene the host never supplied.
  float downward=clamp(-internal.y,0.,1.);
  float floorLight=bedKind==3.?.0:exp(-.095*bedDepth/max(.18,downward));
  vec3 beneath=aqua*(.37+.59*downward+.21*normal.y);
  beneath+=floorTint*vec3(.21,.34,.32)*daylight*floorLight;
  beneath*=mirrorTint*(.89+.31*dot(light,normal));
  if(styleId==0.){
    // The moving total-reflection boundary returns radiance from the
    // submerged bed. Deep water loses this light on the longer return path.
    float depth=mappedBed?waterDepth(surface):bedDepth;
    float rayPath=depth/max(.16,downward);
    vec2 bed=surface+internal.xz*min(rayPath,visibility);
    vec3 attenuation=waterPath(rayPath);
    float shadow=sunlightAt(vec3(bed.x,-depth,bed.y),.0019);
    float floorGain=(bedKind==3.?0.:daylight)*(.32+.68*shadow);
    float patterns=(.28+.49*grain(bed*.61)+.15*grain(bed*1.42));
    vec3 bounce=floorTint*floorGain*patterns*(bedKind==4.?.42:.78);
    beneath=mix(aqua*(.68+.25*downward),bounce,attenuation)*mirrorTint;
    beneath+=aqua*(.32*abs(normal.x)+.51*abs(normal.z));
    if(overheadLand&&pass>.0&&axis>.12){
      // The air ray starts at the displaced exit point. Correct its origin
      // for the approximate canopy height. Only terrain writes coverage,
      // so gaps retain the sky, moving clouds and solar disk above.
      float reach=habitat==1.?35.:habitat==5.?6.:10.;
      vec2 st=(transmitted.xz/max(.12,axis)+(surface-eye.xz)/reach)/${windowLens}.;
      float fade=1.-smoothstep(.83,.998,max(abs(st.x),abs(st.y)));
      vec4 bank=textureLod(overheadMap,.5+.5*st,0.);
      // The filtered texel already contains the leaf's fractional
      // coverage. A second multiplication would leave a dark fringe.
      vec3 filtered=bank.rgb*vec3(.85,.96,1.)+.095*aqua*bank.a;
      ahead+=fade*(filtered-bank.a*ahead);
    }
  }
  if(plain&&intensity==0.)ahead=vec3(.46,.53,.57);
  if(styleId==3.&&ink>0.){
    float catchLight=dot(normal.xz,light.xz)+.18*normal.z;
    float arc=(1.-smoothstep(.012,.073,abs(discriminant)))*.29;
    float rippled=smoothstep(.032,.065,catchLight)-smoothstep(.084,.108,catchLight);
    float glimmer=(arc+.28*rippled)*(1.-smoothstep(.06,.42,footprint));
    vec3 rim=shaftTint*daylight*ink*(1.-.75*weather())*glimmer;
    // Close facets alternate between dark reflected water and skylight.
    // Using the moving normal breaks up the rim of Snell's window.
    float facet=.55+.26*clamp(10.*catchLight,-1.,1.)+.19*normal.x;
    float sheen=smoothstep(.57,.6,facet);
    beneath*=mix(vec3(1.),mix(vec3(.46,.54,.69),vec3(.8,1.,1.04),sheen),ink);
    beneath+=rim;
    ahead+=rim;
    if(habitat==4.&&!externalLight){
      float shade=grain(surface*.15)+.24*grain(surface*.55);
      ahead*=mix(vec3(1.),vec3(.21,.34,.12),smoothstep(.44,.65,shade)*ink);
    }
  }
  if(gameStyle>0.){
    vec2 mark=waterMark(surface+.34*normal.xz-.094*t*wind,t);
    float fade=1.-smoothstep(.052,.62,footprint);
    vec3 band=shaftTint*daylight*fade*gameLines*mark.y*.42*(1.-.65*weather());
    beneath=mix(beneath,beneath*(.62+.55*mark.x)+band,gameStyle*fade);
    ahead+=gameStyle*band;
    if(habitat==4.&&!externalLight){
      float cover=grain(surface*.18)+.32*grain(surface*.44);
      ahead*=mix(vec3(1.),vec3(.24,.46,.12),smoothstep(.41,.62,cover)*gameStyle);
    }
  }
  if(rain*rainImpact>.0&&areaId!=3.&&!externalLight&&footprint<.09){
    // Use the surface shader's drop identity, drift, local impact height,
    // and spreading ring. The diver sees the underside of the same event.
    vec2 grid=(surface+elevation*rainDrift(windResponse))/rainSpacing;
    vec3 seed=shower(floor(grid));
    float rate=rainRate(seed,gravity);
    float cycle=t*rate+seed.y+elevation/rainColumn;
    float life=clamp(fract(cycle)*2.41/rate,.0,1.);
    float radius=contactRadius(rainSpacing*(fract(grid)-landing(seed,floor(cycle))),footprint);
    float ring=1.-smoothstep(.002,.017+.43*footprint,abs(radius-rainSpan(seed,life)));
    float splash=ring*(1.-life)*dropAmount(seed.z,floor(cycle))*rainImpact*(1.-smoothstep(.017,.09,footprint));
    beneath+=shaftTint*.38*splash*daylight;
    ahead*=1.-.27*splash;
  }
  vec3 source=mix(beneath,ahead,pass);
  source*=mix(vec3(1.),vec3(.78,1.,1.06),.53);
  vec3 bounded=source/(1.+max(vec3(0.),source-.83)*.87);
  vec3 painted=floor(bounded*7.+.5)/7.;
  source=mix(bounded,painted,ink*(.4+.28*surfaceFilter));
  vec3 attenuate=waterPath(path*.74)*smoothstep(.01,.19,ray.y);
  return mix(aqua,source*overheadGain,attenuate);
}
// Approximate the penumbra around each plant and stone at the same world
// position as its root. Restrict the work to the range of actual instances.
float floorContact(vec2 p,vec3 sun,float dep,float metres){
  if(detail<.54||bedKind==3.||metres>23.||areaId==3.)return 1.;
  float contact=1.;
  float room=mappedBed?smoothstep(.08,1.,dep):1.;
  vec2 shadow=room*sun.xz/max(.36,sun.y);
  if(rocks>.0){
    ivec2 ll=ivec2(floor(p/2.41-.5));
    for(int i=0;i<4;i++){
      ivec2 tile=ll+ivec2(i&1,i>>1);
      vec4 a=reefSeed(tile);
      if(a.z>=rocks)continue;
      vec2 base=reefAnchor(tile,a,2.41);
      vec2 dv=p-base;
      float size=max(.03,outcrop(a.w)*room*rockScale(base));
      vec2 centre=dv+shadow*size*(.17+.16*a.x);
      float r=dot(centre,centre)/(size*size);
      float nearRock=1.-smoothstep(.31,1.4,r);
      float contactEdge=1.-smoothstep(.6,2.54,dot(dv,dv)/(size*size));
      contact=min(contact,1.-.38*nearRock-.21*contactEdge);
    }
  }
  if(plants>.0&&(detail>.94||styleId==0.)){
    ivec2 tile=ivec2(floor(p/1.58));
    vec4 a=reefSeed(tile);
    if(a.z<plants){
      vec2 dv=p-reefAnchor(tile,a,1.58);
      vec2 foot=(dv+.14*a.w*shadow)/(.16+.34*a.w*room);
      float centre=1.-smoothstep(.035,.74,dot(foot,foot));
      contact*=1.-.39*centre;
    }
  }
  return mix(contact,1.,smoothstep(12.,20.,metres));
}
// Sand waves are sediments in world space. Unlike the moving caustics they
// have a stable orientation. Their contrast decreases with distance.
vec3 diveBed(vec3 ray,vec3 sun,vec3 aqua,float d,float pixel,float daylight){
  vec3 point=eye+d*ray;
  vec2 p=point.xz;
  float footprint=d*pixel/max(.17,abs(ray.y));
  float fine=1.-smoothstep(.028,.22,footprint);
  float sand=grain(p*.071);
  vec2 warp=texture(field,p*.019).ra-.5;
  float channel=3.7*grain(p*.143+warp*.064)+.76*grain(p*.35);
  vec2 st=p+vec2(2.74,1.92)*warp;
  float direction=dot(p,vec2(3.71,10.67))+6.5*grain(st*.059)+channel;
  float crinkle=sin(direction)-.24*sin(2.*direction+.7);
  float ridge=crinkle*smoothstep(.12,.68,grain(p*.106))*fine*bedGrain;
  float grains=(grain(st*2.7)-.5)*bedGrain;
  float silt=grain(st*.55)+.21*grains;
  vec3 soil=vec3(.92,.805,.60)*(.81+.23*sand+.094*silt+.036*grains*fine);
  if(habitat==5.&&bedKind==0.)soil*=vec3(1.03,.98,.91);
  if(styleId==0.&&bedKind==0.){
    // A band-limited ripple flank, with coarse grains settling in the lee.
    float grit=textureLod(field,p*24.7+.44*warp,0.).a-.5;
    float resolved=1.-smoothstep(.002,.014,footprint);
    float shelter=cos(direction)-.48*cos(2.*direction+.7);
    soil*=1.+bedGrain*fine*(.085*shelter+.18*grit*resolved-.032*max(0.,-crinkle));
  }
  if(bedKind==1.)soil=vec3(.27,.41,.385)*(.45+1.1*sand+.16*silt);
  if(bedKind==2.)soil=mix(waterTint,glow,sand*.76);
  if(styleId==3.&&ink>0.&&bedKind<2.){
    vec3 evening=bedKind==1.?vec3(.17,.26,.32):vec3(.65,.53,.41);
    vec3 noon=bedKind==1.?vec3(.55,.65,.63):vec3(1.,.88,.64);
    float tone=smoothstep(.39,.55,sand+.21*(silt-.5)+.17*ridge);
    vec3 strata=mix(evening,noon,.36+.64*tone);
    if(habitat==5.)strata+=vec3(.13,.11,.08)*smoothstep(.19,.32,ridge);
    soil=mix(soil,strata,ink*.73);
  }
  if(bedKind==4.){
    float peat=.57*sand+.43*silt+.21*grains;
    soil=mix(vec3(.145,.085,.055),vec3(.48,.31,.135),smoothstep(.26,.66,peat));
    soil=mix(soil,vec3(.19,.29,.08),.66*smoothstep(.56,.65,silt+.15*warp.x));
    vec2 tile=p*2.8;
    vec4 seed=reefSeed(ivec2(floor(tile)));
    vec2 leaf=fract(tile)-.5-.32*(seed.xy-.5);
    float angle=seed.w*6.283;
    leaf=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*leaf;
    leaf.y+=.28*leaf.x*leaf.x;
    float width=.079*(1.-min(1.,abs(leaf.x)*3.86));
    if(styleId==0.)width=.081*sqrt(max(0.,1.-pow(abs(leaf.x)*4.,2.)))*(.54+.41*grain(p*11.41));
    float litter=(1.-smoothstep(width,width+.016,abs(leaf.y)+.5*max(.0,abs(leaf.x)-.26)))*
      step(.48,seed.z)*fine*min(1.,bedGrain);
    vec3 ochre=mix(vec3(.33,.135,.044),vec3(.96,.65,.19),seed.y);
    if(styleId==0.)ochre*=.35+.47*grain(p*22.)+.16*seed.x;
    soil=mix(soil,ochre*(1.-.42*smoothstep(.002,.015,abs(leaf.y))),litter);
    soil*=vec3(1.35,1.33,1.08);
    if(styleId==0.){
      // Fine silt between decomposing leaves, twig fragments and peat.
      float deposit=smoothstep(.47,.82,sand*.53+silt*.57+grains*.25);
      vec2 wood=p*vec2(1.41,1.89);
      float seed=reefSeed(ivec2(floor(wood))).y;
      vec2 twig=fract(wood)-.5;
      twig.y+=twig.x*(seed*1.6-.8)+.063*sin(twig.x*8.+12.*seed);
      float line=smoothstep(.48,.73,seed)*(1.-smoothstep(.003,.023,abs(twig.y)))*
        (1.-smoothstep(.26,.45,abs(twig.x)));
      float humus=grain(p*1.47+vec2(.17*deposit,.13))+.55*grain(p*4.3)+.16*grain(p*9.2);
      float moss=smoothstep(.51,.89,.43*humus+.68*silt);
      soil=mix(soil,soil*vec3(.56,.83,.52),.67*moss);
      soil*=1.29+.42*deposit+fine*.74*(humus-.69);
      soil=mix(soil,vec3(.36,.205,.072),line*fine);
    }
  }
  // Include both components of the mapped slope in incident illumination.
  // On procedural ground one directional height difference is sufficient.
  float incidence;
  float wall=0.;
  if(mappedBed){
    vec2 gradient;
    float localDepth=max(.0,-point.y);
    if(linearBed&&hasDepthMap){
      // Central differences over one cell interpolate the map's shading
      // normals. Keep the exact bilinear depth for silhouettes and collision.
      vec2 cell=(depthBounds.zw-depthBounds.xy)/max(vec2(1.),vec2(textureSize(depthField,0))-1.);
      vec2 h=max(cell*.71,vec2(.017));
      gradient=vec2(bankDepth(p+vec2(h.x,0.))-bankDepth(p-vec2(h.x,0.)),
                    bankDepth(p+vec2(0.,h.y))-bankDepth(p-vec2(0.,h.y)))/max(.001*vec2(1.),2.*h);
    }else localDepth=waterColumn(p,gradient);
    vec3 n=normalize(vec3(gradient.x,1.,gradient.y));
    wall=1.-n.y;
    incidence=.14+.86*max(0.,dot(n,sun));
    soil*=mix(vec3(1.),vec3(.59,.74,.73),smoothstep(.12,.57,wall)*(.72+.22*sand));
    point.y=-localDepth;
  }else{
    float slope=(relief(p+.11*sun.xz)-relief(p))/.11;
    incidence=clamp(sun.y-slope,.0,1.);
  }
  float depthHere=max(.0,-point.y);
  float shade=sunlightAt(point,.0019);
  float bands=bedKind==0.?(.074+.048*bedRelief)*ridge*(1.-wall):.0;
  float direct=incidence*shade*daylight;
  float ambient=.33+.17*sand+.11*silt;
  soil*=.99+bedGrain*(.54*grain(p*.33)-.24)+.18*grains+.085*ridge;
  if(basinDepth>0.)soil*=sediment(p,footprint);
  vec3 filteredSun=mix(vec3(.75,.97,1.),sunTint(),.36);
  vec3 bottom=soil*(vec3(.76,.98,1.)*ambient*daylight+filteredSun*direct*(.84+bands));
  vec3 waterMask=waterPath(depthHere*.37/max(.36,sun.y));
  vec3 salt=vec3(.62,.96,.89);
  float caustic=focusLight(point,sun,footprint);
  if(styleId==0.){
    vec3 bounce=vec3(.61,.91,.86);
    if(bedKind==4.)bounce=vec3(.99,.75,.29);
    float shadowBreak=grain(p*.27+wind*t*.015)+.48*grain(p*.73-.031*t*wind);
    bottom*=.76+.25*shadowBreak;
    bottom+=soil*bounce*daylight*(bedKind==4.?.37:.056)*(.57+.53*shade);
    // Resolve only visible grains. Finer deposits merge with distance.
    vec2 cell=p*(bedKind==1.?6.2:17.);
    vec4 gravel=reefSeed(ivec2(floor(cell)));
    vec2 delta=fract(cell)-.5-.42*(gravel.xy-.5);
    float width=length(delta*vec2(1.28,.84));
    float fleck=(1.-smoothstep(.065,.128,width))*step(bedKind==1.?.48:.83,gravel.z);
    bottom*=1.+fine*bedGrain*fleck*(gravel.w-.74)*.81;
  }
  bottom+=salt*caustic*.76*direct;
  if(styleId==3.&&ink>0.){
    if(bedKind==4.)bottom+=soil*vec3(.49,.5,.31)*daylight*ink;
    if(habitat==5.&&bedKind==0.)bottom+=soil*.36*daylight*ink;
  }
  if(gameStyle>0.){
    float lift=habitat==4.?.61:habitat==5.?.32:.16;
    bottom=gamePaint(bottom+soil*lift*daylight*gameStyle);
  }
  bottom*=floorContact(p,sun,depthHere,d);
  bottom=bottom*waterMask+aqua*(1.-waterMask)*(.46+.27*daylight);
  if(bedKind==2.)bottom+=glow*.22;
  if(bedKind==3.)bottom=aqua*.39;
  return mix(aqua,bottom*floorTint,waterPath(d));
}
// Exact mean of a stationary light band between two endpoints. Integrating
// over length avoids a bright patch tracking a fraction of the eye distance.
float columnMean(vec2 origin,vec2 span,vec2 frequency,float shift){
  float arc=.5*dot(span,frequency);
  float filterWidth=abs(arc)<.015?1.:sin(arc)/arc;
  return cos(dot(origin,frequency)+shift+arc)*filterWidth;
}
float volumeLight(vec2 origin,vec2 span){
  vec2 p=origin/shaftSpread,q=span/shaftSpread;
  vec2 drift=t*.036*wind;
  float open=.51+.17*columnMean(p-drift,q,vec2(1.57,.92),1.43)
    +.16*columnMean(p+.52*drift,q,vec2(-.55,1.29),.64)
    +.24*columnMean(p-.36*drift,q,vec2(2.98,-1.25),2.43)
    +.18*columnMean(p+.91*drift,q,vec2(4.84,1.04),3.78)
    +.14*columnMean(p+.57*drift,q,vec2(-1.92,4.87),.62);
  return smoothstep(.04,.98,open);
}
void main(){
  vec3 ray=normalize(forward+rightAxis*screen.x*lens.x+upAxis*screen.y*lens.y);
  float depthEye=-eye.y;
  float daylight=(1.-night*.86)*intensity*(1.-storm*.73)*(1.-.41*rainCover()*(1.-storm));
  vec3 aqua=scatteredWater(mist(depthEye));
  if(basinDepth>0.||styleId==0.){
    float sky=smoothstep(-.55,.86,ray.y);
    aqua*=mix(vec3(.73,.8,.84),vec3(1.13,1.21,1.16),sky);
  }
  if(gameStyle>0.){
    float rise=smoothstep(-.50,.66,ray.y);
    aqua*=mix(vec3(1.),mix(vec3(.49,.58,.72),vec3(1.19,1.27,1.13),rise),gameStyle);
  }
  float stirring=agitation(depthEye);
  if(stirring>.001){
    vec2 patchPos=eye.xz-wind*.31*t;
    vec2 reach=ray.xz*min(visibility,6.);
    float hazeLayer=.47+.21*columnMean(patchPos,reach,vec2(.57,.81),.2)
      +.16*columnMean(patchPos,reach,vec2(-.98,1.13),.34);
    vec3 tint=habitat==4.?vec3(.59,.44,.16):vec3(.34,.54,.62);
    aqua=mix(aqua,tint*daylight,.31*stirring*particles*max(.0,hazeLayer));
  }
  if(styleId==3.&&ink>0.){
    // Ambient skylight falls off toward the unlit part of the water column.
    float rise=smoothstep(-.57,.61,ray.y);
    float energy=.39+.61*min(daylight,1.);
    vec3 grad=mix(vec3(.45,.55,.7),vec3(1.11,1.32,1.25),rise);
    aqua*=mix(vec3(1.),grad*energy,ink);
  }
  vec3 sun=submergedSun();
  float pixel=length(dFdy(ray));
  float filterMix=surfaceFilter;
  float height=bedDepth-depthEye;
  float d=min(2000.,height/max(.001,-ray.y));
  bool bank=false;
  if(simpleBed){
    // Keep mapped banks solid. No bed textures, shafts or visibility march
    // through suspended particles in the shallow, plain interior.
    bank=mappedBed?bankHit(ray,d):ray.y<0.;
    d=max(.001,d);
    float w=max(.0001,d*dot(forward,ray));
    gl_FragDepth=bank?clamp(.5+.5*(bedProjection.y/w-bedProjection.x),0.,1.):1.;
    vec3 flatColor=aqua;
    if(bank){
      float visible=exp(-d*diveFalloff/max(.05,visibility));
      flatColor=mix(aqua,floorTint*mix(waterTint,vec3(1.),.39)*(.19+.62*daylight),visible);
    }else if(ray.y>0.){
      float direct=smoothstep(.07,.86,ray.y)*exp(-depthEye/max(.1,visibility));
      flatColor=mix(aqua,mix(waterTint,vec3(1.),.54)*(.17+.87*daylight),direct*min(1.,overheadGain));
    }
    color=vec4(diveExposure(flatColor*irradiance),1.);
    return;
  }
  if(mappedBed){
    bank=bankHit(ray,d);
  }else if(habitat==5.&&areaId!=3.&&bedKind!=3.){
    // Intersect the rising bed even when looking slightly upwards. A flat
    // plane intersection would leave a false horizon through the beach.
    vec2 origin=(eye.xz-vec2(0.,8.))*vec2(1.,.89);
    vec2 dir=ray.xz*vec2(1.,.89);
    float a=max(.00001,dot(dir,dir)),b=dot(origin,dir);
    float edge=(-b+sqrt(max(0.,b*b+a*(441.-dot(origin,origin)))))/a;
    float hi=min(edge,ray.y>0.?depthEye/max(.0001,ray.y):d+.16/max(.001,-ray.y));
    float lo=0.,low=height-relief(eye.xz);
    float high=height+ray.y*hi-relief(eye.xz+hi*ray.xz);
    bank=high<0.||ray.y<=0.;
    if(bank){
      for(int i=0;i<8;i++){
        float mid=(lo+hi)*.5;
        float h=height+ray.y*mid-relief(eye.xz+mid*ray.xz);
        if(h>0.){lo=mid;low=h;}else{hi=mid;high=h;}
      }
      d=mix(lo,hi,clamp(low/max(.00001,low-high),0.,1.));
    }
  }else if(ray.y<-.025){
    for(int i=0;i<4;i++){
      float elevation=relief(eye.xz+d*ray.xz);
      d=mix(d,max(0.,height-elevation)/(-ray.y),.68);
    }
  }
  // Write the same perspective depth as props and fish. This keeps a
  // school on the far side of a sandbar from showing through the slope.
  float w=max(.0001,d*dot(forward,ray));
  gl_FragDepth=mappedBed&&bank?clamp(.5+.5*(bedProjection.y/w-bedProjection.x),0.,1.):1.;
  vec3 scene;
  if(ray.y>.0&&!bank)scene=diveCeiling(ray,aqua,depthEye,pixel,daylight);
  else if(d*diveFalloff>3.*visibility)scene=aqua;
  else scene=diveBed(ray,sun,aqua,d,pixel,daylight);
  // Integrate a handful of blurred samples in the volume up to the first
  // boundary. A beam stays anchored in the water as the camera turns.
  float facingSun=max(0.,dot(ray,sun));
  float rays=0.;
  float limit=visibility*.78/max(.6,diveFalloff);
  float path=min(limit,ray.y>0.&&!bank?depthEye/max(.001,ray.y):d);
  if(shafts>.0&&path>.015){
    vec2 projection=sun.xz/max(.29,sun.y);
    vec2 start=eye.xz+depthEye*projection;
    vec2 spread=(ray.xz-ray.y*projection)*path;
    vec2 flow=wind*t*.054;
    float axis=length(spread);
    float blur=clamp(log2(1.+axis*.72/shaftSpread),.0,4.);
    if(styleId==0.){
      float shade=1.;
      if(shadeSize>0.){
        // Sample several segments of the real canopy shadow, with no
        // single boundary painted across the view at the far fog limit.
        float a=sunlightAt(vec3(start.x,0.,start.y),.002);
        float b=sunlightAt(vec3(start.x+.34*spread.x,.0,start.y+.34*spread.y),.002);
        float c=sunlightAt(vec3(start.x+.76*spread.x,.0,start.y+.76*spread.y),.002);
        shade=.27+.26*a+.25*b+.22*c;
      }
      rays=volumeLight(start,spread)*shade*exp(-.13*depthEye-.61*path/visibility);
    }else{
      for(int i=0;i<2;i++){
        float h=detail<.55?.5:(i==0?.21132487:.78867513);
        vec2 at=(start+spread*h)/shaftSpread;
        vec4 shadow=textureLod(field,(at-flow)*.043,blur+.68);
        float breakup=detail<.55?.44:textureLod(field,(at.yx+.58*flow)*.121+shadow.rg*.035,blur+1.3).a;
        float unoccluded=smoothstep(.42,.86,.76*shadow.a+.59*breakup+.28*shadow.b);
        rays+=unoccluded*exp(-.079*max(.0,depthEye-ray.y*path*h)-h*path*1.65/visibility);
        if(detail<.55)break;
      }
      if(detail>=.55)rays*=.5;
      if(shadeSize>0.)rays*=.27+.73*sunlightAt(vec3(start.x+.53*spread.x,.0,start.y+.53*spread.y),.003);
    }
    float pathWeight=1.-exp(-path*.51);
    float energy=pathWeight*(.24+.56*pow(facingSun,5.)+.29*max(.0,ray.y))*(1.-.71*weather());
    vec3 shaftColor=mix(vec3(.34,.86,.96),sunTint(),.26)*shaftTint;
    if(styleId==0.){
      if(habitat==4.)shaftColor=mix(shaftColor,vec3(.82,.64,.28),.74);
      scene+=shaftColor*rays*energy*shafts*daylight*(habitat==4.?.42:.26);
    }
    if(styleId==3.&&ink>0.){
      // Integrate a soft, graphic fan of light from the surface directly
      // above the ray. The footprint widens with the projected cone.
      vec2 entry=start+spread*.41;
      vec2 aligned=vec2(dot(entry,wind),dot(entry,vec2(-wind.y,wind.x)));
      float flicker=textureLod(field,aligned*vec2(.018,.082)-flow*.06,blur*.55+.25).a;
      float pencil=smoothstep(.42,.48,flicker)*(1.-smoothstep(.53,.62,flicker));
      float column=(.41+.59*smoothstep(-.26,.53,ray.y))*exp(-depthEye*.056);
      scene+=shaftColor*(.092*pencil+.26*smoothstep(.49,.71,flicker))*ink*shafts*column*daylight*
        pathWeight*(1.-weather()*.83)*(.56+.44*rays);
    }
    scene+=shaftColor*(rays*.47+.012)*energy*shafts*daylight*(1.-.32*filterMix);
  }
  float scatter=pow(facingSun,13.)*exp(-.075*depthEye)*daylight*(1.-weather()*.73);
  scene+=vec3(.34,.76,.88)*scatter*(.12-.052*filterMix);
  if(basinDepth>0.&&habitat==3.&&particles>0.&&path>.01){
    // Closest approach to the submerged curtain, bounded by the first
    // visible surface. Match the position and reach of the bubble spray.
    vec3 point;
    float along;
    float cloud=entrainedAir(ray,path,point,along);
    if(cloud>.002){
      vec2 uv=.074*point.xz+vec2(.035*point.y,.12*point.y-.11*t*flow);
      vec2 eddy=textureLod(field,uv,1.).rg;
      float froth=textureLod(field,2.41*uv+.14*eddy+vec2(.0,t*.2),1.).a;
      float air=cloud*(.44+.9*froth+.58*eddy.x)*min(1.25,flow)*particles;
      scene+=vec3(.39,.65,.61)*daylight*air*waterPath(along);
    }
  }
  scene*=irradiance;
  if(bolt>.0)scene+=vec3(.087,.157,.22)*bolt*exp(-depthEye*.35)*smoothstep(.0,.65,ray.y);
  if(bedKind==2.)scene+=glow*(.085+.19*rays+.13*max(.0,ray.y));
  if(ink>0.){
    float lightness=max(.002,dot(scene,vec3(.23,.64,.13)));
    float value=sqrt(lightness)*(steps+3.);
    float poster=(floor(value)+smoothstep(.39,.61,fract(value)))/(steps+3.);
    vec3 cel=scene*clamp(poster*poster/lightness,.75,1.42);
    vec3 grade=vec3(.93,1.05,1.17);
    if(styleId==3.){
      if(habitat==4.)grade=vec3(1.15,1.08,.86);
      if(habitat==5.)grade=vec3(1.08,1.04,.97);
    }
    float printCoverage=.73;
    if(styleId==3.){
      float overhead=ray.y>.0&&!bank?smoothstep(.06,.39,ray.y):.0;
      float nearby=1.-smoothstep(.16,.88,d*diveFalloff/visibility);
      printCoverage=mix(.12,.72,max(nearby,overhead));
    }
    scene=mix(scene,cel*grade,ink*printCoverage);
  }
  color=vec4(diveExposure(scene),1.);
}
`

// Mesh instances are seeded by cell so turning in place never moves the reef.
export const seaLifeVertex=aquatic+`
layout(location=0) in vec3 position;
layout(location=1) in vec3 tint;
uniform float species,flow,fallsHeight,gravity;
${landingGLSL}
out vec3 albedo,world;
out vec3 contour;
float seed(float n){return fract(sin(n*124.41+77.15)*4179.194);}
void main(){
  // Points are one draw of many vertices. Marine meshes use one instance
  // per animal or plant. Use the correct identity for either draw mode.
  float id=species==3.?float(gl_VertexID):float(gl_InstanceID);
  float a=seed(id+.627),b=seed(id+7.2),c=seed(id+41.4);
  bool bounded=tankLife&&areaId==3.;
  float factor=min(1.,min(width,areaLength)*.21);
  vec3 p=position;
  contour=position;
  albedo=tint;
  if(species==0.){
    float school=floor(id/8.);
    float phase=seed(school+1.);
    float dir=phase>.5?1.:-1.;
    float len=.48+.84*b;
    float swimTime=t*schoolSpeed;
    float turn=sin(swimTime*(4.7+.64*b)+id+2.65*p.x);
    p.z+=.22*turn*max(.0,.22-p.x)*max(.0,.18-p.x);
    p*=len;
    p.x*=dir;
    float path=swimTime*(.8+phase);
    float bend=.31*path+6.28*phase;
    vec3 center=vec3((phase-.5)*34.+(a-.5)*6.*schoolSpread+dir*path,
      -bedDepth*(.17+.55*seed(school+9.))+.55*c*schoolSpread+.18*sin(swimTime*1.2+id),
      4.+seed(school+16.)*11.+(b-.5)*4.2*schoolSpread+1.42*sin(bend+.28*a));
    if(!bounded){
      float room=bedDepth-relief(center.xz);
      if(habitat==0.)center.y=-bedDepth*(.066+.61*seed(school+9.))+.4*c*schoolSpread+.17*sin(swimTime+id);
      center.xz+=.42*wind*agitation(-center.y)*sin(swimTime*1.18+bend);
      if(habitat==4.)albedo*=vec3(.79,.66,.4);
      if(habitat==0.)albedo=mix(albedo,albedo*vec3(.46,.99,1.64),step(.5,phase));
      float fishScale=smoothstep(.08,2.8,room)*.58+.27;
      p*=fishScale;
      center.y=clamp(center.y,-max(.15,room-.35),-.18);
    }
    if(!bounded){
      vec2 tangent=normalize(vec2(1.,dir*.44*cos(bend+.28*a)));
      p.xz=mat2(tangent,vec2(-tangent.y,tangent.x))*p.xz;
    }
    center.xz=eye.xz+mod(center.xz-eye.xz+vec2(17.),vec2(34.))-17.;
    if(mappedBed){
      float room=waterDepth(center.xz);
      p*=smoothstep(.3,1.4,room);
      center.y=clamp(center.y,-max(.17,room-.35),-.16);
    }
    if(bounded){
      float loop=phase*6.283+swimTime*(.21+.11*phase)+(.39*mod(id,8.)+.13*(a-.5))*schoolSpread;
      vec2 tangent=normalize(vec2(width*cos(loop),-areaLength*sin(loop)));
      center.xz=vec2(centerX,centerZ)+vec2(width,areaLength)*vec2(.385*sin(loop),(.24+b*.132)*cos(loop));
      center.y=-bedDepth*(.35+.28*seed(school+9.)+.19*schoolSpread*(c-.5))+.1*sin(swimTime+id);
      p*=.77+.08*gameStyle;
      p.z+=.14*turn*max(0.,-p.x);
      p.xz=mat2(tangent,vec2(-tangent.y,tangent.x))*vec2(p.x*dir,p.z)*factor;
      p.y*=factor;
    }
    world=center+p;
    albedo*=mix(vec3(.32,.79,1.),vec3(1.,.72,.13),step(.48,phase));
    if(bounded){
      float hue=seed(school+7.);
      vec3 scaleColor=mix(vec3(1.,.51,.07),vec3(1.,.21,.34),a*.6);
      if(hue>.49)scaleColor=mix(vec3(.11,.66,1.),vec3(.02,.33,.96),a);
      if(hue>.79)scaleColor=vec3(1.,.79,.16);
      float stripe=1.-smoothstep(.025,.056,abs(abs(position.x-.04)-.16));
      albedo=tint.r<.08?vec3(.015,.024,.045):mix(scaleColor*mix(.83,1.2,tint.r),vec3(.97,1.,.87),stripe);
    }
    if(bedKind==2.)albedo=tint*mix(glow,vec3(1.,.38,.51),a);
  }else if(species==4.){
    vec2 ground=vec2(centerX,centerZ)+p.xz*vec2(width,areaLength);
    world=vec3(ground.x,-bedDepth+relief(ground),ground.y);
    albedo=bedKind==2.?mix(glow,waterTint,.58):bedKind==1.?vec3(.28,.39,.44):vec3(.99,.81,.53);
    if(bedKind==4.)albedo=vec3(.39,.235,.105);
  }else if(species==5.){
    vec2 slot=vec2(mod(id,6.),floor(id/6.));
    vec2 anchor=vec2(centerX,centerZ)+((slot+vec2(.2+.6*a,.18+.64*b))/vec2(6.,3.)-.5)*vec2(width,areaLength)*.84;
    float size=(.39+.69*c)*factor*step(seed(id+67.),coral);
    float angle=(a-.5)*2.+.12*sin(t*.48+id);
    p*=size;
    p.xz=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*p.xz;
    world=vec3(anchor.x,-bedDepth+relief(anchor)-.03,anchor.y)+p;
    albedo=mix(vec3(1.,.28,.23),vec3(.81,.21,.65),b)*tint;
    if(bedKind==2.)albedo=mix(glow,albedo,.61);
  }else if(species==3.){
    // Wrap smoothly inside a volume around the camera. A deep ocean keeps
    // the same local density as a shallow swim without a larger point pool.
    float rise=(.63+.67*a)*particleDrift;
    float span=min(17.,max(3.,mappedBed?max(bedDepth,depth):bedDepth));
    vec3 home=vec3(a*24.-12.,t*rise+c*span,b*24.-12.);
    home.xz+=t*wind*.035+vec2(.17*sin(t*.8+id),.22*cos(t*.54+id));
    home.xz=eye.xz+mod(home.xz-eye.xz+12.,24.)-12.;
    float top=min(.0,eye.y+span*.5);
    home.y=top-mod(top-home.y,span);
    home.xz+=wind*agitation(-home.y)*(.31*sin(t*1.82+home.z)+.43*sin(t*.94+home.x));
    world=home;
    gl_PointSize=clamp((.96+2.4*seed(id+3.5))*particleSize*4./max(1.6,length(home-eye)),1.,11.);
    albedo=mix(vec3(.49,.77,.83),vec3(.89,.99,1.),a);
    if(habitat==4.){
      world.y=top-mod(top-home.y,max(.07,min(span,bedDepth)));
      gl_PointSize=min(gl_PointSize,4.);
    }
    if(habitat==3.&&flow>0.&&mod(id,3.)<1.&&areaId!=3.&&!externalLight){
      float run=min(9.,2.47*flow*(1.+storm*.42)*sqrt(2.*fallsHeight/gravity));
      float strength=flow*(1.+storm*.42);
      bool side=mod(id,7.)<1.;
      float age=fract(c+t*particleDrift*(.31+.42*b));
      float plunge=airDepth(bedDepth,strength,fallsHeight,gravity)*(side?.74:1.);
      // A short downward jet followed by a slower buoyant return.
      float spread=1.31*(1.-exp(-13.*age))*(1.-age);
      world.x=(side?-8.52:0.)+(a-.5)*(side?2.34:11.76)*(.56+.55*min(1.,strength))+.21*sin(id+t*flow)*spread;
      float drift=.078*strength*sqrt(2.*fallsHeight*gravity);
      world.z=(side?23.6-run:landing(world.x,run).x)-(b-.5)*1.16-drift*age*(1.6+1.1*b);
      world.y=-.05-plunge*spread*(.26+.74*b);
      gl_PointSize=clamp(particleSize*(1.+2.*a)*5./max(1.,length(world-eye)),1.,9.);
      albedo=vec3(.89,1.,1.);
    }
    if(habitat==4.)albedo=mix(vec3(.44,.39,.11),vec3(1.,.91,.52),a);
  }else{
    float cell=species==1.?1.58:2.41;
    float count=species==1.?22.:16.;
    vec2 tile=floor(eye.xz/cell)+vec2(mod(id,count),floor(id/count))-count*.5;
    if(bounded){
      count=species==1.?11.:8.;
      tile=vec2(mod(id,count),floor(id/count));
    }
    float k=dot(tile,vec2(39.4,124.8));
    vec4 anchor=reefSeed(ivec2(tile));
    float size=bounded?seed(k+1.8):anchor.w,angle=seed(k+4.)*6.28;
    vec2 base=reefAnchor(ivec2(tile),anchor,cell);
    if(bounded){
      base=vec2(centerX,centerZ)+vec2(width,areaLength)*((tile+vec2(.23+.54*seed(k),.23+.54*seed(k+2.)))/count-.5)*.82;
      p*=min(factor,species==1.?.62:.53);
    }
    p.xz=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*p.xz;
    if(species==1.){
      p*=.2+size*.83;
      p.x+=p.y*p.y*.32*sin(t*1.4+angle+p.y);
      p.z+=p.y*p.y*.27*cos(t*.8+angle);
      if(styleId==0.&&habitat!=4.){
        float blade=floor(float(gl_VertexID)/14.);
        float u=floor(mod(float(gl_VertexID),14.)*.5)/6.;
        float sway=angle+blade*2.4;
        float bend=sway+u*(.64*sin(3.7*sway)+.22*sin(1.16*t+angle));
        vec2 dir=vec2(cos(bend),sin(bend));
        float reach=(.29+.64*size)*min(1.,bounded?factor:.89);
        float side=(mod(float(gl_VertexID),2.)-.5)*.057*(1.-.83*u*u);
        float spread=.052+(.15+.73*u*u)*(.52+.33*cos(sway*3.41));
        p.xz=reach*(dir*spread+vec2(-dir.y,dir.x)*side);
        p.xz+=wind*u*u*reach*(.19+.117*sin(1.81*t+sway)+.19*agitation(bedDepth-p.y));
        p.y=reach*(.72+.34*sin(3.52*sway))*(u+.17*sin(u*3.1))-.018;
        contour=vec3(mod(float(gl_VertexID),2.),u,blade);
      }
      albedo=mix(vec3(.018,.18,.155),vec3(.32,.75,.31),size)*(.48+position.y*.7);
      p.xz+=wind*min(.37,p.y*p.y*.33)*agitation(bedDepth-p.y)*(.6+.77*sin(t*2.2+angle));
      if(habitat==4.&&!bounded){
        if(anchor.y>.74){
          // Each ribbon has seven two-vertex cross sections. Gather them
          // into tapering fans of woody roots with arcs of different heights.
          float j=float(gl_VertexID),branch=floor(j/14.);
          float u=floor(mod(j,14.)*.5)/6.;
          float a=angle+branch*2.4;
          vec2 axis=vec2(cos(a),sin(a));
          float arch=sin(3.14159*u);
          float reach=.36+.22*sin(a*3.6);
          float twist=sin(u*4.1+a);
          vec2 side=vec2(-axis.y,axis.x);
          float girth=(.038+.055*size)*(1.-.77*u);
          p.xz=axis*(.025+reach*u)+side*((mod(j,2.)-.5)*girth+.053*twist);
          p.y=(.058+.14*size+.066*sin(a*1.7))*arch+.195*(1.-u)-.036;
          if(styleId==0.){
            p.y+=girth*.51*cos(a)*(mod(j,2.)-.5)+.035*twist-.026;
            contour=vec3(mod(j,2.),u,branch);
          }
          albedo=mix(vec3(.23,.089,.035),vec3(.75,.467,.14),.36+.42*arch+.16*twist);
          if(branch>6.)p*=.33;
        }else{
          p.y*=.22+.23*anchor.x;
          p.xz*=.6;
          albedo=mix(vec3(.058,.13,.045),vec3(.64,.83,.155),smoothstep(.0,.96,position.y)*(.36+.64*size));
        }
      }
      if(bedKind==2.)albedo=mix(waterTint,glow,p.y*.5+.21);
    }else{
      if(bounded)p*=.23+1.34*size;
      else{
        p.xz*=vec2(1.08-.4*anchor.x,.75+.35*anchor.y);
        p.x+=p.y*(anchor.x-.5)*.39;
        p.y+=.14*anchor.y*p.z-.085;
        p*=outcrop(size);
      }
      albedo=vec3(.16,.38,.38)*(.72+size*.58);
      if(!bounded){
        albedo=mix(vec3(.18,.25,.29),vec3(.61,.57,.46),anchor.y);
        albedo*=.68+.47*clamp(position.y+.24,0.,1.);
      }
      if(bedKind==2.)albedo=glow*(.2+.68*size);
      if(styleId==0.){
        float unit=length(position*vec3(1.,1.1,1.2));
        p*=mix(1.,1./max(.41,unit),.79);
        contour=vec3(p.x,p.y*1.67,p.z);
        p.y+=.09*size*sin(4.*p.x+1.67*p.z+angle)*max(.0,position.y);
      }
    }
    if((bounded?seed(k+11.):anchor.z)>=(species==1.?plants:rocks)||bedKind==3.)p=vec3(0.);
    if(species==2.)p.y*=.42+.42*seed(k+7.);
    if(species==2.)p*=habitat==4.?.35:rockScale(base);
    float ground=-bedDepth+relief(base);
    if(mappedBed)p*=smoothstep(.08,species==1.?1.65:1.,-ground);
    else if(!bounded)p*=smoothstep(.0,1.1,-ground);
    world=vec3(base.x,ground-.04,base.y)+p;
  }
  gl_Position=project(world);
}
`
export const seaLifeFragment=aquatic+`
in vec3 albedo,world;
in vec3 contour;
uniform float species,flow,gravity,fallsHeight;
${plungeCloud}
out vec4 color;
void main(){
  if(species!=4.&&(world.y < -bedDepth+relief(world.xz)-.065 || world.y>0.))discard;
  bool bounded=tankLife&&areaId==3.;
  if(bounded&&any(greaterThan(abs(world.xz-vec2(centerX,centerZ)),.5*vec2(width,areaLength))))discard;
  float range=distance(world,eye);
  if(bounded&&eye.y>=0.)range=min(2.,range*.07);
  vec3 fog=mist(max(0.,-eye.y));
  float density=exp(-1.5*range*diveFalloff*(1.+.48*agitation(-eye.y))/visibility);
  if(species==3.){
    float r=length(gl_PointCoord-.5);
    float fade=(1.-smoothstep(7.,11.96,range))*smoothstep(.13,.66,range)*smoothstep(.0,.34,-world.y);
    float daylight=.23+.77*(1.-night*.86)*(1.-.54*storm);
    float shape=1.-smoothstep(.02,.49,r);
    if(styleId==3.){
      shape=mix(shape,1.-smoothstep(.21,.48,r),ink);
      if(habitat==3.)shape*=1.46-.9*(1.-smoothstep(.0,.23,r));
    }
    if(gameStyle>0.)shape=mix(shape,mix(1.-smoothstep(.33,.48,r),.93,gamePixel),gameStyle);
    color=vec4(diveExposure(albedo*daylight),shape*density*fade*.50);
    return;
  }
  vec3 n=normalize(cross(dFdx(world),dFdy(world)));
  if(styleId==0.&&species==2.){
    vec3 rounded=normalize(contour+vec3(.0,.0001,.0));
    if(dot(n,rounded)<.0)n=-n;
    vec2 pits=texture(field,world.xz*.84+.24*world.y).rg-.5;
    n=normalize(mix(n,rounded,.71)+vec3(pits.x,.0,pits.y)*.35);
  }
  float shade=.59+.41*abs(dot(n,light));
  vec3 body=albedo*shade*mix(1.,.58,night);
  if(styleId==0.&&species==1.&&habitat!=4.){
    float axis=abs(contour.x-.5);
    float vein=1.-smoothstep(.025,.095,axis);
    float colour=.54+.31*sin(contour.z*7.62)+.15*grain(world.xz*.42);
    vec3 grass=mix(vec3(.086,.201,.106),vec3(.48,.57,.17),colour);
    body=mix(body,grass,.72)*(.37+.8*contour.y)*(1.-.28*axis+.19*vein);
  }
  if(styleId==0.&&species==1.&&habitat==4.){
    body*=.73+.4*grain(world.xz*4.8+world.y*.31)+.31*grain(world.xz*21.);
    body*=.78+.3*sin(3.14159*contour.x);
  }
  if(species==2.){
    vec2 st=world.xz+world.y*vec2(.4,.84);
    float grainRock=grain(st*.57)+.44*grain(st*3.1);
    if(!bounded){
      float lichen=grain(st*.19+world.y*.58);
      vec3 rockSun=submergedSun();
      float face=abs(dot(rockSun,n));
      float stratum=.5+.5*sin(world.y*21.+5.*grainRock+st.x*3.4);
      body=albedo*(.56+.73*face)*(.85+.084*stratum);
      body=mix(body,vec3(.17,.31,.17),smoothstep(.55,.71,lichen+.13*(face-.5))*.53);
    }
    body*=.52+grainRock*.76;
    body=mix(body,vec3(.11,.26,.14),smoothstep(.69,1.11,grainRock)*.58);
  }
  if(species==4.){
    float r=grain(world.xz*.64);
    float sand=grain(world.xz*8.1+vec2(r));
    body=albedo*floorTint*mix(.55,1.,shade)*(.61+.35*r+.29*sand)*(1.-.61*night);
  }
  if(bounded&&species==2.&&styleId!=0.)body=mix(body,vec3(.37,.42,.55)*shade,.54);
  if(bounded&&species==5.)body*=1.24;
  if(bounded)body=mix(body,body*(1.+.32*gameStyle)+.063*albedo,.83);
  if(bounded&&styleId==0.){
    float glints=focusLight(world,submergedSun(),.003*range);
    body+=glints*vec3(.26,.37,.34)*intensity*smoothstep(-.025,.32,light.y);
  }else if(bounded){
    float glints=net(world.xz+world.y*.14);
    if(gameStyle>0.){
      vec2 mark=waterMark(world.xz+world.y*.14,t);
      glints=mix(glints,gameLines*mark.y+.19*mark.x,gameStyle*max(gameCells,max(gamePixel,gameFacets)));
    }
    body+=glints*vec3(.09,.18,.16)*intensity*caustics;
  }
  else{
    vec3 sun=submergedSun();
    float energy=focusLight(world,sun,.003*range)*(.36+.64*abs(dot(n,sun)));
    body+=energy*vec3(.19,.36,.31)*intensity*(1.-.85*night);
    body*=mix(vec3(.41,.7,.83),vec3(1.),waterPath(max(.0,-world.y)*.53));
    if(basinDepth>0.&&species==1.){
      // Vegetation darkens at its base and on the shaded side of a bank.
      float tip=smoothstep(.02,.68,world.y+waterDepth(world.xz));
      body*=mix(vec3(.54,.59,.51),vec3(.92,.94,.86),tip);
      if(styleId==0.){
        // A little transmitted light through the blade separates stems
        // from the bottom, without lighting the roots in shadow.
        float facing=abs(dot(n,sun));
        float backlight=max(0.,dot(sun,normalize(world-eye)));
        float translucence=(.04+.14*backlight)*tip*(.45+.55*facing);
        body+=vec3(.68,.86,.29)*translucence*intensity*(1.-night);
      }
    }
    if(basinDepth>0.&&species==2.&&styleId==0.){
      float mottle=grain(world.xz*2.71+world.y*.71);
      float stratum=grain(vec2(world.y*3.73+mottle*.21,world.x+world.z*.57));
      body*=mix(vec3(.72,.79,.86),vec3(1.17,1.13,1.),mottle*.65+stratum*.35);
    }
  }
  if(species!=4.)body*=.62+.38*smoothstep(.0,.38,world.y+bedDepth-relief(world.xz));
  if(!bounded){
    float shadeCast=sunlightAt(world,.002);
    body*=1.-.31*weather()-.24*(1.-shadeCast)*(1.-weather());
    if(styleId==0.){
      body*=mix(vec3(.22,.32,.48),vec3(1.),1.-night);
      body*=.65+.35*shadeCast;
      if(habitat==4.)body*=vec3(1.32,1.15,.79);
    }
  }
  if(gameStyle>0.){
    float key=abs(dot(n,light));
    float band=.67+.18*step(.35,key)+.24*step(.74,key);
    body*=mix(vec3(1.),vec3(band)*vec3(1.06,1.09,1.04),gameStyle);
  }
  body*=irradiance;
  if(ink>0.){
    float edge=1.-smoothstep(.06,.23,abs(dot(n,normalize(eye-world))));
    float sunward=smoothstep(.51,.58,abs(dot(n,light)));
    vec3 pigment=albedo;
    if(styleId==3.){
      float edgeLight=smoothstep(.63,.88,sunward)*(1.-smoothstep(.13,.4,abs(dot(n,normalize(eye-world)))));
      pigment+=shaftTint*.17*edgeLight*ink;
      if(!bounded){
        pigment*=mix(vec3(.33,.68,.8),vec3(1.),waterPath(max(.0,-world.y)*.47))*(1.-.51*weather());
        if(habitat==4.)pigment*=vec3(1.39,1.24,.91);
      }
    }
    if(styleId==3.){
      if(species==4.)pigment*=floorTint;
      else pigment*=.64+.36*smoothstep(.0,.24,world.y+bedDepth-relief(world.xz));
    }
    body=mix(body,pigment*mix(vec3(.48,.68,.91),vec3(1.21,1.15,1.),sunward)*
      (1.-.8*inkWeight*edge)*(1.-.62*night)*irradiance,ink*.86);
  }
  if(bounded)color=vec4(gamePaint(mix(fog,body,density)),1.);
  else if(styleId==0.){
    vec3 axis=normalize(world-eye);
    float sky=smoothstep(-.55,.86,axis.y);
    vec3 column=scatteredWater(fog)*mix(vec3(.73,.8,.84),vec3(1.13,1.21,1.16),sky)*irradiance;
    // Let the volume pass show through distant objects as they disappear
    // into suspended sediment, including its shadowed shafts of light.
    float alpha=1.-smoothstep(.35,1.18,range*diveFalloff/visibility);
    if(habitat==3.&&basinDepth>0.&&particles>0.){
      vec3 point;
      float along;
      float cloud=entrainedAir(axis,range,point,along);
      alpha*=exp(-3.4*particles*cloud*min(1.25,flow));
    }
    if(alpha<.004)discard;
    color=vec4(diveExposure(mix(column,body,waterPath(range))),alpha);
  }else color=vec4(diveExposure(mix(scatteredWater(fog),body,waterPath(range))),1.);
}
`
export function marineMesh(species){
  const v=[],indices=[]
  const add=(x,y,z,s=1)=>{
    v.push(x,y,z,s,s,s)
    return v.length/6-1
  }
  function blob(cx,cy,cz,x,y,z,rock=false,light=1){
    for(let j=0;j<=8;j++)for(let i=0;i<=16;i++){
      const u=Math.PI*i/8,w=Math.PI*j/8
      const a=Math.cos(u)*Math.sin(w),b=Math.sin(u)*Math.sin(w)
      const f=rock?1+.22*Math.cos(8*a+7*b+w):1
      const tint=rock?1:Math.abs(a+.29)<.085||Math.abs(a-.29)<.085?.32:1
      const id=add(cx+x*a*f,cy+y*Math.cos(w)*f,cz+z*b*f,tint*light)
      if(i&&j)indices.push(id-18,id-17,id,id,id-1,id-18)
    }
  }
  if(species===0){
    blob(0,0,0,.46,.211,.123)
    for(const side of [-1,1])blob(.29,.056,.093*side,.032,.031,.016,false,.04)
    indices.push(add(-.32,0,0),add(-.67,.21,0),add(-.67,-.21,0))
    indices.push(add(-.28,.1,0),add(-.22,.32,0),add(.11,.18,0))
  }else if(species===1){
    for(let i=0;i<13;i++){
      const angle=i*2.4,r=.18+.19*Math.sin(i*4.72),len=1.12+.58*Math.cos(i*2.8)
      for(let j=0;j<=6;j++){
        const f=j/6,spread=r+f*f*(.25+.32*Math.sin(i*7.3))+.12*Math.sin(f*3+i)
        for(const side of [-1,1])add(Math.cos(angle)*spread+side*.062*(1-f*f)*Math.sin(angle),len*f,Math.sin(angle)*spread+side*.062*(1-f*f)*Math.cos(angle))
        const id=v.length/6-1
        if(j)indices.push(id-3,id-2,id,id,id-1,id-3)
      }
    }
  }else if(species===4){
    // One shared sand grid. The shader places the roots at its local height.
    for(let z=0;z<=20;z++)for(let x=0;x<=40;x++){
      const i=add(x/40-.5,0,z/20-.5)
      if(x&&z)indices.push(i-42,i-1,i,i-42,i,i-41)
    }
  }else if(species===5){
    // Taper the branches towards the tips of a small fan coral.
    function branch(x,y,z,a,length,r,level){
      const endX=x+Math.sin(a)*length,endY=y+Math.cos(a)*length,endZ=z+.084*Math.sin(13*x+4*y+a)
      for(let k=0;k<=6;k++){
        const phase=k*Math.PI/3,dx=r*Math.cos(phase)*Math.cos(a),dy=-r*Math.cos(phase)*Math.sin(a),dz=r*Math.sin(phase)
        const n=add(x+dx,y+dy,z+dz,.84+.19*y)
        add(endX+dx*.63,endY+dy*.63,endZ+dz*.63,1.+.25*endY)
        if(k)indices.push(n-2,n-1,n+1,n-2,n+1,n)
      }
      if(level)for(const side of [-1,1])branch(endX,endY,endZ,a*.69+side*(.43+.22*Math.cos(11*x+level)),length*.72,r*.68,level-1)
    }
    for(const side of [-1,0,1])branch(0,0,0,side*.73,side?.34:.47,.063,3)
  }else blob(0,-.04,0,1,.91,.83,true)
  return {vertices:new Float32Array(v),indices:new Uint32Array(indices)}
}

export const transition=`#version 300 es
precision highp float;
uniform sampler2D airView,waterView;
uniform float level,t,ink,lighting;
uniform bool illustrated;
uniform vec2 vertical;
uniform vec3 edge;
in vec2 screen;
out vec4 color;
void main(){
  vec2 uv=screen*.5+.5;
  if(illustrated){
    // Keep the split only where a ray crosses the local wave. A tilted
    // camera can see entirely above or below at zero nominal altitude.
    float x=screen.x;
    float surface=edge.y+.5*x*(edge.z-edge.x+x*(edge.x+edge.z-2.*edge.y));
    float nearLine=1.-smoothstep(.48,1.,abs(level));
    float motion=clamp(2.*abs(edge.z-edge.x)+3.*abs(edge.y-edge.x),.0,1.);
    surface+=motion*.023*sin(5.8*x+edge.x*9.+t*1.5)*cos(4.1*x-2.3*t);
    float ray=vertical.x+vertical.y*screen.y;
    float d=level*.52+nearLine*(.45*ray-clamp(surface,-.4,.4));
    float px=max(.0007,fwidth(d));
    float thickness=.016+.6*px;
    float film=exp(-abs(d)/thickness)*nearLine;
    vec2 bend=vec2(.03*(edge.z-edge.x),-.024)*film;
    vec3 above=texture(airView,clamp(uv-bend,.001,.999)).rgb;
    vec3 below=texture(waterView,clamp(uv+bend,.001,.999)).rgb;
    float blend=smoothstep(-1.5*px,1.5*px,d);
    vec3 through=mix(below,above,blend);
    float gleam=exp(-abs(d-.005)/(.0014+.6*px))*nearLine*lighting*
      (.19+.51*smoothstep(.07,.53,length(above-below)));
    through*=1.-.47*film*(1.-blend);
    color=vec4(through+vec3(.53,.87,.92)*gleam*(.25+.43*ink),1.);
    return;
  }
  float w=sin(7.*screen.x+2.7*t)*.057+sin(21.*screen.x-3.1*t)*.016;
  float d=screen.y+level*1.19+w;
  vec2 bend=vec2(w*.14,-.066)*exp(-abs(d)*17.);
  color=mix(texture(waterView,uv+bend),texture(airView,uv-bend),smoothstep(-.018,.018,d));
  color.rgb+=vec3(.33,.55,.51)*exp(-abs(d-.021)*94.);
}
`
