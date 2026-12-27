import {view,detailedWater,spectralSurface,rainfall,floatingLeaves,causticGLSL,sedimentGLSL} from './optics.js'
import {waveCount} from './surface.js'
import {depthGLSL} from './bathymetry.js'
import {landingGLSL} from './zones.js'
import {bedImage,sceneryMesh} from './scenery.js'

// The first four lanes share a two-cell block of wood and stone. Living
// plants use a finer grid and follow the Plants control independently.
const beds={
  ocean:['shelf','shingle','river','shingle'],
  swamp:['drift','roots','wet1','wet2','pondweed','fern','ribbons','creeper'],
  falls:['wet0','river','boulder','wet3'],
  cove:['shelf','shingle','river','brain','seagrass']
}
// Keep the offshore surface shader independent of the underwater grade.
export function detailedDive(s){
  return detailedWater(s)||s.scene==='ocean'&&s.style==='fantasy'&&s.filmGrade>0
}
// The 42 m offshore floor can be completely obscured by the water column.
// Skip it above the extinction range unless a user-supplied shelf rises up.
export function nearBed(s,altitude){
  if(s.scene!=='ocean'||!detailedDive(s)||s.bedFollowsDepth||altitude==null)return true
  return s.bedDepth+altitude<1.2*s.visibility/s.diveFalloff+4
}
export function diveArt(s,altitude){
  // Offshore land controls the distant headlands, not the seabed.
  if(s.mode!=='complete'||(!s.land&&s.scene!=='ocean')||s.simpleBed||s.area==='tank'||!detailedDive(s)||
    s.bed==='crystal'||s.bed==='abyss'||!Object.hasOwn(beds,s.scene)||!nearBed(s,altitude))return null
  return bedImage()
}
// Project the camera frustum onto the bed without assuming a flat floor.
// For an upright camera, every visible horizontal position lies between
// these two tangent lines. Rolled and near-vertical views use the full ring.
export function bedCone(pitchY,rollY,lens,shiftX=0,shiftY=0){
  if(Math.abs(rollY)>1e-6)return [0,0]
  const axis=Math.sqrt(Math.max(0,1-pitchY*pitchY))
  const along=axis-Math.abs(pitchY)*lens[1]*(1+Math.abs(shiftY))
  if(along<.015)return [0,0]
  const side=lens[0]*(1+Math.abs(shiftX)),size=Math.hypot(side,along)
  return [along/size,side/(size*axis)]
}
export function bedRange(s){
  const cells=Math.ceil(1+(1.18*s.visibility/Math.max(.1,s.diveFalloff)+1.5)/2.41)
  const cap=s.quality==='low'?4:s.quality==='balanced'||s.quality==='auto'?6:8
  return Math.max(3,Math.min(cells,cap))
}
export function bedMesh(scene,lane){
  return sceneryMesh(beds[scene][lane])
}
export function bedLayers(scene){
  return beds[scene]?.length??0
}
export function bedCopies(s,lane,range){
  if(lane<4)return s.rocks?range**2:0
  if(!s.plants)return 0
  return (s.scene==='swamp'?Math.min(6,range+1):range)**2
}

