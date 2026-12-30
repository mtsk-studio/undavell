import {gameWater} from './game-water.js'
import {sketchSky} from './sketch-sky.js'
import {halfBeam} from './trawler.js'

// Open Sea optics. Work with radiance above 1 until the display transform.
// The storm reflects a low opening under the weather front, separate from
// direct solar illumination. External lighting bypasses our cloud lighting.
export const seaSource=`
// x = storm opening slope, y = inverse squared angular span,
// z = storm palette weight, w = reciprocal vertical mist scale.
uniform vec4 frontShape;
vec3 underFront(){
  if(!offshore&&detailedWater&&styleId==2.)return light;
  vec2 az=light.xz+vec2(.000001,0.);
  vec3 gap=normalize(vec3(az.x,frontShape.x*length(az),az.y));
  vec3 source=mix(light,normalize(vec3(az.x,.58*light.y,az.y)),night);
  // Dusk closes the low solar window. The moon follows the night
  // elevation instead of staying pinned to the storm's daytime opening.
  float day=offshore?1.-filmGrade*smoothstep(.0,.67,night):1.;
  return externalLight?light:normalize(mix(source,gap,day*smoothstep(.24,.91,storm)));
}
`
export const lighting=`
uniform bool offshore,reflectionPass;
uniform float facetResponse;
uniform float exposure,cloudDepth,glintSize,sunSpread,wash,bloom,mist,mistDrift;
float cinema(){return filmGrade;}
${seaSource}
vec3 gradeSea(vec3 energy){
  vec3 a=max(vec3(0.),energy*exposure*mix(1.,mix(.015,1.,nightLift),night));
  vec3 mapped=(a*(2.3*a+.08))/(a*(2.18*a+.79)+.17);
  return pow(max(mapped,vec3(0.)),vec3(.46+.055*cinema()));
}
// In the 8-bit reflection buffer, store sqrt radiance up to 2.25 and
// use alpha for sky visibility. The final camera alone applies exposure.
vec4 outgoing(vec3 lightEnergy,float openSky){
  if(reflectionPass)return vec4(sqrt(max(vec3(0.),lightEnergy))*(2./3.),openSky);
  return vec4(gradeSea(lightEnergy),1.);
}
vec3 seaSun(){
  if(externalLight)return sunColor;
  vec3 day=mix(vec3(1.,.972,.95),vec3(1.,.553,.242),dusk());
  return sunColor*mix(mix(day,vec3(.9,1.,1.11),storm),vec3(.21,.272,.355),night);
}
// Tint diffuse overcast in linear light. Direct beams, lightning and
// illustrated silver linings retain their independent colors.
vec3 overcastTone(vec3 original,float value){
  return mix(original,skyTop*skyTop*value,frontShape.z);
}
float cloudOpening(float angleDistance){
  return exp(-angleDistance*angleDistance*7.*frontShape.y);
}
vec3 mistLight(float alignment){
  if(externalLight)return hostColor*hostColor;
  float g=dusk();
  vec3 horizonAir=mix(vec3(.46,.67,.86),mix(vec3(.357,.174,.105),vec3(.291,.167,.087),cinema()),g);
  horizonAir=mix(horizonAir,vec3(.071,.104,.137),storm);
  horizonAir=overcastTone(horizonAir,1.24);
  horizonAir=mix(horizonAir,vec3(.013,.025,.049),night);
  float beam=offshore?1.-.85*cinema()*night:1.;
  return (horizonAir+seaSun()*intensity*beam*(.23+.36*g+.27*storm)*pow(clamp(alignment,.0,1.),18.*frontShape.y))*(1.-night*.31);
}
// The air at the horizon must approach one radiance from both sides.
// Fade the direct beam faster than the diffuse sky in a rain curtain.
vec3 squallHorizon(vec3 ray){
  float axis=max(0.,dot(ray,underFront()));
  vec3 fog=mistLight(axis);
  float brume=exp(-max(0.,1.-axis)*24.*frontShape.y);
  return skylight*mix(fog/(1.+2.9*dot(fog,vec3(.21,.72,.07)))+
     vec3(.49,.445,.35)*brume*intensity*halo,fog*.55,night);
}
float squallVeil(){
  return cinema()*smoothstep(.64,1.,storm)*smoothstep(0.,.86,mist)*min(1.,clouds*1.35);
}
// Height-integrated coastal mist. Integrate a decaying layer between
// the viewer and the shaded point, using a stable limit on level rays.
float mistColumn(float endHeight,float falloff){
  float a=max(0.,eye.y)*falloff,b=max(0.,endHeight)*falloff;
  float h=abs(a-b);
  return h<.01?exp(-.5*(a+b)):exp(-min(a,b))*(1.-exp(-h))/h;
}
// The normal haze remains available even with mist switched off.
vec3 seaMist(vec3 rgb,vec3 endPoint,vec3 ray,float range,float alignment){
  if(externalLight||mist<=0.||range<12.)return rgb;
  float depth=mistColumn(endPoint.y,.061*frontShape.w);
  // Project two oblique cuts through the fog. Each is transported in
  // world metres so a dolly sees parallax, even when the wind stops.
  float front=storm*cinema()*(1.-night);
  vec3 flow=vec3(wind.x,0.,wind.y)*t*mistDrift*(.54+1.27*storm);
  vec3 farP=eye+ray*min(.72*range,242.)-.49*flow;
  vec3 nearP=eye+ray*min(.38*range,85.)-flow;
  vec2 broad=vec2(farP.x+.46*farP.z,farP.y-.23*farP.z)*vec2(.0046,.009);
  vec2 trail=vec2(nearP.x-.42*nearP.z,nearP.y+.063*nearP.x+.16*nearP.z);
  float veil=textureLod(field,broad,.82).a;
  float wisp=textureLod(field,trail*vec2(.009,.052)+(.083+.14*front)*veil,1.35).a;
  float density=mix(.73,1.19,smoothstep(.28,.7,veil));
  float low=exp(-.128*max(0.,nearP.y)*frontShape.w);
  float spindrift=smoothstep(.43,.64,wisp+.24*(veil-.5))*low;
  // Break horizontal bands of sea spray up with the larger air mass.
  spindrift*=1.-.76*front*(1.-smoothstep(.32,.68,veil));
  float tau=(.00028+.00082*haze+.00244*storm)*range*depth*density;
  tau+=storm*spindrift*min(1.,range*.007)*.87;
  tau*=mist*smoothstep(12.,74.,range)*(1.-.52*front);
  float scatter=exp((min(1.,alignment)-1.)*19.*frontShape.y);
  vec3 air=mistLight(alignment);
  air+=front*intensity*halo*scatter*(.43+.57*veil+.85*spindrift)*vec3(.38,.359,.308);
  return mix(rgb,air,1.-exp(-tau));
}
`