// The seabed is world-anchored. Its two wave textures use the same coordinates
// as the surface pass. Distance and depth attenuate the red channel first.
export function divePoints(s){
  const capacity=s.quality==='ultra'?360:s.quality==='high'?250:s.quality==='low'?80:162
  return Math.round(s.particles*1600)+Math.round(s.bubblePlume*capacity)
}
const aquatic=view+`
uniform bool bedReady;
uniform float bedRange,bubblePlume,diveLamp,visibility;
// Hand-held torch offset from the lens. Use the same cone for particulate
// scatter, the substrate and animals so panning changes the illuminated volume.
float lampAt(vec3 point){
  vec3 offset=point-eye-.23*rightAxis;
  float dist=length(offset);
  float axis=dot(forward,offset)/max(.001,dist);
  return diveLamp*smoothstep(.74,.983,axis)*exp(-dist/max(1.,visibility))/(1.+.175*dist*dist);
}
uniform sampler2D bedAtlas;
uniform float bedRelief,habitat,coral,rainImpact,windResponse,areaId;
uniform float bedDepth,shafts,caustics,particles,bedKind,plants,rocks,swim;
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
float scanScale(vec4 a,vec2 p){
  // The wood and shelf scans have a low profile. Allow for their footprint
  // without projecting through the surface of the shallow bog or pool lip.
  float span=.56+1.53*a.w*a.w;
  if(habitat==4.)return span*.91;
  if(habitat==3.)return span*(1.-.79*smoothstep(20.,24.2,p.y));
  if(habitat==0.)return 1.56*span;
  return 1.25*span;
}
float scanFade(vec2 base){
  float end=(bedRange-1.)*2.41;
  return 1.-smoothstep(.63*end,end,length(eye.xz-base));
}
// Eight texels of padding around each swatch. Pick mip levels from the
// continuous bed footprint, never from wrapped UVs at a tile boundary.
vec3 bedSample(float slot,vec2 uv,float level){
  vec2 tile=vec2(mod(slot,4.),floor(slot*.25));
  return textureLod(bedAtlas,(tile+(8.+240.*uv)/256.)/vec2(4.,6.),clamp(level,.0,3.)).rgb;
}
// Swamp groups shuffle the four species between neighbouring sites. The
// cove has one, more widely spaced, species. Keep the outer row invisible
// when the camera crosses a group boundary and the instance IDs recycle.
float meadowStep(){return habitat==4.?.69:2.51;}
float meadowSide(){return habitat==4.?min(6.,bedRange+1.):bedRange;}
vec4 meadowSeed(ivec2 tile){return reefSeed(tile+ivec2(-467,173));}
float meadowFade(vec2 base){
  float stepSize=meadowStep()*(habitat==4.?2.:1.);
  float end=(meadowSide()-1.)*.5*stepSize;
  return 1.-smoothstep(.56*end,end,distance(base,eye.xz));
}
// Large outcrops cantilever over the steep lip at the back of the plunge
// pool. Keep only small embedded cobbles on this part of the built-in bed.
float rockScale(vec2 centre){
  if(!detailedWater||basinDepth<=0.)return 1.;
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
  if(sceneBanks&&habitat==5.){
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
float lagoonFilm(){
  return detailedWater&&styleId==2.&&areaId!=3.&&(habitat==4.||habitat==1.||habitat==3.)?filmGrade:0.;
}
float siltSpread(){
  return bedReady&&habitat==4.?2.67:12.-lagoonFilm()*(habitat==4.?7.65:2.);
}
bool naturalDive(){
  return detailedWater&&styleId==0.&&areaId!=3.;
}
vec3 mist(float h){
  if(detailedWater){
    float penetration=exp(-h*(.68/max(1.,visibility)+.11*absorbRed));
    vec3 diffuse=mix(vec3(.14,.33,.48),vec3(.97,1.03,.99),penetration);
    if(habitat==4.){
      diffuse=mix(vec3(.42,.39,.26),vec3(1.27,1.18,.84),penetration);
      // Cool skylight in the column, with the warm tannin colour
      // concentrated in the direct light and in the peat below.
      diffuse=mix(diffuse,mix(vec3(.41,.50,.35),vec3(.83,1.04,.84),penetration),lagoonFilm());
      if(naturalDive()&&!externalLight){
        // Amber sediment stays on the bed. Diffuse light entering through
        // the canopy shares the cooler colour of the shaded surface.
        diffuse*=mix(vec3(.71,.93,.89),vec3(.71,.94,1.03),penetration);
      }
    }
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
  return detailedWater(s)&&s.mode==='complete'&&s.land&&s.scene!=='tank'&&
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
uniform float bankCover;
${floatingLeaves}
uniform float gravity;
${rainfall}
${spectralSurface}
uniform float surfaceFilter,grainScale,rippleSpeed,ripples;
uniform float flow,fallsHeight,shoreDamping,shoreRange,windGrain,microDetail,current,currentTurn;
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
uniform vec4 bandPeaks[4];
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
    if(i<16&&bandPeaks[i/4][i%4]>0.)q=bandPeaks[i/4][i%4]-1.;
    float amp=w.w*(1.-smoothstep(.88,2.9,footprint*w.z));
    vec2 lip=shoulderProfile(i,s);
    slope+=w.xy*(w.z*amp*cos(angle)*(1.+4.*q*s+lip.y));
    elevation+=amp*(s+q*(2.*s*s-1.)+lip.x);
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
  if(naturalDive()){
    // Sample the wind bands from the top skin in the same moving parcel
    // frame. Fade subpixel detail instead of letting it flicker at a tilt.
    float turn=radians(currentTurn);
    vec2 advection=t*current*(wind*cos(turn)+vec2(wind.y,-wind.x)*sin(turn));
    vec2 uv=(pos-advection)/grainScale;
    vec2 travel=wind*phase*sqrt(gravity/(9.81*grainScale));
    vec2 shortWave=textureLod(field,uv*.149-travel*(offshore?.127:.061),lod).rg-.5;
    vec2 crossing=textureLod(field,uv.yx*.302+travel.yx*(offshore?-.185:.081),lod+.9).gr-.5;
    float resolved=1.-smoothstep(2.3,5.3,lod);
    float strength=habitat==4.?2.25:habitat==5.?1.48:offshore?.59:1.;
    if(habitat==3.)strength+=.93*smoothstep(13.,22.,pos.y)*min(1.,flow);
    slope-=damping*resolved*strength*ripples*microDetail*windGrain*(.43*shortWave+.25*crossing);
  }else if(lagoonFilm()>0.){
    // The underside sees the same travelling capillary bands as the
    // upper skin. Resolve only the slopes wider than the ray footprint.
    vec2 drift=wind*phase*sqrt(gravity/(9.81*grainScale));
    vec2 shortWave=textureLod(field,q*.149-drift*.061,lod).rg-.5;
    vec2 crossing=textureLod(field,q.yx*.302+drift.yx*.081,lod+.9).gr-.5;
    slope-=lagoonFilm()*ripples*microDetail*windGrain*(.54*shortWave+.31*crossing)
      *(1.-smoothstep(2.3,5.3,lod))*(habitat==4.?2.7:.91);
  }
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
  float film=lagoonFilm();
  bool natural=naturalDive();
  float filterStrength=natural?1.:film;
  edge+=filterStrength*min(.23,.38*ripples)*surfaceFilter;
  if(natural)edge+=min(.13,.08*ripples*microDetail*windGrain+.53*footprint);
  // Diffuse skylight in suspended silt and aerated plunge pools. Integrate
  // a broader cone at the critical angle than in clear offshore water.
  float sediment=externalLight?0.:filterStrength*(habitat==4.?.91:habitat==3.?.64:0.)
    *clamp(.68+1.35/max(1.,visibility),.55,1.);
  edge+=.49*sediment;
  float window=smoothstep(-edge,edge,discriminant);
  float cosT=sqrt(max(0.,discriminant));
  // Near the critical angle a pixel contains both transmitting and
  // reflecting facets. Filter the direction as well as the Fresnel term.
  // Filtering just one leaves a bright, razor-thin ring at the horizon.
  if(natural||film>0.){
    float avgCos=sqrt(.5*(discriminant+sqrt(discriminant*discriminant+edge*edge)));
    cosT=mix(min(1.,avgCos),cosT,smoothstep(edge,2.*edge,discriminant));
  }
  vec3 transmitted=eta*ray+(cosT-eta*cosI)*normal;
  transmitted*=inversesqrt(max(.00001,dot(transmitted,transmitted)));
  float reflectance=(eta-1.)/(eta+1.);
  reflectance*=reflectance;
  float pass=window*(1.-reflectance)*(1.-pow(1.-max(.04,cosT),fresnelPower));
  // Integrate across the cone of unresolved slopes at the critical
  // angle. The flat-ray solution alone leaves a thin unlit circle.
  if(film>0.){
    float avgCos=sqrt(.5*(discriminant+sqrt(discriminant*discriminant+edge*edge)));
    pass=mix(pass,window*(1.-reflectance)*(1.-pow(1.-min(1.,avgCos),fresnelPower)),film);
  }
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
  if(detailedWater){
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
    if((natural||film>0.)&&bedReady&&bedGrain>0.){
      float slot=bedKind==4.?0.:bedKind==1.?2.:3.;
      vec2 uv=bed*(slot==0.?1.24:slot==2.?1.07:.75);
      vec3 sediment=bedSample(slot,fract(uv),log2(1.+footprint*280.+rayPath*.7));
      bounce*=mix(vec3(1.),sediment*1.72+vec3(.29,.35,.39),min(1.,bedGrain)*.65);
    }
    beneath=mix(aqua*(.68+.25*downward),bounce,attenuation)*mirrorTint;
    beneath+=aqua*(.32*abs(normal.x)+.51*abs(normal.z));
    if(natural){
      // At grazing angles the camera sees water and reflected bed light.
      // Preserve the moving relief without applying a film exposure lift.
      float ripple=grain(surface*.53+normal.xz*.72-wind*t*.016);
      float facing=clamp(.5+dot(normal.xz,light.xz)*3.6,.0,1.);
      float amount=surfaceFilter*min(1.,ripples*2.4);
      beneath*=1.+amount*(.46*(ripple-.5)+.34*(facing-.5));
      beneath+=aqua*amount*.12*cover*ripple;
    }else if(film>0.){
      // Distorted bed, shadow and sky light returned by shallow internal
      // reflections. Preserve a moving surface even outside the sky cone.
      float tilt=dot(normal.xz,light.xz);
      float broken=textureLod(field,bed*.33+normal.xz*.54,clamp(log2(1.+footprint*96.),.0,5.)).a;
      float shine=smoothstep(.38,.94,broken+tilt*2.1);
      vec3 lift=mix(aqua,shaftTint*daylight,.13+.26*shine);
      beneath=mix(beneath,beneath*(.48+.4*broken)+lift*(.16+.33*shine)
        *(.28+.72*cover)*surfaceFilter,film);
      ahead+=sunTint()*daylight*(.05+.17*disk)*available*film;
    }
    if(overheadLand&&pass>.0&&axis>.12){
      // The air ray starts at the displaced exit point. Correct its origin
      // for the approximate canopy height. Only terrain writes coverage,
      // so gaps retain the sky, moving clouds and solar disk above.
      float reach=habitat==1.?35.:habitat==5.?6.:10.;
      vec2 st=(transmitted.xz/max(.12,axis)+(surface-eye.xz)/reach)/${windowLens}.;
      float fade=1.-smoothstep(mix(.83,.59,filterStrength),.998,max(abs(st.x),abs(st.y)));
      fade*=mix(1.,smoothstep(.12,.27,axis),filterStrength);
      vec4 bank=textureLod(overheadMap,.5+.5*st,0.);
      // The filtered texel already contains the leaf's fractional
      // coverage. A second multiplication would leave a dark fringe.
      vec3 filtered=bank.rgb*vec3(.85,.96,1.)+.095*aqua*bank.a;
      if(habitat==4.)filtered*=mix(vec3(1.),vec3(.84,.78,.96),film);
      ahead+=fade*(filtered-bank.a*ahead);
    }
    if((natural||film>0.)&&overheadLand){
      // Outside the upward camera's field of view, low rays hit the
      // surrounding banks. Avoid exposing a strip of unoccluded sky
      // between the last leaves/rock and the reflected water.
      float bankHeight=habitat==4.?.51:habitat==3.?.42:habitat==5.?.36:.31;
      float opening=smoothstep(.14,bankHeight,axis);
      float skyWeight=smoothstep(-.41*edge,1.65*edge,discriminant);
      ahead=mix(beneath,ahead,opening*skyWeight);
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
  if(sediment>0.){
    float cone=smoothstep(-.36,.94,discriminant);
    float haze=sediment*(1.-.29*cone);
    vec3 scatter=aqua*(1.19+.34*cone);
    beneath=mix(beneath,scatter,.48*haze);
    ahead=mix(ahead,scatter+.29*ahead*(habitat==4.?vec3(.87,1.,.58):vec3(.78,1.,1.)),haze);
    pass=mix(pass,cone*(1.-reflectance),sediment);
  }
  vec3 source=mix(beneath,ahead,pass);
  if(habitat==4.&&detailedWater&&bankCover>0.&&metres<visibility*1.6){
    float turn=radians(currentTurn);
    vec2 transport=t*current*(wind*cos(turn)+vec2(wind.y,-wind.x)*sin(turn));
    vec2 matCover=duckweed(surface,waterDepth(surface),footprint,transport,bankCover);
    vec3 leaf=aqua*.39+vec3(.105,.167,.049)*daylight*(.24+.76*cover)*(.4+.74*matCover.y);
    source=mix(source,leaf,matCover.x*(1.-smoothstep(.84,1.6,metres/visibility))*.88);
  }
  source*=mix(vec3(1.),vec3(.78,1.,1.06),.53);
  vec3 bounded=source/(1.+max(vec3(0.),source-.83)*.87);
  vec3 painted=floor(bounded*7.+.5)/7.;
  source=mix(bounded,painted,ink*(.4+.28*surfaceFilter));
  // At grazing incidence, tiny unresolved slopes have a range of optical
  // paths. Ease into scattered light instead of drawing a level band.
  float grazing=smoothstep(.01,.19,ray.y);
  if(detailedWater){
    float falloff=clamp(.24+eyeDepth*.21/visibility,.25,.39);
    float irregular=grain(surface*.37+normal.xz*.89)*.18;
    grazing=smoothstep(.0,falloff+irregular,ray.y);
  }
  vec3 attenuate=waterPath(path*(.74-film*.13+.45*sediment))*grazing;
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
      if(bedReady){
        float fade=scanFade(base);
        if(fade<=.0)continue;
        size=max(.02,.41*scanScale(a,base)*room*fade);
      }
      vec2 centre=dv+shadow*size*(.17+.16*a.x);
      float r=dot(centre,centre)/(size*size);
      float nearRock=1.-smoothstep(.31,1.4,r);
      float contactEdge=1.-smoothstep(.6,2.54,dot(dv,dv)/(size*size));
      contact=min(contact,1.-.38*nearRock-.21*contactEdge);
    }
  }
  if(plants>.0&&(detail>.94||detailedWater)){
    ivec2 tile=ivec2(floor(p/1.58));
    vec4 a=reefSeed(tile);
    if(a.z<plants){
      vec2 dv=p-reefAnchor(tile,a,1.58);
      vec2 foot=(dv+.14*a.w*shadow)/(.16+.34*a.w*room);
      float centre=1.-smoothstep(.035,.74,dot(foot,foot));
      contact*=1.-.39*centre;
    }
    if(bedReady&&(habitat==4.||habitat==1.)){
      float cell=meadowStep();
      ivec2 site=ivec2(floor(p/cell));
      vec4 root=meadowSeed(site);
      if(root.z<plants){
        vec2 base=reefAnchor(site,root,cell);
        vec2 edge=abs(fract(p/cell)-.5);
        vec2 q=(p-base+.078*shadow)/(.17+.19*root.w);
        float shade=(1.-smoothstep(.0,1.,dot(q,q)))*(1.-smoothstep(.32,.5,max(edge.x,edge.y)));
        contact*=1.-.52*shade*meadowFade(base)*room;
      }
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
  if(detailedWater&&bedKind==0.){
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
  float leafCover=.0;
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
    if(detailedWater)width=.081*sqrt(max(0.,1.-pow(abs(leaf.x)*4.,2.)))*(.54+.41*grain(p*11.41));
    float litter=(1.-smoothstep(width,width+.016,abs(leaf.y)+.5*max(.0,abs(leaf.x)-.26)))*
      step(.48,seed.z)*fine*min(1.,bedGrain);
    vec3 ochre=mix(vec3(.33,.135,.044),vec3(.96,.65,.19),seed.y);
    if(detailedWater)ochre*=.35+.47*grain(p*22.)+.16*seed.x;
    soil=mix(soil,ochre*(1.-.42*smoothstep(.002,.015,abs(leaf.y))),litter);
    leafCover=litter;
    soil*=vec3(1.35,1.33,1.08);
    if(detailedWater){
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
      if(styleId==2.){
        float mat=smoothstep(.32,.87,deposit*.48+humus*.49+grains*.15);
        vec3 algae=vec3(.29,.41,.098)*(.54+.29*silt+.18*fine*grains);
        soil=mix(soil,algae,filmGrade*(.25+.56*mat));
      }
      soil=mix(soil,vec3(.36,.205,.072),line*fine);
      leafCover=max(leafCover,line*fine);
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
  if(bedReady&&bedGrain>.0){
    // Work in metres. The fine scan breaks up the silt, without repeating
    // the same patch of leaves across the entire field of view.
    float slot=bedKind==4.?0.:bedKind==1.?2.:3.;
    float scale=slot==0.?1.24:slot==2.?1.07:.75;
    vec2 coord=scale*p+.095*warp+.032*vec2(silt,sand);
    float lod=log2(max(1.,145.*footprint*scale));
    vec3 base=bedSample(slot,fract(coord),lod);
    vec3 grainMap=bedSample(4.+slot,fract(coord),lod);
    vec2 secondary=fract(mat2(.62,-.78,.78,.62)*coord*.63+.23);
    float stain=bedKind==1.?smoothstep(.37,.8,silt+.35*wall):.0;
    vec3 broad=bedSample(bedKind==1.?1.:slot,secondary,lod-.67);
    base=mix(base,broad,.13+.28*sand+.48*stain);
    vec3 exposure=bedKind==4.?vec3(1.53,1.83,1.27):
      bedKind==1.?vec3(1.21,1.29,1.21):vec3(1.48,1.57,1.69);
    float detailGain=min(1.,bedGrain*1.3)*fine;
    vec2 slope=(grainMap.rg-.5)*vec2(2.,-2.);
    float reliefLight=dot(slope,sun.xz)*(1.6-grainMap.b);
    incidence=clamp(incidence+detailGain*reliefLight,.0,1.);
    float micro=grain(p*42.+warp)-.5;
    base=max(vec3(.03),1.32*base-.32*broad);
    if(habitat==4.&&bedKind==4.){
      // Let fallen leaves and branches sit on top of the finer mud scan.
      // Pale sand collects around darker clumps of rotting vegetation.
      float peat=smoothstep(.33,.69,silt*.43+.31*sand+.32*grain(p*1.76+warp));
      base*=mix(vec3(1.14,1.03,.89),vec3(.44,.57,.37),peat);
      base*=1.+.67*micro+.32*grains;
      // Sandy runs cut through dark peat. A soft carpet of algae grows
      // on the adjacent low-current flats, independent of the leaf cover.
      float run=smoothstep(.32,.76,.43*sand+.41*silt+.31*grain(p*.49+warp));
      float coat=smoothstep(.38,.72,.62*peat+.43*grain(p*4.71+warp)+.19*micro);
      vec3 sandScan=bedSample(3.,fract(.72*coord+warp*.27),lod);
      base=mix(base,sandScan*vec3(1.06,.88,.75),(.19+.57*run)*(1.-.57*peat));
      vec3 biofilm=vec3(.14,.25,.042)*(.79+.49*grains+.67*micro);
      base=mix(base,biofilm,coat*min(.83,plants*1.06));
    }else if(habitat==0.&&bedKind==0.){
      float wash=smoothstep(.2,.74,silt+.17*grains);
      base=mix(base,bedSample(2.,secondary,lod)*vec3(.8,.83,.87),.63*wash);
      base*=.93+.15*grains+.09*micro;
    }
    soil=mix(soil,exposure*base,detailGain*.83*(1.-leafCover))*(1.+detailGain*(.28*micro+.42*reliefLight));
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
  if(detailedWater){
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
    bottom*=1.+fine*bedGrain*fleck*(gravel.w-.74)*(bedReady?.18:.81);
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
// Integrate sun paths through occluders and wave-focused light. Each
// sample projects onto the water plane along the refracted solar axis.
// This is a bounded quadrature in world metres, independent of the camera.
float beamIntegral(vec2 start,vec2 span,float path,float depth,float dy){
  float count=detail<.55?3.:detail<.95?5.:7.;
  float width=max(.15,shaftSpread);
  float mip=clamp(log2(1.+length(span)*2.2/(width*count)),0.,4.);
  vec2 drift=wind*t*rippleSpeed*.012;
  float sum=0.;
  for(int i=0;i<7;i++){
    if(float(i)>=count)break;
    float u=(float(i)+.5)/count;
    vec2 at=start+u*span;
    float shade=sunlightAt(vec3(at.x,0.,at.y),.001);
    vec2 p=at/width;
    vec4 a=textureLod(field,p*.039-drift,mip);
    vec4 b=textureLod(field,p.yx*.081+.032*a.rg+drift.yx*1.31,mip+.56);
    float pool=.67*a.a+.33*b.a;
    float beam=smoothstep(.39,.73,pool);
    float caustic=smoothstep(.3,.87,a.b+b.b+.12*pool);
    float gap=mix(.29,.034+1.42*beam*beam+.25*caustic,min(1.,ripples*5.));
    float wet=max(0.,depth-dy*u*path);
    float loss=exp(-(.46*wet+u*path)*diveFalloff/visibility);
    sum+=gap*(.07+.93*shade)*loss;
  }
  return sum/count;
}
void main(){
  vec3 ray=normalize(forward+rightAxis*screen.x*lens.x+upAxis*screen.y*lens.y);
  float depthEye=-eye.y;
  float daylight=(1.-night*.86)*intensity*(1.-storm*.73)*(1.-.41*rainCover()*(1.-storm));
  vec3 aqua=scatteredWater(mist(depthEye));
  if(basinDepth>0.||detailedWater){
    float sky=smoothstep(-.55,.86,ray.y);
    aqua*=mix(vec3(.73,.8,.84),vec3(1.13,1.21,1.16),sky);
  }
  float film=lagoonFilm();
  if((film>0.||naturalDive())&&habitat==4.&&!externalLight){
    float cover=sunlightAt(vec3(eye.x+.87*ray.x,0.,eye.z+.87*ray.z),.001);
    float silt=grain(eye.xz*.31+ray.xz*.47+wind*t*.006);
    aqua*=mix(1.,.54+.14*cover+.22*silt,naturalDive()?.78:film);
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
  }else if(sceneBanks&&habitat==5.&&bedKind!=3.){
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
  // The offshore floor uses analytic relief rather than a painted map.
  // It still occludes the buried bases of scans and blades of grass.
  bool solidFloor=mappedBed?bank:bedReady&&habitat==0.&&ray.y<-.025;
  gl_FragDepth=solidFloor?clamp(.5+.5*(bedProjection.y/w-bedProjection.x),0.,1.):1.;
  vec3 scene;
  if(ray.y>.0&&!bank)scene=diveCeiling(ray,aqua,depthEye,pixel,daylight);
  else if((mappedBed&&!bank)||d*diveFalloff>3.*visibility)scene=aqua;
  else{
    scene=diveBed(ray,sun,aqua,d,pixel,daylight);
    if(diveLamp>0.)scene+=lampAt(eye+ray*d)*(.57*scene+vec3(.048,.082,.078));
    // Fade the last visible bank into the water column before the ray
    // search ends. A missed bank must not return a false distant floor.
    if(mappedBed)scene=mix(scene,aqua,smoothstep(1.88,2.65,d*diveFalloff/visibility));
  }
  // Integrate a handful of blurred samples in the volume up to the first
  // boundary. A beam stays anchored in the water as the camera turns.
  float facingSun=max(0.,dot(ray,sun));
  float rays=0.;
  float limit=visibility*.78/max(.6,diveFalloff);
  float path=min(limit,ray.y>0.&&!bank?depthEye/max(.001,ray.y):d);
  if(detailedWater&&!bank&&ray.y>0.){
    // A hard cut at the visibility distance draws a straight bright stripe
    // when grazing rays converge on one row of the surface. Gradually
    // shorten the scattering integral as the rays bend toward the sky.
    float ratio=limit*ray.y/max(.001,depthEye);
    path=limit*inversesqrt(sqrt(1.+ratio*ratio*ratio*ratio));
  }
  if(shafts>.0&&path>.015){
    vec2 projection=sun.xz/max(.29,sun.y);
    vec2 start=eye.xz+depthEye*projection;
    vec2 spread=(ray.xz-ray.y*projection)*path;
    vec2 flow=wind*t*.054;
    float axis=length(spread);
    float blur=clamp(log2(1.+axis*.72/shaftSpread),.0,4.);
    if(film>0.){
      float sunGate=smoothstep(.015,.34,light.y)*(1.-.93*night)*(1.-.72*weather());
      float power=beamIntegral(start,spread,path,depthEye,ray.y);
      // Long shafts are visible where the ray stays within an opening.
      // A path across many narrow bands instead approaches diffuse fill.
      float opening=volumeLight(start,spread);
      float ribbons=smoothstep(.35,.87,opening);
      power*=.38+1.64*ribbons;
      power+=.14*ribbons*ribbons*(habitat==4.?.66:1.)*exp(-path/visibility);
      float lengthWeight=1.-exp(-path*(habitat==4.?1.13:.41));
      float forwardScatter=.41+.43*max(0.,ray.y)+.79*pow(facingSun,6.);
      float flux=lengthWeight*sunGate*daylight*forwardScatter*shafts;
      vec3 color=mix(shaftTint,shaftTint*sunTint(),.5);
      vec3 fluxRGB=color*power*flux*(habitat==4.?.86:.66);
      if(habitat==1.)fluxRGB*=vec3(.76,1.32,1.26)*(.8+.82*ribbons);
      scene+=film*(fluxRGB/(1.+1.34*fluxRGB))*clamp(1.-scene*.79,.0,1.);
      rays=mix(opening*exp(-.13*depthEye-.61*path/visibility),power*.27,film);
    }else if(detailedWater){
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
    if(detailedWater){
      if(habitat==4.)shaftColor=mix(shaftColor,vec3(.82,.64,.28),.74);
      scene+=shaftColor*rays*energy*shafts*daylight*(habitat==4.?.42:habitat==1.?.38:.26);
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
      if(detailedWater){
        // Descending filaments of air in the jet separate into ascending
        // bubbles. Sample in world space so the breakup holds during a pan.
        vec2 streak=vec2(point.x+.23*point.z,point.y+.19*point.z);
        vec2 jet=streak*vec2(.43,.13)+eddy*.18+vec2(.0,t*flow*.34);
        float thread=textureLod(field,jet,1.).g;
        float drift=textureLod(field,streak*.47+eddy*.12-vec2(.0,t*.14),1.).r;
        float broken=smoothstep(.23,.86,.54*thread+.46*drift);
        float beam=sunlightAt(point,.0017);
        air*=.49+.86*broken+.19*beam;
        scene*=1.-.16*min(1.,air);
        scene+=shaftTint*lagoonFilm()*daylight*air*(.09+.28*beam)*waterPath(along);
      }
      scene+=vec3(.39,.65,.61)*daylight*air*waterPath(along);
    }
  }
  if(detailedWater&&styleId==2.&&!externalLight&&areaId!=3.){
    // The same sky illuminates the dive. Scattering is restricted to
    // the visible path in water and dies out below the photic layer.
    float skyPath=exp(-depthEye/max(.24,visibility*.46));
    vec3 fill=skyPath*(1.-waterPath(path))*(.32+.68*max(0.,ray.y));
    vec3 cold=habitat==4.?vec3(.078,.114,.085):vec3(.054,.139,.195);
    vec3 key=mix(shaftTint,cold,night);
    float air=(.086*daylight+.37*night*nightLift*(1.-.68*weather()))*sqrt(skylight);
    scene+=key*air*filmGrade*fill*(.46+.54*facingSun);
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
flat out float presence;
uniform vec2 bedCone;
bool outsideBedView(vec2 base,float radius){
  vec2 offset=base-eye.xz;
  float edge=abs(dot(offset,rightAxis.xz))*bedCone.x-dot(offset,forward.xz)*bedCone.y;
  // Keep the entire bent canopy and the scanned object's widest profile.
  return edge>radius+.025;
}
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
  presence=1.;
  if(species>=10.){
    float slot=floor(tint.x);
    float cell=meadowStep(),side=meadowSide();
    float stride=habitat==4.?2.*cell:cell;
    ivec2 site=ivec2(floor(eye.xz/stride-.5*side+.5)+vec2(mod(id,side),floor(id/side)));
    if(habitat==4.){
      int q=int(species-10.)^int(4.*reefSeed(site+ivec2(31,49)).x);
      site=site*2+ivec2(q&1,q>>1);
    }
    vec4 anchor=meadowSeed(site);
    vec2 base=reefAnchor(site,anchor,cell);
    float fade=meadowFade(base);
    if(anchor.z>=plants||fade<=.0||outsideBedView(base,1.18)){
      gl_Position=vec4(2.,2.,2.,1.);
      return;
    }
    float ground=-bedDepth+relief(base);
    float turn=6.283185*reefSeed(site+ivec2(-137,27)).x;
    mat2 rotate=mat2(cos(turn),sin(turn),-sin(turn),cos(turn));
    float size=(.51+.47*anchor.w)*(slot==18.?1.18:1.)*smoothstep(.08,.51,-ground);
    float tip=p.y/(slot==19.||slot==20.?1.14:slot==21.?.63:slot==22.?.93:slot==23.?.38:.9);
    p.xz=rotate*p.xz*size;
    // Keep the base fixed. Adjacent tips share a current but flex by
    // different amounts. Shorten tall stands in shallow water.
    float phase=.81*t+dot(base,vec2(1.3,.76))+.43*turn;
    vec2 flowDir=wind*(.076+.054*sin(phase)+.11*agitation(-ground));
    p.xz+=size*tip*tip*(flowDir+.048*vec2(cos(phase),sin(phase*1.32)));
    float soil=mix(ground,-bedDepth+relief(base+p.xz),1.-.69*tip);
    float height=min(p.y*size*(.81+.21*anchor.y),max(.0,-soil-.043)*tip);
    float root=slot==18.?.115*size+.012:.047;
    // Range is optical only. Translating roots as the camera approaches
    // makes foliage visibly grow out of the mud on a fast swim.
    presence=fade;
    world=vec3(base.x+p.x,soil+height-root,base.y+p.z);
    contour=vec3(slot,tint.yz);
    float code=fract(tint.x)*262144.;
    vec3 normal=mod(floor(code/vec3(1.,64.,4096.)),64.)/31.5-1.;
    normal.xz=rotate*normal.xz;
    albedo=vec3(tip,anchor.y,abs(dot(normal,submergedSun())));
  }else if(species>=6.){
    float slot=floor(tint.x);
    ivec2 group=ivec2(floor(eye.xz/4.82-.5*bedRange+.5)+vec2(mod(id,bedRange),floor(id/bedRange)));
    int quadrant=int(species-6.)^int(4.*reefSeed(group+ivec2(17,-29)).y);
    ivec2 tile=group*2+ivec2(quadrant&1,quadrant>>1);
    vec4 anchor=reefSeed(tile);
    vec2 base=reefAnchor(tile,anchor,2.41);
    float fade=scanFade(base);
    if(anchor.z>=rocks||fade<=.0||(slot==12.&&plants<=.0)||outsideBedView(base,.65*scanScale(anchor,base))){
      gl_Position=vec4(2.,2.,2.,1.);
      return;
    }
    float angle=6.283185*reefSeed(tile+ivec2(-1,59)).x;
    float ground=-bedDepth+relief(base);
    float span=scanScale(anchor,base)*smoothstep(.08,1.,-ground);
    mat2 rotate=mat2(cos(angle),sin(angle),-sin(angle),cos(angle));
    p.xz=rotate*p.xz;
    // The coral scan has a long thin spur below the main colony. Bed the
    // colony itself in the sand so the spur cannot prop it up like a leg.
    float burial=slot==17.?.225:slot==14.?.023:slot==8.?.087:.083;
    float apron=slot==14.&&habitat==0.?.034*smoothstep(.28,.46,length(p.xz)):.0;
    p.y=(p.y-burial-apron)*(.87+.25*anchor.x);
    p*=span;
    // Embed broad shelves in the local slope without moving the stone.
    float target=-bedDepth+relief(base+p.xz);
    float support=mix(ground,target,slot>=13.?.91:.48);
    presence=fade;
    world=vec3(base.x+p.x,support+p.y,base.y+p.z);
    contour=vec3(slot,tint.yz);
    float code=fract(tint.x)*262144.;
    albedo=mod(floor(code/vec3(1.,64.,4096.)),64.)/31.5-1.;
    albedo.xz=rotate*albedo.xz;
    albedo.y/=.87+.25*anchor.x;
  }else if(species==0.){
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
    if(!bounded&&detailedWater){
      vec2 radial=abs(center.xz-eye.xz);
      presence*=1.-smoothstep(13.1,16.96,max(radial.x,radial.y));
    }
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
    contour=vec3(0.);
    if(bubblePlume>0.&&id>=floor(1600.*particles+.5)){
      // Persistent vent groups. Each cluster is born on the actual bed,
      // expands on ascent and disappears at the surface.
      float index=id-floor(1600.*particles+.5);
      float group=mod(index,6.);
      vec2 vent=group<1.?vec2(.84,7.7):group<2.?vec2(-2.3,11.8):
        group<3.?vec2(-4.3,5.3):group<4.?vec2(4.,13.):group<5.?vec2(-1.,3.5):vec2(6.,6.);
      float span=max(.18,bedDepth-relief(vent));
      float batch=floor(index/24.);
      float age=fract(seed(batch*3.81+group)+.09*c+t*(.39+.18*seed(batch+group)+.04*b)/span);
      vec2 drift=vec2(sin(5.*age+group+.66*t),cos(7.*age+group+.72*t));
      world=vec3(vent.x,(age-1.)*span,vent.y);
      world.xz+=(vec2(a,b)-.5)*(.16+.41*age)+(.07+.17*age)*drift+.09*wind*age;
      gl_PointSize=clamp((12.+22.*c)*(.8+.44*age)/max(.55,length(world-eye)),1.5,31.);
      albedo=vec3(.51,.89,.92);
      contour=vec3(2.,smoothstep(.0,.055,age)*(1.-smoothstep(.94,1.,age)),0.);
    }else{
      // Wrap smoothly inside a volume around the camera. A deep ocean keeps
      // the same local density as a shallow swim without a larger point pool.
      float rise=(.63+.67*a)*particleDrift;
      float span=min(17.,max(3.,mappedBed?max(bedDepth,depth):bedDepth));
      float spread=siltSpread();
      vec3 home=vec3((2.*a-1.)*spread,t*rise+c*span,(2.*b-1.)*spread);
      home.xz+=t*wind*.035+vec2(.17*sin(t*.8+id),.22*cos(t*.54+id));
      home.xz=eye.xz+mod(home.xz-eye.xz+spread,2.*spread)-spread;
      float top=min(.0,eye.y+span*.5);
      home.y=top-mod(top-home.y,span);
      home.xz+=wind*agitation(-home.y)*(.31*sin(t*1.82+home.z)+.43*sin(t*.94+home.x));
      world=home;
      gl_PointSize=clamp((.96+2.4*seed(id+3.5))*particleSize*4./max(1.6,length(home-eye)),1.,11.);
      albedo=mix(vec3(.49,.77,.83),vec3(.89,.99,1.),a);
      if(habitat==4.){
        float depthHere=bedDepth-relief(home.xz);
        world.y=top-mod(top-home.y,max(.07,min(span,depthHere+top)));
        gl_PointSize=min(gl_PointSize,4.);
        if(bedReady&&b<.43){
          // Heavier sediment stays close to the floor until agitated.
          float drift=agitation(depthHere);
          float lift=.072+.24*c*c+.09*sin(t*rise*19.+id)+.23*drift;
          world.y=-depthHere+min(.85*depthHere,lift);
          gl_PointSize*=1.38;
        }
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
    }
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
    if(!bounded&&detailedWater){
      float reach=(count*.5-1.)*cell;
      presence=1.-smoothstep(reach*.68,reach,distance(base,eye.xz));
      if(presence<=.0||anchor.z>=(species==1.?plants:rocks)||
         outsideBedView(base,2.4)||distance(base,eye.xz)>1.18*visibility/diveFalloff+2.4){
        gl_Position=vec4(2.,2.,2.,1.);
        return;
      }
    }
    if(bounded){
      base=vec2(centerX,centerZ)+vec2(width,areaLength)*((tile+vec2(.23+.54*seed(k),.23+.54*seed(k+2.)))/count-.5)*.82;
      p*=min(factor,species==1.?.62:.53);
    }
    p.xz=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*p.xz;
    if(species==1.){
      p*=.2+size*.83;
      p.x+=p.y*p.y*.32*sin(t*1.4+angle+p.y);
      p.z+=p.y*p.y*.27*cos(t*.8+angle);
      if(detailedWater&&habitat!=4.){
        float blade=floor(float(gl_VertexID)/14.);
        float u=floor(mod(float(gl_VertexID),14.)*.5)/6.;
        float sway=angle+blade*2.4;
        float bend=sway+u*(.64*sin(3.7*sway)+.22*sin(1.16*t+angle));
        vec2 dir=vec2(cos(bend),sin(bend));
        float reach=(.29+.64*size)*min(1.,bounded?factor:.89);
        float bladeWidth=.057*(1.-.83*u*u);
        if(bedReady)bladeWidth*=.54+.41*anchor.x+.23*sin(sway*4.3+u);
        float side=(mod(float(gl_VertexID),2.)-.5)*bladeWidth;
        float spread=.052+(.15+.73*u*u)*(.52+.33*cos(sway*3.41));
        p.xz=reach*(dir*spread+vec2(-dir.y,dir.x)*side);
        p.xz+=wind*u*u*reach*(.19+.117*sin(1.81*t+sway)+.19*agitation(bedDepth-p.y));
        p.y=reach*(.72+.34*sin(3.52*sway))*(u+.17*sin(u*3.1))-.018;
        if(bedReady){
          vec2 current=wind*(.51+.27*sin(t*.84+angle+p.y));
          p.xz+=u*u*reach*(current*.26+dir*(.28+.21*cos(sway)));
          p.y-=u*u*u*reach*(.19+.13*cos(sway));
        }
        contour=vec3(mod(float(gl_VertexID),2.),u,blade);
      }
      albedo=mix(vec3(.018,.18,.155),vec3(.32,.75,.31),size)*(.48+position.y*.7);
      p.xz+=wind*min(.37,p.y*p.y*.33)*agitation(bedDepth-p.y)*(.6+.77*sin(t*2.2+angle));
      if(habitat==4.&&!bounded){
        if(anchor.y>.74&&!bedReady){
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
          if(detailedWater){
            p.y+=girth*.51*cos(a)*(mod(j,2.)-.5)+.035*twist-.026;
            contour=vec3(mod(j,2.),u,branch);
          }
          albedo=mix(vec3(.23,.089,.035),vec3(.75,.467,.14),.36+.42*arch+.16*twist);
          if(lagoonFilm()>0.){
            // Knees that grow up out of the flooded soil rather than lying
            // flat on the mud. The taller outliers flank the channel.
            float tall=smoothstep(.77,.995,anchor.y);
            float high=lagoonFilm()*tall*min(1.25,bedDepth);
            p.y+=high*(.42+.54*size)*(.63*arch+.59*(1.-u));
            p.xz+=high*(side*.071*twist+axis*.16*u);
            albedo*=1.-.46*high;
          }
          if(branch>6.)p*=.33;
        }else if(bedReady){
          // Each rosette has a curved stem, a broad or narrow whorl of
          // leaves, and a tip that responds to the same current as eelgrass.
          float j=float(gl_VertexID),u=floor(mod(j,14.)*.5)/6.;
          float branch=floor(j/14.),side=mod(j,2.);
          float phase=angle+branch*2.4,fan=sin(phase*4.57);
          float a=phase+.41*u*fan;
          vec2 dir=vec2(cos(a),sin(a));
          float h=(.41+.59*size)*(.94+.35*fan);
          float vein=(.022+.13*anchor.y)*(.23+.77*sin(u*3.14159))*(1.-.73*u*u);
          p.xz=dir*h*(.047+.31*u*u+.13*u)+vec2(-dir.y,dir.x)*vein*(side-.5);
          p.xz+=wind*(.095+.06*sin(1.53*t+angle+u))*u*u;
          p.y=h*(.93*u-.43*u*u*u+.057*sin(u*4.+phase)*u)-.011;
          contour=vec3(side,u,branch);
          albedo=mix(vec3(.095,.19,.055),vec3(.53,.69,.16),u)*(.89+.33*fan);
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
      if(detailedWater){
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
flat in float presence;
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
    if(lagoonFilm()>0.||(bedReady&&habitat==4.)){
      float extent=siltSpread();
      fade*=1.-smoothstep(.68*extent,extent,range);
      float cover=sunlightAt(vec3(world.x,0.,world.z),.001);
      daylight*=.69+.79*cover;
    }
    float torch=lampAt(world);
    if(contour.x>1.5){
      float ring=smoothstep(.24,.43,r)*(1.-smoothstep(.43,.5,r));
      float glint=1.-smoothstep(.034,.144,length(gl_PointCoord-vec2(.34,.26)));
      vec3 glass=mix(fog,albedo*(daylight+.43*torch),ring)+vec3(glint);
      color=vec4(diveExposure(glass),contour.y*fade*sqrt(density)*min(1.,.66*ring+glint));
      return;
    }
    float shape=1.-smoothstep(.02,.49,r);
    if(styleId==3.){
      shape=mix(shape,1.-smoothstep(.21,.48,r),ink);
      if(habitat==3.)shape*=1.46-.9*(1.-smoothstep(.0,.23,r));
    }
    if(gameStyle>0.)shape=mix(shape,mix(1.-smoothstep(.33,.48,r),.93,gamePixel),gameStyle);
    color=vec4(diveExposure(albedo*daylight+vec3(1.36*torch)),shape*density*fade*min(.96,.50+torch));
    return;
  }
  vec3 n=normalize(cross(dFdx(world),dFdy(world)));
  if(detailedWater&&species==2.){
    vec3 rounded=normalize(contour+vec3(.0,.0001,.0));
    if(dot(n,rounded)<.0)n=-n;
    vec2 pits=texture(field,world.xz*.84+.24*world.y).rg-.5;
    n=normalize(mix(n,rounded,.71)+vec3(pits.x,.0,pits.y)*.35);
  }
  float shade=.59+.41*abs(dot(n,light));
  vec3 body=albedo*shade*mix(1.,.58,night);
  if(species>=6.){
    float slot=floor(contour.x+.5);
    vec2 uv=clamp(contour.yz,.0,1.);
    float width=max(length(dFdx(uv)),length(dFdy(uv)));
    float level=log2(max(1.,width*240.));
    if(slot==12.&&bedSample(15.,uv,level).r<.32)discard;
    if(slot==19.&&bedSample(20.,uv,level).r<.34)discard;
    vec3 pigment=slot==20.?vec3(.19,.24,.09):bedSample(slot,uv,level);
    if(slot!=12.&&species<10.){
      vec3 soft=normalize(albedo);
      n=normalize(mix(n,dot(soft,n)<.0?-soft:soft,.82));
    }
    float lightFace=abs(dot(n,submergedSun()));
    float cavities=grain(world.xz*5.7+.8*world.y);
    body=pigment*(.5+.73*lightFace)*(.69+.57*cavities);
    if(slot==8.)body*=vec3(.79,.66,.59);
    if(slot==12.)body*=vec3(1.54,1.69,1.07);
    if(slot==14.)body*=vec3(1.45,1.48,1.56);
    if(slot==16.)body*=vec3(.87,1.02,.84);
    if(slot==17.)body*=vec3(1.41,1.18,.93);
    if(species>=10.){
      vec3 age=mix(vec3(.68,.82,.81),vec3(1.13,.76,.46),albedo.y);
      float through=mix(lightFace,albedo.z,.65);
      body=pigment*age*(.48+.79*albedo.x)*(.68+.54*through)*(.64+.7*cavities);
      body*=.77+.44*grain(world.xz*23.+world.y*7.);
      if(slot==18.)body+=vec3(.036,.073,.021)*(.75+.32*through);
    }
  }
  if(detailedWater&&species==1.&&habitat!=4.){
    float axis=abs(contour.x-.5);
    float vein=1.-smoothstep(.025,.095,axis);
    float colour=.54+.31*sin(contour.z*7.62)+.15*grain(world.xz*.42);
    vec3 grass=mix(vec3(.086,.201,.106),vec3(.48,.57,.17),colour);
    body=mix(body,grass,.72)*(.37+.8*contour.y)*(1.-.28*axis+.19*vein);
  }
  if(detailedWater&&species==1.&&habitat==4.){
    body*=.73+.4*grain(world.xz*4.8+world.y*.31)+.31*grain(world.xz*21.);
    body*=.78+.3*sin(3.14159*contour.x);
  }
  if(bedReady&&species==1.){
    float edge=abs(contour.x-.5);
    float ribs=sin(57.*contour.y-5.*edge+contour.z);
    body*=.94+.096*ribs+.29*(1.-smoothstep(.0,.083,edge));
    body+=vec3(.031,.068,.009)*contour.y*(1.-night);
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
  if(bounded&&species==2.&&!detailedWater)body=mix(body,vec3(.37,.42,.55)*shade,.54);
  if(bounded&&species==5.)body*=1.24;
  if(bounded)body=mix(body,body*(1.+.32*gameStyle)+.063*albedo,.83);
  if(bounded&&detailedWater){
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
    if(basinDepth>0.&&(species==1.||species>=10.)){
      // Vegetation darkens at its base and on the shaded side of a bank.
      float tip=smoothstep(.02,.68,world.y+waterDepth(world.xz));
      body*=mix(vec3(.54,.59,.51),vec3(.92,.94,.86),tip);
      if(detailedWater){
        // A little transmitted light through the blade separates stems
        // from the bottom, without lighting the roots in shadow.
        float facing=abs(dot(n,sun));
        float backlight=max(0.,dot(sun,normalize(world-eye)));
        float translucence=(.04+.14*backlight)*tip*(.45+.55*facing);
        body+=vec3(.68,.86,.29)*translucence*intensity*(1.-night);
      }
    }
    if(basinDepth>0.&&species==2.&&detailedWater){
      float mottle=grain(world.xz*2.71+world.y*.71);
      float stratum=grain(vec2(world.y*3.73+mottle*.21,world.x+world.z*.57));
      body*=mix(vec3(.72,.79,.86),vec3(1.17,1.13,1.),mottle*.65+stratum*.35);
    }
  }
  if(species!=4.)body*=.62+.38*smoothstep(.0,.38,world.y+bedDepth-relief(world.xz));
  if(!bounded){
    float shadeCast=sunlightAt(world,.002);
    body*=1.-.31*weather()-.24*(1.-shadeCast)*(1.-weather());
    if(detailedWater){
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
  if(!bounded&&detailedWater){
    if(species==0.){
      float flank=1.-smoothstep(.085,.2,abs(contour.y));
      float bars=sin(31.*contour.x+4.*contour.y*contour.y);
      body*=mix(vec3(1.3,1.27,1.19),vec3(.48,.69,.79),smoothstep(-.15,.18,contour.y));
      body*=1.-.31*flank*smoothstep(.44,.95,bars);
      body+=.09*flank*vec3(.61,.92,1.)*pow(1.-abs(dot(n,normalize(world-eye))),3.)*(1.-night);
    }
    body+=lampAt(world)*(.82*body+.32*albedo);
  }
  if(bounded)color=vec4(gamePaint(mix(fog,body,density)),1.);
  else if(detailedWater){
    vec3 axis=normalize(world-eye);
    float sky=smoothstep(-.55,.86,axis.y);
    vec3 column=scatteredWater(fog)*mix(vec3(.73,.8,.84),vec3(1.13,1.21,1.16),sky)*irradiance;
    // Let the volume pass show through distant objects as they disappear
    // into suspended sediment, including its shadowed shafts of light.
    float alpha=presence*(1.-smoothstep(.35,1.18,range*diveFalloff/visibility));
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
    for(const side of [-1,1]){
      indices.push(add(-.34,0,0),add(-.66,side*.212,0,.67),add(-.55,0,0,.91))
      indices.push(add(.14,-.026,.106*side),add(-.13,-.114,.231*side,.61),add(-.01,-.092,.098*side))
      indices.push(add(-.03,-.19,.04*side),add(-.2,-.25,.075*side,.6),add(-.15,-.16,.04*side))
    }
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

// Match the near-lens wave samples in the canvas and Three.js renderers.
// The projected ray includes camera roll and asymmetric frustum offsets.
export function lensEdge(sample,x,z,centre,forward,right,up,lens,shift=[0,0]){
  const heights=[]
  for(let i=-1;i<=1;i++){
    const across=(i+shift[0])*lens[0],rise=shift[1]*lens[1]
    heights.push(sample(x+.45*(forward[0]+right[0]*across+up[0]*rise),
      z+.45*(forward[2]+right[2]*across+up[2]*rise))-centre)
  }
  return {edge:heights,rollSlope:right[1]*lens[0],
    vertical:[forward[1]+right[1]*lens[0]*shift[0]+up[1]*lens[1]*shift[1],up[1]*lens[1]]}
}
const wetMask=`    // Signed ray height relative to the near surface. Keep sky pixels
    // untouched and refract only the wet side of the meniscus.
    float x=screen.x;
    float surface=edge.y+.5*x*(edge.z-edge.x+x*(edge.x+edge.z-2.*edge.y));
    float proximity=1.-smoothstep(.18,1.,abs(level));
    float d=level+proximity*(vertical.x+vertical.y*screen.y+rollSlope*screen.x-clamp(surface/.45,-.64,.64));
    float feather=.016+.019*wetLens+1.4*fwidth(d);
    float weight=smoothstep(-feather,feather,d);
    vec2 bend=vec2(.025*(edge.z-edge.x),-.018)*exp(-abs(d)/.034)*proximity;
    vec3 below=texture(waterView,clamp(uv+bend,.001,.999)).rgb;
`
export const lensOverlay=`#version 300 es
precision highp float;
uniform sampler2D waterView;
uniform float level,wetLens,rollSlope;
uniform vec2 vertical;
uniform vec3 edge;
in vec2 screen;
out vec4 color;
void main(){
  vec2 uv=screen*.5+.5;
  ${wetMask}
  color=vec4(below,1.-weight);
}`
export const transition=`#version 300 es
precision highp float;
uniform sampler2D airView,waterView;
uniform float level,t,ink,lighting,wetLens,rollSlope;
uniform bool illustrated,wetOptics;
uniform vec2 vertical;
uniform vec3 edge;
in vec2 screen;
out vec4 color;
void main(){
  vec2 uv=screen*.5+.5;
  if(wetOptics){
    ${wetMask}
    vec3 above=texture(airView,uv).rgb;
    color=vec4(mix(below,above,weight),1.);
    return;
  }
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
    if(wetLens>0.){
      float ripple=.42*sin(x*10.+1.6*t)+.24*sin(x*19.-t*2.2+.92*sin(t+.7*x));
      d+=wetLens*nearLine*(.015+.044*motion)*ripple;
    }
    float px=max(.0007,fwidth(d));
    float thickness=.016+.6*px+.013*wetLens;
    float film=exp(-abs(d)/thickness)*nearLine;
    vec2 bend=vec2(.03*(edge.z-edge.x),-.024)*film;
    vec3 above=texture(airView,clamp(uv-bend,.001,.999)).rgb;
    vec3 below=texture(waterView,clamp(uv+bend,.001,.999)).rgb;
    float feather=1.5*px+.014*wetLens;
    float blend=smoothstep(-feather,feather,d);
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