// Use the same upper deck for the visible sky and the ray from a water
// vertex toward the sun. Sampling at vertices avoids a full cloud march
// per pixel. The separate cumulus towers remain part of the backdrop.
export const cloudDeck=`
uniform float cloudHeight,cloudTower;
float cloudNoise(vec2 p){return textureLod(field,p,.62).a;}
float rainBank(float film){
  return film*smoothstep(.64,1.,storm)*min(1.,clouds/.99)*(offshore?1.:1.-smoothstep(.0,.21,bolt));
}
float bankCover(float depth){
  return smoothstep(.02,.61,depth)*smoothstep(.01,.48,cloudTower);
}
// Sample the same moving window from the eye, the reflection camera and
// each shaded patch of ocean. xy = thickness and aperture, zw = rim detail.
vec4 stormDeck(vec2 uv,vec2 drift,vec2 plane,float d){
  vec2 p=uv*1.27-drift*.38;
  p+=.092*vec2(cloudNoise(p*1.21+.19),cloudNoise(p*1.52+.62));
  float a=cloudNoise(p+.19);
  p.y*=1.0+.30*(1.61-cloudTower);
  vec2 fold=p*2.42+.126*a;
  float b=cloudNoise(fold);
  float c=cloudNoise(fold*2.27+.112*b+.13);
  float cut=cloudNoise(p*12.3+.137*c+.041*b);
  float fray=.26*a+.31*b+.24*c+.19*cut-.485;
  vec2 fractures=p*11.4+.18*c+.37;
  float shape=cloudNoise(fractures)-.489;
  float rimNoise=cloudNoise(fractures*1.83+.13*a)-.48;
  float along=plane.y+.146*(a-.49)+.087*(b-.5)-.071*plane.x;
  float radius=(.46*d*d+15.4*along*along)*frontShape.y;
  float slit=exp(-radius*12.5);
  float density=(.65+2.87*fray+.23*clouds-.551*slit+.85*shape+.39*rimNoise);
  float edge=smoothstep(-.13,.25,fray+.44*(b-cut)+.18*(a-c));
  return vec4(density,slit,edge,cut);
}
vec2 deckDrift(){return wind*cloudSpeed*t*(.0022+.0036*storm);}
vec2 deckUV(vec3 ray,vec3 origin){
  float y=max(.0,ray.y);
  vec2 plane=ray.xz;
  if(cloudHeight>0.&&!externalLight){
    float height=max(10.,cloudHeight);
    plane+=(origin.xz*y-ray.xz*min(origin.y,height*.99))/height;
  }
  return (plane/max(.1,y+.14))*.125/cloudScale;
}
float veilNoise(vec2 uv,vec2 drift){
  return grain((uv-drift)*vec2(.71,2.21)+.17*grain(uv*.83-drift*.4)+.34);
}
vec2 cloudCoordinate(vec2 flow,float g){
  vec2 curl=vec2(grain(flow*.69),grain(flow*.93+.23))-.5;
  flow+=curl*.107;
  vec2 p=mat2(.81,.58,-.58,.81)*flow+vec2(.073,.48);
  p.y*=cloudKind==1.?2.7:cloudKind==2.?1.08:1.;
  return p+vec2(.015+.12*storm,-.093*storm+.025*g);
}
float deckDensity(float h,float high,float opening,float g,float film,float shower,float thickness){
  float base=.61-.246*clouds-.081*film-.066*g*film-.094*shower;
  return (h-base+.073*(high-.5)-opening*(.046+.079*storm))*thickness;
}
float deckCover(float mass,float y,float thickness){
  return smoothstep(-.044,.075,mass)*smoothstep(.0,.16,clouds)*smoothstep(.0,.1,thickness)*smoothstep(.0,.072,y);
}
// The upper cirrus veil and deeper lower cloud bank move at different
// rates. Probe density towards the light for silver edges and shadowing.
float vaporMap(vec2 p){
  float a=grain(p);
  float b=grain(p*2.13+.18*a);
  float c=grain(p*4.71+.16*b);
  return .55*a+.27*b+.125*c+.055*grain(p*11.8+.2*c);
}
`
// Keep the island cloud volume in the sky and scenery programs only.
// Both the direct and reflected views use the same weather and banks.
const mountainAir=`
// Finite cap clouds around the two high summits. Evaluate the same
// path through each bank on sky, on rock, and in the sea reflection.
// The segment ends at the visible face, so a nearer ledge can occlude it.
float capDepth(vec3 ray,float limit,vec3 centre,vec3 radius,vec2 flow){
  float vertical=.8*frontShape.w;
  vec3 inv=vec3(1.,vertical,1.)/radius;
  vec3 origin=(eye-vec3(centre.x,centre.y/vertical,centre.z))*inv;
  vec3 axis=ray*inv;
  float speed=length(axis);
  axis/=speed;
  float along=-dot(origin,axis);
  vec3 offset=origin+axis*along;
  float depth=smoothstep(-1.,1.,limit*speed-along)-smoothstep(-1.,1.,-along);
  float weight=depth*exp(-1.51*dot(offset,offset));
  if(weight<.001)return 0.;
  vec3 p=eye+ray*clamp(along/speed,.0,limit);
  vec2 uv=vec2(p.x+.24*p.z,p.y*vertical+.055*p.x-.09*p.z);
  float cloud=textureLod(field,uv*vec2(.002,.005)-flow,1.7).a;
  float scud=textureLod(field,uv*vec2(.015,.023)+.09*cloud-1.83*flow,1.2).a;
  return weight*(.29+1.12*smoothstep(.23,.78,cloud+.42*(scud-.5)));
}
// Ragged low cloud rides the saddles. Keep the same finite volume on
// both sides of the skyline, stopping at the first visible ridge.
float saddleMist(vec3 ray,float range,float station,float spread,vec2 west,vec2 east,vec2 drift){
  float along=clamp((station-eye.z)*ray.z/(ray.z*ray.z+.004),0.,range);
  vec3 q=eye+ray*along;
  float eastBank=smoothstep(-48.,66.,q.x);
  float path=1.-smoothstep(0.,spread,abs(q.z-station));
  float flank=smoothstep(38.,131.,abs(q.x))*(1.-smoothstep(276.,416.,abs(q.x)));
  float extent=path*flank*smoothstep(0.,spread,range);
  if(extent<.001)return 0.;
  vec2 lift=mix(west,east,eastBank);
  float offset=q.y*.8*frontShape.w-lift.x-lift.y*q.x;
  extent*=1.-smoothstep(32.,53.,abs(offset));
  if(extent<.001)return 0.;
  vec2 uv=vec2(q.x+.3*q.z,offset-.05*q.z);
  float roll=textureLod(field,uv*vec2(.004,.006)-drift,1.45).a;
  float curl=textureLod(field,uv*vec2(.011,.019)+.13*roll-1.56*drift,1.16).a;
  float shred=textureLod(field,uv*vec2(.032,.048)+.09*curl-2.21*drift,1.27).a;
  float billow=roll+.61*(curl-.5)+.39*(shred-.5);
  float h=offset+37.*(roll-.5)+24.*(curl-.5)+18.*(shred-.5);
  float wisp=exp(-.086*abs(h));
  float presence=smoothstep(.22,.76,billow);
  float mass=.21*wisp+(.14+1.29*presence*presence)*exp(-.015*h*h);
  return extent*mass;
}
vec3 capClouds(vec3 color,vec3 ray,float limit){
  float cover=squallVeil()*(1.-.91*night);
  if(cover<=.001)return color;
  vec2 drift=wind*t*mistDrift*.0015;
  float density=capDepth(ray,limit,vec3(-316.,211.,804.),vec3(231.,76.,158.),drift);
  density+=.71*capDepth(ray,limit,vec3(294.,154.,778.),vec3(180.,68.,129.),drift);
  vec3 veil=(vec3(.11,.166,.2)*skylight+seaSun()*intensity*.092)*(1.-.84*night);
  vec3 air=mix(color,veil,1.-exp(-.79*cover*density));
  vec3 source=underFront();
  float sunward=smoothstep(-.43,.46,dot(ray.xz,vec2(source.z,-source.x)));
  float facing=pow(clamp(dot(ray,source),0.,1.),19.);
  float nearBank=saddleMist(ray,limit,284.,66.,vec2(51.,.046),vec2(6.,.143),drift);
  float midBank=saddleMist(ray,limit,498.,72.,vec2(131.,.17),vec2(9.,.236),drift*.87);
  float farBank=saddleMist(ray,limit,658.,79.,vec2(113.,-.227),vec2(0.,.294),drift*.72);
  // Backlight the rising edge of the saddle next to the pass.
  float shoulder=smoothstep(.687,.912,dot(ray,source));
  float mass=(.47+.81*sunward)*nearBank+(.9+.82*shoulder)*midBank+.59*farBank;
  // A brighter wisp collects on the windward shoulder above the cliff.
  float wreath=midBank*(.46+.54*farBank)*shoulder*(1.-.46*sunward);
  vec3 scud=vec3(.111,.168,.194)*skylight+seaSun()*intensity*(.038+.27*facing+.29*wreath);
  return mix(air,scud,1.-exp(-cover*mass*(1.-.649*sunward)));
}
`
export const vault=cloudDeck+mountainAir+`
// Sample the lower deck at increasing depths. Crossing noise planes
// give the bank a vertical profile, with a fine erosion layer at its rim.
// Sample toward the light again to shade the interior of each billow.
uniform float detail;
${sketchSky}
#ifndef UNDAVELL_FULL_FRONT
float airMass(vec3 p){
  float a=cloudNoise(p.xz+vec2(.32,-.18)*p.y);
  vec2 cut=vec2(p.x-.58*p.z,p.y+.41*p.z);
  float b=cloudNoise(cut*1.74+vec2(.72,.3)+.116*a);
  float base=smoothstep(.042,.078,p.y);
  float top=smoothstep(.086,.273,p.y);
  return .62*a+.38*b+.098*base-.245*top-.21*(1.-base);
}
vec4 cumulus(vec3 ray,vec3 source,vec3 sun,vec2 drift,float g,float film,float d){
  float depth=.47,stepSize=.124;
  float limit=detail>.85?10.:detail>.55?7.:4.;
  float tau=1.,opening=exp(-d*d*26.);
  // A bank on the upwind side breaks up an otherwise symmetric sunset.
  float windward=smoothstep(.08,.66,dot(ray.xz,vec2(-source.z,source.x)));
  float cutoff=.627-.124*clouds-.042*film+.138*opening-.071*film*g*windward;
  vec3 color=vec3(0.);
  vec3 fill=mix(vec3(.164,.216,.305),mix(vec3(.062,.038,.055),vec3(.045,.029,.023),film),g);
  fill=mix(fill,vec3(.0019,.0042,.008),night);
  fill=mix(fill,fill*.32,storm);
  vec3 delta=source*vec3(.057,.075,.057);
  for(int i=0;i<10;i++){
    if(float(i)>=limit||tau<.025)break;
    vec3 p=depth*ray;
    p.xz=p.xz/cloudScale+vec2(.28,.15)-drift*.72;
    p.y/=max(.16,cloudTower*(.86+.16*film));
    if(p.y>.302)break;
    float body=airMass(p);
    if(body>cutoff-.08&&p.y>.033){
      vec2 uv=vec2(p.x+.67*p.z,p.y-.34*p.z);
      float fine=cloudNoise(uv*4.91+.37*body);
      float edge=cloudNoise(uv*13.22+.24*fine+.08*drift);
      float mass=body-cutoff+.119*(fine-.5)+.057*(edge-.5);
      float a=1.-exp(-max(0.,mass)*cloudDepth*18.);
      float lid=max(0.,airMass(p+delta)-cutoff+.032);
      float lit=exp(-lid*19.-max(0.,mass)*4.9);
      float high=smoothstep(.049,.203,p.y);
      float glow=exp(-d*3.7);
      vec3 scatter=fill*(.36+high+.21*edge);
      scatter+=sun*(.25+.76*high+glow*1.5)*(.16+.84*lit)*(.63+.51*fine)*(1.-.8*storm);
      scatter*=1.-g*film*.46*(1.-lit);
      scatter+=sun*lit*lit*(.24+glow*2.1)*(.28+high);
      color+=scatter*(tau*a);
      tau*=1.-a;
    }
    depth+=stepSize;
    stepSize*=1.076;
  }
  return vec4(color,1.-tau);
}
#endif
// In a squall the cloud edge and its shadow move together. Work in
// directions relative to the source, so orbiting the camera moves both
// the break in the clouds and its image in the reflection pass.
float cloudLobe(vec2 q,vec2 centre,vec2 spread){
  vec2 v=(q-centre)/spread;
  return exp(-dot(v,v));
}
// Optical thickness in a band of rising cloud. The two oblique slices
// have different shear to keep the cloud faces from becoming flat streaks.
vec3 stormFold(vec3 ray,vec2 drift){
  float h=max(0.,ray.y);
  vec3 p=ray;
  if(cloudHeight>0.&&!externalLight){
    p.xz+=(eye.xz*h-ray.xz*min(eye.y,cloudHeight*.99))/max(10.,cloudHeight);
  }
  p/=max(.18,cloudScale);
  p.y*=1.66/max(.44,cloudTower);
  vec2 a=vec2(p.x+.32*p.z,p.y-.42*p.z)*1.13-.23*drift;
  vec2 b=vec2(p.x-.47*p.z,p.y+.24*p.z)*1.91-.51*drift;
  float base=cloudNoise(a+.22);
  float roll=cloudNoise(b+.16*base);
  vec2 fold=a*3.77+.26*vec2(roll,base);
  float body=cloudNoise(fold);
  float lip=cloudNoise(b*5.03+.21*body);
  float grit=detail>.55?cloudNoise(fold*5.21+.14*lip):lip;
  float thick=dot(vec4(base,roll,body,lip)-.49,vec4(.31,.28,.23,.12))+.06*(grit-.49);
  return vec3(thick,body-.5,grit-.5);
}
vec3 skyFlash(vec3 ray,vec3 source,float opening,float lit){
  vec3 sky=vec3(0.);
  float y=max(0.,ray.y),s=max(.0,dot(ray,source));
  if(bolt>.001){
    vec2 dir=normalize(source.xz+vec2(.00001,0.));
    float dx=dot(ray.xz,vec2(dir.y,-dir.x));
    float side=dischargeOffset();
    float line=side+.14*y+.071*(grain(vec2(y*3.9,4.2+side))-.5)+.021*(grain(vec2(y*23.,side))-.5);
    float branch=abs(dx-line-max(0.,.161-y)*.84)+.001;
    float lineDist=min(abs(dx-line),branch);
    float flash=(6.*exp(-lineDist*1190.)+.63*exp(-lineDist*79.))*smoothstep(.001,.039,y)*(1.-smoothstep(.125,.286,y))*s;
    sky+=gameFork(dx,y,dot(ray.xz,dir));
    sky+=bolt*vec3(.62,.78,1.)*(flash*(1.-gameStyle)+.042+.44*opening*(.46+lit));
  }
  return sky;
}
vec3 stormCeiling(vec3 ray,vec3 source,vec3 sun,vec2 drift,vec2 uv,vec3 shadow){
  vec2 az=normalize(source.xz+vec2(.00001));
  vec3 right=vec3(az.y,0.,-az.x);
  vec3 up=cross(source,right);
  vec2 plane=vec2(dot(ray,right),dot(ray,up));
  float focus=sqrt(frontShape.y);
  float front=smoothstep(.52,.92,dot(ray,source));
  vec2 q=plane*focus;
  float height=smoothstep(.012,.19,ray.y);
  vec3 cl=stormFold(ray,drift);
  // Use the same wind and upper-deck coordinates as the cloud shadows.
  // Let the lower deck supply the fine detail at grazing angles.
  vec2 cirrus=uv*1.27-drift*.38;
  float veil=cloudNoise(cirrus+.19);
  float gather=cloudNoise(cirrus*2.42+.126*veil);
  float folds=veil+.55*gather-.764;
  vec2 shift=vec2(.116*cl.x+.056*cl.y,.086*cl.x+.029*cl.y+.008*cl.z);
  vec2 p=q+shift;
  float gap=cloudLobe(vec2(p.x,p.y-.33*p.x),vec2(-.014,-.006),vec2(.098,.037));
  float side=cloudLobe(p,vec2(-.149,.036),vec2(.069,.036));
  float east=cloudLobe(p,vec2(.203,-.012),vec2(.122,.036));
  float upper=cloudLobe(p,vec2(-.406,.137),vec2(.067,.048));
  float breakUp=front*(gap+1.06*side+.40*east+.53*upper);
  float haloAir=front*cloudLobe(q,vec2(-.041,.003),vec2(.342,.137));
  float slit=front*cloudLobe(q,vec2(-.036,.001),vec2(.316,.051));
  // A second, lower bank crosses the opening. Narrow fractures catch
  // direct sun where the two layers separate, scattering into the shadow.
  vec2 billow=vec2(ray.x+.41*ray.z,.92*ray.y-.22*ray.z)/cloudScale;
  vec2 lower=billow*3.88-drift*.68;
  float basePuff=cloudNoise(lower+.14*cl.x);
  float curl=cloudNoise(lower*2.91+.28*basePuff+.33);
  float wisp=detail>.55?cloudNoise(lower*6.4+.23*curl+.036*cl.z):.5+cl.z;
  float fluff=basePuff+.55*curl+.27*wisp-.91;
  float cover=.757+1.52*cl.x+.216*cl.y+.137*cl.z+.28*folds+.73*fluff;
  // At night look through a small moving break in the bank. The
  // cloud below the moon scatters cool light, with no solar shaft pass.
  float lunar=smoothstep(.0,.84,night);
  vec3 flashLight=skyFlash(ray,source,haloAir,clamp(1.-cover,0.,1.));
  vec3 moonlit=vec3(0.);
  if(lunar>0.){
    float radius=length(ray-source);
    float elevation=smoothstep(.025,.102,source.y);
    float opening=front*exp(-dot(p,p)*69.)*elevation;
    float obscured=max(0.,cover-.93*opening)*cloudDepth;
    float thin=exp(-2.25*obscured);
    vec3 tint=vec3(.62,.85,1.19)*sun;
    vec3 shelfLight=shadow*(.65+.84*thin+.3*curl);
    moonlit=mix(mistLight(dot(ray,source))*.54,shelfLight,height);
    float corona=exp(-radius*17.)+.105*exp(-radius*4.);
    moonlit+=tint*halo*elevation*(.17+.69*thin)*corona;
    float disc=1.-smoothstep(.014*sunSize,.014*sunSize+.002,radius);
    moonlit+=tint*disc*(.24+.76*thin)*elevation*8.2*(reflectionPass?1.-facetResponse:1.);
    if(lunar>=1.)return moonlit+flashLight;
  }
  // The underside of the nearer shelf eclipses part of the opening.
  // Keep the backlit edge narrower and brighter than the ice around it.
  float shelf=cloudLobe(p+vec2(0.,.31*p.x),vec2(-.056,.012),vec2(.083,.037));
  float curlEdge=fluff+.62*cl.y+.38*cl.z;
  float billows=.62*shelf+.58*curlEdge+.21*cl.x;
  float shade=smoothstep(.26,.47,billows);
  float lining=exp(-33.*abs(billows-.28));
  float edgeLight=exp(-30.*abs(curlEdge+.38*cl.x-.12));
  cover+=.33*front*shelf+.105*shade;
  float thickness=max(0.,cover-.223*slit-.491*breakUp)*cloudDepth;
  float trans=exp(-thickness*6.3);
  // Folded, partially opaque vapour below the bright break. The lit side
  // of each fold has a thin outline facing the upper cloud deck.
  float baseLip=q.y+.019+.037*q.x-.136*cl.x-.04*cl.y;
  float seam=baseLip+.043*(curl-.5)+.024*(wisp-.5);
  float silver=exp(-abs(seam)*154.);
  float occlusion=exp(-34.*abs(seam+.023))*(.25+.75*smoothstep(-.05,.22,curlEdge));
  float pocket=haloAir*exp(-6.8*abs(q.x))*smoothstep(-.29,.14,curlEdge);
  // Blue-grey fill on the dense undersides, warmer light in thin ice.
  vec3 beamTint=sun*vec3(1.11,1.,.831)*smoothstep(.0,.109,light.y)*(1.-smoothstep(.0,.3,night));
  vec3 base=shadow*vec3(.758,.916,.911)*max(.55,1.23-2.93*cl.x-.38*cl.y+.39*folds-.93*fluff);
  vec3 rainLight=overcastTone(vec3(.077,.111,.138),1.1)*(1.-.89*night);
  vec3 energy=mix(rainLight,base,height);
  energy+=beamTint*halo*height*(.271*haloAir+.35*breakUp+.029*front*front)*exp(-thickness*.71);
  energy+=beamTint*halo*height*trans*(.18+1.21*haloAir+4.26*breakUp);
  energy+=beamTint*halo*height*slit*(.199+1.03*lining+1.12*edgeLight)*exp(-1.28*thickness);
  energy*=1.-.73*pocket*occlusion;
  energy+=beamTint*halo*height*silver*pocket*1.37;
  // Air below the break catches a broad fan of sunlight. Project along
  // the sun direction to sample the moving edges of the opening.
  float fall=max(0.,-plane.y);
  float spread=(plane.x+.316*fall)/(1.+1.59*fall);
  vec3 projected=normalize(source+right*spread-up*(.019+.073*fall));
  vec2 shaft=vec2(projected.x+.41*projected.z,.92*projected.y-.22*projected.z);
  shaft=shaft*(3.88/cloudScale)-drift*.68;
  float gate=textureLod(field,shaft+.106*cl.x,1.55+9.*fall).a;
  float beam=detail>.55?.79*gate+.21*textureLod(field,shaft*2.91+.28*gate+.33,2.1+9.*fall).a:gate;
  float shafts=1.-smoothstep(.34,.624,beam+.062*fluff);
  float fan=front*smoothstep(-.024,.059,-plane.y)*(1.-smoothstep(.14,.36,fall));
  fan*=exp(-11.8*spread*spread*frontShape.y);
  float plume=cloudLobe(q,vec2(.17,-.089),vec2(.147,.057));
  vec3 hazeTint=mix(vec3(.723,.85,1.),vec3(1.),smoothstep(-.133,-.025,q.y));
  float transmitted=(.076+.224*shafts)*(1.-.60*plume);
  energy+=mist*beamTint*halo*fan*hazeTint*transmitted;
  energy+=mist*beamTint*halo*front*cloudLobe(p,vec2(.019,-.156),vec2(.107,.036))*.072;
  return mix(.86*energy,moonlit,lunar)+flashLight;
}
vec3 naturalSky(vec3 ray){
  float g=dusk(),film=cinema(),y=max(0.,ray.y);
  vec3 source=underFront();
  float d=length(source-ray),s=max(.0,dot(ray,source));
  float showerCover=rainCover()*(1.-storm);
  vec3 sun=seaSun()*intensity*(1.-.67*showerCover);
  vec2 drift=deckDrift();
  vec2 uv=deckUV(ray,eye);
  vec3 shadow=mix(vec3(.158,.226,.315),vec3(.049,.038,.048),g);
  shadow=overcastTone(mix(shadow,vec3(.016,.026,.04),storm),.31);
  shadow=mix(shadow,vec3(.002,.0036,.0085),night);
#ifdef UNDAVELL_FULL_FRONT
  return stormCeiling(ray,source,sun,drift,uv,shadow);
#else
  float bank=rainBank(film),coverage=bankCover(cloudDepth);
  // A full offshore front replaces the fair-weather volume. Avoid
  // evaluating two entire skies in both the camera and mirror passes.
  if(offshore&&bank*coverage>=1.)return stormCeiling(ray,source,sun,drift,uv,shadow);
  vec3 air=mistLight(s);
  vec3 blue=mix(skyTop*skyTop,mix(vec3(.087,.133,.205),vec3(.088,.079,.083),film),.78*g);
  blue=overcastTone(mix(blue,vec3(.022,.04,.068),storm),.48);
  blue=mix(blue,vec3(.117,.169,.217),showerCover);
  blue=mix(blue,vec3(.002,.006,.016)+skyTop*.008,night);
  vec3 sky=mix(air,blue,1.-exp(-y*(4.3+g*2.)));
  float high=veilNoise(uv,drift);
  sky+=sun*(.02+.28*exp(-d*4.))*high*clouds;
  if(night>0.){
    vec2 cell=ray.xz/(1.02+y)*510.;
    float star=smoothstep(.982,.999,hash(floor(cell)))*(1.-smoothstep(.02,.42,length(fract(cell)-.5)));
    sky+=vec3(.77,.86,1.)*stars*star*night*smoothstep(.025,.2,y)*.75*(1.-rainCover());
  }
  mat2 turn=mat2(.81,.58,-.58,.81);
  vec2 p=cloudCoordinate(uv-drift,g);
  float h=vaporMap(p);
  vec2 toLight=turn*(source.xz-uv*source.y*5.8*cloudScale);
  float shade=vaporMap(p+.068*toLight);
  float farShade=grain(p+.147*toLight);
  float opening=cloudOpening(d);
  float mass=deckDensity(h,high,opening,g,film,showerCover,cloudDepth);
  float cover=deckCover(mass,y,cloudDepth);
  float edge=exp(-max(0.,mass)*13.);
  float lit=clamp(.54+4.1*(h-shade)+1.18*(h-farShade)-mass*1.62,0.,1.);
  float haloAir=exp(-d*3.2*sqrt(frontShape.y));
  vec3 cloud=shadow*(.48+.65*lit+.52*high);
  cloud+=sun*(.09+.63*haloAir)*(.19+.81*lit)*edge;
  cloud+=sun*lit*lit*(.61+.41*haloAir)*(1.-.83*storm)*(.56+.44*edge);
  cloud+=sun*pow(max(0.,lit),3.)*.71*haloAir;
  sky=mix(sky,cloud,cover);
  float transmit=(1.-cover*(1.-edge*.47))*(1.-.62*showerCover);
  if(y>.012&&y<.65&&clouds>0.&&cloudDepth>0.&&cloudTower>0.&&cloudKind!=1.){
    vec4 bank=cumulus(ray,source,sun,drift,g,film,d);
    float mixIn=smoothstep(.01,.235,clouds)*smoothstep(.013,.068,y)*(.93-.71*storm);
    sky=sky*(1.-mixIn*bank.a)+bank.rgb*mixIn;
    transmit*=1.-mixIn*bank.a;
  }
  // Slanted veil of distant rain breaks the seam between sky and sea.
  float curtain=grain(ray.xz*vec2(1.45,1.19)+y*.19-drift*.6);
  float shaft=smoothstep(.26,.7,curtain)*exp(-y*6.);
  sky=mix(sky,air,(.65*haze+.38*storm*shaft)*exp(-y*9.));
  sky+=sun*halo*(haloAir*(.17+.46*g+.25*storm)*(.32+.68*transmit)+.045*pow(s,9.));
  sky+=sun*storm*opening*transmit*(.33+.31*curtain)*(1.-night*film);
  sky+=bloom*sun*(.49+.81*g)*exp(-d*5.1)*transmit*halo;
  vec3 backlight=mix(vec3(1.,.87,.67),vec3(.81,.89,1.),storm);
  sky+=bloom*backlight*intensity*(.67*g+.18*storm)*exp(-d*4.6)*(.23+.77*transmit)*halo*(1.-night);
  sky+=sun*(7.*exp(-d*24.)+.82*exp(-d*6.))*transmit*(1.-storm*.87)*halo;
  float radius=(.011+.005*night)*sunSize;
  float disc=1.-smoothstep(radius,radius+max(.001,.64*fwidth(d)),d);
  // On the natural surface integrate the direct disc once in slope
  // space. Retain the diffuse halo and sky in the reflected radiance.
  float lunarBank=!offshore&&detailedWater?film*night*storm:0.;
  float moonBreak=lunarBank*smoothstep(.034,.15,source.y)*smoothstep(.21,.72,lit+.18*high);
  sky+=sun*disc*(15.+night*8.)*((1.-storm)*transmit+.21*moonBreak)*(reflectionPass?1.-facetResponse:1.);
  sky+=sun*halo*moonBreak*exp(-d*17.)*.45;
  sky+=skyFlash(ray,source,opening,lit);
  sky+=vec3(1.,.971,.84)*mist*storm*film*opening*(.15+.36*transmit)*halo*intensity*(1.-night);
  // Fade the sky to the same in-scattered light as the distant sea.
  vec3 veilLight=air+storm*film*intensity*halo*exp((s-1.)*13.*frontShape.y)*vec3(.31,.294,.23)*(1.-night);
  sky=mix(sky,veilLight,min(1.,storm*mist*exp(-y*52.*frontShape.w)));
  // The bright break is behind a closer deck of rain, with a low
  // dark lip. Its softened edge is present in the reflection capture
  // as well as the visible sky. Keep lightning and the dry sky intact.
  if(bank>0.){
    float edgeLift=smoothstep(.008,.245,y+.083*(high-.5)+.12*(curtain-.5));
    float density=mix(.94,.36,edgeLift)*(.75+.42*h);
    float luma=dot(sky,vec3(.2126,.7152,.0722));
    vec3 filtered=sky/(1.+density*3.65*luma);
    filtered+=shadow*(.45+.36*high)*(.47+.53*lit)*(1.-.8*night);
    if(offshore&&coverage>0.){
      vec3 ceiling=stormCeiling(ray,source,sun,drift,uv,shadow);
      filtered=mix(filtered,ceiling,coverage);
    }
    sky=mix(sky,filtered,bank);
  }
  return sky;
#endif
}
vec3 seaSky(vec3 ray){
  // Uniform branches avoid a volumetric march in the illustrated preset,
  // or any illustration work in the photographic and game presets.
  float pigment=externalLight?0.:ink;
  vec3 sky=vec3(0.);
  if(pigment<1.)sky=naturalSky(ray);
  if(pigment>0.)sky=mix(sky,drawnSky(ray),pigment);
  if(gameFinish>0.&&!externalLight){
    // Light the air around a high sun even when the disc is above the frame.
    float forwardLight=pow(max(0.,dot(ray,light)),5.);
    float lift=gameFinish*(1.-night)*(1.-storm)*(1.-rainCover())*intensity;
    sky+=seaSun()*lift*forwardLight*(.048+.135*halo);
    sky=mix(sky,sky*vec3(.81,1.03,1.16),lift*.48*(1.-dusk()));
  }
  if(gameStyle>0.&&!externalLight){
    float y=clamp(ray.y,0.,1.);
    // A softly painted horizon keeps small game objects legible.
    vec3 airy=mix(vec3(.94,1.35,1.14),mix(skyTop*skyTop,vec3(.023,.34,.74),.56),smoothstep(.0,.46,y));
    float sun=pow(max(0.,dot(ray,light)),18.);
    airy+=sunTint()*sun*intensity*.38;
    sky=mix(sky,airy,gameStyle*.68*(1.-dusk())*(1.-night)*(1.-.87*weather())*(1.-rainCover()));
    // Keep the opening under a squall luminous but distinct from a
    // lightning discharge. Compress only radiance above the cloud deck.
    float dim=gameStyle*storm*rainCover()*(1.-smoothstep(.0,.18,bolt));
    vec3 hot=max(vec3(0.),sky-.16);
    vec3 diffuse=sky-hot+hot/(1.+2.75*hot);
    sky=mix(sky,diffuse*vec3(.79,.91,1.),dim);
  }
  return sky;
}
`
export const mediumGLSL=`
uniform float absorbRed,absorbGreen,absorbBlue,scatterPower;
uniform float ior,fresnelPower,mirrorWarp,glintLimit;
uniform float breakBias,foamScale,foamEdge,foamCover;
uniform vec3 scatterTint,mirrorTint,glintTint,shadowTint,lightTint;
uniform float iridescence,filmWidth;

// One homogeneous layer along the refracted eye ray. Extinction is the
// sum of absorption per colour and scattering, in inverse world metres.
// Only the amount scattered toward the eye replaces lost radiance.
struct Medium {
  vec3 through;
  vec3 scatter;
  float clear;
};
bool clearMedium(){
  return absorbRed+absorbGreen+absorbBlue+scatterPower==0.;
}
Medium columnMedium(float metres,float incident){
  if(clearMedium())return Medium(vec3(1.),vec3(0.),1.);
  vec3 rate=vec3(absorbRed,absorbGreen,absorbBlue)+scatterPower;
  vec3 transmittance=exp(-rate*max(metres,.0));
  vec3 weight=(1.-transmittance)*(scatterPower/max(rate,vec3(.000001)));
  vec3 source=scatterTint*scatterTint*mix(vec3(.34),sunTint(),.66);
  source*=max(0.,incident)*(.24+.76*intensity)*(1.-.43*weather());
  // Transparent host compositing has one alpha channel. Approximate
  // the loss of transmitted terrain detail by luminance, not by red.
  return Medium(transmittance,weight*source,dot(transmittance,vec3(.2126,.7152,.0722)));
}
vec3 filterBody(vec3 pigment,Medium water){
  // Game and inland colours are already in display space. Operate on
  // approximate radiance here, and leave the offshore HDR pass linear.
  if(clearMedium())return pigment;
  vec3 positive=max(pigment,vec3(0.));
  return sqrt(positive*positive*water.through+water.scatter);
}
float waterFresnel(float facing,float powerScale){
  // Retain the reference water endpoint used by saved looks.
  float ratio=(ior-1.)/(ior+1.);
  float base=ior==1.333?.0204:ratio*ratio;
  return base+(1.-base)*pow(clamp(1.-facing,.0,1.),fresnelPower*powerScale);
}
vec3 mirrorRay(vec3 v,vec3 n){
  if(mirrorWarp==1.)return reflect(-v,n);
  vec3 normal=normalize(vec3(n.x*mirrorWarp,max(.001,n.y),n.z*mirrorWarp));
  return reflect(-v,normal);
}
float limitGlint(float highlight){
  return highlight/(1.+glintLimit*max(.0,highlight));
}
// Preserve no-foam and full-foam endpoints as the edge is hardened.
// Above one the smooth shoulder remains continuous at both limits.
float bubbleEdge(float foamAmount){
  if(foamEdge==1.)return foamAmount;
  float a=clamp(foamAmount,0.,1.);
  if(foamEdge<1.)return a/mix(foamEdge,1.,a);
  float radius=.5/foamEdge;
  return mix(a,smoothstep(.5-radius,.5+radius,a),min(1.,foamEdge-1.));
}
vec3 surfaceFinish(vec3 display,float facing,float reflectionWeight,float ripple,float fog){
  // A spatially varying thin film. Integrate away rapid hue shifts as
  // the projected thickness approaches one cycle per pixel. No extra
  // texture or screen-space overlay, and no cosine work when disabled.
  if(iridescence>0.&&reflection>0.){
    float inside=sqrt(max(0.,1.-(1.-facing*facing)/2.1025));
    float phase=filmWidth*(.66+.47*ripple)*inside;
    float resolved=1.-smoothstep(.035,.21,fwidth(phase));
    vec3 response=.5+.5*cos(phase*vec3(14.36,16.78,20.12));
    float power=iridescence*resolved*min(1.,.35*reflection+1.45*reflectionWeight);
    display*=mix(vec3(1.),.31+1.41*response,power*(1.-fog));
  }
  float y=dot(display,vec3(.2126,.7152,.0722));
  vec3 split=mix(shadowTint,lightTint,smoothstep(.07,.83,y));
  return display*mix(split,vec3(1.),fog);
}
`
// Fourteen stations are centred two metres apart on the reference hull.
// The two sides have distinct wet edges in a beam sea. A scaled host hull
// passes coordinates in the same reference frame as the wake.
export const waterlineGLSL=`
uniform vec4 contactProfile[14];
uniform vec2 contactVelocity[14];
uniform float profileAmount;
vec3 contactLevel(float across,float along){
  float at=clamp(.5*(along+13.),0.,13.);
  int station=min(12,int(at));
  float f=at-float(station);
  vec4 row=mix(contactProfile[station],contactProfile[station+1],f);
  vec2 speed=mix(contactVelocity[station],contactVelocity[station+1],f);
  return mix(vec3(row.xz,speed.x),vec3(row.yw,speed.y),smoothstep(-.35,.35,across));
}
// Share the model's station table with the water and spray programs.
// Include the flared topsides and the curved end of the stem.
float hullBreadth(float z,float y){
  const float beam[14]=float[14](${halfBeam.join(',')});
  float bow=clamp(z/14.25,0.,1.);
  float above=max(0.,y-1.05);
  z-=.255*above*bow*bow*bow*bow;
  float at=clamp(.5*(z+13.),0.,13.);
  int i=min(12,int(at));
  float w=mix(beam[i],beam[i+1],at-float(i));
  if(z< -13.)w=mix(w,3.59,clamp((-z-13.)*.8,0.,1.));
  if(z>13.)w=mix(w,.97,clamp((z-13.)/.7,0.,1.));
  if(z>13.7)w=mix(w,.04,clamp((z-13.7)/.55,0.,1.));
  float flare=min(1.,w)*(.11+.51*bow*bow);
  return w*(1.-.09*clamp((1.05-y)/1.55,0.,1.))+flare*min(1.,above/(2.12+.64*bow*bow));
}
`
export const surfaces=mediumGLSL+waterlineGLSL+`
uniform mat3 basis;
uniform float kelvinWake,wakeGlow,wakeNight,wakeFoam,wakeSplit,turnRate,roughness,waterContrast,waterChroma,shoreTransparency,shoreFoam;
uniform float brushScale,brushFlow,paintBreaks,rmsSlope;
uniform vec3 foamTint;
uniform vec3 crestTint;
uniform float crestMix,glintBreakup,glintScatter;
uniform vec4 fftRidge;
uniform float foamLife,crestLight,streaks,current,shipSpeed,wakeScale,microDetail,draft;
uniform float detail,grainScale,rippleSpeed,gustiness,glintExposure;
uniform float currentTurn,gustScale,rippleFilter,windGrain,rippleCoupling,distantWaves,foamCarry,slopeMask,skySoftness,foamTransport;
#ifdef UNDAVELL_CROSS_RIPPLES
uniform float crossRipples;
#else
const float crossRipples=0.;
#endif
vec2 surfaceAdvection(){
  // The current direction is relative to the wind, just as in spectrum().
  float turn=radians(currentTurn);
  return t*current*(wind*cos(turn)+vec2(wind.y,-wind.x)*sin(turn));
}
#ifdef UNDAVELL_DISPERSION
uniform highp sampler3D windBand;
uniform float rippleDispersion;
#else
uniform sampler2D windBand;
#endif
#ifdef UNDAVELL_ZONES
// Zones are projected in world XZ, while their moving detail is attached
// to the displaced surface parcel. No change to the wave or buoyancy field.
uniform int zoneCount;
uniform vec4 zonePath[8],zoneParams[8],zoneColor[8],zoneSurface[8],zoneTail[8];
struct ZonePaint {
  vec4 dye;
  vec2 ripple;
  float textureGain;
  float bubbles;
  float sheen;
};
ZonePaint painted;

// Offset each successive window into a different region of the periodic
// atlas. Two windows overlap, with zero value and velocity at each cut.
// Filtering along the current keeps the streaks aligned even in bends,
// without rotating world UVs as overlapping currents change direction.
vec4 flowWindow(vec2 origin,vec2 velocity,float age,float index,float lod){
  vec2 tile=fract(index*vec2(.75487767,.5698403));
  vec2 p=origin-velocity*(age*2.6);
  vec4 eddy=textureLod(field,p*.063+tile,max(0.,lod-1.5));
  vec2 uv=p*.213+tile.yx+.091*(eddy.rg-.5);
  vec4 filament=textureLod(field,uv,lod);
  if(detail>.5){
    vec2 slip=.021*velocity;
    filament=.46*filament+.27*(textureLod(field,uv+slip,lod)+textureLod(field,uv-slip,lod));
  }
  vec2 tilt=.62*(eddy.rg-.5)+.75*(filament.rg-.5);
  float lace=.43*eddy.a+.57*filament.a+.21*filament.b+.13*eddy.b;
  return vec4(tilt,lace,filament.b+.27*eddy.a);
}
float channelOffset(vec2 slope,float f){
  return f*(1.-f)*mix(slope.x,-slope.y,f);
}
float channelSlope(vec2 slope,float f){
  return slope.x+f*(3.*(slope.x+slope.y)*f-4.*slope.x-2.*slope.y);
}
ZonePaint sampleZones(vec2 p){
  ZonePaint layer=ZonePaint(vec4(0.),vec2(0.),1.,0.,0.);
  if(areaId==3.||zoneCount==0)return layer;
  vec2 velocity=vec2(0.);
  float froth=0.;
  for(int i=0;i<8;i++){
    if(i>=zoneCount)break;
    vec4 path=zonePath[i],params=zoneParams[i];
    vec2 ab=path.zw-path.xy,ap=p-path.xy;
    float length2=max(.00000001,dot(ab,ab));
      vec4 tail=zoneTail[i];
      float along=dot(ap,ab)/length2;
      float f=clamp(along,0.,1.);
      vec2 d=ap-ab*f;
      if(dot(d,d)>=tail.z*tail.z)continue;
      vec2 bends=zoneSurface[i].zw;
      vec2 direction=ab;
      if(any(notEqual(bends,vec2(0.)))){
        vec2 side=vec2(-ab.y,ab.x);
        float lateral=dot(ap,side)/length2;
        float k=channelSlope(bends,f);
        f=clamp(f+(along-f+(lateral-channelOffset(bends,f))*k)/(1.+k*k),0.,1.);
        d=ap-ab*f-side*channelOffset(bends,f);
        float end=step(.5,along);
        vec2 cap=ap-ab*end;
        if(dot(cap,cap)<dot(d,d)){f=end;d=cap;}
        direction+=side*channelSlope(bends,f);
      }
      vec2 profile=mix(params.xw,tail.xy,f);
      if(dot(d,d)>=profile.x*profile.x)continue;
      float weight=params.z*(1.-smoothstep(1.-params.y,1.,length(d)/profile.x));
      velocity=mix(velocity,normalize(direction)*profile.y,weight);
    layer.textureGain=mix(layer.textureGain,zoneSurface[i].x,weight);
    froth=mix(froth,zoneSurface[i].y,weight);
    layer.dye=mix(layer.dye,vec4(zoneColor[i].rgb,1.),weight*zoneColor[i].a);
  }
  // Derivatives before divergent control flow keep the footprint valid at
  // capsule edges. All conditional texture reads use explicit mip levels.
  vec2 dx=dFdx(parcel),dy=dFdy(parcel);
  float pixel=sqrt(max(dot(dx,dx),dot(dy,dy)));
  float speed=length(velocity);
  if(speed<.00001&&froth<=0.)return layer;
  float phase=t/2.6;
  float a=fract(phase),b=fract(phase+.5);
  float blend=smoothstep(0.,.5,abs(a-.5));
  vec2 origin=parcel+.21*vec2(tangentX.y,tangentZ.y);
  float lod=clamp(log2(max(1.,109.*pixel)),.0,8.);
  vec4 one=flowWindow(origin,velocity,a-.5,floor(phase)*2.,lod);
  vec4 two=flowWindow(origin,velocity,b-.5,floor(phase+.5)*2.-1.,lod);
  vec4 fieldFlow=mix(one,two,blend);
  float resolved=1.-smoothstep(.10,.72,pixel);
  float motion=smoothstep(.0,.65,speed)*resolved;
  layer.ripple=fieldFlow.xy*motion*.49;
  float curl=dot(fieldFlow.xy,velocity/max(.1,speed));
  layer.sheen=motion*curl;
  float crest=clamp(.37+1.7*compression+.21*pos.y,0.,1.);
  float flecks=smoothstep(.22,.75,fieldFlow.w+.18*crest);
  float strands=smoothstep(.48,.72,fieldFlow.z+.12*crest+.11*curl);
  layer.bubbles=froth*(.76*strands+.24*flecks)*(.41+.69*flecks+.15*crest)*(.25+.75*resolved);
  return layer;
}
vec3 zoneFinish(vec3 color,float sun,float reflectionWeight,float fog){
  float luma=dot(color,vec3(.22,.68,.10));
  float front=plain?1.:(.32+.68*sun)*(.61+.39*intensity)*(1.-.37*weather());
  vec3 illumination=plain?vec3(1.):mix(vec3(1.),sunTint(),.45)*irradiance*front*mix(1.,.34,night);
  float retain=1.-.72*smoothstep(.41,.93,luma);
  retain*=1.-.43*reflectionWeight;
  vec3 pigment=painted.dye.rgb*(.27*illumination+min(.94,luma*1.32));
  vec3 treated=color*(1.-retain*painted.dye.a)+retain*pigment;
  // Illustrated and Game surfaces suppress normal-driven specular; carry
  // the moving fine ridges into their brighter contour language too.
  float illustration=max(ink,gameStyle);
  float shine=painted.sheen*painted.textureGain*ripples;
  treated+=illumination*shine*(.045+.29*illustration);
  float foamAmount=bubbleEdge(painted.bubbles);
  float cut=smoothstep(.18,.33,foamAmount);
  foamAmount=mix(foamAmount,.21*foamAmount+.79*cut,illustration);
  vec3 froth=foamTint*(.8*illumination+.2*min(1.,luma*1.86));
  treated=mix(treated,froth,clamp(foamAmount*foamCover,0.,.99));
  return mix(treated,color,clamp(fog,0.,1.));
}
#endif
// The long axis of a grazing pixel can span several waves looking upwind
// and much less than one across the crests. Project its two edges onto
// the phase direction. Keep a finite width for the spread of the packet.
vec3 windPixel;
// Phase speed is twice group speed in deep water. Use the local linear
// approximation to dispersion in each narrow band, not one sliding decal.
vec4 windSlope(vec2 p,float span,float clock,float footprint,vec2 axis,float phase){
  mat2 rot=mat2(axis.x,-axis.y,axis.y,axis.x);
  float k=106.81415/span;
  float travel=.5*sqrt(9.81/k)*clock;
  vec2 uv=(rot*p-vec2(0.,travel))/span;
  float angle=travel*k+phase;
  vec2 phaseDir=vec2(-axis.y,axis.x);
  float along=dot(windPixel.xy,phaseDir);
  float projected=sqrt(.13*windPixel.z+.87*along*along);
  footprint=mix(footprint,max(.61*footprint,.67*projected),windGrain);
  float lod=clamp(log2(max(1.,128.*footprint/span)),0.,6.);
#ifdef UNDAVELL_DISPERSION
  // The moving lookup advances k_parallel, the quadrature rotation
  // advances k0. The volume corrects each mode toward sqrt(g*|k|).
  float cycles=travel*k*(1./3.14159265);
  vec4 waveset=textureLod(windBand,vec3(uv,(.5+cycles*rippleDispersion)/32.),lod)-.5;
#else
  vec4 waveset=textureLod(windBand,uv,lod)-.5;
#endif
  // The quadrature pair also provides the rate of change of the
  // carrier slope, without a second fetch or any frame history.
  vec2 cs=vec2(cos(angle),sin(angle));
  mat2 pair=transpose(rot)*mat2(waveset.xy,waveset.zw);
  return vec4(pair*cs,(pair*vec2(-cs.y,cs.x))*sqrt(9.81*k));
}
uniform vec4 wakeFrame;
// Anti-aliased palette transitions with a progressively continuous result
// as the projected bands approach the size of a pixel.
float printBand(float tone,float count){
  float w=clamp(.57*fwidth(tone)*count,.032,.5);
  float x=tone*count;
  return (floor(x)+smoothstep(.5-w,.5+w,fract(x)))/count;
}
float brushEdge(float value,float threshold){
  float w=clamp(.54*fwidth(value),.009,.19);
  return smoothstep(threshold-w,threshold+w,value);
}
${gameWater}
`

// Keep this optional filter out of the default program and its register budget.
export const softMirror=`  // Widen the existing mirror footprint over many distant facets. The
  // near field keeps local reflections and the direct solar lobe stays sharp.
  float vault=skySoftness*(1.-smoothstep(.22,.82,facingWave));
  float diffuseSky=vault*smoothstep(4.,24.,dist)*(.65+.35*surfaceBlur);
  // A fixed mip index changes the angular width with canvas resolution.
  // Filter over the same fraction of the capture at every quality tier.
  float skyFootprint=log2(max(1.,.18*min(span.x,span.y)));
  lod+=diffuseSky*max(0.,skyFootprint-lod);
`
export const softLobe=`  if(vault>0.&&reflection>0.){
    // Filter grazing visibility over a broader lobe and average part of
    // the Fresnel term on the underlying swell, preserving crest contrast.
    float meanCos=clamp(dot(normalize(cross(tangentZ,tangentX)),v),.0,1.);
    float spread=.12+.26*surfaceBlur+.12*missing;
    float visibleSky=smoothstep(-spread,spread,r.y)*smoothstep(-.12,.18,facing);
    float broad=waterFresnel(mix(facing,meanCos,.48),1.)*(.18+.82*visibleSky);
    // Scattered sky radiance is broad and dimmer than the specular peak.
    // Retain the sheltered-slope response, especially in the troughs.
    float integrated=.38*reflectionWeight+.35*clamp(reflection*broad,0.,.98);
    reflectionWeight=mix(reflectionWeight,integrated,vault);
  }
`
// Only the offshore fragment consumes the spectral light and hull functions.
export const offshoreFinish=`
vec4 openSea(vec2 p,vec3 v,float dist,vec2 slope,vec2 a,vec2 b,float rings,float column,vec4 washField){
  float g=dusk(),film=cinema(),facingWave=clamp(v.y,.01,1.);
  // A saved finish must reproduce the same horizon without its preset label.
  float naturalWeight=(1.-film)*(1.-gameStyle)*(1.-ink);
#ifdef UNDAVELL_FACET_LIGHT
  const float response=1.;
#else
  float response=facetResponse;
#endif
  // The bright opening under a storm bank is also the light reflected
  // by the facets. A supplied scene always keeps its own directional light.
  float gapLight=externalLight?0.:film*smoothstep(.41,.96,storm)*smoothstep(.0,.11,light.y)*(1.-smoothstep(.0,.3,night));
  vec3 source=normalize(mix(underFront(),light,response*(1.-film)));
  vec2 side=vec2(wind.y,-wind.x);
  vec2 breeze=t*wind;
  vec2 q=parcel-surfaceAdvection();
  vec2 lane=vec2(dot(q,side),dot(q,wind));
  float clock=t*rippleSpeed*sqrt(gravity/(9.81*grainScale));
  vec2 tailwind=clock*wind;
  // Wind streaks change the local slope distribution. The broad patch
  // and the shorter crosswind strand do not share a tile or velocity.
  vec2 fetch=(lane*vec2(.017,.0083)-vec2(.003,.009)*t)/gustScale;
  vec4 gust=texture(field,fetch+vec2(.3,.27));
  float streak=grain((lane*vec2(.064,.024)-vec2(-.004,.026)*t)/sqrt(gustScale)+.125*gust.rg);
  float slick=smoothstep(.34,.66,.61*gust.a+.39*streak);
  float leeward=smoothstep(-.13,.19,dot(vec2(tangentX.y,tangentZ.y),wind));
  float fold=clamp(.32+compression*2.43+pos.y*.15,0.,1.);
  vec2 detailPos=q/grainScale;
  vec2 packet=micro(detailPos*.028-tailwind*.043);
  vec2 chop=micro(detailPos*vec2(.84,1.73)+.066*a-tailwind*.21);
  float amplitude=clamp(.88+gustiness*(slick-.5)*.86+.44*(fold-.32)+.2*(leeward-.5),.26,1.74);
  // The short wind sea has several crossing directions. Separate the
  // slowly travelling wave packets from the faster, fine surface slopes.
  vec2 dx=dFdx(lane),dy=dFdy(lane);
  float minor=sqrt(min(dot(dx,dx),dot(dy,dy)));
  float major=sqrt(max(dot(dx,dx),dot(dy,dy)));
  // A grazing pixel spans a long strip of sea. Filter across part of
  // that strip, then transfer the lost slope energy to broader specular.
  // Increase the weight of the long axis where one pixel sees a long
  // strip of water. The same footprint sets ripple mip levels and feeds
  // unresolved slope energy to the sun lobe. Head-on views stay sharp.
  float footprintM=max(minor,major*mix(mix(.125,.225,response),1.,rippleFilter));
  float footprint=footprintM/grainScale;
  vec2 longEdge=(dot(dx,dx)>dot(dy,dy)?dx:dy)/grainScale;
  windPixel=vec3(longEdge,dot(longEdge,longEdge));
  float farDetail=smoothstep(.06,.66,footprint);
  float windDetail=1.-response*farDetail;
  float fineDetail=1.-response*smoothstep(.041,.29,footprint);
  // Return the high-frequency part of the gravity-wave slope using
  // the same wave numbers and phases as the displaced mesh. The slope
  // bandwidth also decays where a pixel spans more than half a cycle.
  vec2 waveSlope=vec2(0.);
  vec2 pixelU=dFdx(parcel),pixelV=dFdy(parcel);
  float meshRange=length(vec3(parcel-eye.xz,eye.y));
  if(meshRange*waves[22].z>69.)for(int i=9;i<23;i++){
    vec4 w=waves[i];
    if(meshRange*w.z<=69.)continue;
    vec2 grad=w.xy*w.z;
    float spanRad=max(abs(dot(pixelU,grad)),abs(dot(pixelV,grad)));
    if(spanRad>=3.1)continue;
    float blend=smoothstep(69.,151.,meshRange*w.z)*(1.-smoothstep(.68,3.1,spanRad));
    float phase=dot(grad,parcel)+phases[i].y-t*phases[i].x;
    float corner=0.;
    if(ridgePinch>0.&&i<15)corner=shoulderProfile(i,sin(phase)).y*(1.-smoothstep(.12,.8,spanRad));
    waveSlope+=grad*(w.w*blend*cos(phase)*(1.+corner));
  }
  lane/=grainScale;
  float capLod=clamp(log2(max(1.,99.*footprintM/grainScale)),.18,5.5);
  // Bend wave packets in the moving parcel frame. The small transverse
  // component and the independent middle band split extended parallel rows.
  vec2 warp=gustiness*(.48*(gust.rg-.5)+.17*packet);
  warp+=response*gustiness*(.42*packet.yx+.27*vec2(streak-.5,leeward-.5));
  vec2 coord=lane+warp;
  vec4 largeBand=windSlope(coord,mix(17.83,20.31,response),clock,footprint,
    mix(vec2(.978,.209),vec2(.933,.360),response),.87);
  // Invert the short carrier's orbital offset to gather the next scale
  // into its crests. The mesh already transports the long-wave parcel.
  // The slope of a narrow band divided by its wavenumber gives metres.
  float link=rippleCoupling*windDetail*min(1.,ripples*microDetail);
  vec2 orbital=link*.17*largeBand.xy;
  vec4 middleBand=windSlope(lane-orbital+.38*warp+vec2(4.,1.8),mix(8.14,9.07,response),clock,footprint,
    mix(vec2(.908,-.419),vec2(.762,-.648),response),3.66);
  vec2 ripplesA=largeBand.xy,ripplesB=middleBand.xy;
  vec2 riding=lane-orbital-link*.076*middleBand.xy;
  vec4 fineBand=windSlope(riding+.14*warp+vec2(.98,.07),3.47,clock,footprint,
    mix(vec2(.864,.503),vec2(.996,.089),response),1.41);
  vec2 fine=fineBand.xy;
  if(detail>.5)fine+=.52*windSlope(riding+.085*warp,1.63,clock,footprintM/grainScale,vec2(.831,-.556),2.56).xy;
  // Narrow, wind-aligned wrinkles on the moving face. Keep their parcel
  // coordinates independent of screen resolution. Suppress subpixel
  // wavelengths before they turn into light dots at grazing angles.
  vec4 grainBand=vec4(0.);
  if(windGrain>0.&&footprint<.075){
    vec2 fineParcel=riding+.042*warp-.012*link*fine;
    vec4 comb=windSlope(fineParcel,1.06,clock,footprint,vec2(.988,-.154),1.86);
    float amount=windGrain*(1.-smoothstep(.013,.075,footprint))*(.64+.46*slick+.19*leeward);
    if(detail>.5&&footprint<.039)
      comb+=.61*(1.-smoothstep(.008,.039,footprint))*windSlope(fineParcel+.019*warp,.63,clock,footprint,vec2(.764,.645),4.96);
    // A sheltered ripple still carries some roughness. Applying both the
    // gust and windward gains at full strength leaves polished hollows.
    grainBand=amount*comb;
  }
  // Short wind waves approach at two oblique angles. The wave packet
  // travels with the displaced parcel. Filter these bands separately
  // from the long waves and include their velocity in the sun footprint.
  vec4 crossWind=vec4(0.);
#ifdef UNDAVELL_CROSS_RIPPLES
  if(crossRipples>0.&&(footprint<.32||response<1.)){
    float fan=crossRipples*(.68+.63*slick+.19*leeward);
    vec2 shear=vec2(largeBand.x+middleBand.y,largeBand.y-middleBand.x);
    vec2 uv=riding+.092*warp+.16*shear;
    vec4 crestA=windSlope(uv,5.31,clock,footprint,vec2(.484,.875),4.77);
    vec4 crestB=windSlope(riding+.064*warp-.11*shear,3.93,clock,footprint,vec2(.501,-.865),.71);
    crossWind=(crestA+.82*crestB)*fan*(1.-smoothstep(.048,.32,footprint));
    if(detail>.5)crossWind+=.64*fan*fineDetail*windSlope(riding+.041*warp,2.17,clock,footprint,vec2(.292,.956),3.14);
  }
#endif
  // Short crests lean and sharpen on the windward face of the swell.
  // The fine field inherits their motion rather than sliding over it.
  vec2 carrier=windDetail*(.95*ripplesA+.77*ripplesB)+crossWind.xy;
  fine*=fineDetail;
  vec2 flowUV=(lane-.19*carrier)*vec2(.19,.34)+.026*packet-vec2(.009,.081)*clock;
  vec4 rip=textureLod(field,flowUV,capLod);
  vec2 cap=rip.rg-.5;
  float resolved=1.-smoothstep(.22,.95,footprintM);
  mat2 axes=mat2(side,wind);
  float rough=microDetail*ripples*amplitude;
  float windward=clamp(.83+.49*leeward-.73*carrier.y,.55,1.47);
  // The sine component peaks where each carrier converges. Accentuate
  // slender ridges without increasing the gain on the entire face.
  float squeeze=clamp(.138*largeBand.w+.078*middleBand.w,-.34,.42);
  windward*=1.+link*1.65*squeeze;
  carrier*=1.+link*(squeeze-.045);
  grainBand*=inversesqrt(amplitude*windward);
  vec2 small=windward*(.49*fine-.43*resolved*fineDetail*cap+grainBand.xy);
  vec2 tiny=-microDetail*ripples*(axes*(carrier+small));
  vec2 support=amplitude*windDetail*(slope*.42+(.094*packet+.032*chop)*ripples);
#ifdef UNDAVELL_ZONES
  // Change the optical micro-slope and unresolved glint bandwidth only.
  // The low-frequency carrier still lifts a vessel on the same trajectory.
  rough*=painted.textureGain;
  tiny*=painted.textureGain;
  support=painted.textureGain*(support+painted.ripple*ripples*microDetail);
#endif
  float capStrength=mix(.32,.43,response);
  vec2 steep=support+capStrength*amplitude*tiny;
  steep=steep*(1.-.36*min(1.,washField.g))+.14*min(1.,washField.b+washField.a)*packet;
  vec2 tilt=waveSlope-steep;
#ifdef UNDAVELL_FOLD_EDGES
  // Interpolating already-normalized slopes rounds off a sharp edge
  // inside a triangle. Interpolate phase instead and resolve the turn
  // here, integrating over a pixel when many ripples fit inside it.
  vec2 spanPhase=fwidth(foldPhase.xy);
  vec2 turn=foldPhase.xy*inversesqrt(1.+foldPhase.xy*foldPhase.xy+.17*spanPhase*spanPhase);
  vec2 restore=(foldPhase.zw-turn)*(1.-smoothstep(vec2(.10,.041),vec2(.68,.26),vec2(footprintM)));
  vec2 sharpen=foldGradient.xy*restore.x+foldGradient.zw*restore.y;
  tilt+=sharpen;
  // Reconstruct the two moving ridge lines with pixel-wide shoulders.
  // The jump in normal direction is the optical width of each glint.
  vec2 lipBands=vec2(length(foldGradient.xy),length(foldGradient.zw));
  vec2 blade=lipBands*inversesqrt(1.+foldPhase.xy*foldPhase.xy+.32*spanPhase*spanPhase);
  // The fold already carries the live wave energy. A wind lull
  // reduces white water without erasing the edge of a passing swell.
  float rimLight=mix(.88,1.,storm);
  float knife=clamp(2.6*blade.x+2.1*blade.y,0.,1.)*response*rimLight*film;
  float spine=knife*(1.-.58*farDetail);
  float focused=film*rimLight*response*min(1.,fftRidge.z);
#else
  const vec2 sharpen=vec2(0.),lipBands=vec2(0.);
  const float spine=0.,knife=0.,focused=0.;
#endif
  // As the geometry drops short wind waves, keep a pair of broader
  // moving slope distributions in the reflection. Follow the wavelengths
  // and headings of the authored train. Sample in world metres, with
  // a separate pixel footprint from the centimetre-scale ripple filter.
  if(distantWaves>0.&&dist>42.&&rmsSlope>0.){
    // The outer packets are in world metres, with world-space directions.
    windPixel=vec3(axes*longEdge*grainScale,major*major);
    float spreadM=max(minor,.58*major);
    float windTime=t*sqrt(gravity/9.81);
    // Once the wind sea is smaller than a pixel, fill the gap between
    // it and the rollers. Avoid a second copy of the dominant swell.
    float shorter=max(naturalWeight,.82*focused);
    vec2 drifted=q+shorter*gustiness*(2.8*(gust.rg-.5)+.68*packet);
    vec2 outward=vec2(0.);
    for(int i=0;i<2;i++){
      int j=i==0?8:5;
      vec4 carrierWave=waves[j];
      float span=106.81415/max(.001,carrierWave.z);
      span*=mix(1.,i==0?.291:.421,shorter);
      float fade=smoothstep(.21,.59,dist/span)*(1.-smoothstep(.016,.047,spreadM/span));
      if(fade>0.){
        vec2 axis=vec2(carrierWave.y,-carrierWave.x);
        vec4 slopes=windSlope(drifted,span,windTime,spreadM,axis,phases[j].y);
        outward+=slopes.xy*fade*(i==0?.59:.37);
      }
    }
    tilt+=outward*(1.-.16*shorter)*distantWaves*smoothstep(42.,82.,dist)*min(1.5,6.25*rmsSlope)*(.71+.48*slick);
  }
  vec3 n=normalize(cross(tangentZ+vec3(0.,tilt.y,0.),tangentX+vec3(0.,tilt.x,0.)));
  float facing=clamp(dot(n,v),0.,1.);
  vec3 r=reflect(-v,n);
  vec3 reflectedRay=mirrorRay(v,n);
  vec3 probe=normalize(mix(vec3(-v.x,v.y,-v.z),reflectedRay,mix(.82,.973,response)));
  probe.y=.5*(probe.y+sqrt(probe.y*probe.y+.0047));
  vec3 mv=viewDir(vec3(probe.x,-probe.y,probe.z));
  vec2 st=mv.xy/max(.04,mv.z)*.5+.5;
  // The reflection target keeps scene radiance separate from the
  // presentation curve. Occlusion comes from reflected geometry.
  vec2 span=vec2(textureSize(mirror,0));
  float lod=clamp(log2(max(1.,length(fwidth(st)*span)))-1.78+log2(roughness),.25,4.12);
  // Derivative blur removes unresolved reflection noise. A rough
  // surface also broadens the reflection of a still hull at normal view.
  float surfaceBlur=clamp((roughness-.25)*.54+.15*farDetail,0.,1.);
  lod=mix(lod,clamp(.78*lod+1.21*surfaceBlur,.22,4.6),response);
  float seaMask=naturalWeight*response*slopeMask;
  // Integrate the projected footprint of the short waves over the mirror.
  // Reduce aliasing on high-contrast silhouettes without blurring the sun.
  float missing=1.-fineDetail;
  lod+=seaMask*min(1.,rough)*(.55+.92*missing+.84*surfaceBlur);
${softMirror}  vec4 capture=plain||inheritSky||reflection<=0.?vec4(0.,0.,0.,1.):textureLod(mirror,clamp(st,.003,.997),lod);
  vec2 screenEdge=abs(st-.5);
  float lost=smoothstep(mix(.414,.365,film),.5,max(screenEdge.x,screenEdge.y));
  lost=mix(lost,1.,film*(1.-smoothstep(.04,.22,mv.z)));
  vec3 farSky=mix(mistLight(dot(probe,source)),skyTop*skyTop*(1.-night*.94)*(1.-.84*storm),smoothstep(0.,.75,probe.y));
  if(externalLight)farSky=hostColor*hostColor;
  else if(response>0.){
    // Continue the same horizon gradient beyond the mirrored frustum.
    vec3 zenith=mix(skyTop*skyTop,vec3(.087,.133,.205),.78*g);
    zenith=overcastTone(mix(zenith,vec3(.022,.04,.068),storm),.48);
    zenith=mix(zenith,vec3(.002,.006,.016)+skyTop*.008,night);
    farSky=mix(farSky,mix(zenith,mistLight(dot(probe,source)),exp(-probe.y*(4.3+g*2.))),response);
  }
  // Integrate a low-frequency sky lobe over the reflected hemisphere.
  // It stays in world direction as the planar mirror leaves the viewport.
  // The captured alpha keeps a ship or headland in front of the sky.
  float moon=externalLight?0.:film*night*smoothstep(.018,.086,source.y);
  vec3 skyLobe=vec3(0.);
  if(!externalLight&&film>0.&&(moon>0.||lost>0.)){
    float angle=max(0.,1.-dot(normalize(probe),source));
    vec2 skyUV=probe.xz/(.39+probe.y)-wind*t*cloudSpeed*.0019;
    float veil=textureLod(field,skyUV*.73,1.6+surfaceBlur).a;
    float horizon=exp(-3.4*probe.y);
    float gleam=exp(-angle/(.078+.074*surfaceBlur));
    float clearPath=1.-.51*storm-.24*rainCover()*(1.-storm);
    skyLobe=moon*vec3(.042,.062,.076)*(.37+.78*veil)*clearPath*
      (.49+.98*horizon+gleam*(1.3+2.7*halo*intensity));
    // Through the storm break, a rough facet can still catch the moon
    // even when its neighbours mirror the unlit cloud base.
    float aperture=.006+.018*surfaceBlur+.013*roughness;
    float silver=exp(-angle/aperture);
    // The cloud opening is diffuse. A large specular copy here would
    // double the direct moon trail, outlining every trough in blue.
    skyLobe+=moon*storm*intensity*halo*silver*vec3(.20,.255,.29)*(.43+.48*veil);
    farSky+=seaSun()*film*halo*intensity*(1.-night)*clearPath*
      (.22*gleam+.65*exp(-angle*72.))*(.44+.56*veil);
  }
  if(!externalLight)farSky*=skylight;
  vec3 environment=mix(externalLight?capture.rgb:2.25*capture.rgb*capture.rgb,farSky,lost);
  float openSky=externalLight?1.:mix(capture.a,1.,lost);
  environment+=skyLobe*skylight*openSky;
  if(inheritSky&&reflection>0.){
    vec3 env=hostColor;
    if(hasMap)env=texture(envMap,vec2(.5+atan(reflectedRay.x,reflectedRay.z)/6.283185,.5-asin(clamp(reflectedRay.y,-1.,1.))/3.14159)).rgb;
    environment=env*env;
  }
  if(plain)environment=vec3(.1225,.2601,.3844);
  if(reflection<=0.)environment=vec3(0.);
  float visible=smoothstep(-.117,.129,r.y);
  float fresnel=waterFresnel(mix(facing,facingWave,.18),1.);
  float reflectionWeight=clamp((.012+.82*fresnel)*reflection*(.24+.76*visible),0.,.99);
  float viewing=mix(facing,facingWave,.09+.26*surfaceBlur);
  // At grazing incidence the facets tilted towards the observer account
  // for more projected area. Use the RMS of their visible cosines as the
  // fine ripples go below a pixel, preserving normal-incidence reflectance.
  if(seaMask>0.){
    float unresolvedSlope=min(.24,.044*rough+.51*rmsSlope)*roughness;
    float slopeVariance=unresolvedSlope*unresolvedSlope*seaMask*(.19+.81*missing);
    viewing=sqrt(mix(viewing*viewing,1.,slopeVariance));
  }
  float waterF=waterFresnel(viewing,1.);
  float geometry=smoothstep(-.16,.12,r.y)*smoothstep(-.04,.115,facing);
  float reflected=reflection*mix(waterF,.35*waterF+.65*fresnel,.48*surfaceBlur)*(.095+.905*geometry);
  // The reflected ray can point into the back of a wave even though
  // a small ripple faces the eye. Estimate visibility over the underlying
  // slope distribution, in the local frame of this moving wave face.
  float directMask=1.;
  if(slopeMask>0.){
    vec3 swellNormal=normalize(cross(tangentZ,tangentX));
    float spread=clamp(.028*rough+.62*rmsSlope,.012,.45)*roughness;
    // A single reflected ray at grazing incidence cuts a hard shiny
    // contour through each wave. Integrate its horizon visibility over
    // the slopes lost to pixel filtering. Retain the actual reflected
    // direction, including the boat, and the Fresnel falloff.
    float sigma=spread*(.46+.54*(1.-fineDetail)+.49*farDetail);
    float skyFraction=smoothstep(-.16-1.7*sigma,.12+1.7*sigma,r.y);
    float eyeFraction=smoothstep(-.04-sigma,.115+sigma,facing);
    float lobe=reflection*waterF*(.095+.905*skyFraction*eyeFraction);
    reflected=mix(reflected,lobe,slopeMask*windGrain);
    vec3 cosine=max(vec3(0.),vec3(dot(swellNormal,v),dot(swellNormal,source),dot(swellNormal,r)));
    vec3 Smith=2.*cosine/max(vec3(.0001),cosine+sqrt(mix(cosine*cosine,vec3(1.),spread*spread)));
    float penumbra=sigma*windGrain;
    float shadow=mix(.32,1.,Smith.z*smoothstep(-.045-penumbra,spread+.06+penumbra,r.y));
    float horizon=mix(.32,1.,Smith.x)*shadow;
    // Unresolved facets at the horizon see the averaged sky again.
    float weight=slopeMask*(1.-.8*farDetail);
    // A pixel that spans several ripples contains both exposed and
    // sheltered facets. Fade the hard horizon cutoff into that mixture.
    float lostSlope=seaMask*missing*(1.-viewing)*min(1.,rough+3.*rmsSlope);
    reflected=mix(reflected,reflection*waterF*(.33+.33*skyFraction),.82*lostSlope);
    reflected*=mix(1.,horizon,weight);
    directMask=mix(1.,Smith.x*Smith.y,weight);
  }
  reflectionWeight=mix(reflectionWeight,clamp(reflected,0.,.98),response);
${softLobe}#ifdef UNDAVELL_DECK
  bool linkedSky=cloudHeight>0.&&!externalLight;
  float cloudShade=cloudShadow*(linkedSky?skyShadow:clouds*smoothstep(.34,.72,grain(p*.003+breeze*.001)));
#else
  const bool linkedSky=false;
  float cloudShade=cloudShadow*clouds*smoothstep(.34,.72,grain(p*.003+breeze*.001));
#endif
  float beam=pow(max(0.,dot(-v,source)),7.);
  // The weather controls illumination and swell energy independently.
  // Converging swell faces remain thin even in a lull. Use the actual
  // deformation to reveal them, never a pattern locked to the camera.
  float lull=externalLight?0.:film*response*(1.-storm);
  float swellEdge=smoothstep(.016,.17,compression+.056*pos.y);
  float through=clamp(.027+1.12*compression+.24*pos.y,.0,1.)*(.45+.84*leeward)*(.73+.46*slick);
  float litSlope=max(0.,dot(n,source));
  bool variableBed=shelf||hasDepthMap;
  float layer=max(.035,column+pos.y);
  vec3 refracted=refract(-v,n,ior==1.333?.7502:1./ior);
  float pathLength=layer/max(.47,-refracted.y);
  Medium medium=columnMedium(pathLength,(.31+.47*litSlope+.22*beam)*(1.-.51*cloudShade));
  float shallow=exp(-(variableBed?pathLength:layer)/max(.12,clarity));
  waterPigment(column,pos.y,n,v);
  vec3 crestPigment=mix(shoal,crestTint,crestMix);
  float rim=min(1.-shallow,.21*through);
  vec3 tint=dyeWater(mix(deep,shoal,shallow)+(crestPigment-deep)*rim);
  vec3 body=tint*tint*(.38+.45*litSlope)*(1.-storm*.39)*(1.-g*.48);
  vec3 scatter=dyeWater(crestPigment)*vec3(.13,.48,.45)*mix(vec3(1.),vec3(.92,.84,.64),g);
  body+=crestLight*scatter*through*through*(.18+.89*beam+.44*litSlope)*(1.-.55*storm)*intensity;
  body*=(.65+.48*fold)*(1.-.57*cloudShade);
  // Ambient light still varies with the micro-facet slope when no
  // direct light reaches the surface. No screen-space noise overlay.
  float facet=clamp(dot(tiny,source.xz-v.xz)*1.24,-.47,.47);
  vec3 ambient=mix(vec3(.011,.017,.025),vec3(.018,.012,.009),g)*(1.-night*.9);
  // Let the same sky tint reach occluded facets through diffuse
  // skylight, even where a mirror ray would hit another wave.
  if(!externalLight)ambient=mix(ambient,skyTop*skyTop*.145*(1.-night*.9),film*frontShape.z);
  body+=ambient*(.48+.52*visible+.36*litSlope);
  // Standalone Studio has no user terrain. Supply a refracted sand
  // bed here, while transparent exports reveal actual scene geometry.
  float surfLine=0.;
  float showBed=variableBed?shallow*shoreTransparency:0.;
  if(variableBed){
    float reach=1.-smoothstep(.08,1.18,layer);
    surfLine=shoreFoam*reach*smoothstep(.27,.71,streak+.28*fold+.15*a.x);
    if(!externalLight&&showBed>.012){
      vec2 floorXZ=p+pathLength*refracted.xz;
      float silt=grain(floorXZ*.095+.13*grain(floorXZ*.023));
      float ridge=sin(floorXZ.y*13.4+floorXZ.x*2.2+13.*silt);
      float sand=.75+.29*silt+.072*ridge+.112*grain(floorXZ*.78);
      vec2 rayUv=floorXZ*.13+packet*.02;
      float webA=texture(field,rayUv+.012*tailwind).b;
      float webB=texture(field,rayUv.yx*1.36-.019*tailwind).b;
      float caustic=pow(min(1.,.77*(webA+webB)),3.);
      vec3 sediment=mix(vec3(.61,.49,.28),shoal*vec3(.34,.66,.54),min(1.,pathLength*.44));
      sediment*=sand*(.32+.64*litSlope+.86*caustics*caustic)*(.24+.76*intensity);
      sediment*=mix(vec3(1.),vec3(.63,.41,.31),g)*(1.-.57*storm)*(1.-.76*night);
      body=mix(body,sediment,showBed);
    }
  }
  // Forward scatter through an oblique, backlit crest in deep water.
  float transmission=through*max(0.,1.-facing)*(.35+.65*litSlope);
  body+=response*crestLight*scatter*transmission*(.075+.46*beam)*intensity*(1.-.9*night)*(1.-.64*storm);
  // Backlight can traverse a thin crest without traversing the whole
  // water column. Weight by local convergence and the rolling face. This
  // light travels with the surface, including when the camera turns.
  float lip=smoothstep(.089,.41,compression*1.58+.165*pos.y);
  float facingSun=max(0.,dot(-v.xz,source.xz));
  float tipLight=smoothstep(.24,.69,compression+.21*pos.y+.24*(slick-.5));
  float thin=lip*tipLight*(.09+.91*facingSun*facingSun)*(.23+.77*leeward);
  body+=film*response*crestLight*thin*scatter*intensity*(1.-.82*night)
    *(.032+.124*storm)*(.56+.44*fold)*(1.-.51*cloudShade);
  // The lip is thinnest along the line where the travelling orbital
  // displacement reverses. Keep coloured transmission on its steep face.
  float overturn=film*response*storm*min(1.,breaker.y)*smoothstep(.045,.29,compression);
  float thinFold=overturn+.32*focused*(1.-storm)*min(1.,breaker.y)*smoothstep(.09,.36,compression);
  float curtain=thinFold*(1.-smoothstep(.2,6.3,abs(breaker.x)))*(.24+.76*leeward);
  body+=curtain*crestLight*scatter*intensity*(.017+.118*facingSun*facingSun)
    *(.49+.58*facet+.48*streak)*(1.-.91*night)*(1.-.51*cloudShade);
  float glassLip=swellEdge*(.26+.74*fold)*(.37+.63*leeward)*(.36+.64*visible);
  body+=lull*crestLight*scatter*glassLip*intensity*(.097+.18*facingSun*facingSun)
    *(.55+.45*litSlope)*(1.-.8*night)*(1.-.54*cloudShade)*(1.-.58*farDetail);
  body=body*medium.through+medium.scatter;
  // A downward view samples the upper sky. As a wave tips away from
  // that direction it exposes the brighter horizon band. Keep this
  // effect on open sky only so the boat still occludes the reflection.
  vec3 reflectedLight=environment*mirrorTint*mirrorTint;
  float elevated=(externalLight||inheritSky?0.:seaMask)*smoothstep(.16,.56,facingWave);
  float reliefWeight=elevated*openSky*(1.-.86*storm);
  float skyArc=1.-clamp(r.y,0.,1.);
  reflectedLight*=1.+reliefWeight*skyArc*skyArc*1.32;
  vec3 lightField=mix(body,reflectedLight*(.54+.13*response-.12*film*storm),reflectionWeight);
  // Weak reflected skylight on wind-facing slopes reveals structure
  // in the shade without broadening the direct reflection.
  float skyFacing=smoothstep(-.052,.19,dot(n.xz,source.xz));
  float ridge=clamp(.56+.44*facet+1.81*dot(steep,source.xz),0.,1.);
  lightField+=ambient*skyFacing*ridge*reflection*(.86+1.17*storm);
  lightField+=film*storm*reflection*ambient*vec3(.44,1.32,1.24)*(.21+.91*skyFacing)*(.26+.74*visible);
  vec3 skyFill=mix(vec3(.014,.021,.03),vec3(.023,.012,.006),g);
  float grazing=1.-smoothstep(.1,.62,abs(r.y-.17));
  lightField+=skyFill*reflection*grazing*ridge*ridge*(1.-.92*night)*(.54+.74*storm);
  // Broad skylight still picks out the rolling slopes in the shadow
  // of the rocks, well outside the path of the direct light.
  float skyEdge=smoothstep(-.04,.22,dot(n.xz,-v.xz));
  lightField+=ambient*reflection*(.28+.56*storm)*skyEdge*ridge;
  // Preserve the projected area of resolved crossing ripples when
  // their fine neighbours have disappeared into the pixel footprint.
  float windFace=clamp(dot(steep,source.xz-v.xz)*2.8,-.41,.41);
  lightField*=1.+facet*mix(.51,.23,response)+elevated*windFace*(.28+.17*missing);
  // Attenuate occluded troughs. Open crests continue to receive the
  // diffuse vault, even with a dark rock wall reflected in the foreground.
  float occlusion=(1.-smoothstep(.0,.49,fold))*(1.-smoothstep(-.62,.23,pos.y));
  // Reduce low-angle fill in the lee of each swell, while retaining
  // the thin reflected arc on upward-facing facets under diffuse sky.
  lightField*=1.-.42*gapLight*response*occlusion;
  lightField*=1.-lull*occlusion*(.47-.24*farDetail);
  // Reduce indirect skylight on the sheltered faces between crests.
  // Suppress the approximation when looking down through the surface.
  float lee=(1.-fold)*(.41+.59*(1.-litSlope));
  lightField*=1.-seaMask*min(1.,8.*rmsSlope)*(.46*occlusion+.53*lee)*(1.-.8*farDetail)*(1.-.68*reflectionWeight)*(1.-.84*facingWave);
  // An elliptical sun footprint in slope space. Conserve highlight
  // energy as short waves become smaller than the pixel footprint.
  vec3 halfWay=normalize(v+source+vec3(0.,.00001,0.));
  float shutter=glintExposure*.001*rippleSpeed*sqrt(gravity/(9.81*grainScale));
  vec2 velocity=-.32*rough*(axes*(.95*largeBand.zw+.77*middleBand.zw));
#ifdef UNDAVELL_RESOLVE_GLINTS
  velocity=velocity*1.44-.40*rough*windward*(axes*fineBand.zw);
#endif
  velocity=mix(velocity,-capStrength*rough*(axes*(windDetail*(.95*largeBand.zw+.77*middleBand.zw)+crossWind.zw+windward*(.49*fineDetail*fineBand.zw+grainBand.zw))),response);
  vec2 sweep=velocity*(shutter*.288675);
  vec2 error=n.xz-halfWay.xz;
  float fringe=0.,wide=0.;
  float ripple=grain(detailPos*.321+b*.07-tailwind*.092);
  float flakes=smoothstep(.29,.69,ripple);
  float aligned=max(0.,dot(normalize(v.xz+vec2(.0001)),normalize(-source.xz+vec2(.0001))));
  float band=pow(aligned,16./sunSpread);
  float fleck=grain(detailPos*vec2(1.14,1.83)+.128*b-tailwind*.213);
  float tips=rip.b;
  float tuft=smoothstep(.43,.76,ripple+.32*chop.y+.19*packet.x);
  float front=storm*film*(1.-night)*smoothstep(.0,.11,light.y);
  float shine=0.;
  if(response<1.){
    float pixel=clamp(footprintM,.001,1.);
    float width=sunSpread*sunSize*roughness;
    float sigma=(.036*width+.012*storm)*(.74+.32*amplitude)+.036*pixel;
    float along=dot(error,wind),across=dot(error,side);
    float e2=across*across*.62+along*along*1.12+(n.y-halfWay.y)*(n.y-halfWay.y);
    float variance=clamp(length(fwidth(n.xz))*2.4,0.,1.);
#ifndef UNDAVELL_RESOLVE_GLINTS
    float size=.021*glintSize+.016*pixel;
    float spread2=size*size+.5*dot(sweep,sweep);
    float sharp=exp(-.5*e2/spread2)*(size*size/spread2)*(1.-.63*variance);
#endif
    fringe=exp(-.5*e2/(sigma*sigma));
    wide=exp(-.5*e2/(sigma*sigma*6.1));
    float cluster=clamp(.65+.93*(streak-.5)+.94*(ripplesA.y+ripplesB.y)+.6*(fleck-.5)+.49*cap.y,.09,1.52);
    cluster=mix(.66,cluster,clamp(resolved*microDetail,0.,1.));
    shine=fringe*(.14+.27*flakes+(.64+.74*front)*cluster*cluster*shimmer+.065*variance);
    shine+=wide*(.008+.014*halo+.044*tuft*bloom+.044*cluster*cluster*shimmer*microDetail*resolved);
#ifndef UNDAVELL_RESOLVE_GLINTS
    shine+=sharp*shimmer*(3.5+2.8*film)*(.28+.72*resolved);
#endif
    shine*=mix(.024,1.,band)*(.13+.87*visible)*(.39+.61*smoothstep(.0,.2,facing));
    // The sun disc can be occluded while light scattered through mist
    // still reaches the facet from above the shaded banks.
    float aperture=clamp(dot(environment,vec3(.42,1.11,.17)),0.,1.);
    float backScatter=externalLight?0.:front*mist*(.23+.56*aperture)*band;
    shine*=mix(.075+backScatter,1.,openSky);
    shine+=backScatter*wide*(.17+.43*cluster)*visible;
#ifdef UNDAVELL_RESOLVE_GLINTS
    // Integrate a travelling highlight along its own angular velocity.
    // Pixel footprint plus a directional shutter, evaluated analytically
    // as a diagonal covariance with a rank-one update. No ghost trail
    // when the camera turns, seeks, or passes in front of the sun.
    vec2 glintSlope=waveSlope+sharpen-support+.46*rough*(axes*(carrier+1.74*small));
    vec3 face=normalize(cross(tangentZ+vec3(0.,glintSlope.y,0.),tangentX+vec3(0.,glintSlope.x,0.)));
    // Through the low cloud opening, a small range of light
    // directions remains visible on either side of the central path.
    vec2 deviation=face.xz-halfWay.xz;
    // A band of sky near the horizon is much wider than the sun disc.
    // Broaden its crosswind reflection without increasing the size of
    // each bright facet. Directional light in a host scene stays intact.
    vec2 lateral=vec2(source.z,-source.x);
    float slit=externalLight?0.:front*smoothstep(.5,2.3,sunSpread);
    deviation+=lateral*(.47*slit*dot(halfWay.xz,lateral)-.16*dot(deviation,lateral));
    float radius=(.018-.002*front)*glintSize;
    vec2 pixelBlur=min(vec2(.22),fwidth(deviation)*.245);
    vec2 spread=vec2(radius*radius)+pixelBlur*pixelBlur;
    vec2 inv=1./spread;
    float elongation=1.+dot(sweep*inv,sweep);
    float path=dot(deviation*inv,sweep);
    float kernel=max(0.,dot(deviation*inv,deviation)-path*path/elongation);
    float area=radius*radius*inversesqrt(spread.x*spread.y*elongation);
    float points=area*((13.+10.*front)*exp(-.5*kernel)+bloom*(1.19+1.42*front)*exp(-.105*kernel));
    float visibleSky=mix(.052+backScatter,1.,openSky);
    float group=clamp(.19+1.1*cluster+.44*fold,.14,1.76);
    shine+=points*shimmer*visibleSky*band*visible*group*mix(.36,1.,resolved);
#else
    // A glint is only visible when its facet sees the illuminated sky.
    // A travelling capillary slope separates bright points on a silver face.
    float sparkle=smoothstep(.16,.48,abs(cap.x)-.44*cap.y+.38*fine.y);
    shine+=sparkle*shimmer*resolved*microDetail*fringe*band*(.22+openSky)*visible*(.98+1.34*front);
#endif
  }
  if(response>0.){
    // Both sky and direct sun see the displaced normal n. Integrate the
    // solar image over the distribution of unresolved wind slopes. Spread
    // increases with roughness, the lobe peak decreases with its area.
    float sigmaWind=clamp(.019+.034*rough,.016,.13)*roughness;
    float residual=(.005+.041*farDetail+.016*crossRipples*(1.-fineDetail))*min(1.5,rough);
    float cone=clamp(.008*sunSize*sunSpread+sigmaWind+residual,.009,.29);
    vec2 skew=vec2(dot(error,side),dot(error,wind));
    float delta=skew.x*skew.x*.86+skew.y*skew.y*1.14+(n.y-halfWay.y)*(n.y-halfWay.y);
    float lateralError=dot(error,vec2(source.z,-source.x));
    delta=max(0.,delta+(.81/sunSpread-.81)*lateralError*lateralError);
    float size2=cone*cone;
    float shoulder=exp(-.5*delta/size2);
    wide=mix(wide,exp(-.085*delta/size2),response);
    fringe=mix(fringe,shoulder,response);
    float strength=.0029/(size2+.0019);
    float soft=strength*(shoulder+.15*wide*(.62+bloom));
    float core=.0165*glintSize*(.47+.53*roughness)*sqrt(sunSize);
    // A fine ripple can reflect the disc even when its broader shoulder
    // misses it. Reuse the filtered moving slopes and their exposure.
    float points=glintBreakup*fineDetail*clamp(rough,0.,1.)*(1.-smoothstep(.8,1.8,roughness));
    vec2 facetError=error+points*(axes*(.26*fine-.32*cap))*(.48+.52*windward);
    vec2 blur=min(vec2(.23),.32*fwidth(facetError));
    vec2 area=vec2(core*core+residual*residual)+blur*blur;
#ifdef UNDAVELL_RESOLVE_GLINTS
    vec2 inv=1./area;
    float elongation=1.+dot(sweep*inv,sweep);
    float path=dot(facetError*inv,sweep);
    float kernel=max(0.,dot(facetError*inv,facetError)-path*path/elongation);
    float energy=core*core*inversesqrt(area.x*area.y*elongation);
#else
    float integrated=.5*(area.x+area.y+dot(sweep,sweep));
    float kernel=max(0.,delta+dot(facetError,facetError)-dot(error,error))/integrated;
    float energy=core*core/integrated;
#endif
    float glints=energy*(exp(-.5*kernel)+.053*bloom*exp(-.09*kernel));
    float visibility=smoothstep(.0,.14,facing)*smoothstep(.0,.12,litSlope)*openSky;
    // Dense cloud diffuses the direct solar image even in fair weather.
    // An inherited sun has already been attenuated by its host.
    float cover=smoothstep(.35,1.,clouds*min(1.,cloudDepth));
    float cloudLight=externalLight?1.:(1.-.76*storm)*(1.-.92*cover);
    float elevation=externalLight?1.:mix(smoothstep(.0,.068,light.y),.57,night);
    // Integrate the narrow illuminated strip of sky separately from
    // diffuse overcast. Only slopes seeing the opening can catch a glint.
    float windowLuma=dot(environment,vec3(.2126,.7152,.0722));
    float aperture=smoothstep(.062,.74,windowLuma*(1.+night*3.8));
    // The reflected direction determines whether this slope sees the
    // narrowing window. At the default width the original response is exact.
    float focus=max(0.,frontShape.y-1.);
    float offAxis=1.-min(1.,dot(probe,source));
    float windowGain=(.27+.94*aperture)*(.4+.6*halo)*exp(-8.*focus*offAxis);
    cloudLight=mix(cloudLight,windowGain,gapLight);
    cloudLight=mix(cloudLight,max(cloudLight,.35*storm+.12*(1.-storm)),moon);
    float gain=visibility*cloudLight*elevation*(.83+1.36*waterF)*inversesqrt(sunSpread);
    gain*=mix(1.,1.32,smoothstep(.31,.88,source.y));
    // Resolved ripple slopes separate the glints. Decrease the uniform
    // halo as these facets resolve, retaining its mean at long range.
    float separation=slopeMask*windDetail*smoothstep(.04,.6,rough);
    float direct=soft*(.59+.54*shimmer)*(1.-.63*separation)+glints*((10.8+7.2*separation)*shimmer/(.4+.6*roughness));
    direct=mix(direct,soft*.18+glints*(26.*shimmer/(.4+.6*roughness)),points);
    // Keep a broken core in a broad reflection, especially at dusk.
    // Compression and the travelling fine slopes modulate adjacent facets.
    float fracture=clamp(.39+.8*fold+.92*(flakes-.5)+.68*facet,.08,1.46);
    fracture=mix(1.,fracture,resolved);
    float flare=glints*(13.+10.*night)*shimmer*fracture+soft*(.21+.17*shimmer);
    // A small group of reflected capillary facets can sit just outside
    // the central highlight. Account for the same source and pixel blur.
    float satellites=exp(-.12*kernel)*energy*smoothstep(.05,.53,abs(facet)+.17*tips);
    flare+=satellites*shimmer*(1.25+1.34*fracture)*fineDetail;
    direct=mix(direct,flare,gapLight);
    if(glintScatter>0.){
      // A cloud break subtends a wider angle than a bare sun. Integrate
      // the bright strip in reflected directions, where the half-vector
      // becomes ill-conditioned at grazing incidence. The same slopes
      // that reflect the sky carry the bright flecks, including on a pan.
      float windowWidth=inversesqrt(frontShape.y);
      float width=mix(.055*sqrt(sunSize),.19*windowWidth,gapLight)*sqrt(sunSpread);
      float aperture2=width*width+residual*residual;
      float aim=max(0.,1.-dot(r,source));
      float strip=exp(-aim/aperture2);
      float spread=glintScatter*(.38+.62*gapLight);
      float image=strip*(.43+.57*aperture)*smoothstep(-.04,.095,r.y);
      // Integrate unresolved ripples back to their mean at distance.
      // No frame-random samples or fixed patches in screen coordinates.
      float rippleTilt=dot(fine+.54*grainBand.xy-.17*cap,vec2(.72,-.69));
      float ridgeEnergy=.45*fracture+1.42*rippleTilt+.32*fold+.28*(slick-.5);
      // A tight lobe on each crest catches the source at a slightly
      // different time. The rest of the opening remains diffuse.
      float angle=dot(r,vec3(source.z,0.,-source.x));
      float lobes=angle+(1.+.64*gapLight)*(.09*(fleck-.5)+.16*(ripple-.5)+.073*facet);
      float blurWidth=clamp(.33*fwidth(lobes)+length(sweep),.001,.16);
      float radius=.009*glintSize;
      float sigma2=radius*radius+blurWidth*blurWidth;
      float flash=radius*inversesqrt(sigma2)*exp(-.5*lobes*lobes/sigma2);
      float hot=flash*smoothstep(.13,.66,ridgeEnergy);
      // The shoulders of a crest briefly catch the broader, veiled
      // opening even when the centre of its reflection is elsewhere.
      float shoulderGlint=smoothstep(.54,.95,ridgeEnergy)*smoothstep(.55,.85,fleck+.4*facet+.67*rippleTilt);
      hot+=gapLight*shoulderGlint*(.62+.76*flash)*(1.-.68*farDetail);
      float tipsLit=mix(.018,hot,resolved*clamp(rough,0.,1.));
      float glintDensity=(.12+11.*tipsLit)*shimmer*(.6+.4*fracture);
      float diffuse=1.-.74*cover*(1.-gapLight);
      // Host lighting replaces the Studio sky. Never add the Studio's
      // silver window to a scene lit by a host directional light.
      float scatter=image*glintDensity*(externalLight?1.:diffuse);
      // Small facets just outside the core briefly catch the edges of
      // the cloud break. Their brightness rolls off with reflected angle.
      float edgeLight=exp(-.46*aim/aperture2)*smoothstep(-.02,.16,r.y);
      float tipsSeen=fleck+.41*facet+.83*rippleTilt+.12*(tips-.5);
      float specks=smoothstep(.68,.93,tipsSeen)*smoothstep(.2,.68,ridgeEnergy);
      float exposed=.44+.65*fold+.36*farDetail;
      scatter+=63.*gapLight*edgeLight*specks*shimmer*points*resolved*(.34+1.58*aperture)*exposed;
      // The subpixel arc between the two faces can still see the bright
      // sky when the resolved normal on either side misses the aperture.
      float spanLight=exp(-max(.0,1.-dot(halfWay,n))/(.024+.081*knife));
      float arc=spanLight*spine*mix(.28,1.,aperture);
      scatter+=arc*shimmer*(.3+9.6*specks+2.2*hot)*(.28+.72*aligned);
#ifdef UNDAVELL_FOLD_EDGES
      // Unresolved facets on the sunward face span a wider arc than
      // the smooth normal. Use the half vector and the same moving
      // ripples as the reflected sky. Fade once the facet is subpixel.
      float highLight=smoothstep(.12,.68,source.y)*(1.-storm)*(1.-.82*gapLight)*focused;
      float shoulders=smoothstep(.08,.32,fold*.24+compression*.42+spine);
      float chips=smoothstep(.50,.74,tipsSeen)*smoothstep(.21,.58,ridgeEnergy+.13*fold);
      float litEdge=highLight*shimmer*points*resolved*shoulders*spanLight;
      scatter+=litEdge*(.24+chips*61.)*(.21+.79*aligned)*(.83+3.2*spine);
#endif
      scatter+=gapLight*image*shimmer*(.11+.52*fold)*(.14+.86*fracture)
        *(.29+.91*fleck+.42*rippleTilt);
      direct=direct*(1.-.65*spread)+spread*scatter;
      gain*=1.-glintScatter*(externalLight?0.:(.56*night+.38*rainCover()*(1.-gapLight))*(1.-.76*moon));
    }
    // The narrow lunar core and its wider silver shoulder are both
    // functions of the moving surface normal and the observer's eye.
    if(moon>0.){
      float width=.014*sunSpread*(.47+roughness)+residual*residual;
      float lunarTrail=exp(-max(0.,1.-dot(r,source))/width);
      // Keep a narrow broken core in overcast conditions. A broad,
      // storm-amplified lobe used to make distant faces look polished.
      float coreVisibility=mix(1.,.46+.54*flakes,storm);
      direct+=moon*lunarTrail*shimmer*fracture*(.24+.46*visible)*coreVisibility;
    }
    shine=mix(shine,gain*direct*directMask,response);
  }
  // A thin translucent edge, broken by crossing ripples. Only water
  // that is actually folding towards the eye receives this sky light.
  float razor=spine*(.18+.82*visible)*(.2+.8*skyFacing);
  lightField+=ambient*reflection*razor*(.57+2.4*flakes);
  float softSky=clamp(.17+.85*clouds+.23*rain,0.,1.);
  float skyLine=skyEdge*ridge*(.14+.86*visible)*(.34+.66*fold);
  lightField+=lull*reflection*ambient*skyLine*(.82+3.12*softSky)
    *(.44+1.34*flakes+.94*spine)*(1.-.58*farDetail);
  // A bright strip of sky can extend past the reflected sun. Integrate
  // its soft edge over rippled facets even when clouds hide the disc.
  // Fold and fleck are sampled at the same point as the wave normal.
  float arc=clamp(1.-(1.-dot(r,source))*(2.46-.86*softSky)/sunSpread,0.,1.);
  float relief=clamp(.38*fold+.42*fleck+.29*flakes+.48*facet+.22*spine,0.,1.);
  float glancing=arc*arc*relief*relief*(.43+1.38*relief)*visible*openSky;
  lightField+=lull*reflection*skyFill*glancing*(.62+3.1*softSky)
    *(.26+.74*resolved)*(.43+.57*intensity)*(1.-.95*night);
  // Indirect sky fill on the upper face, even outside the sun path.
  lightField+=focused*skyFill*reflection*(.08+.69*skyEdge)*(.48+.92*ridge)
    *(.49+.51*visible)*(1.-.94*night);
  float contact=0.,aeration=0.;
#ifndef UNDAVELL_NO_HULL
#if defined(UNDAVELL_UNPAINTED) && !defined(UNDAVELL_RESOLVE_GLINTS)
  // Balanced and Low sample the existing world-space history for the
  // prop wash. Keep the analytic pressure ridge for point emitters.
  if(boat||shipSpeed>0.){
    vec2 local=(p-wakeFrame.xy)/wakeScale;
    vec2 rel=vec2(dot(local,vec2(wakeFrame.w,-wakeFrame.z)),dot(local,wakeFrame.zw));
    vec3 hull=(pos-origin)*basis;
    if(boat)rel=mix(rel,hull.xz,1.-smoothstep(14.,21.,abs(rel.y)));
    float aft=max(0.,-rel.y-8.);
    float bend=clamp(turnRate*wakeScale/max(shipSpeed,2.),-.042,.042);
    float side=abs(rel.x-.5*bend*aft*aft/(1.+abs(bend)*aft));
    if(side<10.+.39*aft&&rel.y<19.&&aft<65.){
      float front=max(0.,rel.y-1.),stern=max(0.,-rel.y-9.);
      float beamWidth=4.19-front*front*(.0157+.000175*front)-smoothstep(12.9,14.32,rel.y);
      beamWidth-=.013*stern*stern+.17*smoothstep(12.8,14.25,-rel.y);
      float gap=side-max(.08,beamWidth);
      float shell=max(gap,abs(rel.y)-14.25);
      float occlusion=1.-smoothstep(-.28,2.38,shell);
      lightField*=1.-.52*occlusion;
      shine*=1.-occlusion;
      float thrust=smoothstep(.22,6.7,shipSpeed);
      float edges=.26+.9*smoothstep(.21,.77,ripple+.25*(tips-.5));
      // Use local immersion and compression at this water fragment.
      // A rising face throws air outboard. A dry side releases the foam.
      float level=boat?hull.y-draft:pos.y/wakeScale;
      float wet=mix(1.,smoothstep(-.82,.04,level),profileAmount);
      float hit=smoothstep(.04,.67,level+.62*compression)*smoothstep(.04,.16,rmsSlope);
      float eddy=flakes-.5;
      float collar=exp(-abs(shell-.17+.49*eddy)*(2.48-.65*thrust));
      float bow=smoothstep(4.,12.,rel.y);
      float run=max(0.,11.7-rel.y);
      float lip=gap-.26-.093*run+.68*eddy;
      float peel=exp(-abs(lip)/(.31+.056*run)-.12*run)*(1.-smoothstep(13.,15.,rel.y));
      float churn=(.35+.65*bow)*thrust+.83*hit;
      float power=wash*wakeFoam*(.13+.87*wet);
      contact=power*edges*(collar*churn*1.61+peel*(1.43*thrust+.86*hit));
      aeration=power*(occlusion*churn*.71+peel*(.62*thrust+.36*hit));
      if(aft>0.){
        float age=1.-smoothstep(3.,11.,aft)*(wakeTrail>0.?trailBox.w:0.);
        float arm=side-.64-kelvinWake*(2.81+.35355339*aft)+.62*(flakes-.5);
        float feather=exp(-arm*arm/(.23+.032*aft))*kelvinWake;
        float washWidth=.93+aft*(.026+.09*kelvinWake);
        float jet=(side-wakeSplit*kelvinWake*1.21)/washWidth;
        float prop=exp(-jet*jet)*smoothstep(4.3,6.7,aft);
        float live=(prop+feather)*age*thrust*wakeFoam*wash*exp(-.04*aft);
        contact+=live*edges;
        aeration+=.6*live;
      }
    }
  }
#else
  if(boat||shipSpeed>0.){
    vec2 local=p-origin.xz;
    vec2 rel=vec2(dot(local,basis[0].xz),dot(local,basis[2].xz));
    if(shipSpeed>0.){
      local=(p-wakeFrame.xy)/wakeScale;
      rel=vec2(dot(local,vec2(wakeFrame.w,-wakeFrame.z)),dot(local,wakeFrame.zw));
    }
    // In the contact zone measure the intersection in the heeled and
    // pitching hull frame. Keep the outgoing wake on the horizontal plane.
    vec3 hull=(pos-origin)*basis;
    float hullBlend=boat?response*(1.-smoothstep(13.,20.,abs(rel.y))):0.;
    rel=mix(rel,hull.xz,hullBlend);
    if(boat&&profileAmount>0.&&dot(hull,hull)<2500.&&source.y>0.){
      // Project the deck and wheelhouse into the moving hull frame.
      // Attenuate direct light, leaving the reflected sky in the shade.
      vec3 sunLocal=source*basis;
      vec2 ray=sunLocal.xz/max(.18,sunLocal.y);
      vec2 deck=hull.xz+ray*max(0.,3.93-hull.y);
      vec2 roof=abs(hull.xz+ray*max(0.,8.2-hull.y)-vec2(0.,3.8));
      float deckEdge=max(abs(deck.x)-hullBreadth(deck.y,3.93),abs(deck.y)-14.25);
      float cabinEdge=max(roof.x-3.05,roof.y-4.52);
      float shade=1.-min(smoothstep(-.23,.41,deckEdge),smoothstep(-.47,.88,cabinEdge));
      shade*=profileAmount*smoothstep(.0,.21,sunLocal.y)*(1.-smoothstep(1600.,2500.,dot(hull,hull)));
      shine*=1.-shade;
      lightField*=1.-.43*shade*(1.-reflectionWeight)*(1.-cloudShade)*min(1.,intensity);
    }
    // Use the same stern trajectory as the displaced surface. The foam
    // deposited on the outside of a turn spreads faster than on the inside.
    float aft=max(0.,-rel.y-8.);
    float bend=clamp(turnRate*wakeScale/max(shipSpeed,2.),-.042,.042);
    rel.x-=.5*bend*aft*aft/(1.+abs(bend)*aft);
    if(rel.y<19.&&aft<65.&&abs(rel.x)<9.+.37*aft){
      float fore=clamp(rel.y-1.,0.,13.25);
      float stern=clamp(-rel.y-9.,0.,5.25);
      float halfBeam=4.19-fore*fore*(.0157+.000175*fore)-smoothstep(12.9,14.32,rel.y);
      halfBeam-=.013*stern*stern+.17*smoothstep(12.8,14.25,-rel.y);
      if(boat&&profileAmount>0.)halfBeam=mix(halfBeam,hullBreadth(rel.y,hull.y),hullBlend*profileAmount);
      float gapX=abs(rel.x)-max(.08,halfBeam);
      vec2 outside=vec2(gapX,abs(rel.y)-14.25);
      float shell=length(max(outside,0.))+min(0.,max(outside.x,outside.y));
      float shade=1.-smoothstep(-.23,2.92,shell);
      lightField*=1.-.62*shade;
      shine*=1.-shade;

      // The larger eddies remain in the surrounding water as the vessel
      // moves away. Smaller eddies race along the hull with the wash.
      float thrust=smoothstep(.19,6.97,shipSpeed);
      // A world-anchored slipstream flows aft at the boat's actual
      // speed without rephasing the texture on a throttle change.
      vec2 path=vec2(rel.x,rel.y+2.34*t);
      vec2 along=wakeFrame.zw;
      vec2 streamed=vec2(dot(q,vec2(along.y,-along.x)),dot(q,along));
      path=mix(path,streamed+vec2(.49*packet.y,-.37*t),response);
      vec4 pool=textureLod(field,q*.082+.026*a+.014*b-breeze*.021,max(.0,capLod-.93));
      vec4 stream=textureLod(field,path*vec2(.36,.092)+.051*pool.rg+.024*packet,capLod);
      float eddy=.58*(pool.a-.5)+.36*(stream.a-.5)+.26*(ripple-.5);
      float strands=smoothstep(.29,.73,stream.a+.56*eddy+.24*stream.b+.12*b.x);
      float edge=min(.45,footprintM/wakeScale);
      float seam=exp(-abs(shell-.13+.48*eddy)/(.13+.29*edge+.076*thrust));
      float entry=smoothstep(-.31,.71,pos.y-origin.y-draft+.48*fold);
      float freeboard=boat?hull.y-draft:pos.y/wakeScale;
      float submerged=1.;
      float closing=0.;
      if(profileAmount>0.){
        vec3 waterline=contactLevel(rel.x,rel.y);
        float immersion=(waterline.x-waterline.y)/wakeScale;
        float weight=profileAmount*(1.-smoothstep(14.,18.,abs(rel.y)));
        closing=weight*clamp(waterline.z/sqrt(wakeScale),-2.,2.);
        submerged=mix(1.,smoothstep(-.69,.08,immersion),weight);
        freeboard=mix(freeboard,immersion,weight*.68);
      }
      float runup=smoothstep(.035,.51,freeboard+.69*compression+.1*eddy+.34*closing);
      float impact=runup*smoothstep(.048,.16,rmsSlope);
      entry=mix(entry,impact,response);
      float collar=exp(-abs(shell+.51*eddy)*1.84);
      float shoulder=exp(-abs(rel.y-11.6)*.31-abs(gapX-.27+.93*eddy)*1.05);
      float power=wash*wakeFoam;
      // Air swept outboard by the displaced bow curls back toward the side.
      float aftShoulder=max(0.,11.8-rel.y);
      float fan=gapX-.27-.088*aftShoulder-.91*eddy;
      float peel=exp(-abs(fan)/(.35+.062*aftShoulder))*exp(-aftShoulder*.113);
      peel*=smoothstep(-1.,1.,14.5-rel.y);
      contact=power*(seam*(.26+.54*entry+.72*thrust)+strands*collar*(.19+.61*entry+.78*thrust));
      contact+=power*shoulder*(.38*entry+thrust*(.47+.86*entry))*(.38+strands);
      contact+=power*peel*(.21+.47*entry+1.24*thrust)*(.38+.94*strands);
      aeration=power*thrust*(.41*collar+.74*shoulder+.59*peel)*(.35+pool.a);

      // A glassy, stationary boat casts a contact shadow but cannot
      // sustain a ring of entrained air. Bow sheets separate in a trough.
      contact*=mix(1.,clamp(1.68*thrust+1.3*impact,0.,1.29),response);
      // Only the advancing face of the crest climbs the forefoot.
      // Use the measured relative velocity, not a periodic splash.
      float surge=(.74+.26*film)*response*impact*smoothstep(.09,1.31,closing)*smoothstep(6.,10.,rel.y);
      contact+=power*surge*(.7*shoulder+.54*collar)*(.37+.76*strands);
      aeration*=mix(1.,.76+1.22*entry+.74*surge,response);
      // A retreating wave leaves the detached wake behind, not a white
      // collar that tracks steel above the surface. Fade only at the hull.
      float release=(.78+.22*film)*profileAmount*smoothstep(.03,1.25,-closing)*collar;
      contact*=(.17+.83*submerged)*(1.-.88*release);
      aeration*=1.-.74*release;
      aeration*=.25+.75*submerged;
      if(aft>0.&&thrust>0.){
        float wake=max(0.,aft-6.25);
        float age=1.-smoothstep(1.4,12.+(9.+10.*foamLife)*thrust,wake);
        float ageSeconds=wake*wakeScale/max(.1,shipSpeed);
        float lifetime=1.-smoothstep(1.,3.6+5.1*foamLife,ageSeconds);
        age=mix(age,lifetime*(1.-smoothstep(37.,57.,wake)),response);
        // Keep live pressure, spray and prop wash at the transom. Hand
        // older foam off to the measured path, even on a rudder reversal.
        // The Studio boat starts with an empty track. Do not invent a
        // long straight path before the first simulation step. A stationary
        // manual source can still specify a forward speed without a track.
        if(wakeTrail>0.)age*=1.-(boat?1.:trailBox.w)*smoothstep(0.,5.,wake);
        float swirl=(.56+min(3.,.116*wake))*eddy;
        float spread=1.+clamp(-sign(rel.x)*bend*wake,-.28,.36);
        // Two propeller tracks broaden, merge and break into fine streaks.
        float crossFlow=rel.x+swirl+.23*sin(wake*.83+2.47*t+pool.a);
        crossFlow+=dot(p-parcel,vec2(wakeFrame.w,-wakeFrame.z))*smoothstep(.5,9.,wake)/wakeScale;
        float divide=wakeSplit*(1.-smoothstep(11.,44.,wake));
        float plume=(abs(crossFlow)-1.31-.045*wake-divide*(.72+.089*wake))/((.83+(.104-.045*divide)*wake)*spread);
        plume=mix(crossFlow/(.87+.025*wake),plume,kelvinWake);
        float twin=exp(-plume*plume)*smoothstep(-1.1,.58,aft-6.25)*age;
        float boil=exp(-.27*wake-.16*rel.x*rel.x)*smoothstep(4.81,6.62,aft);
        // Place a broken ribbon on the positive face of each divergent
        // wave. A second finer trace peels off towards the turbulent core.
        float ridgeX=abs(rel.x)-(.64+2.81*kelvinWake)-.353553391*kelvinWake*aft;
        float arm=ridgeX+.59*swirl-.44+.009*aft;
        float feather=exp(-arm*arm/(.19+.03*aft));
        float rake=arm+1.75+.041*wake+1.36*eddy;
        feather+=.57*exp(-rake*rake/(.18+.014*aft));
        feather*=kelvinWake*smoothstep(.15,4.7,aft)*age;
        // Older propeller wash is entrained by passing waves. The
        // aerated streaks separate on slick faces and gather at crests.
        float churn=smoothstep(2.,14.,wake);
        float remnant=clamp(.45+.62*fold+.34*slick+.42*eddy,.24,1.16);
        float surge=power*thrust*mix(1.,remnant,churn);
        contact+=surge*(((1.18+1.05*divide)*twin+.85*boil)*(.19+.94*strands)+feather*(.22+1.18*strands)*(.48+pool.a));
        aeration+=surge*(twin*(.36+.52*strands)+.51*boil+.42*feather);
        if(response>0.){
          // The two jets overlap, broaden, lose their white surface foam
          // and leave a deeper, smoother, translucent trail of microbubbles.
          float widthJet=mix(.84+.015*wake,1.37+min(4.,.123*wake),kelvinWake);
          float mid=crossFlow/widthJet;
          float jet=exp(-mid*mid)*smoothstep(4.56,6.86,aft)*age*(1.-.94*divide);
          float core=surge*response*jet*(.5+.75*strands+eddy);
          contact+=max(.0,core)*(.84+.68*thrust)*(1.-.7*churn);
          aeration+=surge*response*(jet*(.86+.4*pool.a)+.29*feather);
          vec3 froth=vec3(.047,.162,.164)*(.62+.59*pool.a)*(1.-.47*storm);
          lightField=mix(lightField,froth,min(.65,jet*thrust*.86*power*response));
        }
      }
      shine*=1.-min(.86,aeration);
      lightField=mix(lightField,vec3(.028,.079,.089)*(.69+.54*fold+facet),min(.65,aeration));
      float window=exp(-abs(rel.x+2.2*steep.x)*.77-abs(rel.y+18.)*.12);
      if(boat)lightField+=vec3(.94,.36,.088)*window*(.012+.74*night)*tuft*reflection;
    }
  }
#endif
#endif
  // Red holds the twin jets, green the wider entrained air, blue the
  // spreading side ridges and alpha the short-lived fresh turbulence.
  // Entrained air survives in pockets. Leave the pressure ridges
  // continuous even when the foam floating above them separates.
  // Use a skewed, longer patch than the capillary detail. Reusing
  // the same tiled ripple for both the foam and its edges prints a grid.
  float clump=1.;
  if(dot(washField,vec4(1.))>.001){
    vec2 mottled=mat2(.054,-.031,.028,.039)*q+.082*packet-.009*breeze;
    float eddies=textureLod(field,mottled,0.).a;
    clump=smoothstep(.31,.68,.46*eddies+.21*streak+.24*ripple+.09*fleck+.09*packet.x);
  }
  float slurry=washField.g*(.21+.36*slick+.19*fold+.36*clump);
  float memoryFoam=washField.r*(.56+.37*fold)+.82*washField.b+.23*washField.a;
  memoryFoam*=(.25+.93*clump)*(.37+1.03*smoothstep(.22,.76,.48*ripple+.52*fleck+.33*(tips-.5)+.32*fold));
  contact+=memoryFoam;
  aeration+=slurry;
  shine*=1.-min(.78,.48*slurry+.27*memoryFoam);
  lightField=mix(lightField,vec3(.039,.173,.181)*(.59+.66*slick)*(1.-.5*storm)*(1.-.88*night),
    min(.54,.45*slurry));
  float sunlight=glitter*intensity*(1.-(linkedSky?.98:.48)*cloudShade)*(1.-.46*storm)*(1.-.58*rainCover()*(1.-storm));
  if(gameFinish>0.){
    // An extra band of small, wind-facing facets carries a high sun.
    // Gate it by the half vector, screen footprint and reflected sky.
    float midday=smoothstep(.24,.57,source.y)*(1.-night)*(1.-storm);
    float glittering=dot(normalize(source+v),n);
    float shoulder=exp((glittering-1.)*83./max(.55,sunSpread));
    float spark=smoothstep(.53,.88,flakes+.82*facet+.31*fold);
    float scatter=midday*gameFinish*shoulder*openSky*visible*resolved;
    shine+=scatter*(.052+1.28*shimmer*spark)*roughness;
    lightField+=gameFinish*crestLight*scatter*vec3(.012,.072,.079)*through;
  }
  vec3 glintColor=seaSun()*mix(glintTint*glintTint,glintTint*vec3(.96,1.09,1.16),moon);
  // Keep the sun core but let the moving slopes break up its shoulder.
  shine*=1.-lull*(.48-.44*relief)*resolved;
  shine=limitGlint(shine);
  lightField+=glintColor*shine*sunlight*(.84+.19*film+.26*front);
  lightField+=(1.-.85*response)*front*bloom*glintColor*sunlight*fringe*band*visible*(.17+.29*openSky);
  // New breakers form at strongly compressed crests. The three lagged
  // values reconstruct the swept region behind them without frame feedback.
  vec2 drift=(q-wind*t*(.13+.23*storm))/foamScale;
  vec4 cells=texture(field,drift*.106+.046*a+.016*packet);
  float breakup=grain(drift*.296+.055*packet);
  float lace=smoothstep(.42,.745,.48*cells.a+.34*breakup+.2*fleck+.29*cells.b+.09*tips);
  // Crosswind detail keeps a downsampled gust broader than the threshold.
  // Gate these ribbons by actual breaking energy in the physical path.
  float ribbons=streaks*smoothstep(.43,.73,.56*gust.a+.44*streak)
               *smoothstep(.36,.74,cells.a+.25*cells.b);
  float white=0.;
  if(response<1.){
    float threshold=.699-.36*foam-.31*breakBias;
    float strength=(compression*2.14+pos.y*.25)*(.71+.46*leeward)+.14*(streak-.5);
    float breaker=smoothstep(threshold,threshold+.32,strength+.39*(ripple-.5));
    vec3 traces=smoothstep(vec3(threshold+.022),vec3(threshold+.385),previousCrests);
    float residue=max(traces.x*.61,max(traces.y*.37,traces.z*.215))*smoothstep(0.,.4,foamLife);
    white=max(breaker,residue*(.42+.72*slick))+ribbons*(.09+.18*storm);
  }
  if(response>0.){
    // RMS slope is the integrated energy of this wave train. A storm
    // or manual steep sea can break, but a flat sea with a windy sky
    // cannot. Local compression confines the white edge to actual crests.
    float drive=smoothstep(.098,.217,rmsSlope)*smoothstep(.045,.56,ripples+.35*storm);
    float onset=.642-.178*foam-.105*drive-.27*breakBias;
    float collapse=2.16*compression+.19*pos.y+.09*(streak-.5);
    float tip=smoothstep(onset,onset+.245,collapse+.14*(ripple-.5))*smoothstep(.031,.137,compression);
    vec3 trail=smoothstep(vec3(onset+.025),vec3(onset+.32),previousCrests);
    float washDown=max(.68*trail.x,max(.4*trail.y,.22*trail.z))*smoothstep(0.,.38,foamLife);
    // Older bubbles spread into irregular filaments as the face relaxes.
    // Keep the current crest sharp and leave unbroken water undisturbed.
    float remnants=dot(trail,vec3(.81,.56,.31))*smoothstep(0.,.38,foamLife);
    washDown=mix(washDown,min(1.,remnants)*(.57+.67*lace),foamCarry);
    if(foamTransport>0.&&foamCarry>0.&&foamLife>0.){
      // Erode the thin edges before the dense centre. Use noise attached
      // to the drifting parcel so bubbles persist as the crest moves on.
      float holes=clamp(.54*cells.a+.46*breakup,0.,1.);
      vec3 left=trail*smoothstep(vec3(.24,.32,.4),vec3(.48,.56,.64),vec3(holes));
      float residue=1.-(1.-.9*left.x)*(1.-.65*left.y)*(1.-.41*left.z);
      washDown=mix(washDown,residue*smoothstep(.0,.38,foamLife),foamCarry*foamTransport);
    }
    float fresh=max(tip,washDown*(.54+.71*slick));
    fresh*=1.+ribbons*.43;
    // Narrow wind-whipped caps and the thinner lace they leave behind.
    // Distant breakers become unresolved coverage, not a flat grey strip.
    float comb=film*storm;
    float breaking=smoothstep(.18,.44,collapse+.18*(streak-.5));
    float froth=smoothstep(.37,.62,lace+.12*(leeward-.5));
    // Filaments follow the parcel's own distortion. Concentrate the
    // brightest sheet where the moving crest first starts to overturn.
    float sheet=smoothstep(.084,.185,compression)*smoothstep(.37,.58,fold);
    float blast=smoothstep(.25,.74,.44*gust.a+.38*slick+.32*streak);
    fresh*=1.-comb*(.46-.35*blast);
    fresh+=comb*breaking*(.74*sheet*froth*blast+.22*washDown);
    // Keep the flanks clear beneath a spilling lip. The low-density
    // fragments drifting down the face are drawn as filaments below.
    fresh*=1.-focused*(.61-.47*spine);
    white=mix(white,drive*fresh*(1.-(.83-.32*comb)*farDetail),response);
    surfLine*=mix(1.,drive,response);
  }
  float web=smoothstep(.39,.83,.41*rip.a+.45*breakup+.18*cells.a+.32*rip.b+.29*cells.b);
  // Compression is 1 - det(d displacedXZ / d restXZ). Only a
  // converging facet or a recently compressed patch makes a whitecap.
  float jacobianMask=smoothstep(.048,.19,max(compression,.68*max(previousCrests.x,previousCrests.y)));
  float breakerMask=mix(1.,jacobianMask,clamp(fftRidge.z*4.,0.,1.));
  white*=breakerMask;
  surfLine*=breakerMask;
  float foamMask=surfLine*(.36+.69*web)+white*foam*(.062+.57*lace+.84*web)+.46*rings;
  foamMask+=contact*(.21+.76*lace+.62*web)+aeration*(.16+.35*web+.27*breakup+.24*tips);
  // Residual caps in fair weather need only the existing foam and
  // crest history samples. Keep the wind spray pass off in still air.
  float receding=smoothstep(.09,.48,max(previousCrests.x,.64*previousCrests.y))*smoothstep(.0,.38,foamLife);
  float capSpill=smoothstep(.039,.19,compression)*(.64+.36*tipLight);
  float fray=smoothstep(.32,.72,.38*web+.49*lace+.31*breakup+.17*tips);
  foamMask+=lull*foam*breakerMask*fray*(1.-.86*farDetail)*
    (capSpill*(1.61+2.31*spine)+1.06*receding*foamCarry);
  float surge=film*response*storm*foam;
  float phaseWidth=min(4.,fwidth(breaker.x));
  float plume=0.;
  if(surge>0.){
    float edge=abs(cells.a+.22*(cells.b-.5)+.19*(rip.a-.5)-.51);
    float thread=1.-smoothstep(.006,.037+min(.09,footprint*.21),edge);
    float drifted=max(previousCrests.x,.76*previousCrests.y);
    float windFoam=breakerMask*smoothstep(.19,.48,max(drifted,compression*2.+.15*pos.y))*
      smoothstep(.096,.19,rmsSlope)*smoothstep(.27,.68,breakup+.19*tips);
    // Wind shreds the spilling edge into thin ropes of bubbles. Keep
    // them tied to a crest as it rises, then leave only advected lace.
    float fringeWidth=.49+.53*phaseWidth;
    float boundary=abs(breaker.x+.72*(breakup-.5)+.35*(fleck-.5));
    float edgeFoam=1.-smoothstep(.05,fringeWidth,boundary);
    edgeFoam*=.48+.52*smoothstep(.24,.67,fleck+.15*tips);
    float shred=smoothstep(.23,.66,.35*cells.a+.45*breakup+.29*fleck+.29*rip.b);
    float breakingLip=overturn*smoothstep(.042,.29,lipBands.x+.29*spine);
    plume=surge*breakingLip*shred*edgeFoam*(1.-.19*phaseWidth)*2.12;
    // Blown-out bubbles survive just aft of the fold. Keep this wider
    // band porous so the blue-green face shows through the streaks.
    float rim=1.-smoothstep(.11,1.45+.28*phaseWidth,boundary);
    float spit=smoothstep(.41,.74,.42*rip.a+.38*cells.a+.36*breakup+.16*tips);
    plume+=surge*overturn*rim*spit*(.43+1.14*shred);
    // Outside a gale, only the thin converging rim spills. Wind
    // and the residual swell together determine which tips can break.
    float spillEdge=focused*(1.-storm)*min(1.,breaker.y)*smoothstep(.067,.23,compression);
    plume+=surge*spillEdge*(2.7*edgeFoam+rim*spit)*shred*(1.-.82*farDetail);
    foamMask*=1.-.71*overturn;
    foamMask+=1.66*plume;
    // A second, coarser network is stretched downwind through the
    // older aerated water, leaving clear gaps between thin filaments.
    vec2 stretched=(lane*grainScale-vec2(0.,t*(.13+.23*storm)))/foamScale;
    // Filter at the footprint of the floating parcel. Tiny wind
    // wrinkles distort the net without blurring the entire strand.
    vec2 net=stretched*vec2(.042,.031);
    vec4 filmCells=textureGrad(field,net+.013*a+.007*packet,dFdx(net),dFdy(net));
    float vein=abs(filmCells.a+.14*(filmCells.b-.5)+.15*(cells.a-.5)-.54);
    float threadWidth=.024+min(.1,footprint*.14);
    float rope=1.-smoothstep(.003,threadWidth,vein);
    // Fine holes leave branching threads instead of chalky patches.
    float lines=smoothstep(.24,.75,filmCells.b+.21*cells.b);
    float veins=1.-smoothstep(.002,.039+min(.065,footprint*.13),abs(.62*cells.a+.38*rip.a+.09*breakup-.55));
    float retreat=smoothstep(.093,.43,max(drifted,compression*1.92))
      *smoothstep(.10,.21,rmsSlope)*(.32+.68*shred);
    float squall=smoothstep(.24,.79,.56*streak+.44*slick+.16*gust.a);
    float driftFoam=windFoam*(.81*thread+.018*lace+1.19*rope*shred)
      +retreat*(.35+.58*squall)*(.39*lines+1.24*veins*shred+1.77*rope+.75*thread);
    float lacing=smoothstep(.24,.73,filmCells.b+.21*(cells.a-.45));
    float spill=smoothstep(.19,.57,max(compression*1.86+.12*pos.y,drifted));
    driftFoam+=focused*lacing*(1.31*spill+.57*retreat)*(.3+.83*shred);
    foamMask+=surge*driftFoam*(1.-.78*farDetail);
    // At range a breaker shrinks to a glimmer on the high edge of
    // the swell. Keep it visible until the rain curtain closes in.
    float capEdge=smoothstep(.43,.69,fold+.07*(streak-.5))*smoothstep(.11,.2,rmsSlope);
    foamMask+=surge*.22*farDetail*capEdge*smoothstep(.47,.65,breakup+.18*streak);
  }
  float coverageFoam=bubbleEdge(foamMask)*foamCover;
  vec3 bubbles=mix(vec3(.38,.48,.56),vec3(.58,.44,.32),g)*(.53+.58*flakes+.27*litSlope);
  bubbles*=(.72+.31*fold)*(.69+.46*web+.126*rip.b);
  bubbles+=min(1.,aeration)*vec3(.087,.146,.138)*(.45+breakup);
  if(linkedSky)bubbles*=1.-.42*cloudShade;
  bubbles*=foamTint*(1.+surge*(.21+.51*lip));
  bubbles*=mix(vec3(1.),mix(vec3(.55,.63,.69),vec3(1.12,1.1,1.03),min(1.,intensity*litSlope))*(1.-.22*storm),response);
  bubbles+=foamTint*plume*(.44+.52*breakup+.33*litSlope)*(.29+.71*intensity);
  bubbles*=1.+surge*(.23+.32*web)*(1.-.64*farDetail);
  lightField=mix(lightField,bubbles,clamp(coverageFoam,0.,.96)*(.53+.47*flakes));

  if(ink>0.){
    // Paint in the moving water parcel's frame. Broad colour shapes
    // come from the actual slopes. Broken brush marks travel over them.
    vec2 uv=vec2(q.x+.18*q.y,q.y-.18*q.x)/brushScale;
    float scroll=clock*brushFlow;
    uv+=response*(.48*vec2(tangentX.y,tangentZ.y)+.62*(p-parcel))/brushScale;
    vec2 foldUV=uv*vec2(.021,.079)+.037*packet-.009*wind*scroll;
    vec4 blot=texture(field,foldUV);
    vec2 nib=uv*vec2(.054,.195)+.089*(blot.rg-.5)-vec2(.007,.037)*scroll;
    vec4 tip=texture(field,nib);
    float pigment=.72*blot.a+.28*tip.a;
    // A single continuous lighting coordinate drives both the contour
    // and the paint fill. Pigment varies the edges, never the swell phase.
    vec2 seaSlope=vec2(tangentX.y,tangentZ.y)+waveSlope-.50*steep;
    vec2 sunAxis=normalize(source.xz+vec2(.0001));
    float faceLight=-dot(seaSlope,sunAxis);
    float faceView=-dot(seaSlope,v.xz);
    float ridgeInk=clamp(.52+1.53*compression+.36*pos.y,0.,1.);
    float mark=clamp(.37+.83*faceLight+.39*faceView+.56*(ridgeInk-.5)
      +.105*(pigment-.5)+.37*shallow,0.,1.);
    vec2 tiltInk=vec2(tangentX.y,tangentZ.y)+.58*slope-.086*(blot.rg-.5);
    float faceInk=dot(tiltInk,normalize(source.xz+vec2(.001)));
    float toward=dot(tiltInk,v.xz);
    float density=clamp(.31+faceInk*.93-toward*.46+.27*compression+.23*pos.y+.31*(pigment-.5)+.37*shallow,0.,1.);
    density=mix(density,mark,response);
    float tone=printBand(density,steps);
    vec3 dye=dyeWater(mix(deep,shoal,tone));
    vec3 paint=dye*dye*(.7+.4*litSlope);
    float frontLight=clamp(.62+.31*intensity-.43*storm-.22*night,.14,1.36);
    vec3 warmth=mix(vec3(1.),vec3(.89,.56,.49),g);
    paint*=frontLight*warmth;
    paint=paint*medium.through+medium.scatter;
    if(!externalLight)paint=mix(paint,body,.82*showBed);
    float plate=printBand(clamp(reflectionWeight+.21*min(1.,reflection)*max(0.,toward),0.,1.),5.);
    paint=mix(paint,reflectedLight*.72,clamp(.68*plate+.28*reflectionWeight,0.,.85));
    // An irregular contour follows the boundary of a shadow pool. Its
    // sun-facing lip carries a second, narrower strip of reflected blue.
    float pool=mix(pigment+.65*faceInk+.11*compression+.11*pos.y,
      .21+.76*mark+.09*ridgeInk+.12*(tip.a-.5),response);
    float cut=.39+.075*(tip.r-.5)*(1.-.5*response);
    float outline=brushEdge(pool,cut-.016-.032*inkWeight)-brushEdge(pool,cut);
    float strand=brushEdge(pool,.63)-brushEdge(pool,.654+.036*inkWeight);
    float closeUp=1.-smoothstep(.12,1.12,footprintM/brushScale);
    float split=brushEdge(tip.a+.22*blot.b,.71-.34*paintBreaks);
    paint*=1.-.68*inkWeight*outline*closeUp;
    paint+=shoal*strand*split*closeUp*(.11+.34*inkWeight)*frontLight;
    float curl=pool+.14*blot.b+.19*fold+.08*tip.b;
    float brush=brushEdge(curl,1.13-.26*foam-.06*paintBreaks-.19*breakBias)*split*closeUp;
    float capInk=brushEdge(compression+.115*pos.y+.038*(tip.a-.5),.174-.077*foam-.072*breakBias);
    brush=mix(brush,capInk*split*closeUp*(.47+.53*ridgeInk),response);
    float skim=brushEdge(foamMask+.19*white*mix(1.,foam,response),.16+.065*response);
    float whiteInk=clamp(max(skim,brush*foam*1.4)+.45*surfLine,0.,1.);
    vec3 pearl=foamTint*mix(vec3(.84,1.43,1.52),vec3(1.52,.87,.54),g)*frontLight;
    paint=mix(paint,pearl,min(1.,bubbleEdge(whiteInk)*foamCover));
    // Use the same sky occlusion, sun and wake as the smooth finish.
    float flash=brushEdge(shine+.071*tip.b,.089);
    // Low light leaves alternating pools of shadow along a broken path.
    // At noon the same marks appear on sun-facing wavelets near the viewer.
    float track=band*exp(-abs(facingWave-source.y)*3.1);
    float stroke=.27*tip.a+.31*blot.a+.27*tip.b+.23*toward+.14*faceInk;
    float ribbon=brushEdge(stroke+.26*track+.14*visible,.748-.065*paintBreaks)*closeUp;
    float catchLight=smoothstep(.018,.34,faceLight+.49*faceView+.1*visible);
    float lip=brushEdge(mark,.57)-brushEdge(mark,.63+.055*inkWeight);
    float highlight=lip*(.22+.78*split)*catchLight+.74*capInk*catchLight*split;
    ribbon=mix(ribbon,highlight*closeUp*clamp(reflection,0.,1.),response);
    float sparks=brushEdge(shine*.8+.056*tip.b,.19);
    float hole=brushEdge(.39*tip.a+.47*blot.a+.2*tip.b,.39);
    paint+=glintColor*sunlight*(flash*(.086+.25*hole)+sparks*.7+
      (.16+.95*shimmer)*ribbon*openSky*(.32+.78*track)+.33*min(2.,shine));
    lightField=mix(lightField,paint,ink);
  }
  float hazeAmount=plain?0.:1.-exp(-dist*(.00048+.00145*haze+.00084*storm)*(externalLight?1.:1.-.51*mist*storm));
  if(response>0.&&!plain&&!externalLight){
    // Distance is in metres. Reduce contrast as the sightline crosses
    // the humid layer and converge toward the same sky radiance at grazing.
    float opticalPath=max(0.,dist-21.)*(.0011+.0023*haze+.0018*storm)*(1.-.44*gapLight);
    // A high camera sees through only a short column of dense sea air.
    // Keep the long grazing path at the horizon and in driving rain.
    if(naturalWeight>0.&&eye.y>5.){
      float above=smoothstep(5.,34.,eye.y)*smoothstep(.04,.48,facingWave);
      float vapour=mistColumn(pos.y,.055*frontShape.w);
      opticalPath*=1.-naturalWeight*above*(1.-vapour)*(.86-.57*storm);
      // Clear air above the surface contains much less spray. Limit
      // the near-vertical haze without thinning the horizon or rain.
      opticalPath*=1.-above*naturalWeight*(1.-storm)*(1.-rainCover())*.42;
    }
    hazeAmount=mix(hazeAmount,1.-exp(-opticalPath),response);
  }
  // Diffuse moonlight lifts the water body under cloud without adding a
  // second specular source. The full night visibility control still applies.
  if(!externalLight)lightField+=film*night*nightLift*(.46+.54*visible)*(.54+.46*litSlope)
    *vec3(.012,.022,.033)*skylight;
  lightField*=mix(vec3(1.),mix(vec3(.256,.366,.483),vec3(.53,.68,.79),moon),night);
  lightField=mix(lightField,mistLight(dot(-v,source)),hazeAmount*(.52+.4*openSky));
  lightField=seaMist(lightField,pos,-v,dist,dot(-v,source));
  lightField+=vec3(.32,.41,.51)*bolt*(.014+.43*reflectionWeight+.33*band*wide);
  float coolGray=dot(lightField,vec3(.22,.7,.08));
  lightField=mix(lightField,vec3(coolGray),.22*front);
  vec3 graded=gradeSea(lightField*irradiance);
  float y=dot(graded,vec3(.2126,.7152,.0722));
  graded=mix(vec3(y),graded,waterChroma);
  graded=clamp((graded-.32)*waterContrast+.32,0.,1.);
  if(gameStyle>0.){
    float contactFoam=max(foamMask,contact+.52*aeration);
    // Keep the scale of spray foam on a boat. The painted edge of
    // an impact already carries its own pixel or facet pattern.
    float wash=.34+.77*web+.4*breakup;
    float graphicRing=max(gamePixel,gameFacets)*smoothstep(.035,.24,rings);
    contactFoam*=mix(wash,1.,graphicRing);
    float shallowHit=variableBed?shoreFoam*(1.-smoothstep(.07,.65,layer)):0.;
    graded=gameSurface(graded,q,v,n,dist,shallow,layer,shallowHit,
      contactFoam,reflectionWeight,shine*sunlight,1.-cloudShade,medium);
  }
  graded=surfaceFinish(graded,facing,reflectionWeight,.7*gust.a+.3*streak,hazeAmount);
  float coverage=opacity;
  if(externalLight||inheritSky){
    float scattering=clamp(reflectionWeight+.87*coverageFoam+.34*shine*sunlight,0.,1.);
    coverage*=1.-showBed*medium.clear*(1.-scattering);
  }
#ifdef UNDAVELL_ZONES
  graded=zoneFinish(graded,(.55+.45*litSlope)*(1.-cloudShade),reflectionWeight,hazeAmount);
  coverage=mix(coverage,opacity,clamp(painted.bubbles*foamCover,0.,1.));
#endif
  // Finish the rain curtain after water-only grading so the color and
  // contrast at the far edge agree exactly with the visible sky.
  if(!externalLight&&film>0.&&dist>135.){
    float fade=squallVeil()*smoothstep(175.,640.,dist);
    graded=mix(graded,gradeSea(squallHorizon(-v)),fade);
  }
  // In a vertical view reflection contrast is weak. Resolve the foam
  // filaments separately from the hull reflection and the wind whitecaps.
  float aerial=smoothstep(.14,.84,v.y)*min(1.,foamCover)*(1.-max(ink,gameStyle));
  float churned=1.68*washField.b+.94*washField.r+.38*washField.a;
  float filaments=smoothstep(.26,.83,.41*breakup+.31*lace+.3*web+.14*tips+.38*clump);
  vec3 washLight=foamTint*mix(vec3(.22,.35,.47),vec3(.94,1.,.98),1.-night)*(1.-.4*storm);
  graded=mix(graded,washLight,aerial*min(.82,churned*(.12+.96*filaments)*(.37+.73*clump)));
  if(wakeGlow>0.){
    float disturbance=min(1.,washField.r+.62*washField.b+.56*washField.a+.46*aeration+.6*contact);
    float flash=smoothstep(.22,.7,.49*web+.37*lace+.39*breakup);
    graded+=vec3(.024,.78,1.21)*wakeGlow*wakeNight*wakeNight*disturbance*(.15+.85*flash);
  }
  return vec4(graded,coverage);
}
`

export const rocks=waterlineGLSL+mountainAir+`
uniform vec2 sternLevels[13];
// Sample the exposed faces in three planes. Contours never stretch
// into long stripes around a headland or under an orbiting camera.
vec4 rockField(vec3 weights,vec3 q,vec2 scale,float bias){
  vec2 a=vec2(q.z-.18*q.y,q.y-.08*q.z);
  vec2 b=vec2(q.x+.27*q.z,q.z-.15*q.x);
  vec2 c=vec2(q.x+.22*q.y,q.y+.12*q.x);
  return weights.x*texture(field,a*scale,bias)
        +weights.y*texture(field,b*scale,bias)
        +weights.z*texture(field,c*scale,bias);
}
vec3 maritime(vec3 ray){
  vec3 n=normalize(cross(dFdx(world),dFdy(world)));
  if(dot(n,ray)>0.)n=-n;
  vec3 source=underFront();
  float skyLight=.5+.5*n.y;
  float range=distance(eye,world);
  float glow=pow(max(.0,dot(source,ray)),5.);
  vec3 key=seaSun()*intensity;
  vec3 color;
  if(boat){
    vec3 paint=vary;
    bool lamp=paint.x>1.5,glass=paint.y>1.5;
    if(lamp)paint.x-=2.;
    if(glass)paint.y-=2.;
    // Rigid inverse transform keeps the weathering in ship metres. Only
    // the wet edge and reflected light follow the sea and world axes.
    vec3 local=(world-origin)*basis;
    // Only omit glazing when looking out from inside the wheelhouse.
    vec3 observer=(eye-origin)*basis;
    if(glass&&local.y>6.5&&abs(observer.x)<3.16&&observer.y>5.65&&observer.y<8.33&&abs(observer.z-4.)<3.97)discard;
    float end=smoothstep(9.,14.,abs(local.z));
    float run=mix(local.z,local.x+.22*local.z,end*smoothstep(.61,.96,abs(dot(n,basis[2]))));
    float age=grain(vec2(local.z+.61*local.x,local.y)*.052);
    float streak=grain(vec2(.29*run,.023*local.y)+.064*age);
    float edge=clamp(fwidth(local.y),.018,.32);
    vec3 edgeLevel=vec3(0.);
    if(profileAmount>0.){
      edgeLevel=contactLevel(local.x,local.z);
      if(styleId==2.&&local.z< -13.){
        float u=clamp(local.x/.6+6.,0.,12.);
        int k=min(11,int(u));
        vec2 stern=mix(sternLevels[k],sternLevels[k+1],u-float(k));
        float climb=mix(contactVelocity[0].x,contactVelocity[0].y,u/12.);
        edgeLevel=mix(vec3(stern,climb),edgeLevel,smoothstep(-14.22,-13.,local.z));
      }
    }
    float wet=1.-smoothstep(.04,1.48,world.y-profileAmount*edgeLevel.x+.32*(age-.5));
    float hull=(1.-smoothstep(3.7,4.15,local.y))*smoothstep(.03,.13,paint.g-paint.r);
    float trim=1.82+.36*smoothstep(-8.,14.,local.z);
    float stripe=1.-smoothstep(.018,.059+edge,abs(local.y-trim));
    float rust=hull*smoothstep(.53,.78,streak+.16*(age-.5));
    paint=mix(paint,vec3(.41,.19,.091),.56*rust);
    paint=mix(paint,vec3(.75,.69,.5),hull*stripe*(.58-.4*rust)*(.095/(.095+edge)));
    float incidence=max(0.,dot(n,source));
    vec3 reflected=reflect(ray,n);
    float align=clamp(dot(reflected,source),0.,1.);
    float rim=pow(1.-clamp(-dot(n,ray),0.,1.),4.);
    float shadow=1.-.58*(1.-smoothstep(1.4,3.2,local.y))*(1.-smoothstep(-11.,-7.,local.z));
    float sheen=pow(align,22.+wet*52.)*(.38+.62*max(n.y,0.));
    vec3 fill=mix(vec3(.056,.072,.079),vec3(.32,.4,.49),skyLight)*(1.-.34*storm);
    color=paint*paint*(fill+key*incidence*.93)*(.72+.47*age)*(1.-.49*wet);
    color*=shadow*(1.-.38*glow)*(1.-.46*cinema()*dusk()*glow);
    float sideWall=smoothstep(2.56,2.98,abs(local.x))*(1.-smoothstep(3.27,3.63,abs(local.x)));
    float house=smoothstep(-.32,.52,local.z)*(1.-smoothstep(7.42,8.76,local.z));
    float shelter=sideWall*house*(1.-smoothstep(5.44,5.67,local.y))*smoothstep(3.56,5.39,local.y);
    color*=1.-.51*shelter;
    if(hull>.1){
      // Slender welded plate seams and the shadow under the rub rail.
      vec2 panel=fract(vec2((run+.19)*.281,(local.y+.3)*1.16));
      vec2 seam=min(panel,1.-panel);
      float weld=exp(-min(3.56*seam.x,.86*seam.y)*113.);
      float height=3.23+.64*pow(clamp(local.z/14.25,0.,1.),2.)-local.y;
      float belt=exp(-abs(height)*6.7);
      color*=1.-hull*(.32*belt+.25*weld*(1.-smoothstep(.012,.075,edge)));
    }
    color+=key*(.019+.088*wet)*sheen+fill*(.009+.094*rim)*(.6+.6*wet);
    // Broken cold rim on the wet edge. Keep the reflected hull dark
    // where it meets the water and leave navigation lights unaffected.
    float glancing=pow(1.-clamp(-dot(n,ray),0.,1.),2.);
    float coat=pow(max(0.,dot(reflected,source)),9.);
    color+=key*wet*(.006+.074*coat)*(.38+.62*streak)*(.38+.62*glancing);
    color+=key*.026*glancing*(.52+age)*glow;
    // Small runs of salt and diffuse skylight on the upper hull plating.
    vec2 plating=vec2(run+.13*local.x,local.y);
    float salts=grain(plating*vec2(.61,.089)+streak*.017);
    float oxide=smoothstep(.52,.77,streak+.31*(salts-.48));
    float band=smoothstep(1.32,3.31,local.y);
    float drip=hull*oxide*band;
    color+=hull*vec3(.014,.038,.055)*(.18+.83*skyLight+.33*salts)*(.41+.59*band);
    color=mix(color,vec3(.118,.053,.026),.32*drip);
    color+=vec3(.12,.132,.148)*hull*pow(salts,4.)*band;
    if(profileAmount>0.&&styleId==0.&&!glass&&!lamp){
      // Local sky occlusion below the gallery and wheelhouse overhang.
      // Keep the streaks fixed to painted steel as the vessel rolls.
      vec3 u=vec3(abs(local.x),local.y,local.z);
      float aboveDeck=smoothstep(3.36,3.59,u.y);
      float canopy=exp(-abs(u.y-5.38)*2.83)*house;
      float sill=exp(-abs(u.y-6.45)*7.6)*house;
      float deckEdge=exp(-abs(u.y-3.72)*3.7);
      float undercut=aboveDeck*(.45*canopy+.36*sill+.38*deckEdge)*(1.-max(0.,n.y));
      vec3 steel=color*(1.-undercut)*(.82+.31*salts);
      // Recessed scuppers, fender shadows and the corresponding salt
      // runs pick out scale even on the side sheltered from direct sun.
      float rail=1.-smoothstep(.04,.23,abs(u.y-3.26-.64*pow(max(u.z/14.25,0.),2.)));
      float drains=1.-smoothstep(.11,.43,abs(mod(u.z+.92,1.84)-.92));
      float streaks=drains*smoothstep(.48,.77,salts+.31*streak)*smoothstep(1.26,3.2,u.y);
      float ring=length(vec2(u.z-clamp(round((u.z-3.63)/5.91),-2.,0.)*5.91-3.63,u.y-2.42));
      float tire=1.-smoothstep(.08,.45,abs(ring-.49));
      steel*=1.-hull*(.34*rail+.59*tire);
      steel=mix(steel,vec3(.105,.047,.018)*(.5+incidence),.38*streaks*hull);
      // Diffuse bounce from a moving, sunlit sheet of water. It reaches
      // the shaded paint just above the wet line, then falls off rapidly.
      float height=max(0.,world.y-edgeLevel.x);
      float bounce=grain(vec2(.13*run+.045*t,.28*height+.092*t)+.11*streak);
      float flicker=smoothstep(.29,.78,bounce+.17*edgeLevel.z);
      steel+=vec3(.009,.026,.032)*hull*exp(-.92*height)*(.25+1.39*flicker)
        *intensity*(1.-.78*storm)*(.72+.28*incidence);
      color=mix(color,steel,profileAmount);
    }
    if(styleId==2.&&!glass&&!lamp){
      // Wet enamel is darker under the gunwale. Salt and runoff vary
      // along each plate, with rust concentrated under the rail.
      float side=abs(dot(n,basis[0]));
      float lightEdge=clamp(.13+.87*intensity,.16,1.3);
      vec4 patina=texture(field,plating*vec2(.095,.057)+age*.021,-.83);
      float chips=clamp(.5+2.43*(patina.a-.5)+.56*(patina.r-.5),0.,1.);
      float wear=smoothstep(.56,.73,salts+.32*(chips-.48));
      float lip=3.4+.46*clamp((-local.z-9.)/5.25,0.,1.);
      float under=exp(-abs(local.y-lip+.17)*4.1);
      color*=1.-hull*(.36*under+.16*wear);
      color+=hull*vec3(.085,.031,.009)*wear*(.16+.84*oxide)*lightEdge;
      float fleck=smoothstep(.76,.92,chips)*smoothstep(.51,.68,streak+.15*age);
      color+=vec3(.146,.159,.163)*fleck*lightEdge*(.24+.52*side+.52*paint.g);
      color+=vec3(.001,.008,.011)*hull*lightEdge;
      float aft=smoothstep(11.,13.,-local.z);
      float frame=smoothstep(3.98,4.8,local.y)*aft;
      color*=1.-.37*frame*(1.-.68*wear);
      float orange=smoothstep(.06,.35,paint.r-paint.b);
      color+=vec3(.095,.031,.009)*frame*orange*chips*lightEdge;
      // The registration and draft marks are raised painted fittings.
      float enamel=smoothstep(.5,.86,paint.g);
      color+=enamel*(.023+.115*aft)*vec3(1.,.96,.81)*(.46+chips)*lightEdge;
      float sideLight=smoothstep(.35,.91,dot(n,basis[0]))*smoothstep(1.45,4.1,local.y);
      color+=vec3(.09,.093,.09)*sideLight*lightEdge*(.06+.53*salts+.46*chips);
      float bight=exp(-abs(lip-local.y+.15)*11.);
      color+=vec3(.2,.16,.097)*bight*lightEdge*(.23+side)*(.4+chips);
      // Backlight catches the lips of steel rails and roof edges.
      float silver=smoothstep(.42,.73,paint.g)*(1.-smoothstep(.53,.84,paint.r-paint.b));
      float rimLight=pow(max(0.,n.y),3.)+.53*glancing;
      color+=silver*rimLight*lightEdge*vec3(.53,.46,.39)*(.21+.79*chips);
      // A soft shadow inside the flanges and a broken wet highlight on
      // the upper wraps keep the cable separate from the deck boxes.
      if(abs(local.z+5.8)<1.42&&abs(local.x)<2.96&&local.y>3.73){
        float turn=smoothstep(4.71,6.24,local.y);
        float groove=grain(vec2(1.87*local.x,.16*local.y));
        color*=.27+turn*(.31+.64*groove);
        float winding=.5+.5*cos((abs(local.x)-.19)*58.1776);
        float fibre=smoothstep(.19,.91,.92*winding+.42*groove);
        color+=vec3(.14,.123,.087)*turn*(.041+.83*fibre*turn)*lightEdge;
        color+=vec3(.107,.101,.086)*pow(turn,5.)*groove*lightEdge;
      }
      float beam=1.-smoothstep(.012,.075+edge,abs(local.y-lip+.014));
      float skyBand=max(0.,dot(n,normalize(source+vec3(.0,.33,.0))));
      float polish=pow(skyBand,6.)+.33*pow(glancing,2.)+.15*skyLight;
      color+=vec3(.32,.36,.39)*lightEdge*polish*(.32+.91*chips)*
        (.07+.32*beam+.104*side+.12*frame);
      color*=.66+.63*chips;
    }
    // A rotating sweep is emitted by the starboard radar display.
    if(abs(local.z-6.88)<.04&&local.x>.42&&local.x<1.11){
      vec2 point=local.xy-vec2(.77,6.8);
      float theta=t*1.58;
      float scan=dot(normalize(point+vec2(.0001)),vec2(cos(theta),sin(theta)));
      color+=vec3(.014,.42,.36)*pow(max(0.,scan),29.)*(1.-smoothstep(.083,.115,length(point)));
    }
    if(glass){
      float openSky=smoothstep(-.07,.25,reflected.y);
      vec3 glassSky=mix(vec3(.022,.041,.052),vec3(.15,.25,.37),openSky);
      float pane=grain(reflected.xz*.28+reflected.y*.17);
      float bank=smoothstep(-.04,.03,reflected.y-.04-.18*storm*pane);
      glassSky=mix(vec3(.016,.029,.043),glassSky,bank);
      color=paint*paint*.19+glassSky*(.15+.67*rim)*(.65+pane)+key*pow(align,106.)*.58;
      if(profileAmount>0.&&styleId==0.){
        // Panes look into different parts of the sky. An angular horizon
        // slides through them with pitch and roll rather than a fixed tint.
        float frame=dot(n,basis[0]);
        float along=abs(frame)>.7?local.z-.69:local.x+3.14;
        float paneID=floor(along/1.38);
        float warp=fract(sin(17.1*paneID+2.3*frame)*91.17)-.5;
        float sky=smoothstep(-.052,.046,reflected.y+warp*.047);
        vec3 vault=mistLight(dot(source,reflected));
        float sunward=max(.0,dot(source,reflected));
        vec3 sea=vec3(.049,.11,.147)*(.68+.55*pane)*(1.-.6*storm);
        vec3 reflectedSky=mix(sea,vault,sky)*(.11+.28*rim+.037*warp);
        float visor=1.-.59*smoothstep(7.88,8.34,local.y);
        vec3 glassLight=(paint*paint*.14+reflectedSky+key*pow(sunward,85.)*.67)*visor;
        color=mix(color,glassLight,profileAmount*smoothstep(5.91,6.54,local.y));
      }
      if(styleId==2.&&local.y>6.5){
        float u=abs(dot(n,basis[0]))>.6?local.z:local.x;
        float tint=grain(vec2(floor(u*1.04),3.1));
        // Scaled silhouettes seen through the two layers of glazing.
        float offset=u+clamp(dot(ray,basis[0])*1.38,-1.2,1.2);
        float seat=length(vec2((abs(offset)-1.37)*1.85,local.y-6.63));
        float silhouette=smoothstep(.49,.59,seat)*smoothstep(6.58,6.91,local.y);
        float horizon=smoothstep(-.19,.16,reflected.y+.12*(tint-.5));
        vec3 window=mix(vec3(.016,.045,.064),mistLight(dot(source,reflected)),horizon);
        float shade=1.-.72*smoothstep(7.69,8.33,local.y);
        color=window*(.067+.213*rim+.052*tint)*shade+key*pow(align,89.)*.69;
        float skySlit=1.-smoothstep(6.98,7.31,local.y+.15*reflected.y+.23*age-.32*tint);
        color+=vec3(.073,.163,.21)*(.39+.61*tint)*silhouette*shade*intensity*(.09+skySlit);
        color*=.67+.19*tint;
      }
      float drip=grain(vec2(local.z*.29+local.x*.38,local.y*.031));
      color+=glassSky*storm*smoothstep(.56,.88,drip)*.16;
      // Interior light through the bridge windows, strongest aft at dusk.
      float cabin=smoothstep(6.1,6.35,local.y)*(1.-smoothstep(6.5,7.1,local.z));
      color+=vec3(1.,.46,.14)*cabin*(.032*dusk()+.021*storm+.85*night)*(.48+age)*(styleId==2.?.24:1.);
    }
    // Wet paint follows the multi-band waterline. Bow impacts briefly
    // push fine white water above the crest and leave darker wet streaks.
    if(local.y<3.7&&world.y<2.43+profileAmount*max(0.,edgeLevel.x)){
      float level=0.,climb=0.;
      if(profileAmount<1.)for(int i=0;i<15;i++){
        vec4 w=waves[i];
        float phase=dot(w.xy,world.xz)*w.z+phases[i].y-t*phases[i].x;
        level+=w.w*sin(phase);
        climb+=w.w*cos(phase)*(dot(w.xy,basis[2].xz)*shipSpeed*w.z-phases[i].x);
      }
      float front=smoothstep(4.,12.,local.z);
      float drive=smoothstep(.16,7.68,shipSpeed);
      level=mix(level,edgeLevel.x,profileAmount);
      climb=mix(climb,edgeLevel.z,profileAmount);
      float depth=level-profileAmount*edgeLevel.y;
      float immersed=mix(1.,smoothstep(-.69,.08,depth),profileAmount);
      if(styleId==2.)immersed=mix(1.,smoothstep(-.82,.04,depth),profileAmount);
      float impact=smoothstep(.09,1.46,climb+depth*.68)*immersed;
      vec2 seamUV=vec2(run+.48*t*shipSpeed,world.y-level);
      vec4 lace=textureLod(field,seamUV*vec2(.16,.39)+vec2(0.,t*.075),.92);
      float rise=drive*(.062+.34*front)*immersed+impact*(.13+.35*front);
      if(styleId==2.){
        // Restrict run-up to the instant of entry. Outgoing foam and
        // spray have their own world-space motion away from the hull.
        float entry=smoothstep(.04,1.32,climb)*immersed;
        rise=.024*drive*immersed+entry*(.045+.19*front)*(.55+.62*lace.b);
      }
      float waterline=world.y-level-rise*(.58+.77*lace.a);
      float rimWet=exp(-max(.0,waterline)*1.63);
      color=mix(color,color*.57+vec3(.013,.025,.031)*(.37+streak),rimWet);
      float crest=1.-smoothstep(.0,.12+.18*impact+.094*drive,waterline+.31*(lace.a-.5));
      float froth=smoothstep(.21,.77,lace.a+.18*lace.b+.22*age);
      float aerate=mix(.2+.94*drive+.51*impact,1.19*drive+.92*impact,facetResponse);
      // Paint only the narrow fringe. The submerged steel is occluded
      // by the actual surface and must never become a panel of white.
      if(styleId==2.){
        float fringe=waterline+.11*(lace.b-.5);
        crest=smoothstep(-.11,-.036,fringe)*(1.-smoothstep(.0,.048+.09*impact,fringe));
        froth*=(.13+.67*smoothstep(-.16,1.24,climb))*(.23+.94*lace.a);
      }
      color+=vec3(.27,.37,.43)*wash*wakeFoam*crest*froth*aerate*immersed;
    }
    // Bounce from the working deck and the aft lamps.
    vec3 delta=vec3(abs(local.x),local.yz)-(styleId==2.?vec3(2.32,8.04,-13.24):vec3(2.34,7.66,-12.93));
    float lampFalloff=1./(1.+.37*dot(delta,delta));
    if(styleId==2.)lampFalloff*=.45+1.76*exp(-dot(delta,delta)*1.83);
    color+=vec3(.98,.58,.29)*lampFalloff*(.025+.12*storm+.52*night)*paint;
    if(!glass&&local.y>3.38&&local.y<5.2&&n.y>.59){
      float wetMetal=grain(local.xz*.38+vec2(.11,.57));
      color*=.86+.31*wetMetal;
      color+=key*(.023+.08*storm)*smoothstep(.25,.78,wetMetal)*glancing;
    }
    if(gameFinish>0.&&!lamp){
      float bounce=.48+.52*max(0.,dot(n,source));
      vec3 panel=paint*paint*(.41+.87*bounce)*(.56+.44*intensity);
      color=mix(color,panel+.024*vec3(.28,.74,1.),gameFinish*.28*(1.-.7*storm));
      if(gameStyle>0.){
        float cool=smoothstep(.02,.12,paint.b-paint.r);
        float orange=smoothstep(.09,.25,paint.r-paint.b);
        vec3 lacquer=mix(paint*paint,vec3(.013,.113,.31),cool*.86);
        lacquer=mix(lacquer,vec3(.91,.19,.024),orange*.8);
        if(glass)lacquer=mix(vec3(.014,.043,.08),vec3(.064,.28,.42),glancing);
        float matte=max(gameFacets,gamePixel);
        float key=mix(bounce,floor(bounce*4.+.37)/4.,matte);
        vec3 hull=lacquer*(.47+.65*key)*(.54+.46*intensity);
        hull*=mix(vec3(1.),vec3(.56,.72,1.),.77*night)*(1.-.58*storm);
        color=gamePaint(mix(color,hull,gameStyle*(.67+.27*matte)*(1.-.29*storm)));
      }
    }
    if(ink>0.&&!lamp){
      // Cull material weathering under the illustrated paint. Use hull
      // coordinates for the rub rail, boot stripe and wheelhouse glass.
      vec3 base=vary-vec3(0.,glass?2.:0.,0.);
      float value=dot(base,vec3(.24,.66,.10));
      float warmPaint=smoothstep(.07,.27,base.r-base.b);
      float pearl=smoothstep(.47,.84,value);
      float marine=smoothstep(.035,.145,base.b-base.r);
      vec3 coat=mix(vec3(.009,.021,.058),vec3(.135,.25,.36),smoothstep(.07,.5,value));
      coat=mix(coat,vec3(.009,.102,.31),marine);
      coat=mix(coat,mix(vec3(.8,.048,.025),vec3(1.3,.44,.036),smoothstep(.23,.67,base.g)),warmPaint);
      coat=mix(coat,vec3(1.42,1.28,.98),pearl);
      float panel=smoothstep(.07,.16,dot(n,source)+n.y*.19);
      float crown=smoothstep(.51,.59,n.y);
      float band=smoothstep(1.16,1.16+edge,local.y-.024*local.z);
      float rail=1.-smoothstep(.057,.06+edge,abs(local.y-trim));
      coat=mix(coat,vec3(.018,.24,.57),hull*band);
      coat=mix(coat,vec3(1.22,.82,.26),hull*rail);
      if(glass){
        vec2 glassUV=local.xy+.46*local.zy;
        float slash=abs(fract(glassUV.x*.31-glassUV.y*.22+dot(ray,basis[0])*.35)-.5);
        coat=mix(vec3(.009,.07,.19),vec3(.09,.58,.91),smoothstep(6.63,8.4,local.y));
        float gleam=1.-smoothstep(.026,.067,slash);
        if(styleId==3.){
          float pixelWidth=max(.015,fwidth(glassUV.x)*.31+fwidth(glassUV.y)*.22);
          gleam=(1.-smoothstep(.018,.062+.45*pixelWidth,slash))*min(1.,.09/pixelWidth);
        }
        coat+=vec3(.5,.95,1.)*gleam;
      }
      vec3 shade=mix(vec3(.48,.59,.87),vec3(1.1,1.02,.88),panel);
      shade=mix(shade,vec3(1.32,1.24,1.08),crown);
      float rim=1.-smoothstep(.035,.24,abs(dot(n,ray)));
      vec3 enamel=coat*shade*(1.-.59*inkWeight*rim);
      enamel*=mix(vec3(1.),vec3(1.21,.67,.42),dusk());
      enamel*=(.4+.60*intensity)*(1.-.48*storm);
      color=mix(color,enamel,ink);
    }
    if(lamp){
      color=paint*paint*(.98+1.2*storm+1.5*dusk()+21.*night);
      if(styleId==2.&&local.z< -12.)color*=vec3(2.95,2.36,2.24);
    }
  }else{
    // Weathered basalt. All scales are in world metres, including on the
    // back of an island and in the reflected view. Use the fractal channel
    // of the surface field, keeping the ocean normal and foam patterns out.
    vec3 stone=normalize(dot(vary,ray)>0.?-vary:vary);
    vec3 slope=normalize(.43*stone+.57*n);
    vec3 planes=stone*stone;
    planes/=max(.01,dot(planes,vec3(1.)));
    vec2 uv=vec2(world.x+.51*world.z+.27*world.y,world.y+.17*world.x-.08*world.z);
    float grainRock=rockField(planes,world,vec2(.19),.15).a;
    float fold=grain(uv*.0025);
    float warp=grain(uv*.008+vec2(.173,.31));
    // Broad joints fan down towards the sound. Hard bedding interrupts
    // them, leaving a worn lip on the high side of each fracture.
    float lean=tanh(world.x*.02);
    vec3 split=world;
    split.x-=lean*.29*world.y;
    split.x+=.24*world.z+4.5*(warp-.5)+.79*(grainRock-.5);
    split.y+=.16*world.x-.09*world.z+4.*(fold-.5);
    float bed=rockField(planes,split,vec2(.008,.046),.58).a;
    split.x+=1.31*(bed-.5);
    float seam=grain(vec2(split.x*.039,(split.y+.17*split.z)*.0088));
    float chip=grain(vec2(split.x*.131+.024*split.y,split.y*.042));
    float joint=smoothstep(.24,.59,seam+.26*(chip-.5));
    float cut=abs(.5-seam+.115*(bed-.5));
    float edge=1.-smoothstep(.008,.042,cut);
    float breakage=smoothstep(.32,.69,bed+.24*(grainRock-.5));
    float ledge=smoothstep(.38,.51,bed+.066*(chip-.5));
    float grit=rockField(planes,world,vec2(.7),.0).a;
    float relief=.63*joint+.21*edge+.39*ledge+.72*chip+.4*grainRock+.16*grit;
    vec3 du=dFdx(world),dv=dFdy(world);
    vec3 across=cross(dv,slope),down=cross(slope,du);
    float area=dot(du,across);
    vec3 grad=(across*dFdx(relief)+down*dFdy(relief))*sign(area)/max(.00001,abs(area));
    n=normalize(slope-grad*inversesqrt(1.+.68*dot(grad,grad)));
    skyLight=clamp(.43+.57*n.y,.08,1.);
    // Soil gathers on the benches, well clear of the wave-washed rock.
    float tide=1.-smoothstep(.28,3.8,world.y+1.5*(bed-.5));
    float moss=vegetation*(1.-tide)*(1.-smoothstep(33.,82.,world.y));
    moss*=smoothstep(.52,.79,slope.y+.39*(warp-.5)+.41*(bed-.5)+.28*(grainRock-.5));
    vec3 basalt=mix(vec3(.026,.042,.046),vec3(.117,.118,.109),.54*bed+.46*chip);
    vec3 turf=mix(vec3(.099,.087,.058),vec3(.28,.197,.104),.62*warp+.38*grainRock);
    vec3 albedo=mix(basalt,turf,clamp(moss,0.,1.));
    float cavity=.44+.39*joint+.19*ledge+.51*(chip-.5)+.51*(grainRock-.5);
    cavity*=max(.32,1.+.84*(grit-.5)+.71*(warp-.5));
    float wet=max(tide,.54*storm*(1.-joint));
    vec3 window=normalize(source+vec3(-.67*lean,.68,-.77));
    float incidence=dot(n,window);
    float keyLight=max(0.,incidence);
    float sunPatch=smoothstep(.23,.62,fold+.52*(warp-.5));
    float shadow=1.-.79*storm*smoothstep(47.,127.,world.y);
    float facingLight=smoothstep(-.11,.57,dot(slope,window));
    vec3 fill=vec3(.47,.74,.91)*(.61+.64*skyLight)*(.67+.33*skylight);
    vec3 rim=key*vec3(1.,.9,.73)*keyLight*(.275+.51*sunPatch);
    color=albedo*cavity*(fill+rim)*(1.-.49*wet);
    // Broken glancing light on ledges, not individual glossy pebbles.
    float catchLight=smoothstep(.47,.93,incidence)*(.23+.77*facingLight);
    float lip=edge*(.04+.73*breakage)+.32*max(0.,ledge-breakage);
    float polish=pow(max(0.,dot(n,normalize(window-ray+vec3(.0001)))),12.);
    color+=key*vec3(.38,.32,.23)*catchLight*(.036+lip)*(.21+.85*sunPatch)*(1.-.68*moss);
    color+=key*polish*(.009+.054*wet)*(.24+joint)*(.2+.8*sunPatch);
    // The shallow broken side of each tilted bed catches a sliver of
    // light, while the sunken joint beneath stays cool and wet.
    float wall=split.x+.45*split.y*(fold-.5)+6.3*(warp-.5);
    vec2 seams=vec2(grain(vec2(wall*.064,split.y*.0091)),bed);
    seams+=vec2(.17*chip,.26*warp)+vec2(.26,.19)*(grainRock-.5);
    vec2 cuts=seams-vec2(.59,.63);
    vec2 width=max(fwidth(cuts),vec2(.027));
    vec2 trim=(1.-smoothstep(width*.1,width*.9,abs(cuts)))*min(vec2(1.),.087/width);
    float erosion=trim.x*(.17+.57*breakage)+trim.y*(.14+.53*joint);
    float rake=smoothstep(.13,.75,incidence+.53*(chip-.5));
    float worn=rake*(.12+.88*facingLight)*(.12+.88*sunPatch);
    color+=key*vec3(.49,.396,.29)*erosion*worn*(1.-.53*moss);
    // Soft light from the opening picks out the soil on shallow shelves.
    float skyEdge=smoothstep(.19,.82,skyLight)*smoothstep(.16,.64,chip+.26*(bed-.5));
    color+=key*vec3(.157,.121,.061)*moss*skyEdge*(.21+.79*facingLight);
    color*=shadow*(.78+.24*facingLight);
    // Fine, sheltered outcrops lose the hard raking highlights of the
    // exposed cliff. The wet rock retains its silhouette above the surf.
    float shelter=(1.-smoothstep(9.,32.,world.y))*(1.-smoothstep(220.,425.,world.z));
    color=mix(color,vec3(.045,.068,.077)*cavity,.32*shelter*storm);
    // A rain-fed cleft on the east headland, following the dipping seam
    // from the saddle to the tide line. Its width is measured in metres.
    float channel=world.x-.634*world.z+.29*(26.-world.y)+.9*(warp-.5);
    channel+=.32*sin(world.y*.44)+.72*smoothstep(3.,8.,world.y);
    float footprint=clamp(fwidth(channel),.08,1.8);
    float runoff=1.-smoothstep(.06,.25+footprint,abs(channel+.39*(chip-.5)));
    runoff*=smoothstep(220.,241.,world.z)*(1.-smoothstep(267.,278.,world.z));
    runoff*=storm*rain*smoothstep(.3,4.,world.y)*(1.-smoothstep(21.,26.,world.y));
    float rivulet=grain(vec2(world.x*.14,world.y*.061+t*.46));
    color+=vec3(.154,.23,.26)*runoff*(.19+1.27*rivulet)*min(1.,.42/footprint);
    // Sample only rock fragments near the channel waterline. Use the
    // actual geometry and wave phases, without a painted coastline mask.
    if(facetResponse>0.&&storm>.18&&world.y<2.4&&range<425.&&shoreFoam>0.){
      float lift=0.,arrival=0.;
      for(int i=0;i<13;i++){
        vec4 w=waves[i];
        float th=dot(world.xz,w.xy)*w.z+phases[i].y-t*phases[i].x;
        lift+=w.w*sin(th);
        arrival-=w.w*phases[i].x*cos(th);
      }
      float rise=smoothstep(-.11,1.12,arrival+.53*lift);
      float wetHeight=world.y-lift;
      vec4 washLine=textureLod(field,vec2(uv.x*.24,wetHeight*.6+t*.21),1.05);
      float boundary=1.-smoothstep(.04,.18+.74*rise,abs(wetHeight-.2*rise)+.3*(.5-washLine.a));
      float sprayLine=smoothstep(.27,.76,washLine.a+.34*washLine.b+.26*joint);
      float force=facetResponse*shoreFoam*storm*foam*smoothstep(.0,.52,rise+lift);
      color+=vec3(.34,.44,.49)*boundary*sprayLine*force*(1.-.82*night)*(1.-smoothstep(211.,425.,range));
    }
  }
  if(ink>0.){
    // Match the painted sea without replacing the model or its wake.
    float value=max(.002,dot(color,vec3(.21,.72,.07)));
    float tone=sqrt(value)*steps;
    float band=(floor(tone)+smoothstep(.42,.58,fract(tone)))/steps;
    vec3 flatPaint=color*clamp((band*band+.007)/value,.58,1.61);
    float edge=1.-smoothstep(.0,.08+.18*inkWeight,abs(dot(n,ray)));
    flatPaint*=1.-.76*inkWeight*edge;
    flatPaint+=vec3(.005,.009,.023)*(1.-smoothstep(.01,.13,value));
    color=mix(color,flatPaint,ink);
  }
  // Backlit forms retain their rim. Cut the ambient lift on the
  // shaded hull and wet cliffs so the low banks of fog stand apart.
  color*=1.-storm*cinema()*(boat?.4:.19)*(1.-.69*night);
  color*=1.-.86*night;
  if(!externalLight)color*=irradiance;
  color+=bolt*vec3(.139,.21,.29)*skyLight*(.085+.915*max(dot(n,source),0.));
  if(!boat&&!externalLight&&cinema()>0.){
    float h=max(0.,world.y)*frontShape.w;
    float heightFog=mistColumn(world.y,.084*frontShape.w);
    float path=max(0.,range-52.);
    float density=(.00032+.00071*haze)*path+.0025*path*heightFog*mist;
    float facing=pow(max(0.,dot(source,ray)),13.*frontShape.y);
    float back=pow(max(0.,dot(normalize(source.xz),normalize(ray.xz+vec2(.00001)))),32.);
    vec3 air=mix(vec3(.066,.105,.129),mistLight(dot(source,ray)),.22+.32*back);
    air*=1.-.81*night;
    float hazeLayer=1.-exp(-density*(.73+.77*back+.27*facing)*(1.-.48*smoothstep(117.,179.,h)));
    hazeLayer*=1.-.24*storm*smoothstep(48.,127.,h)*smoothstep(105.,263.,world.x);
    // Low maritime air veils the foothills more strongly than the tops.
    float shelf=smoothstep(233.,488.,range)*(1.-smoothstep(32.,104.,h));
    hazeLayer+=shelf*(1.-hazeLayer)*(.23+.21*back)*mist;
    color=mix(color,air,hazeLayer);
    vec2 adv=wind*mistDrift*t*.0016;
    float low=exp(-.10*h);
    float bank=grain(world.xz*.005-adv);
    float skirt=1.-smoothstep(5.,44.,h);
    float mass=skirt*(.09+.22*bank)*smoothstep(220.,487.,range);
    float fog=mist*(.15+.85*storm)*smoothstep(117.,338.,range)*mass;
    // Diffuse overcast keeps the distant crests in a separate tonal plane.
    float rear=smoothstep(610.,820.,world.z)*smoothstep(270.,730.,range);
    float high=smoothstep(67.,153.,h);
    fog+=.081*mist*storm*high*smoothstep(405.,822.,range)*bank;
    fog+=.094*mist*storm*smoothstep(172.,325.,world.x)*smoothstep(192.,325.,range);
    // Windborne salt spray scatters light across the foot of the cliffs.
    fog+=.32*mist*storm*exp(-.102*h)*smoothstep(94.,301.,range);
    fog+=rear*(.106+.124*bank)*mist*storm*(1.-.92*smoothstep(-302.,252.,world.x));
    float sunward=smoothstep(-.4,.38,dot(ray.xz,vec2(source.z,-source.x)));
    vec3 veil=(vec3(.134,.211,.252)+key*(.047+.19*back))*(1.-.87*night);
    fog+=sunward*mist*storm*.73*smoothstep(164.,316.,range)*exp(-.045*h);
    color=mix(color,veil,1.-exp(-fog));
    float spray=exp(-h*.092)*smoothstep(150.,389.,range)*mist;
    color=mix(color,vec3(.11,.172,.206)*(1.-.91*night),.22*spray);
    color=mix(color,air,low*.43*mist*smoothstep(79.,400.,range));
    color=mix(color,veil,exp(-h*.33)*mist*storm*smoothstep(132.,413.,range)*(.36+.5*bank));
    // Far rock loses its contrast under the rain shafts. Only its
    // base tends toward the brighter strip of air at sea level.
    float curtain=squallVeil()*smoothstep(572.,1020.,range);
    vec3 backAir=mix(squallHorizon(ray),air*.75,smoothstep(.0,.094,ray.y));
    color=mix(color,backAir,curtain*(1.-.88*smoothstep(38.,151.,h)));
    return capClouds(color,ray,range);
  }
  float fog=1.-exp(-max(0.,range-25.)*(.001+.0036*haze)*(boat?.25:1.));
  vec3 mist=mistLight(dot(source,ray));
  if(!boat){
    float bank=smoothstep(78.,397.,range);
    mist=mix(mist,vec3(.071,.094,.128)*(1.-.89*night),smoothstep(.02,.43,ray.y)*bank);
    fog*=mix(.105,1.,bank);
    fog+=.074*storm*exp(-max(0.,world.y)*.21*frontShape.w)*smoothstep(42.,157.,range)*(1.-fog);
  }
  color=seaMist(mix(color,mist,fog),world,ray,range,dot(ray,source));
  if(!externalLight&&cinema()>0.&&range>135.)
    color=mix(color,squallHorizon(ray),squallVeil()*smoothstep(135.,465.,range));
  return color;
}
`
