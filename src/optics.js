import {rampGLSL,rampTableGLSL} from './ramp.js'
import {depthGLSL} from './bathymetry.js'
import {landingGLSL} from './zones.js'
import * as passage from './passage.js'
import {waveCount} from './surface.js'
import {drySurface} from './scenery.js'

// Shared by both rendering adapters. A spatially fixed rain grid gives
// the same rain contacts at every quality, with a smaller radius on Low.
export function rainSide(quality){
  return quality==='low'?48:quality==='high'||quality==='ultra'?74:62
}
export function stormPulse(settings,time,offshore){
  const {flash,lightning,storm,filmGrade,facetResponse}=settings
  if(!flash||!lightning||storm<=.62)return 0
  // Use absolute time so pausing, recording, and reflection renders agree.
  // Each storm cell can discharge twice, at slightly irregular intervals.
  const slot=Math.floor(time/10.87)
  const variation=Math.sin(12.89*slot)*1.53+Math.sin(3.37*slot)*.88
  const age=time-10.87*slot-5.1-variation
  if(age<-.26||age>1.08)return 0
  const second=age-.21-.05*Math.sin(slot*7.12)
  const strike=Math.exp(-Math.abs(age)*(age<0?43:12))
  const echo=(.31+.14*Math.cos(slot*5.4))*Math.exp(-Math.abs(second)*24)
  const energy=Math.min(1,(storm-.62)/.28)
  return (strike+echo)*energy*lightning*.78*(1-(offshore?.39*filmGrade*facetResponse:0))
}
// Pack the angular and vertical factors once per frame. The same opening
// illuminates the world, the water, its mirror and the cloud projection.
// A host scene supplies its own light, without any Studio weather filters.
const defaultFront=Object.freeze([.186,1,0,1])
export function frontShape(s,enabled){
  if(!enabled)return defaultFront
  const {storm,stormLift=0,stormWindow=1,stormTint=0,mistHeight=1}=s
  if(mistHeight===1&&(!storm||(!stormLift&&stormWindow===1&&!stormTint)))return defaultFront
  const slope=stormLift?Math.tan(Math.atan(.186)+stormLift*Math.PI/180):.186
  const radius=1+storm*(stormWindow-1)
  return [slope,1/(radius*radius),storm*stormTint,1/mistHeight]
}

export function skyFill(settings,isolated){
  if(isolated)return [1,1,1]
  const fill=.72+.28*settings.skylight
  const wet=settings.rain*(1-.68*settings.storm)
  return [fill*(1-.28*wet),fill*(1-.18*wet),fill*(1-.09*wet)]
}

export const view = `#version 300 es
precision highp float;
uniform vec3 rightAxis,upAxis,forward,eye,light;
uniform vec2 lens;
uniform float flip,t,clouds,haze;
uniform sampler2D field;
uniform float storm,rain,bolt,night,stars,cloudSpeed,cloudScale,cloudShadow,cloudKind;
uniform float skylight;
uniform float ink,inkWeight,skyBands,cloudInk,filmGrade,nightLift,gameFinish,gameStyle;
uniform float halo,sunSize,intensity,styleId,emission,steps,opacity;
uniform float gameLines,gameScale;
uniform float gameCells,gameFacets,gamePixel,gameSparkle,gameFoam,gameDepth;
uniform vec3 gameTint;
#ifdef UNDAVELL_INK_ONLY
#define ink 1.
#define gameStyle 0.
#elif defined(UNDAVELL_GAME_ONLY)
#define ink 0.
#define gameStyle 1.
#elif defined(UNDAVELL_UNPAINTED)
#define ink 0.
#define gameStyle 0.
#define gameFinish 0.
#endif
vec2 gameSeed(vec2 cell){
  vec2 n=fract(mat2(.32719,.71981,.63713,.21337)*cell);
  n+=dot(n,vec2(n.y+13.23,n.x+27.34));
  return fract(vec2(n.x*n.y,(n.x+.371)*(n.y+.821)));
}
// The same world-space brush draws on the falling sheet, cutaway glass,
// refracted floor and underside of the waves. x is tone, y is ink coverage.
// Use metres or material travel time, never screen pixels, as coordinates.
vec2 waterMark(vec2 point,float clock){
  vec2 p=point/max(.01,gameScale);
  vec2 mark=vec2(.0);
  float remaining=1.;
  if(gamePixel>.0){
    vec2 block=floor(12.*p);
    float tick=floor(clock*7.)/7.;
    vec2 row=vec2(block.x*.21,block.y);
    float lightness=textureLod(field,row*.028+tick*vec2(.044,.013),.0).a;
    float dash=gameSeed(floor(row+vec2(tick*2.,0.))).y;
    mark=gamePixel*vec2(.25*floor(4.9*lightness),step(.84,dash)*step(.40,lightness));
    remaining-=gamePixel;
    if(remaining<=.0)return mark;
  }
  if(gameFacets>.0){
    vec2 grid=vec2(p.x-.55*p.y,1.1*p.y)*1.82;
    float upper=step(1.,dot(fract(grid),vec2(1.)));
    vec2 seed=gameSeed(floor(grid)+upper*vec2(.26,.51));
    float plane=.49+.32*sin(6.28*seed.x+.92*clock)+.16*cos(seed.y*6.28-.54*clock);
    mark+=remaining*gameFacets*vec2(plane,smoothstep(.74,.92,plane));
    remaining*=1.-gameFacets;
    if(remaining<=.0)return mark;
  }
  vec2 warp=textureLod(field,p*.091+clock*.017,.18).rg-.5;
  vec2 q=p+.35*warp;
  if(gameCells>.0){
    q=mat2(.92,.392,-.392,.92)*q;
    q+=vec2(.16,.19)*sin(q.yx*1.39+clock*vec2(.53,-.48));
  }
  if(gameCells>.0){
    // Pair the folds of the smaller brush with a shifting caustic web.
    vec2 tile=floor(q),delta=fract(q);
    float d1=3.,d2=3.,fill=0.;
    for(int k=0;k<4;k++){
      vec2 at=vec2(k%2,k/2);
      vec2 seed=gameSeed(tile+at);
      vec2 v=at-delta+.51*(seed-.5)+.124*sin(6.28*seed+.51*clock);
      float r=dot(v,v);
      d2=min(d2,max(d1,r));
      d1=min(d1,r);
      float f=max(.0,1.-1.81*r);
      fill+=f*f;
    }
    float line=1.-smoothstep(.01,.065,d2-d1);
    float bubble=1.-smoothstep(.014,.11,abs(fill-.26));
    float weight=smoothstep(.0,.65,gameCells);
    mark+=remaining*weight*vec2(.28+.63*fill,mix(line,bubble,smoothstep(.68,1.,gameCells)));
    remaining*=1.-weight;
    if(remaining<=.0)return mark;
  }
  float v=textureLod(field,q*vec2(.12,.19)+clock*vec2(-.026,.009),.31).b;
  return mark+remaining*vec2(.52+warp.y,smoothstep(.26,.58,v));
}
// Band the luminosity rather than each channel to retain the habitat hue.
vec3 gamePaint(vec3 c){
  if(gameStyle<=.0)return c;
  float l=max(.001,dot(c,vec3(.24,.65,.11)));
  float count=17.-5.*gameCells-8.*gameFacets-10.*gamePixel;
  float bands=max(5.,count);
  float shade=(floor(l*bands)+.48)/bands;
  vec3 paint=c*clamp(shade/l,.76,1.39);
  paint=mix(paint,floor(max(c,.0)*20.+.5)/20.,.59*gamePixel);
  return mix(c,paint,gameStyle*(.31+.67*max(gameCells,max(gamePixel,gameFacets))));
}
uniform vec3 sunColor,skyTop,glow;
uniform bool inheritSky,plain,externalLight;
uniform vec3 irradiance;
uniform vec3 hostColor;
uniform vec2 wind;
vec3 viewDir(vec3 v){return vec3(dot(v,rightAxis)/lens.x,dot(v,upAxis)/lens.y,dot(v,forward));}
vec4 project(vec3 p){
  p.y*=flip;
  vec3 q=viewDir(p-eye);
  return vec4(q.xy,q.z-.14,q.z);
}

// Project into a stable local light-space square. The RG depth channel has
// enough precision for inclined sand and very narrow foliage to cast shadows.
uniform sampler2D shadeMap;
uniform float shadeSize;
uniform vec3 shadeDir;
vec3 solarSpace(vec3 p){
  vec3 right=normalize(vec3(shadeDir.z,0.,-shadeDir.x)+vec3(.00001,0.,0.));
  vec3 up=cross(shadeDir,right);
  p-=vec3(0.,4.,14.);
  return vec3(dot(p,right)/44.,dot(p,up)/44.,-dot(p,shadeDir)/98.);
}
float compareShade(ivec2 texel,float z){
  vec2 rg=texelFetch(shadeMap,texel,0).rg;
  return smoothstep(-.00041,.00031,dot(rg,vec2(1.,1./255.))-z);
}
float sunlightAt(vec3 p,float bias){
  if(shadeSize<1.)return 1.;
  vec3 q=solarSpace(p);
  float outside=max(abs(q.x),abs(q.y));
  if(outside>.98)return 1.;
  vec2 uv=shadeSize*(q.xy*.5+.5)-.5;
  ivec2 k=ivec2(floor(uv));
  vec2 f=fract(uv);
  float z=.5+.5*q.z-bias;
  float s=mix(mix(compareShade(k,z),compareShade(k+ivec2(1,0),z),f.x),
              mix(compareShade(k+ivec2(0,1),z),compareShade(k+ivec2(1,1),z),f.x),f.y);
  return mix(s,1.,smoothstep(.72,.98,outside));
}
float rainCover(){return externalLight?0.:rain*smoothstep(.15,.78,clouds);}
float weather(){return max(max(storm,.74*rainCover()),smoothstep(.52,1.12,clouds)*.73);}
float dischargeOffset(){
  float pulse=floor(t/10.87);
  return .24*sin(2.34*pulse+.33)+.13*sin(8.73*pulse-.4);
}
// The angular stroke stays at the same position in the sky and its
// reflection. It is active only during an existing lightning discharge.
vec3 gameFork(float x,float y,float facing){
  if(gameStyle<=0.||bolt<.012||y<.004||y>.38||facing<=0.)return vec3(0.);
  float seed=dischargeOffset();
  float h=mix(y,floor(y*176.)/176.,gamePixel);
  float path=seed+.15*h+.025*abs(fract(h*13.4+seed)-.5)+.012*abs(fract(h*42.)-.5);
  float dx=x-path;
  float split=abs(dx+.63*(.21-h)+.009*sin(h*153.));
  float distance=min(abs(dx),split+.001+max(.0,h-.21));
  distance=min(distance,abs(dx-.83*(.126-h)+.007*sin(197.*h))+.0011+max(.0,h-.126));
  float core=1.-smoothstep(.001,.0036+.0014*gamePixel,distance);
  float corona=exp(-distance*65.);
  float ends=smoothstep(.004,.065,y)*(1.-smoothstep(.17,.34,y));
  return vec3(.62,.84,1.)*bolt*gameStyle*facing*ends*(2.4*core+.53*corona);
}
float dusk(){return externalLight?0.:(1.-smoothstep(.07,.39,light.y))*(1.-night);}
vec3 sunTint(){return sunColor*mix(vec3(1.),vec3(1.,.59,.27),dusk())*mix(vec3(1.),vec3(.45,.67,1.),night);}
vec3 horizon(float sun){
  vec3 day=mix(vec3(.74,.877,.95),vec3(.97,.99,1.),sun);
  vec3 evening=mix(vec3(.93,.516,.412),vec3(1.,.82,.475),sun);
  if(externalLight)return hostColor;
  vec3 air=mix(mix(day,evening,dusk()),mix(vec3(.36,.46,.51),vec3(.63,.685,.665),sun),weather());
  return mix(air,vec3(.102,.155,.26)+skyTop*.12,night)*sqrt(skylight)+bolt*.28;
}
float grain(vec2 p){return texture(field,p).a;}
float hash(vec2 p){return fract(sin(dot(mod(p,512.),vec2(13.751,37.53)))*6431.241);}
`
const oceanView=view+passage.lighting
export const skyVertex=view+`
out vec2 screen;
void main(){
  screen=vec2(gl_VertexID==2?3.:-1.,gl_VertexID==1?3.:-1.);
  gl_Position=vec4(screen,1.,1.);
}
`

export const skyFragment=oceanView+passage.vault+`
uniform bool landscapeReady;
uniform float habitat;
in vec2 screen;
// Distant precipitation lives on the dome. A pair of sheared layers
// moves with the cloud bank and is seen from the same angle in the mirror.
vec3 rainVeil(vec3 lightField,vec3 ray,vec3 air){
  float wet=rainCover();
  if(wet<=.001)return lightField;
  float y=max(.0,ray.y);
  vec2 q=ray.xz+wind*y*(.062+.38*storm);
  vec2 flow=wind*t*cloudSpeed*(.007+.021*storm);
  float bank=grain(q*1.31-flow);
  float streak=grain(q*4.37+bank*.14-flow*2.43);
  float cover=smoothstep(.36,.73,.63*bank+.37*streak);
  float slant=mix(cover,smoothstep(.36,.64,cover),ink*.73);
  float opacity=wet*(.08+.59*slant)*exp(-y*5.71);
  vec3 veil=air*mix(.72,1.07,streak);
  return mix(lightField,veil,opacity);
}
out vec4 color;
void main(){
  vec3 ray=normalize(forward+rightAxis*screen.x*lens.x+upAxis*screen.y*lens.y);
  ray.y*=flip;
  if(offshore||ink>0.||gameStyle>0.){
    vec3 cloudLight=seaSky(ray);
    if(rain>.001)cloudLight=rainVeil(cloudLight,ray,mistLight(max(.0,dot(ray,underFront()))));
    color=outgoing(cloudLight*skylight,1.);
    if(!reflectionPass)color.rgb+=(hash(gl_FragCoord.xy)-.5)/255.;
    return;
  }
  float y=max(0.,ray.y), s=max(0.,dot(ray,light)), gold=dusk(), storm=weather();
  float corona=pow(s,9.);
  vec3 air=horizon(corona);
  vec3 blue=mix(skyTop,vec3(.145,.12,.32)+skyTop*.11,gold);
  blue=mix(blue,skyTop*.086,night);
  blue=mix(blue,vec3(.068,.115,.183),storm);
  vec3 sky=mix(air,blue,1.-exp(-y*(4.7-haze)));
  sky+=vec3(.12,.095,.035)*corona*(1.-storm)*intensity*(1.-night);
  if(night>.0){
    vec2 q=ray.xz/(ray.y+1.2)*510.;
    float seed=hash(floor(q));
    float star=smoothstep(.986,1.,seed)*(1.-smoothstep(.02,.37,length(fract(q)-.5)));
    sky+=stars*star*night*(.73+.26*sin(t*1.7+seed*871.))*(1.-rainCover());
    if(styleId==2.){
      float band=.26+.1*sin(3.7*ray.x+ray.z+t*.08)+.19*grain(ray.xz*.64);
      sky+=night*glow*emission*.42*exp(-abs(y-band)*12.)*(.44+grain(vec2(ray.x*6.,t*.016)));
    }
  }
  // Perspective projection through a moving bank of broken clouds.
  vec2 uv=ray.xz/(y+.072)*.092;
  uv/=cloudScale;
  if(cloudKind==1.)uv.y*=3.5;
  uv+=wind*t*cloudSpeed*(.0017+.007*storm);
  vec2 shift=vec2(grain(uv*.64),grain(uv*.81+1.35))-.5;
  uv+=shift*.14;
  float cirrus=grain(uv*vec2(.57,2.8)+shift*.18+t*.0007*cloudSpeed);
  sky+=.18*clouds*smoothstep(.49,.76,cirrus)*(1.-night)*(1.-storm)*smoothstep(.09,.32,y);
  float density=grain(uv)+.28*grain(uv*2.8+shift*.14)+.081*grain(uv*6.9)+.07*(grain(uv*14.)-.5);
  float thickness=density-(.849-.48*clouds-.05*float(cloudKind==2.));
  float coverage=smoothstep(-.045,.105,thickness)*smoothstep(.0,.112,y)*smoothstep(0.,.12,clouds);
  if(styleId>=3.)coverage=smoothstep(.36,.54,coverage);
  vec3 shadow=mix(vec3(.635,.749,.857),vec3(.395,.245,.356),gold);
  shadow=mix(shadow,vec3(.092,.135,.173),storm);
  float edge=grain(uv-light.xz*.024);
  vec3 lit=mix(vec3(1.),vec3(1.,.71,.462),gold);
  lit=mix(lit,vec3(.685,.708,.695),storm);
  vec3 cloud=mix(lit,shadow,smoothstep(.393,.80,edge*.79+thickness*.95+storm*.115));
  cloud+=corona*.17*(1.-storm);
  float rim=smoothstep(.38,.7,density)*(1.-smoothstep(.01,.128,thickness));
  cloud+=sunTint()*rim*corona*.26*intensity;
  cloud*=mix(vec3(1.),vec3(.105,.155,.274),night);
  sky=mix(sky,cloud,coverage);
  sky+=bolt*(.26+.68*corona)*vec3(.75,.87,1.);
  sky=mix(sky,air,(1.-smoothstep(.0,.16,y))*haze*.56);
  if(bolt>.015){
    vec2 flashDir=normalize(light.xz+vec2(.0001,.0));
    float h=ray.y;
    float horizontal=dot(ray.xz,vec2(flashDir.y,-flashDir.x));
    sky+=gameFork(horizontal,h,dot(ray.xz,flashDir));
    float pathX=dischargeOffset()+.26*h+.063*(grain(vec2(h*3.9,4.2))-.5)+.022*(grain(vec2(h*23.,0.))-.5);
    float branch=abs(horizontal-pathX-max(0.,.145-h)*.87);
    float dist=min(abs(horizontal-pathX),branch+.0008);
    float flash=exp(-dist*980.)+.14*exp(-dist*72.);
    sky+=(1.-gameStyle)*vec3(.76,.84,1.)*bolt*flash*(1.-smoothstep(.135,.27,h))*smoothstep(.012,.07,h)*max(.0,dot(ray.xz,flashDir));
  }
  float angle=length(ray-light);
  float power=intensity*(1.-.89*storm)*(1.-coverage*.82);
  vec3 glare=halo*sunTint()*(.24*exp(-angle*6.)+.55*exp(-angle*40.));
  sky+=power*(glare+vec3(1.2,1.4,1.6)*sunColor*(1.-smoothstep(.011*sunSize,.011*sunSize+.002,angle)));
  if(gameFinish>0.){
    float amount=gameFinish*(1.-night)*(1.-storm);
    sky+=sunTint()*corona*amount*.18*intensity;
    sky=mix(sky,sky*vec3(.8,1.04,1.11),amount*.57*(1.-gold));
  }
  sky=rainVeil(sky,ray,air);
  if(landscapeReady&&habitat==5.){
    float hazeBand=1.-smoothstep(-.07,.26,ray.y);
    vec3 dust=mix(air,vec3(.89,.786,.625),.71*(1.-night)*(1.-rainCover()));
    sky=mix(sky,dust,hazeBand);
  }
  color=vec4(sky*sqrt(skylight)+(hash(gl_FragCoord.xy)-.5)/255.,1.);
}
`
export const objectVertex=view+`
layout(location=0) in vec3 pos;
layout(location=1) in vec3 attr;
uniform bool boat;
uniform vec3 origin;
uniform mat3 basis;
uniform float turnRate;
out vec3 world,vary;
void main(){
  vec3 p=pos;
  if(boat&&abs(pos.x)<.39&&abs(pos.y-6.57)<.394&&abs(pos.z-6.31)<.06){
    float a=clamp(turnRate*7.,-1.12,1.12);
    p.xy=vec2(0.,6.57)+mat2(cos(a),-sin(a),sin(a),cos(a))*(pos.xy-vec2(0.,6.57));
  }
  world=boat ? origin+basis*p : p;
  vary=attr;
  gl_Position=project(world);
}
`
export const objectFragment=oceanView+drySurface+`
in vec3 world,vary;
uniform float vegetation;
uniform bool boat;
uniform vec3 origin;
uniform mat3 basis;
out vec4 color;
uniform vec4 waves[${waveCount}];
uniform vec2 phases[${waveCount}];
uniform float shipSpeed,sprayAmount,wakeFoam,shoreFoam,foam;
${passage.rocks}
void main(){
  if(world.y<-.07 && (flip<0. || (!boat&&(!offshore||facetResponse<=0.)))) discard;
  vec3 ray=normalize(world-eye);
  if(offshore){color=outgoing(maritime(ray),0.);return;}
  float sun=pow(max(0.,dot(light,ray)),9.);
  float gold=dusk(),storm=weather();
  vec3 fog=horizon(sun);
  if(boat){
    if(landscapeReady&&vary.x>23.5){
      vec3 p=(world-origin)*basis;
      vec3 n=normalize(cross(dFdx(world),dFdy(world)));
      if(dot(n,ray)>0.)n=-n;
      vec3 hull=landTile(12.,vary.yz).rgb;
      if(vary.x>24.5&&vary.x<25.5){
        float tie=abs(fract(p.y*1.74+.21*p.x)-.5);
        float seam=1.-smoothstep(.01,.04+fwidth(tie),tie);
        hull=vec3(.96,.936,.867)*(.99-.073*seam+.025*sin(9.*p.y+1.41*p.x));
        hull*=.93+.23*abs(dot(n,light));
      }else if(vary.x>=25.5){
        hull=vary.x<26.5?mix(vec3(.047,.081,.091),fog,.083+.23*pow(1.-abs(dot(n,ray)),3.)):
             vary.x<27.5?vec3(.69,.17,.08):vary.x<28.5?vec3(.04,.36,.22):vec3(.84,.81,.74);
      }
      float height=smoothstep(-.17,.41,p.y);
      vec3 finish=landLight(hull,n,.62+.38*height,1.);
      // The thin sails transmit light even when the sun is behind them.
      float fabric=step(24.5,vary.x)*(1.-step(25.5,vary.x));
      vec3 canvasLight=sunTint()*(1.-.86*storm)*intensity*(1.-night);
      finish+=hull*canvasLight*((.23+.23*abs(dot(n,light)))*fabric+.12*height);
      finish+=hull*.12*vec3(.78,.91,1.)*height*(1.-night);
      finish+=vec3(.061,.109,.12)*(.72-.38*n.y)*(1.-night)*(1.-height);
      finish+=sunTint()*.29*pow(max(0.,dot(reflect(ray,n),light)),56.)*(1.-storm)*(1.-night);
      color=vec4(mix(finish*irradiance,fog,.021+.056*haze),1.);
      return;
    }
    vec3 cloth=vary*mix(vec3(1.115,1.124,1.15),vec3(.82,.572,.31),gold);
    cloth*=mix(1.,.22,night)*(.72+.28*intensity)*(1.-.48*storm)+.44*bolt;
    if(ink>0.){
      vec3 local=(world-origin)*basis;
      float clothTone=dot(vary,vec3(.2,.65,.15));
      vec3 enamel=mix(vec3(.03,.11,.29),vec3(1.,.97,.78),smoothstep(.32,.59,clothTone));
      enamel=mix(enamel,vec3(1.,.25,.12),smoothstep(.21,.56,vary.r-vary.b));
      float seam=1.-smoothstep(.01,.026+fwidth(local.y),abs(fract(local.y*.29+local.x*.071)-.5));
      float sunSide=smoothstep(-.07,.13,local.x+local.z*.27);
      enamel*=mix(vec3(.65,.83,1.),vec3(1.,.95,.84),sunSide)*(1.-.4*seam*inkWeight);
      if(styleId==3.){
        // Sail coordinates follow the mast when the boat heels. Give the
        // curve of each panel a cool shadow and the leech a warm binding.
        if(local.y>1.34&&local.y<9.36&&clothTone>.61){
          float mainSail=step(-.45,local.x);
          float foot=mix(1.36,1.87,mainSail);
          float fraction=clamp((local.y-foot)/mix(7.49,7.48,mainSail),.0,1.);
          float span=mix(2.7,3.3,mainSail)*(1.-fraction);
          float u=abs(local.x+mix(.58,.36,mainSail));
          float soft=max(.012,fwidth(u));
          float trim=smoothstep(span-.19-soft,span-.07+soft,u);
          float fold=1.-smoothstep(.09,.18,u/max(.12,span));
          float stitch=1.-smoothstep(.015,.044+fwidth(local.y)*.18,abs(fract((local.y-.09*u)*.69)-.5));
          vec3 silk=mix(vec3(.54,.74,.96),vec3(1.,.976,.852),.55+.45*mainSail);
          silk*=1.-(.18*fold+.13*stitch)*inkWeight;
          enamel=mix(silk,vec3(1.,.29,.085),trim);
        }else if(local.y<1.2){
          float rim=abs(local.y-.58-.016*local.x*local.x);
          enamel=mix(enamel,vec3(.02,.105,.25),1.-smoothstep(.029,.115+fwidth(local.y)*.39,rim));
        }
        enamel*=mix(vec3(1.),vec3(1.14,.75,.54),gold);
      }
      cloth=mix(cloth,enamel*(1.-.73*night)*(1.-.37*storm),ink);
    }
    cloth=cloth*irradiance+ink*bolt*vec3(.16,.22,.32);
    color=vec4(mix(gamePaint(cloth),fog,.048+haze*.1),1.);
    return;
  }
  vec3 n=normalize(cross(dFdx(world),dFdy(world)));
  if(n.y<0.) n=-n;
  float d=length(world-eye);
  vec2 stone=world.xz*.047+vec2(.021,.039)*world.y;
  float crack=grain(stone)+.42*grain(stone*3.6)+.18*grain(stone*11.);
  float diffuse=clamp(dot(n,normalize(light+vec3(.12,.46,-.15))),.0,1.);
  float bush=smoothstep(.37,.66,n.y+crack*.38-.27)*smoothstep(1.,6.,world.y);
  vec3 rock=mix(vec3(.163,.17,.17),vec3(.917,.842,.708),smoothstep(.385,1.18,crack));
  vec3 leaves=mix(vec3(.033,.129,.037),vec3(.387,.505,.097),smoothstep(.61,1.09,crack));
  vec3 albedo=mix(rock,leaves,bush);
  albedo=mix(vec3(.896,.823,.678),albedo,smoothstep(.3,1.2,world.y+crack*.55));
  vec3 base=albedo*(.32+vec3(.035,.11,.18)+.81*diffuse*sunTint());
  base*=(1.-.58*gold-.3*storm)*(.18+.82*(1.-night))*(.61+.39*intensity)+bolt*.47;
  float mist=1.-exp(-d*(.00182+haze*.00268));
  vec3 air=mix(vec3(.224,.473,.648),fog,smoothstep(70.,1080.,d));
  air=mix(air,fog*.75,max(gold,storm));
  air=mix(air,fog,night);
  vec3 result=mix(base,air,mist);
  if(landscapeReady){
    if(dot(n,ray)>0.)n=-n;
    vec2 ledge=vec2(world.x+.57*world.z,world.y+.062*world.z);
    // Avoid projecting the strata edge-on along one wall of the bay.
    float sideWall=smoothstep(.32,.86,abs(n.x));
    vec2 sideUV=vec2(world.z-.17*world.x,world.y-.16*world.x);
    vec2 st=ledge*.056;
    float patches=grain(ledge*.041)+.46*grain(world.xz*.22+world.y*.097);
    vec3 wall=mix(landTile(6.,st).rgb,landTile(6.,sideUV*.043).rgb,sideWall)*vec3(.86,.99,1.14);
    if(vary.x>18.5&&vary.x<19.5){
      vec3 scanned=landTile(13.,vary.yz).rgb*1.64;
      wall=mix(wall,scanned,.59+.18*crack);
    }
    vec3 understory=landTile(5.,world.xz*.049+world.y*.015).rgb;
    float crown=grain(ledge*.67+world.y*.071)+.39*grain(ledge*1.28);
    vec3 canopy=mix(vec3(.041,.115,.072),vec3(.36,.46,.19),smoothstep(.33,1.17,crown))*
      (.57+.57*patches)*(.54+understory.g*1.03);
    float forest=smoothstep(.59,1.04,.33*n.y+.57*patches+.28*crown+.31*smoothstep(5.,24.,world.y))*smoothstep(1.,7.,world.y);
    float pockets=smoothstep(.84,1.09,patches+.19*crown);
    float wet=1.-smoothstep(.28,2.5,world.y+.22*crack);
    vec3 material=mix(wall,canopy,min(1.,vegetation*1.48)*max(forest,.63*pockets))*(1.-.39*wet);
    if(vary.x>19.5){
      if(vegetation<.025)discard;
      if(vary.x<20.5)material=landTile(3.,ledge*.39).rgb*.59;
      else if(vary.x<22.5){
        vec4 leaf=landTile(vary.x<21.5?8.:9.,vary.yz);
        if(leaf.a<.28+.27*(1.-vegetation))discard;
        material=leaf.rgb/max(.84,leaf.a)*(.42+.52*crown)*vec3(.65,.87,.72);
        n=normalize(n+vec3(0.,.96,0.));
      }else material=vec3(.31,.44,.15)*(.41+.65*vary.z);
    }
    material*=.78+.26*grain(ledge*.25)+.16*grain(ledge*1.2);
    vec2 relief=mix(landTile(7.,st).rg,landTile(7.,sideUV*.043).rg,sideWall)-.5;
    vec3 face=normalize(n+vec3(relief.x*(1.-sideWall),relief.y,relief.x*sideWall)*.84);
    float joint=smoothstep(.13,.57,patches+.19*crown);
    vec3 headland=landLight(material,face,.61+.39*joint,.59+.41*joint);
    float veil=1.-exp(-max(0.,d-28.)*(.00081+.002*haze+.002*storm));
    result=mix(headland,mix(fog,air,.58),veil);
  }
  if(ink>0.){
    float sunFace=smoothstep(.15,.21,diffuse);
    float ridge=smoothstep(.74,.80,crack+.11*n.y);
    float ground=smoothstep(.37,.48,n.y+.19*(crack-.48))*smoothstep(1.,4.,world.y);
    vec3 cliff=mix(vec3(.16,.24,.45),vec3(.84,.69,.48),sunFace);
    float tips=smoothstep(.84,.91,crack+.09*n.y+.19*diffuse);
    vec3 forest=mix(vec3(.02,.27,.34),vec3(.29,.69,.29),sunFace);
    forest=mix(forest,mix(vec3(.04,.51,.48),vec3(.61,.86,.30),sunFace),tips*.84);
    vec3 bank=mix(cliff,forest,ground)*(.72+.28*ridge);
    bank=mix(vec3(1.,.83,.53),bank,smoothstep(.71,1.05,world.y+.71*crack));
    bank*=mix(vec3(1.),vec3(1.,.58,.46),gold)*(1.-.72*night)*(1.-.48*storm);
    bank*=1.-inkWeight*.61*(1.-smoothstep(.025,.21,abs(dot(ray,n))));
    result=mix(result,mix(bank,air,min(.95,mist*1.19)),ink);
  }else if(gameFinish>0.)result=mix(result,result*vec3(.97,1.13,1.06)+.035*sunTint()*diffuse*(1.-night),gameFinish);
  if(gameStyle>0.){
    vec3 sand=mix(vec3(.53,.44,.54),vec3(1.,.79,.51),smoothstep(.05,.52,diffuse+.27*n.y));
    vec3 canopy=mix(vec3(.11,.43,.35),vec3(.63,.81,.26),clamp(.21*n.y+.73*diffuse,0.,1.));
    vec3 surface=mix(sand,canopy,smoothstep(.51,.74,n.y+.13*crack)*smoothstep(1.,4.,world.y));
    surface=mix(vec3(.98,.83,.56),surface,smoothstep(.52,1.34,world.y));
    surface*=mix(vec3(1.),vec3(1.,.61,.48),gold)*(1.-.78*night)*(1.-.47*storm);
    float contour=smoothstep(.08,.29,abs(dot(n,ray)));
    surface*=.84+.16*contour;
    surface+=vec3(.13,.104,.039)*smoothstep(.68,.83,diffuse)*max(.0,n.y)*(1.-night)*(1.-storm);
    result=gamePaint(mix(result,mix(surface,air,mist),gameStyle*.9));
  }
  result*=irradiance;
  result+=max(gameStyle,ink)*bolt*vec3(.13,.18,.24)*(.56+.44*diffuse);
  color=vec4(result,1.);
}
`
// The two heightfields share one texture. Interpolate each wrapped
// square independently to avoid a seam between the stacked cascades.
// Explicit texels also work on devices without float linear filtering.
export const spectralSurface=`
uniform highp sampler2D fftGrid;
uniform vec2 fftLengths;
uniform float fftOrbit;
uniform float phaseBend;
// WindField.domain in fourier.js uses the same phases and derivative.
// Absolute coordinates keep the phase stationary through camera turns.
vec2 spectralPoint(vec2 world,out mat2 jac){
  jac=mat2(1.);
  if(phaseBend<=0.)return world;
  vec2 uv=world/fftLengths.x;
  vec4 kx=vec4(1.82,-3.07,-1.95,2.79),kz=vec4(1.23,2.71,1.73,3.71);
  vec4 theta=uv.x*kx+uv.y*kz+vec4(.5,1.34,2.2,-2.1);
  vec4 strength=phaseBend*vec4(.052,.035,.057,.031);
  vec4 dx=kx*strength*cos(theta),dz=kz*strength*cos(theta);
  jac+=mat2(dx.xz+dx.yw,dz.xz+dz.yw);
  vec4 phase=strength*sin(theta);
  return world+fftLengths.x*(phase.xz+phase.yw);
}
vec4 fftTile(vec2 world,float period,int tile){
  int n=textureSize(fftGrid,0).x;
  vec2 uv=fract(world/period)*float(n);
  // A tiny negative coordinate can round fract() to 1 near the seam.
  ivec2 p=ivec2(floor(uv))&ivec2(n-1),q=(p+ivec2(1))&ivec2(n-1);
  vec2 delta=fract(uv);
  p.y+=tile*n;
  q.y+=tile*n;
  vec4 a=mix(texelFetch(fftGrid,p,0),texelFetch(fftGrid,ivec2(q.x,p.y),0),delta.x);
  vec4 b=mix(texelFetch(fftGrid,ivec2(p.x,q.y),0),texelFetch(fftGrid,q,0),delta.x);
  return mix(a,b,delta.y);
}
vec4 orbitalAt(vec2 world,float metres){
  float span=metres/fftLengths.x;
  if(span>=4.)return vec4(0.);
  vec4 offset=fftTile(world,fftLengths.x,2)*(1.-smoothstep(1.24,4.,span));
  if(span<1.55)offset+=fftTile(world,fftLengths.y,3)*(1.-smoothstep(.36,1.55,span));
  return offset*fftOrbit;
}
vec4 fftBands(vec2 world,float metres,out vec4 windSea){
  float span=metres/fftLengths.x;
  windSea=vec4(0.);
  if(span>=4.)return vec4(0.);
  vec4 swell=fftTile(world,fftLengths.x,0)*(1.-smoothstep(1.24,4.,span));
  if(span<1.55)windSea=fftTile(world,fftLengths.y,1)*(1.-smoothstep(.36,1.55,span));
  return swell;
}
vec4 fftAt(vec2 world,float metres){
  vec4 windSea;
  mat2 jac;
  vec2 site=spectralPoint(world,jac);
  vec4 swell=fftBands(site,metres,windSea);
  vec4 sea=swell+windSea;
  sea.yz=sea.yz*jac;
  return sea;
}
`
export const waveSurface=view+spectralSurface+`
${landingGLSL}
uniform float depth,shoreDamping,shoreRange;
${depthGLSL}
uniform float areaId,width,areaLength,centerX,centerZ,crestShape,habitat,fallsHeight,gravity,flow;
uniform vec4 waves[${waveCount}];
uniform vec2 phases[${waveCount}];
uniform float drift;
uniform vec2 lag[${waveCount}];
uniform vec4 foamPhase[2];
uniform vec4 foamHistory[6];
uniform float foamCarry,foamTransport;
// A narrow-band estimate, evaluated from the two tiles already sampled
// by the mesh. For h=A*cos(kx-wt), the projected slope is -k*A*sin.
// A positive phase shift therefore gives the earlier compression.
vec3 pastCompression(vec4 layer,vec4 phaseStep){
  float first=phaseStep.x*layer.w+phaseStep.y*dot(layer.yz,phaseStep.zw);
  float second=2.*phaseStep.x*first-layer.w;
  return vec3(first,second,2.*phaseStep.x*second-first);
}
uniform bool offshore;
uniform float foamLife,shipSpeed,wakeScale,turnRate,wakeStrength;
uniform vec4 wakeFrame;
vec3 trail;
uniform vec4 impacts[8];
void displace(vec2 u,out vec3 pos,out vec3 tangentX,out vec3 tangentZ,out float compression){
  pos=vec3(u.x,0.,u.y);
  tangentX=vec3(1.,0.,0.);
  tangentZ=vec3(0.,0.,1.);
  // Use the same eye-to-parcel distance for the geometry and the
  // complementary slopes in openSea. Altitude matters directly overhead.
  float dist=areaId==3.||!offshore?length(u-eye.xz):length(vec3(u-eye.xz,eye.y));
  trail=vec3(0.);
  for(int i=0;i<${waveCount};i++){
    if(i==16&&(!offshore||areaId==3.))break;
    vec4 wave=waves[i];
    vec2 dir=wave.xy;
    float k=wave.z;
    // Offshore frequencies increase monotonically. Outside the mesh
    // bandwidth the remaining contribution is evaluated in shading.
    if(offshore&&areaId!=3.&&dist*k>=151.)break;
    // Reduce undersampling on the expanding grid. Offshore, the matching
    // slope passes into the fragment calculation as displacement fades.
    float fade=offshore?smoothstep(69.,151.,dist*k):smoothstep(85.,275.,dist*k);
    float a=wave.w*(1.-fade);
    float th=dot(dir,u)*k+phases[i].y-t*phases[i].x;
    float sinTheta=sin(th),c=a*cos(th),s=a*sinTheta;
    if(offshore&&foamLife>0.&&i<20){
      // Trace of the displacement gradient approximates compression at
      // earlier times. No history buffer, texture feedback or extra sin/cos.
      vec2 r=lag[i];
      float prev=s*r.x+c*r.y;
      float middle=2.*r.x*prev-s;
      float oldest=2.*r.x*middle-prev;
      trail+=vec3(prev,middle,oldest)*(.24+2.18*k*drift);
    }
    float harmonic=drift==0.?crestShape:min(.14,crestShape*k*a);
    float elevation=s+harmonic*a*(2.*sinTheta*sinTheta-1.);
    pos+=vec3(dir.x*c*drift,elevation,dir.y*c*drift);
    vec3 delta=k*vec3(-dir.x*s*drift,c*(1.+4.*harmonic*sinTheta),-dir.y*s*drift);
    tangentX+=delta*dir.x;
    tangentZ+=delta*dir.y;
  }
  for(int j=0;j<8;j++){
    float age=t-impacts[j].z;
    if(age<0.||age>4.)continue;
    vec2 delta=u-impacts[j].xy;
    float radius=length(delta);
    float ring=radius-age*1.9*sqrt(gravity/9.81);
    float env=impacts[j].w*exp(-ring*ring*2.-age*1.26)*smoothstep(0.,.12,age);
    float splash=impacts[j].w*exp(-radius*radius*6.-age*6.)*sin(17.*age);
    pos.y+=env*.105*sin(9.*ring)-.38*splash;
    float derivative=env*.105*(9.*cos(9.*ring)-4.*ring*sin(9.*ring))+4.56*radius*splash;
    vec2 tilt=derivative*delta/max(radius,.001);
    tangentX.y+=tilt.x;
    tangentZ.y+=tilt.y;
  }
  if(habitat==3.){
    float run=min(9.,2.47*flow*(1.+.42*storm)*sqrt(2.*fallsHeight/gravity));
    vec2 hit=landing(u.x,run);
    vec2 offset=u-vec2(0.,hit.x);
    offset.x-=clamp(offset.x,-4.6,4.6);
    vec2 side=u-vec2(-8.52,23.6-run);
    float power=min(1.55,flow*(1.+.42*storm)*sqrt(2.*gravity*fallsHeight)/14.7);
    for(int jet=0;jet<2;jet++){
      if(jet==1){offset=side;hit.y=0.;power*=.69;}
      float d=sqrt(dot(offset,offset)+.015);
      float pulse=d*4.7-t*6.2+.71*sin(u.x*2.1-t);
      float energy=power*.108*exp(-d*.34);
      float bowl=exp(-3.4*d*d),rim=exp(-2.7*(d-1.03)*(d-1.03));
      float surge=sin(pulse)+.33*cos(8.6*d-t*9.7)+1.32*rim-1.15*bowl;
      pos.y+=energy*surge;
      float radial=4.7*cos(pulse)-2.838*sin(8.6*d-t*9.7)-.34*surge+7.82*d*bowl-7.128*(d-1.03)*rim;
      vec2 grad=energy*vec2(offset.x-hit.y*offset.y,offset.y)/d*radial;
      grad.x+=energy*1.491*cos(2.1*u.x-t)*cos(pulse);
      tangentX.y+=grad.x;
      tangentZ.y+=grad.y;
    }
  }
  if(offshore&&shipSpeed>0.){
    vec2 rel=(u-wakeFrame.xy)/wakeScale;
    vec2 along=wakeFrame.zw,beam=vec2(along.y,-along.x);
    float across=dot(beam,rel),aft=-dot(along,rel)-8.;
    float ahead=-aft-8.;
    if(ahead>2.&&ahead<18.){
      float side=length(vec2(across,.35));
      float d=side-2.6+.39*(ahead-11.);
      float theta=.19634954*(ahead-2.);
      float gate=sin(theta);
      float factor=min(.38,.062*shipSpeed*shipSpeed/(gravity*wakeScale))*exp(-.47*d*d);
      float shoulder=1.-.7*d*d;
      float pressure=wakeStrength*factor*gate*gate;
      float grad=pressure*d*(-1.4-.94*shoulder);
      float axial=.39*grad+wakeStrength*factor*shoulder*gate*cos(theta)*.39269908;
      vec2 tilt=beam*(grad*across/side)+along*axial;
      pos.y+=wakeScale*pressure*shoulder;
      tangentX.y+=tilt.x;
      tangentZ.y+=tilt.y;
    }
    if(aft>0.&&aft<60.){
      float bend=clamp(turnRate*wakeScale/max(shipSpeed,2.),-.042,.042);
      float arc=bend*aft/(1.+abs(bend)*aft);
      across-=.5*arc*aft;
      float side=length(vec2(across,.35));
      float r=side-3.45-.32*aft;
      float e=wakeStrength*min(1.,shipSpeed*.19)*exp(-.145*r*r-.013*aft);
      float q=2.15*r+.18*aft,b=1.47*r-.225*aft+.71,m=aft*.052359878;
      float packet=.092*sin(q)+.057*sin(b);
      float ea=e*sin(m),h=ea*packet,k=.092*ea*cos(q),l=.057*ea*cos(b);
      float radial=2.15*k+1.47*l-.29*r*h;
      float du=radial*across/side;
      float dv=e*cos(m)*.052359878*packet-.013*h+.18*k-.225*l-.32*radial-du*arc*(1.-.5*abs(arc));
      pos.y+=h*wakeScale;
      vec2 tilt=beam*du-along*dv;
      tangentX.y+=tilt.x;
      tangentZ.y+=tilt.y;
    }
  }
  compression=1.-tangentX.x*tangentZ.z+tangentX.z*tangentZ.x;
  if(fftLengths.x>0.){
    // Tank walls and top use a regular grid at every distance.
    vec4 localWind;
    mat2 jac;
    vec2 site=spectralPoint(u,jac);
    vec4 swell=fftBands(site,areaId==3.?0.:dist,localWind);
    vec4 sea=swell+localWind;
    if(offshore&&foamCarry>0.&&foamLife>0.){
      // The short, broad spectrum loses coherence sooner than the swell.
      vec3 memory=pastCompression(swell,foamPhase[0])*vec3(1.,.9,.73)
        +pastCompression(localWind,foamPhase[1])*vec3(.83,.58,.34);
      // Fit three times independently, using the actual spectrum and the
      // motion of a bubble. Each tile already stores height, slopes and fold.
      if(foamTransport>0.){
        vec3 projected;
        for(int j=0;j<3;j++){
          projected[j]=dot(swell,foamHistory[j])+dot(localWind,foamHistory[j+3]);
        }
        memory=mix(memory,projected,foamTransport);
      }
      trail+=2.16*foamCarry*memory;
    }
    pos.y+=sea.x;
    vec2 gradient=sea.yz*jac;
    tangentX.y+=gradient.x;
    tangentZ.y+=gradient.y;
    if(fftOrbit>0.){
      vec4 orbit=orbitalAt(site,dist);
      pos.xz+=orbit.xy;
      float convergence=.5*fftOrbit*sea.w;
      mat2 driftGrad=mat2(orbit.z-convergence,orbit.w,orbit.w,-orbit.z-convergence)*jac;
      tangentX.xz+=driftGrad[0];
      tangentZ.xz+=driftGrad[1];
      // Count only the part of the estimated compression not already
      // represented by the displaced mesh's horizontal Jacobian.
      compression=1.-tangentX.x*tangentZ.z+tangentX.z*tangentZ.x+(1.-fftOrbit)*sea.w;
    }else compression+=sea.w;
  }
  if(shoreDamping>0.&&areaId!=3.&&(hasDepthMap||shelf)){
    vec2 grad;
    float f=clamp(waterColumn(pos.xz,grad)/shoreRange,0.,1.);
    float amplitude=1.-shoreDamping*(1.-f*f*(3.-2.*f));
    grad*=pos.y*6.*shoreDamping*f*(1.-f)/shoreRange;
    tangentX.y=tangentX.y*amplitude+dot(tangentX.xz,grad);
    tangentZ.y=tangentZ.y*amplitude+dot(tangentZ.xz,grad);
    pos.y*=amplitude;
    compression*=amplitude;
    trail*=amplitude;
  }
}
`
// Keep the original mesh shader free of cloud sampling on older GPUs.
const shadowSource=passage.seaSource+passage.cloudDeck+`
out float skyShadow;
uniform float cloudDepth;
float shadeWater(vec3 point){
  if(!offshore||cloudHeight<=0.||externalLight||clouds<=0.||cloudDepth<=0.||cloudShadow<=0.)return 0.;
  vec3 source=underFront();
  vec2 uv=deckUV(source,point);
  vec2 drift=deckDrift();
  float g=dusk(),high=veilNoise(uv,drift);
  float h=vaporMap(cloudCoordinate(uv-drift,g));
  float m=deckDensity(h,high,1.,g,filmGrade,rainCover()*(1.-storm),cloudDepth);
  float penumbra=deckCover(m,source.y,cloudDepth)*(1.-.47*exp(-max(.0,m)*13.));
  return penumbra*smoothstep(.005,.08,source.y);
}
`
const waterGrid=`
uniform vec4 waterRows;
layout(location=0) in vec2 grid;
out vec3 pos;
out vec3 tangentX,tangentZ;
out vec3 previousCrests;
out vec2 parcel;
out float compression;
void main(){
  float reach=length(forward.xz);
  vec2 heading=reach>.0001?forward.xz/reach:normalize(upAxis.xz);
  vec2 across=vec2(heading.y,-heading.x);
  if(dot(across,rightAxis.xz)<0.)across=-across;
  float flight=smoothstep(4.,14.,eye.y);
  // Keep waterline precision at eye level. Above it, project uniformly
  // spaced screen rows onto the plane, with extra room for wave crests.
  float y=grid.y/(1.+waterRows.z*(1.-grid.y));
  float z=waterRows.x+waterRows.y*y;
  float span=4.+waterRows.w*(4.+max(0.,reach*z-forward.y*eye.y));
  if(flight<1.){
    float back=eye.y*max(0.,-forward.y*lens.y-upAxis.y+.12);
    float nearZ=.20*(exp(grid.y*9.98)-1.)-.94-back*1.72;
    float widthAtEye=3.7+(max(nearZ,0.)+eye.y)*lens.x*1.37;
    z=mix(nearZ,z,flight);
    span=mix(widthAtEye,span,flight);
  }
  vec2 u=eye.xz+heading*z+across*grid.x*span;
  if(areaId==3.)u=vec2(centerX,centerZ)+vec2(grid.x*.5,grid.y-.5)*vec2(width,areaLength);
  parcel=u;
  displace(u,pos,tangentX,tangentZ,compression);
  previousCrests=trail;
#ifdef UNDAVELL_DECK
  skyShadow=shadeWater(pos);
#endif
  gl_Position=project(pos);
}
`
// Stay on the ripple path through zero
// for animated tracks, so a looping curve never forces a new compile.
export function surfaceFeatures(s){
  // Coast, tank and inland scenes benefit more from sharing a program
  // across styles than from compiling an extra endpoint for every preset.
  if(s.scene!=='ocean'||s.area==='tank')return 0
  const ripples=s.crossRipples>0||s.timeline?.tracks.some(k=>k.key==='crossRipples'&&!k.muted)
  const deck=s.cloudHeight>0&&s.mode!=='plain'&&s.mode!=='inherit'&&(s.mode!=='current'||s.studioLight)
  // Constant finish endpoints let the driver remove unused optical paths.
  // Stay on the general shader during blends or animated finish edits.
  let paint=0
  if(!s.timeline?.tracks.some(k=>!k.muted&&['ink','gameStyle','gameFacets','gamePixel'].includes(k.key))){
    if(s.ink===1&&s.gameStyle===0)paint=4
    if(s.gameStyle===1&&s.ink===0)paint=(s.gameFacets===1||s.gamePixel===1)?16:8
    // The dispersive ocean is particularly register-heavy on integrated
    // GPUs. Specialize only at the fully unpainted endpoint.
    if(s.rippleDispersion>0&&s.ink===0&&s.gameStyle===0&&s.gameFinish===0&&
       !s.timeline?.tracks.some(k=>!k.muted&&k.key==='gameFinish'))paint=64
  }
  const disperse=s.rippleDispersion>0
  return paint+(ripples?1:0)+(deck?2:0)+(disperse?32:0)
}
export const waterVertex=waveSurface+waterGrid
const deckVertex=waveSurface+'\n#define UNDAVELL_DECK\n'+shadowSource+waterGrid
export function surfaceVertex(features){
  return features&2?deckVertex:waterVertex
}
// One schedule for visible drops and their water contacts. Coordinates
// are metres on the mean water plane. The deterministic cell seed is
// independent of camera motion, and each hit gets its own offset.
export const rainfall=`
const float rainSpacing=.61;
const float rainColumn=13.;
uniform float rainSize;
// Rate in rain columns per second. Each drop keeps its size and speed
// for the whole path, including the impact and the underwater ring.
float rainRate(vec3 seed,float gravityM){
  float terminal=mix(5.3,9.1,seed.x)*sqrt(gravityM/9.81);
  return terminal*clamp(sqrt(rainSize),.74,1.12)/rainColumn;
}
float rainSpan(vec3 seed,float life){
  return min(.173,.144*sqrt(rainSize)*(.65+.58*seed.x))*sqrt(life);
}
float contactRadius(vec2 offset,float pixelM){
  float r=length(offset);
  if(gameStyle>0.){
    float grid=.032*gameScale;
    float block=length((floor(offset/grid)+.5)*grid);
    float facet=max(abs(offset.x),max(abs(offset.y*.866+.5*offset.x),abs(offset.y*.866-.5*offset.x)));
    r=mix(r,facet,gameFacets*gameStyle);
    r=mix(r,block,gamePixel*gameStyle*(1.-smoothstep(.017,.06,pixelM)));
  }
  return r;
}
vec3 shower(vec2 tile){
  vec2 q=mod(tile,512.);
  vec3 seed=fract(vec3(q.x*.41914+q.y*.37931,q.y*.51163-q.x*.31753,q.x*.91271+q.y*.21827)+vec3(.4,.2,.7));
  seed=fract(seed*(17.+seed.yzx));
  return fract(seed*(seed.zxy+13.));
}
vec2 landing(vec3 seed,float cycle){
  vec2 wobble=fract(seed.xy*vec2(7.1,9.7)+cycle*vec2(.4142,.7549));
  return .5+.404*(wobble-.5);
}
float dropAmount(float seed,float hit){
  // A light shower should skip different cells on subsequent beats.
  float chance=fract(seed+hit*.38197);
  return (1.-smoothstep(.91*rain,1.03*rain+.005,chance))*smoothstep(.0,.36,rain);
}
vec2 rainDrift(float response){return wind*(.044+.49*storm)*response;}
`
// Shared coordinates for light seen through the surface, by a swimmer
// and through a tank wall. Distances and footprints are in world metres.
export const causticGLSL=`
uniform float causticScale,causticSpeed,causticFocus;
// Short waves stir the upper column most strongly. Rain and wind lose
// influence with depth. Sheltered basins respond over a shorter distance.
float agitation(float depth){
  if(areaId==3.||externalLight)return 0.;
  float windSea=storm*windResponse*exp(-max(.0,depth)*(habitat==0.?.15:.53));
  return min(1.,windSea+.39*rain*rainImpact*exp(-max(.0,depth)*1.7));
}
vec3 submergedSun(){
  vec2 lateral=light.xz/max(1.,ior);
  return normalize(vec3(lateral.x,sqrt(max(.0001,1.-dot(lateral,lateral))),lateral.y));
}
float focusLight(vec3 point,vec3 sun,float footprint){
  if(caustics<=0.)return 0.;
  float span=max(.0,-point.y)/max(.35,sun.y);
  vec2 uv=(point.xz+sun.xz*span)*(.062/causticScale);
  float time=t*causticSpeed;
  uv+=.039*agitation(-point.y)*sin(time*2.3+uv.yx*9.);
  float level=clamp(log2(max(1.,footprint*31.7/causticScale)),0.,6.);
  vec4 a=textureLod(field,mat2(.887,.462,-.462,.887)*uv+.012*time*wind,level);
  vec2 curl=(a.rg-.5)*(.026+.03*smoothstep(.0,11.,span));
  vec4 b=textureLod(field,mat2(.55,-1.18,1.18,.55)*uv-.015*time*wind.yx+curl,level+.28);
  // Two travelling caustic nets reinforce one another where they meet.
  // Broaden the focus with depth and fade unresolved filaments.
  float web=a.b*.63+b.b*.74;
  float focus=pow(smoothstep(.035,.88,web),causticFocus)*(.67+web*.55)*sqrt(causticFocus);
  float gate=(1.-smoothstep(1.8,5.,level))*(.59+.41*smoothstep(.02,.65,span));
  if(styleId==3.)focus=mix(focus,.26*focus+.43*smoothstep(.18,.29,focus)+.38*smoothstep(.55,.66,focus),ink);
  if(gameStyle>0.&&gate>.0){
    vec2 mark=waterMark(uv*causticScale*14.,time);
    float weight=max(gameCells,max(gameFacets,gamePixel));
    float netLight=gameLines*(.13*mark.x+1.33*mark.y);
    focus=mix(focus,netLight,gameStyle*(.43+.57*weight));
  }
  return caustics*focus*gate*exp(-.059*span)*(.18+.82*sun.y)*(1.-weather()*.83);
}
`

// Expose the same sand bars, worn gravel and patches of silt to a
// submerged eye and to the refracted ray from above. The bed never scrolls.
export const sedimentGLSL=`
vec3 sediment(vec2 p, float footprint){
  float fine=1.-smoothstep(.021,.14,footprint);
  float lod=clamp(log2(max(1.,footprint*39.)),0.,6.);
  vec4 bar=textureLod(field,p*.034,lod);
  vec2 q=p+.84*(bar.rg-.5);
  vec4 pockets=textureLod(field,q*.193,lod+1.);
  float grit=textureLod(field,q*1.33,lod+3.).a-.5;
  float patchiness=smoothstep(.29,.69,bar.a+.41*(pockets.a-.5));
  if(bedKind==1.){
    // Stones trap dark sediment in the gaps. The lit side of each
    // rounded pebble changes as the light turns.
    float shade=dot(pockets.rg-.5,light.xz)-.48*pockets.b;
    return mix(vec3(.73,.84,.91),vec3(1.28,1.19,1.08),patchiness)*
      max(.46,1.08+fine*bedGrain*(shade+.38*grit));
  }
  if(bedKind==4.)return mix(vec3(.76,.68,.58),vec3(1.23,1.16,.92),patchiness)*
      (1.+fine*bedGrain*(.45*grit-.14*pockets.b));
  if(bedKind!=0.)return vec3(1.);
  float ripple=dot(p,vec2(3.71,10.67))+6.5*bar.a+2.4*pockets.a;
  float relief=sin(ripple)-.24*sin(2.*ripple+.7);
  float striae=relief*(.025+.086*patchiness)*dot(light.xz,vec2(.328,.945));
  return mix(vec3(1.07,1.03,.97),vec3(.83,.91,.91),patchiness)*
    (1.+fine*bedGrain*(striae+.21*grit));
}
`
export const waterFragment=oceanView+rainfall+`
uniform float rainImpact,windResponse;
uniform sampler2D trailTexture;
uniform vec4 trailBox; // World x/z, inverse width in metres and takeover of live wash.
uniform float wakeTrail;
in vec3 pos,tangentX,tangentZ;
in vec3 previousCrests;
#ifdef UNDAVELL_DECK
in float skyShadow;
uniform float cloudHeight;
#endif
in vec2 parcel;
uniform vec4 waves[${waveCount}];
uniform vec2 phases[${waveCount}];
in float compression;
uniform vec3 deep,shoal,origin,floorTint;
uniform float depth,clarity,reflection,glitter,ripples,foam,shimmer,habitat,gravity,fallsHeight,flow;
uniform bool landscapeReady;
${landingGLSL}
uniform sampler2D mirror;
uniform vec4 impacts[8];
uniform float caustics,areaId,width,areaLength,centerX,centerZ,transmission;
uniform float surfaceSeal,marbling,contactFoam,bankCover;
uniform vec4 liquidContacts[8];
uniform int contactCount;
uniform bool hasMap;
uniform sampler2D envMap;
uniform bool boat;
out vec4 color;
vec2 micro(vec2 p){return texture(field,p).rg-.5;}
${depthGLSL}
${rampGLSL}
${passage.surfaces}
uniform float bedKind,bedGrain;
${causticGLSL}
${sedimentGLSL}
void main(){
  vec3 toEye=eye-pos;
  float distanceToEye=length(toEye);
  vec3 v=toEye/distanceToEye;
  vec2 p=pos.xz;
  vec2 edge=abs(p-vec2(centerX,centerZ))*2./vec2(width,areaLength);
  if((areaId==1.&&max(edge.x,edge.y)>1.)||(areaId==2.&&dot(edge,edge)>1.))discard;
  float column=waterDepth(p);
  if(column<=0.)discard;
  vec2 breeze=t*wind;
  // Track the same parcels that the vertex pass displaced. A wave
  // carries its fine structure forward as it rises and back as it falls.
  vec2 surfaceFlow=p+vec2(tangentX.y,tangentZ.y)*.22;
  vec2 travel=breeze;
  float localSea=styleId==0.&&!offshore?windGrain:0.;
  if(localSea>0.){
    surfaceFlow=mix(surfaceFlow,(parcel-surfaceAdvection())/grainScale,localSea);
    travel*=mix(1.,rippleSpeed*sqrt(gravity/(9.81*grainScale)),localSea);
  }
  if(offshore){
    surfaceFlow=(parcel-surfaceAdvection())/grainScale;
    travel*=rippleSpeed*sqrt(gravity/(9.81*grainScale));
  }
  vec2 a=micro(surfaceFlow*.149-travel*(offshore?.127:.061));
  vec2 b=micro(surfaceFlow.yx*.302+travel.yx*(offshore?-.185:.081)).yx;
  #ifdef UNDAVELL_OPEN_SEA
  const bool windSea=true;
  #else
  const bool windSea=false;
  #endif
  vec2 c=windSea?vec2(0.):micro((surfaceFlow+.22*a)*.674-travel*(offshore?.247:.128));
  vec2 slope=windSea?(a*.18+b*.126)*ripples:(a*.345+b*.205+c*.106)*ripples;
  bool fine=styleId==0.||styleId==2.;
  float bankDist=50.;
  if(habitat==5.){
    vec2 q=p-vec2(0.,8.);
    bankDist=17.8-length(q*vec2(1.,.89))-1.42*sin(.31*q.x+.14*q.y)-.67*cos(.43*q.y-.19*q.x)-.26*sin(.62*q.x-.49*q.y);
    if(landscapeReady&&bankDist< -1.45)discard;
  }
  if(habitat==4.)bankDist=8.6-abs(p.x-3.6*sin(p.y*.073))+1.3*cos(.39*p.y+sign(p.x))+.73*sin(.8*p.y);
  if(habitat==3.)bankDist=13.4-abs(p.x)+1.4*cos(p.y*.31+sign(p.x));
  if(fine&&!windSea){
    float patchiness=grain(p*.035-breeze*.009);
    float windStrength=mix(.48,1.27,smoothstep(.21,.68,patchiness));
    vec2 capillary=micro(surfaceFlow*.91+.27*b+(offshore?-.29:.23)*travel);
    slope=(windStrength*slope+.061*ripples*capillary)*(1.-.36*smoothstep(18.,116.,distanceToEye));
    if(habitat==4.)slope+=.025*micro(p*.062+vec2(0.,t*.011));
    if(habitat==3.)slope+=.4*micro(p*.49+t*.076)*smoothstep(13.,22.,p.y);
  }
  // Optical wind waves on sheltered water. Evaluate in the displaced
  // parcel frame and transport two cross seas at different phase speeds.
  // Transfer the unresolved part of the slope to the sun lobe below.
  float blurred=0.;
  if(localSea>0.){
    vec2 d=vec2(length(dFdx(parcel)),length(dFdy(parcel)))/grainScale;
    float footprint=max(min(d.x,d.y),.36*max(d.x,d.y));
    blurred=smoothstep(.023,.24,footprint);
    vec2 side=vec2(wind.y,-wind.x);
    mat2 axes=mat2(side,wind);
    vec2 q=surfaceFlow*axes;
    float time=dot(travel,wind);
    float fetch=smoothstep(.26,.78,grain(q*.038-.006*time));
    float upwind=dot(vec2(tangentX.y,tangentZ.y),wind);
    float shelter=basinDepth>0.?smoothstep(.02,.88,column):1.;
    vec2 rip=micro(q*vec2(.083,.28)-vec2(.024,.234)*time+.061*a);
    mat2 turn=mat2(.765,-.644,.644,.765);
    vec2 crossSea=micro(turn*q*vec2(.151,.51)-vec2(-.043,.329)*time+.048*b-.057*rip);
    float gain=microDetail*(.62+.48*fetch+.19*smoothstep(-.11,.1,upwind));
    vec2 wrinkles=axes*(rip*vec2(.11,.24)+crossSea*turn*vec2(.093,.159));
    vec2 local=gain*(slope*.73+ripples*wrinkles*(1.-blurred));
    slope=mix(slope,local*(.46+.54*shelter),localSea);
  }
#ifdef UNDAVELL_ZONES
  painted=sampleZones(p);
  // Leave raindrops and impact ripples intact in a sheltered patch.
  if(!windSea)slope=painted.textureGain*(slope+painted.ripple*ripples);
#endif
  float rings=0.;
  // The trail records the path on the water plane. A little horizontal
  // wave motion and shear break up the edges without moving them with the hull.
  vec4 residue=vec4(0.);
  if(trailBox.z>0.){
    vec2 uv=(p-trailBox.xy+.34*(parcel-p)+(.37*a+.16*b)*min(1.,.036/trailBox.z))*trailBox.z;
    if(all(lessThan(abs(uv-.5),vec2(.5)))){
      residue=textureLod(trailTexture,uv,0.)*wakeTrail*wakeFoam*wash;
      slope+=min(1.,residue.b+.6*residue.a)*(.18*b-.11*a);
    }
  }
  for(int j=0;j<8;j++){
    float age=t-impacts[j].z;
    if(age<0.||age>4.) continue;
    vec2 offset=p-impacts[j].xy;
    float r=length(offset);
    // Keep the wave and its timing continuous. Only the painted edge
    // follows the selected polygon or pixel grid.
    float f=r-age*1.9*sqrt(gravity/9.81);
    float wave=impacts[j].w*exp(-f*f*3.3-age*.81)*smoothstep(.0,.15,r);
    slope+=offset/max(r,.01)*sin(19.*f)*wave*.245;
    float edge=f;
    if(gameStyle>0.&&max(gamePixel,gameFacets)>0.){
      float cell=.092*gameScale;
      vec2 snap=(floor(offset/cell)+.5)*cell;
      vec2 d=abs(offset);
      float octagon=max(max(d.x,d.y),.7071*(d.x+d.y));
      float radius=mix(r,octagon,gameFacets);
      radius=mix(radius,length(snap),gamePixel);
      edge+=gameStyle*(radius-r)*(1.-smoothstep(1.3,4.,r));
    }
    float ripple=.45+.45*cos(edge*19.);
    ripple=mix(ripple,.85*step(.51,ripple),gameStyle*gamePixel);
    rings+=wave*ripple;
  }
  if(rain>0.&&rainImpact>0.){
    // Solve the time a falling drop crosses the local crest rather than
    // placing every ring on y=0. Wind changes this contact point too.
    vec2 wetPoint=(p+pos.y*rainDrift(windResponse))/rainSpacing;
    float pixelM=rainSpacing*max(length(dFdx(wetPoint)),length(dFdy(wetPoint)));
    float fade=(1.-smoothstep(.06,.29,pixelM))*(1.-smoothstep(13.,32.,distanceToEye));
    if(fade>0.){
      vec3 seed=shower(floor(wetPoint));
      float rate=rainRate(seed,gravity);
      float cycle=t*rate+seed.y+pos.y/rainColumn;
      float age=fract(cycle)/rate;
      float life=clamp(age*2.41,0.,1.);
      vec2 offset=(fract(wetPoint)-landing(seed,floor(cycle)))*rainSpacing;
      float r=contactRadius(offset,pixelM),radius=rainSpan(seed,life);
      float w=(.008+.008*life)*sqrt(rainSize)*(1.+.29*gameStyle);
      float softness=max(w,.34*pixelM);
      float phase=(r-radius)/softness;
      float front=exp(-phase*phase);
      float trail=detail<.5?0.:exp(-pow(abs(phase+2.6),2.));
      float weight=fade*dropAmount(seed.z,floor(cycle))*rainImpact*(w/softness)*(1.-life)*(offshore?.47:.66);
      float lip=front-.39*trail;
      slope+=offset/max(.006,r)*weight*(.17*phase*front-.035*trail);
      // A brief bright impact point collapses before the growing ring.
      float bead=(1.-smoothstep(.0,.15,life))*(1.-smoothstep(.012,.048*sqrt(rainSize),r));
      rings+=weight*((.84*front+.31*trail+.15*max(.0,lip))*(.74+.51*seed.x)+.9*bead);
    }
  }
#ifdef UNDAVELL_OPEN_SEA
  color=openSea(p,v,distanceToEye,slope,a,b,rings,column,residue);
#else
  if(styleId==1.)slope*=.68;
  if(styleId>=3.)slope*=mix(.67,.39,ink);
  vec3 normal=normalize(cross(tangentZ,tangentX)+vec3(slope.x,0.,slope.y));
  float facing=clamp(dot(normal,v),0.,1.);
  vec3 r=reflect(-v,normal);
  float windStorm=storm;
  float storm=weather(),gold=dusk();
  float fresnel=waterFresnel(mix(facing,max(.0,v.y),.17),.984);
  float sun=sunlightAt(pos,.0009);
  float wet=1.-smoothstep(-.65,2.3,bankDist+pos.y*3.);
  float churning=1.-smoothstep(-.36,1.02,bankDist+pos.y*4.);
  // A facet looking into an adjacent trough cannot see the unobstructed sky.
  float visibility=mix(.185,1.,smoothstep(-.27,.075,r.y));
  if(localSea>0.){
    float sigma=roughness*(.037+.088*blurred);
    float skyFraction=smoothstep(-.16-sigma,.105+sigma,r.y);
    float facet=smoothstep(-.05-sigma,.108+sigma,facing);
    visibility=mix(visibility,.15+.85*skyFraction*facet,localSea);
  }
  fresnel*=visibility;
  // Look up the part of the reflected world intercepted by this facet.
  vec3 reflectedRay=mirrorRay(v,normal);
  vec3 specRay=mix(vec3(-v.x,v.y,-v.z),reflectedRay,fine?.69:.57);
  specRay.y=.5*(specRay.y+sqrt(specRay.y*specRay.y+.0018))+.011;
  vec3 mv=viewDir(vec3(specRay.x,-specRay.y,specRay.z));
  vec2 st=mv.xy/max(.02,mv.z)*.5+.5;
  vec3 sky;
  if(plain)sky=mix(deep,shoal,.76)+vec3(.19,.16,.14);
  else if(localSea>0.&&detail>.5){
    // A rippled reflection can span many texels in one pixel, especially
    // along a bright bank. Filter the actual reflected footprint.
    vec2 footprint=fwidth(st)*vec2(textureSize(mirror,0));
    float blur=log2(max(1.,length(footprint)*roughness))-.98+.32*blurred;
    sky=textureLod(mirror,clamp(st,.003,.997),clamp(blur,.0,3.8)).rgb;
  }else sky=texture(mirror,clamp(st,.003,.997)).rgb;
  if(inheritSky){
    sky=hostColor*(.89+.22*clamp(specRay.y,.0,1.));
    if(hasMap)sky=texture(envMap,vec2(.5+atan(reflectedRay.x,reflectedRay.z)/6.283185,.5-asin(clamp(reflectedRay.y,-1.,1.))/3.14159)).rgb;
  }
  sky*=mirrorTint;
  vec3 farColor=horizon(pow(max(dot(-v,light),0.),8.));
  float path=length(r-light);
  // Shallow bed uses a refracted lookup in world coordinates, with moving
  // caustics driven by a pair of differently oriented wave fields.
  float bottom=depth+(areaId==3.?0.:max(0.,length(p)-3.)*.24)+pos.y;
  if(habitat==5.)bottom=.14+max(0.,bankDist+.42)*.226*depth+pos.y;
  if(habitat==4.)bottom=depth*clamp(.22+bankDist*.16,.12,1.33)+pos.y;
  if(habitat==3.)bottom=depth*clamp(.22+bankDist*.14,.22,1.97)+pos.y;
  if(shelf||hasDepthMap)bottom=column+pos.y;
  waterPigment(areaId==3.?.0:max(.0,bottom-pos.y),pos.y,normal,v);
  vec3 transmittedRay=refract(-v,normal,ior==1.333?.7502:1./ior);
  float physicalPath=max(.05,bottom)/max(.35,-transmittedRay.y);
  // On sloping banks the bottom hit by the refracted ray may be much
  // shallower than the column directly below the point of entry.
  if(basinDepth>0.&&detail>.5){
    float hit=waterDepth(p+physicalPath*transmittedRay.xz)+pos.y;
    physicalPath=mix(physicalPath,max(.05,hit)/max(.35,-transmittedRay.y),.74);
  }
  float optical=physicalPath;
  // Scale absorption independently of physical depth. Moving the optical
  // depth control must not move a diver, a rock or a resting prop.
  if(basinDepth>0.)optical*=depth/basinDepth;
  Medium medium=columnMedium(optical,(.28+.55*max(.0,dot(normal,light))+.17*max(.0,dot(-v,light)))*(.44+.56*sun));
  vec2 floorPos=p+physicalPath*transmittedRay.xz;
  // Allow for magnification through the moving surface. Bound the blur
  // across a broken reflection so a single steep ripple cannot erase the bed.
  float planePixel=max(length(dFdx(p)),length(dFdy(p)));
  float floorPixel=clamp(.64*max(length(dFdx(floorPos)),length(dFdy(floorPos))),
    planePixel,planePixel*4.+.028);
  float shoals=grain(floorPos*.022);
  optical*=mix(.48+shoals*1.24,.91+.18*shoals,localSea);
  float clear=exp(-optical/clarity);
  float sunlit=max(dot(normal,light),.0)*sun;
  vec3 water=dyeWater(mix(deep,shoal,clear));
  if(clear>.018&&basinDepth>0.){
    vec3 hit=pos+physicalPath*transmittedRay;
    vec3 beam=submergedSun();
    float bedSun=sun*(1.-.82*storm)*smoothstep(-.04,.37,light.y);
    float web=focusLight(hit,beam,floorPixel);
    float sand=grain(floorPos*.27);
    vec3 bedTone=floorTint*sediment(floorPos,floorPixel)*(.69+.19*sand+.16*shoals);
    if(bedKind==4.)bedTone*=vec3(.38,.39,.26);
    if(bedKind==1.)bedTone*=vec3(.46,.57,.59);
    if(bedKind==3.)bedTone=deep;
    float fill=(.41+.46*sun+.09*sand)*(1.-.63*storm)*(.5+.5*intensity);
    vec3 bedLight=bedTone*(fill+.71*web*bedSun);
    // Scattered light survives beyond the point at which the grains
    // themselves disappear. Turbid water loses the bed much earlier.
    water*=1.06-.22*shoals+.13*(sand-.5);
    water+=vec3(.24,.37,.31)*clear*web*bedSun*intensity;
    float bedMix=.88*clear*clear;
    if(habitat==1.&&styleId==0.){
      // Bare sand is bright in a thin column. The red return drops first
      // as the refracted path grows, then the shelf gives way to open water.
      float apron=exp(-1.48*optical/clarity);
      vec3 transmissionRGB=exp(-vec3(absorbRed,absorbGreen,absorbBlue)*2.7*optical);
      bedLight*=transmissionRGB*vec3(1.07,1.16,1.13);
      bedMix=apron;
    }
    water=mix(water,bedLight,bedMix);
  }else if(clear>.018){
    vec2 bed=floorPos*.104;
    float caustic=texture(field,bed+a*.022+.009*t).b;
    caustic+=texture(field,bed.yx*1.125+b*.027-.014*t).b;
    float sand=grain(floorPos*.27);
    float reef=habitat==5.?.26+.08*sin(floorPos.x*8.+floorPos.y*12.+5.*sand):smoothstep(.46,.75,shoals+.34*(sand-.46));
    water*=1.12-.57*reef+.17*(sand-.5);
    float web=pow(clamp(caustic*.66,0.,1.),2.4);
    water+=vec3(.37,.49,.29)*clear*web*(1.-storm)*caustics*intensity*sun;
    if(habitat==5.)water=mix(water,vec3(.77,.76,.53)*(.76+.38*sand+.48*web*caustics),wet*clear*.86);
    water+=vec3(.28,.15,.115)*clear*clear;
  }
  water*=.67+.53*sunlit+.12*normal.y+.46*pos.y;
  water*=mix(vec3(1.),vec3(.51,.389,.35),gold);
  water*=1.-storm*.36;
  // Thick wave faces let a little light through at their tips.
  water+=mix(vec3(.018,.23,.205),shoal*.29*crestLight,localSea)
    *max(.0,pos.y+.04+localSea*.27*compression)*(.41+sunlit)*(1.-gold);
  if(boat){
    vec2 q=p-origin.xz;
    water*=1.-.57*exp(-.115*q.x*q.x-.55*q.y*q.y);
  }
  if(areaId==3.){
    float rim=min((1.-edge.x)*width,(1.-edge.y)*areaLength);
    water+=vec3(.37,.58,.55)*exp(-max(0.,rim)*27.);
    water+=vec3(.22,.47,.62)*max(0.,.10-normal.x*.76-normal.z*.41);
    if(plain)water*=.87;
  }
  if(fine){
    vec3 tau=exp(-optical*vec3(1.8,1.,.78)/clarity);
    water=mix(water,dyeWater(mix(deep,shoal,tau)),.17);
    water*=mix(vec3(.72,.79,.87),vec3(1.),sun);
    water*=1.-.23*wet;
    if(habitat==4.)water*=.89;
    if(habitat==5.)water*=vec3(.87,.96,1.);
  }
  water=filterBody(water,medium)*irradiance;
  if(areaId==3.&&marbling>0.){
    // Flow the pigment through world space before reflections are composited.
    vec2 dye=p*.28+.17*b+.09*a+wind*t*.024;
    float eddy=grain(dye*.76+.074*a);
    float swirls=grain(2.37*dye+vec2(.31,-.36)*eddy+.05*c);
    float strand=(.63*swirls+.37*eddy)*6.;
    float aa=max(.012,fwidth(strand));
    float vein=1.-smoothstep(.0,.05+aa,abs(fract(strand)-.5));
    water*=1.+marbling*(clamp(1.46*(swirls-.5)+.71*(eddy-.5),-.76,.72)+vein*.015/(.05+aa));
  }
  float lightSlope=smoothstep(-.16,.235,dot(normal.xz,light.xz));
  water*=.82+lightSlope*.31;
  float reflectance=clamp(reflection*(fresnel*.83+.043),.0,.982);
  if(habitat==3.&&fine)reflectance=min(.96,reflectance+.071*reflection);
  if(habitat==4.&&fine)reflectance=min(.973,reflectance+.13*reflection);
  vec3 result=mix(water,sky,reflectance);
  float lobe=dot(normal,normalize(light+v));
  float spec=max(0.,lobe);
  float glint=pow(spec,1900./sunSize)*2.5+pow(spec,310./sunSize)*.29;
  glint+=.059*exp(-path*5.);
  if(styleId==1.)glint+=pow(spec,720.)*2.46+pow(spec,82.)*.18;
  if(fine){
    float spread=pow(spec,128.)*.22+pow(spec,26.)*.038;
    float rough=pow(spec,5560.)*3.45+pow(spec,1560.)*.7;
    float glitterPatch=smoothstep(.38,.67,grain(p*.38+.024*breeze+normal.xz*.08));
    glint+=shimmer*(rough*(.62+glitterPatch)+spread);
    glint*=sun;
  }
  if(localSea>0.){
    // Broad sky and a much smaller highlight use the same moving normal.
    float variance=max(.23,roughness*roughness*sunSize+blurred*1.88);
    float align=max(0.,1.-spec)/variance;
    float lobe=(3.24*exp(-2110.*align)+.38*exp(-263.*align))/(.52+.48*variance);
    glint=mix(glint,lobe*sun*shimmer*visibility,localSea);
  }
  float cloudShade=smoothstep(.46,.69,grain(p*.002+wind*t*.002*cloudSpeed))*.54*cloudShadow*clouds;
  if(plain)glint=0.;
  glint*=intensity*glitter*(1.-.96*storm)*(1.-cloudShade);
  glint=limitGlint(glint);
  result*=mix(vec3(1.),vec3(.28,.38,.63),night)*(.84+.16*intensity)*(1.-cloudShade*.49);
  result+=bolt*vec3(.28,.41,.58)*(.6+normal.y*.4);
  result+=sunTint()*glintTint*glint;
  if(fine&&rings>.0)result+=vec3(.49,.92,.95)*pow(rings,1.6)*.33;
  result+=.164*sky*reflection*smoothstep(.02,.24,-dot(normal.xz,v.xz))*visibility*(1.-.65*storm);
  result+=vec3(.73,.89,1.)*rings*.18;
  float crest=clamp(compression*2.1+pos.y*(areaId==3.?1.34:.37),0.,1.2);
  vec2 driftUv=(p-wind*t*.34)/foamScale;
  vec2 patchUv=driftUv+.14*b+.09*a;
  float bubbles=texture(field,patchUv*.305).b;
  float flakes=grain(patchUv*.46);
  float spume=grain(patchUv*.142)*.81+flakes*.65+.26*bubbles+.12*c.x;
  float breaking=.68*crest+.42*foam+spume+.36*breakBias;
  if(fine)breaking+=.71*churning+.38*rings;
  float white=smoothstep(1.415,1.77,breaking)*smoothstep(0.,.69,foam);
  if(localSea>0.){
    float overturn=smoothstep(.075,.32,compression+.19*max(0.,pos.y));
    float shoaling=basinDepth>0.?shoreFoam*(1.-smoothstep(.08,.95,column))*smoothstep(.025,.13,pos.y):0.;
    white*=mix(1.,clamp(overturn+churning+shoaling+.55*rings,0.,1.),localSea);
  }
  white*=.39+.42*bubbles+.46*smoothstep(.30,.74,flakes);
  float churnTrail=(residue.r+.76*residue.b+.21*residue.g)*(.16+.87*flakes+.42*bubbles);
  white+=churnTrail;
  result=mix(result,mix(vec3(.95,1.,1.)*sunTint(),farColor,.49),min(bubbleEdge(white)*foamCover,.95));
  if(styleId==2.){
    vec2 uv=(p+.17*a+wind*t*.19)*2.26;
    float pulse=hash(floor(uv));
    vec2 star=abs(fract(uv)-.5);
    float glimmer=pow(max(.0,cos(3.2*t+61.*pulse)),7.)*step(.76,pulse);
    float flares=exp(-39.*length(star))+.43*exp(-58.*min(star.x,star.y)-7.*max(star.x,star.y));
    float veil=grain(p*.077+wind*t*.019)+grain(p*.038-wind*t*.026);
    float veins=exp(-abs(veil-1.+normal.z*.35)*22.);
    float luminous=smoothstep(.73,1.24,veil+.26*crest+.37*wet);
    float depthGlow=exp(-.13*optical);
    vec3 hue=mix(glow,vec3(.58,.36,1.),smoothstep(.28,.83,grain(p*.041+normal.xz*.38)));
    float starSize=1.-smoothstep(17.,49.,distanceToEye);
    float fairy=flares*glimmer*shimmer*starSize;
    float fieldLight=plain?0.:pow(max(0.,dot(r,normalize(light+vec3(-.16,.3,.14)))),64.);
    result+=emission*(hue*(.21*veins+.14*luminous*depthGlow+.23*fieldLight+.15*wet)+
      mix(vec3(1.,.83,.54),glow,pulse)*fairy*4.);
    result+=glow*emission*glimmer*.18*exp(-6.*length(star))*shimmer*starSize;
    float phosphor=pow(max(0.,crest*.92+spume*.34-.22),2.);
    float tide=grain(p*.047-t*.012*wind)+.23*sin(p.x*.67+.48*p.y+t*.42+a.x);
    float trail=smoothstep(.5,.9,tide+normal.z*1.1);
    result+=glow*emission*(.029+.64*phosphor+rings*1.08+.33*white+night*trail*.17);
    result+=emission*mix(vec3(.114,.067,.36),glow*.41,trail)*night*(.26+veins*.32);
  }
  if(gameFinish>0.){
    float skyLight=sun*(1.-night)*(1.-storm)*intensity;
    float ledge=smoothstep(.12,.46,crest+.21*normal.z+.15*flakes);
    float sparks=pow(spec,137./glintSize)*smoothstep(.32,.83,flakes+.27*bubbles);
    vec3 glints=sunTint()*glintTint*glitter*shimmer*limitGlint(sparks)*.59;
    vec3 bankFoam=foamTint*wet*foam*brushEdge(spume+crest*.39,1.10-.18*breakBias);
    result+=gameFinish*skyLight*(.074*shoal*ledge+.49*bankFoam*foamCover+glints);
    result=mix(result,result/(1.+.43*max(vec3(0.),result-.84)),gameFinish);
  }
  if(gameStyle>0.){
    // A shallow sand slope intersects the moving water farther inland
    // than the zero contour of the analytic basin.
    float rim=0.;
    if(shelf||hasDepthMap)rim=shoreFoam*(1.-smoothstep(.035,.58,bottom));
    else if(!externalLight){
      float margin=bankDist+.25*pos.y;
      if(habitat==5.){
        // Match the slope and the three shoreline undulations of ground().
        float rise=smoothstep(0.,4.,-bankDist)*(.15*cos(p.x*.88+p.y*.7)
                  +.28*sin(p.x*.57+p.y*.39)+.44*cos(p.y*.37-p.x*.21));
        margin=bankDist+(.13+pos.y-rise)/.142;
      }
      float widthM=clamp(fwidth(margin),.1,.72);
      rim=1.-smoothstep(.12,.68+widthM,margin);
      if(habitat==5.)rim*=1.-smoothstep(.22,.87,-margin);
    }
    float foamHit=white+.86*rings;
    if(boat){
      vec2 d=p-origin.xz;
      foamHit+=foam*(1.-smoothstep(.03,.28,abs(length(d*vec2(.29,.89))-1.)));
    }
    result=gameSurface(result,parcel,v,normal,distanceToEye,clear,bottom,rim,foamHit,reflectance,glint,sun,medium);
  }
  if(ink>0.){
    // Paint follows the same material coordinates as the displaced wave.
    // Break a contour into highlights only along its sun-facing edge.
    vec2 sheet=(parcel+.19*normal.xz-.077*t*brushFlow*wind)/brushScale;
    vec2 pen=texture(field,sheet*.071+.029*a).ag;
    float detailFade=1.-smoothstep(.087,.71,length(fwidth(sheet)));
    float face=dot(light.xz,normal.xz)+.19*normal.x-.23*normal.z;
    float wash=clamp(.13+.61*clear+.39*compression+.52*pos.y+.86*face+.185*(pen.x-.5),.0,1.);
    float count=printBand(wash,steps);
    vec3 hue=dyeWater(mix(deep,shoal,count));
    vec3 tone=mix(vec3(1.),vec3(1.,.64,.53),gold);
    tone=mix(tone,vec3(.34,.49,.75),night)*(1.-.34*storm)*(.63+.37*sun);
    vec3 printColor=filterBody(hue*tone,medium)*irradiance;
    float lightBand=brushEdge(crest+.85*face+.13*pen.y,.29);
    float slice=abs(fract(wash*steps+.5)-.5);
    float line=(1.-smoothstep(.014,.084+.074*inkWeight,slice))*detailFade;
    float broken=brushEdge(pen.x+.42*pen.y+.18*flakes,.46+.36*paintBreaks);
    float sideLight=line*broken*(.32+.68*lightBand);
    float foamLine=brushEdge(.77*crest+.42*wet+.39*spume,.98-.34*foam-.23*breakBias);
    float sparkle=smoothstep(.21,.45,glint);
    float fringe=clamp(foamCover*bubbleEdge(foam*foamLine*broken*1.67+rings+brushEdge(churnTrail,.27))+sparkle,0.,1.);
    float rim=brushEdge(crest+.81*face,.19)-brushEdge(crest+.81*face,.26);
    float loose=detailFade*broken*rim*(.21+.43*inkWeight);
    float strokeLevel=face+.22*(pen.y-.5)+.32*pos.y;
    float flick=brushEdge(strokeLevel,.065)-brushEdge(strokeLevel,.1);
    float dash=detailFade*flick*broken*(.15+.61*inkWeight);
    float mirrorWeight=mix(.19,.83,smoothstep(.06,.85,reflectance));
    vec3 paint=mix(printColor,result,mirrorWeight);
    paint+=tone*glintTint*limitGlint(sideLight*.51+loose+dash)*mix(shoal,foamTint,.65);
    paint=mix(paint,foamTint*tone*mix(vec3(1.),glintTint,sparkle),fringe);
    if(areaId==3.){
      // Carry the illustrated side panel over the moving surface.
      float edgeM=.5*min((1.-edge.x)*width,(1.-edge.y)*areaLength);
      float crestTurn=dot(vec2(tangentX.y,tangentZ.y),vec2(-.61,.79));
      float band=printBand(clamp(.45+.76*pos.y+.64*crestTurn+.39*(pen.x-.5),0.,1.),steps);
      vec3 enamel=filterBody(dyeWater(mix(deep,shoal,band))*tone,medium)*irradiance;
      float inkRim=1.-smoothstep(.012,.026+fwidth(edgeM),edgeM);
      inkRim*=.12+.65*broken*foam*brushEdge(pen.y+.31*crestTurn,.47);
      float hook=brushEdge(crestTurn+.39*pos.y,.107)-brushEdge(crestTurn+.39*pos.y,.17);
      float froth=max(inkRim,max(bubbleEdge(hook*detailFade*broken)*foamCover,fringe*max(foam,brushEdge(churnTrail,.27))));
      paint=mix(enamel,paint,.18+.28*reflectance);
      paint=mix(paint,foamTint*tone,clamp(froth,0.,1.));
    }
    if(styleId==3.&&(habitat==1.||habitat==3.)&&areaId!=3.){
      // Read the small pool waves as broad ink planes. Use the displaced
      // tangent for the leading edge, leaving shore and hull foam intact.
      bool pool=habitat==3.;
      float roll=dot(vec2(tangentX.y,tangentZ.y),vec2(-.57,.82));
      float shape=(pool?1.86:1.22)*(.81*pos.y+roll+.71*face)+.57*compression;
      float mark=clamp((pool?.44:.3)+.35*clear+shape+.74*(pen.x-.5)+.29*(pen.y-.5),0.,1.);
      float level=printBand(mark,steps);
      vec3 dye=dyeWater(mix(deep,shoal,level));
      vec3 block=filterBody(mix(dye,dye*dye,.28)*tone,medium)*irradiance;
      float protect=max(wet,max(fringe,reflectance));
      paint=mix(paint,block,(.56+.32*inkWeight)*(1.-.91*protect));
      float bend=.79*mark+.21*pen.y+.24*roll;
      float lip=brushEdge(bend,.59)-brushEdge(bend,.625+.065*inkWeight);
      float nick=brushEdge(bend,.25)-brushEdge(bend,.31);
      float split=brushEdge(pen.y+.32*pen.x,.42+.42*paintBreaks);
      float stroke=detailFade*split*(1.-protect);
      paint+=shoal*level*level*(pool?.28:.17)*tone*irradiance*(1.-protect);
      paint+=shoal*lip*stroke*(.13+.19*inkWeight)*tone*irradiance;
      paint*=1.-.28*nick*stroke*inkWeight;
      float shine=glitter*shimmer*(.36+.64*sun)*intensity*(1.-.77*storm)*(plain?0.:1.);
      paint=mix(paint,foamTint*glintTint*tone,clamp(limitGlint(shine*lip*stroke*inkWeight),0.,.91));
    }else if(habitat==3.){
      float ripple=face+.23*pos.y+.18*(pen.y-.5);
      float slash=brushEdge(ripple,.051)-brushEdge(ripple,.081);
      float pool=clamp(.56+.82*pos.y+.68*face+.34*(pen.x-.5),0.,1.);
      vec3 lake=filterBody(dyeWater(mix(deep,shoal,printBand(pool,steps)))*tone,medium)*irradiance;
      paint=mix(paint,lake,.34*(1.-.69*reflectance));
      paint=mix(paint,foamTint*tone,slash*broken*detailFade*.64);
    }
    if(styleId==3.&&(habitat==5.||habitat==4.)&&areaId!=3.){
      // The same parcel, light and pigment as the open-water ink bands.
      // Shallow pools have smaller slopes, so widen the tonal response
      // without raising the physical waves or borrowing ocean whitecaps.
      bool sand=habitat==5.;
      float facet=dot(vec2(tangentX.y,tangentZ.y),vec2(-.64,.85));
      float wetInk=clamp((sand?.24:.34)+.42*clear+1.09*pos.y+1.15*facet+.55*face+
        .61*(pen.x-.5)+.35*(pen.y-.5),.0,1.);
      float contour=printBand(wetInk,steps);
      vec3 pigment=filterBody(dyeWater(mix(deep,shoal,contour)),medium)*tone*irradiance;
      float protect=max(wet,.86*reflectance);
      float areaWash=(sand?.76:.62)*(1.-.89*protect)*(1.-.58*fringe);
      paint=mix(paint,pigment,areaWash);
      float strokes=abs(fract(wetInk*steps+.5)-.5);
      float brush=(1.-smoothstep(.025,.106+fwidth(wetInk),strokes))*broken*detailFade;
      float lightEdge=brushEdge(facet+.17*pen.y,.123)-brushEdge(facet+.17*pen.y,.165);
      float glints=clamp(.16*brush+.6*lightEdge*broken*detailFade,.0,.84)*smoothstep(.34,.71,wetInk);
      glints*=glitter*shimmer*sun*intensity*(1.-.85*storm)*(1.-.7*wet)*(plain?0.:1.);
      paint=mix(paint,tone*foamTint,clamp(glints*(sand?.68:.51),.0,.85));
      if(!sand){
        float filterLight=(1.-.55*storm)*(.22+.78*sun)*intensity;
        paint+=shoal*(.12+.44*brush)*filterLight*(1.-.91*night)*(.5+.5*contour);
      }
    }
    result=mix(result,paint,ink);
  }
  if(habitat==3.){
    // The colour grade includes cloud and rain cover. The flight of
    // the sheet only depends on the physical wind, gravity and flow.
    float run=min(9.,2.47*flow*(1.+.42*windStorm)*sqrt(2.*fallsHeight/gravity));
    vec2 off=p-vec2(0.,landing(p.x,run).x);
    off.x-=clamp(off.x,-4.6,4.6);
    float dist=min(length(off),length(p-vec2(-8.52,23.6-run))*1.54);
    float phase=dist-.9*t;
    vec2 sprayUv=vec2(p.x+.3*sin(p.y*.71+t),dist);
    float froth=grain(sprayUv*.23-vec2(.0,t*.19))+.24*flakes+.15*sin(phase*4.7);
    float spray=1.-smoothstep(.3,3.2+flow*1.25,dist-froth*1.5);
    float lace=texture(field,.22*sprayUv-vec2(0.,t*.19)+.06*b).b;
    float wash=smoothstep(.31,.82,froth+lace*.58-dist*.046);
    float churn=1.-smoothstep(.3,1.6,dist-.73*flakes);
    vec3 milk=mix(vec3(.49,.76,.74),vec3(.96,.99,1.),wash);
    milk*=.79+.16*sun+.16*flakes;
    if(basinDepth>0.){
      // Follow the hydraulic jump into the widening outflow. Invert the
      // exponential velocity decay used by flowAt to obtain a travel time.
      float away=max(0.,-off.y);
      float flux=.078*flow*sqrt(2.*gravity*fallsHeight)*(1.+.23*windStorm);
      float age=(exp(.103*min(away,22.))-1.)/max(.018,.103*flux);
      float spread=1.+.043*away;
      vec2 travelUV=vec2(p.x/spread+.23*sin(away*.91+p.x*.86),age-t);
      vec4 eddies=texture(field,travelUV*vec2(.16,.091)+.08*a);
      float jet=(1.-smoothstep(3.5,5.5,abs(p.x)/spread))*smoothstep(.0,1.1,away);
      float threads=smoothstep(.49,.78,eddies.a+.32*eddies.b+.19*flakes);
      float remnant=jet*threads*exp(-age*.21)*smoothstep(.0,.42,flow);
      if(styleId==0.){
        // Entrained air gives the pool a diffuse turquoise plume. Broken
        // islands of bubbles spread out faster than the dense white core.
        float sideJet=exp(-.51*(p.x+8.52)*(p.x+8.52));
        float plume=(jet+.49*sideJet)*exp(-.16*age)*(.58+.51*eddies.b);
        float air=clamp(plume*min(flow,1.35)*foam*foamCover,0.,1.);
        result=mix(result,mix(shoal,foamTint,.24)*irradiance*(1.-.7*night),.49*air);
        float laceEdge=smoothstep(.48,.85,eddies.a+.45*flakes+.15*lace);
        remnant=max(remnant,plume*laceEdge);
        float boil=clamp(flux*(1.-smoothstep(.1,2.4,dist-.78*flakes))*(.55+.56*lace),0.,1.);
        churn=max(churn,boil);
        wash=mix(wash,.94,boil);
      }
      spray=max(spray,remnant*.89);
      wash=max(wash,remnant);
      milk=mix(shoal*.61,foamTint,.4+.6*wash)*(.46+.39*sun+.18*flakes)*irradiance;
      spray*=min(1.,flow*1.62);
      churn*=min(1.,flow*1.62);
    }
    if(ink>0.){
      float curl=sin(phase*4.7+flakes*1.5+.32*lace);
      float arc=brushEdge(curl,.67)*smoothstep(.26,.65,lace+.31*flakes);
      float rim=arc*(1.-smoothstep(2.,7.,dist));
      wash=mix(wash,brushEdge(wash+.31*arc,.51),ink);
      milk=mix(milk,mix(shoal,foamTint,max(wash,rim)),ink);
      spray=max(spray,ink*rim);
      float echo=sin(phase*3.3+1.6*flakes+.47*lace);
      if(styleId==3.){
        float spread=dist-(.66+.32*min(flow,2.))*t;
        float ring=sin(2.16*spread+1.9*flakes+.65*lace);
        float line=brushEdge(ring,.68)*brushEdge(froth+.36*lace,.34+.27*paintBreaks);
        float decay=smoothstep(1.,3.,dist)*(1.-smoothstep(4.,12.,dist));
        float frothInk=line*decay*ink*foam*foamCover*min(1.,flow);
        result=mix(result,mix(shoal,foamTint,.72)*irradiance*(1.-.67*night),clamp(frothInk,0.,.83));
      }
      float brokenArc=brushEdge(echo,.78)*brushEdge(lace+.48*flakes,.41);
      float foamTrail=brokenArc*(1.-smoothstep(1.7,9.5,dist))*ink*foam;
      result=mix(result,foamTint*mix(vec3(.86,1.,1.),vec3(.23,.41,.66),night),min(1.,foamTrail*foamCover));
    }
    if(styleId==2.)milk+=glow*emission*.42;
    float churnMask=bubbleEdge(spray*(.12+.93*wash)+churn*.64);
    if(basinDepth>0.)churnMask*=min(1.,foam*2.3);
    result=mix(result,milk*mix(vec3(1.),vec3(.19,.37,.56),night),clamp(churnMask*foamCover,0.,1.));
  }
  float fog=1.-exp(-distanceToEye*(.00056+.0025*haze+.0013*storm));
  if(habitat==4.&&shadeSize>0.){
    fog+=.45*smoothstep(6.,64.,distanceToEye);
    result+=vec3(.021,.037,.029)*(.56+.67*sun)*(1.-.58*night);
  }
  if(!plain&&habitat==3.&&fine){
    float reflecting=exp(-.036*p.x*p.x-.006*(p.y-16.)*(p.y-16.));
    result+=reflecting*vec3(.028,.05,.049)*(1.-.41*night);
    if(styleId==2.)result+=glow*emission*reflecting*(.12+.24*flakes);
  }
  if(fine){
    float surf=wet*smoothstep(.42,.74,flakes+.51*bubbles+.12*sin(bankDist*9.+t*2.8));
    result+=vec3(.69,.88,.84)*surf*(.061+.26*foam+.22*storm)*(1.-night*.88)*foamCover;
    result=result/(1.+.34*max(vec3(.0),result-.84));
  }
  if(bankCover>0.&&areaId!=3.){
    // Leaves move with the surface parcel. A separate, stationary depth
    // envelope keeps the large colonies in protected shallows.
    float shallow=1.-smoothstep(.12,1.72,column);
    vec2 q=parcel-surfaceAdvection()-wind*(.019*t)+.064*a;
    float lod=clamp(log2(max(1.,planePixel*36.)),0.,6.);
    vec4 bed=textureLod(field,p*.047,lod);
    vec4 islands=textureLod(field,q*.19+.05*bed.rg,lod+1.);
    float cluster=.48*bed.a+.34*islands.a+.18*islands.b;
    float edge=cluster+.34*shallow+.48*bankCover-.99;
    float colony=smoothstep(-.09,.065,edge);
    float strength=colony*min(1.,bankCover*3.)*(1.-.79*windStorm);
    strength*=1.-clamp(2.*rings+1.35*churnTrail+.61*crest,0.,1.);
    // Contours of two crossing slope fields avoid a visible lattice at
    // high camera angles. Integrate unresolved leaves into the coverage.
    vec2 uv=q+.061*(islands.rg-.5);
    vec4 leafA=textureLod(field,uv*.47,lod+1.);
    vec4 leafB=textureLod(field,mat2(.48,-.71,.71,.48)*uv,lod+1.6);
    float vein=.47*leafA.r+.32*leafB.g+.21*leafA.a;
    float canopy=mix(smoothstep(.441,.557,vein),.47,smoothstep(.014,.093,planePixel));
    float cover=clamp(canopy+.47*smoothstep(.04,.19,edge),0.,1.);
    vec3 leaves=mix(vec3(.16,.235,.073),vec3(.65,.75,.29),.65*islands.a+.35*canopy);
    leaves*=irradiance*(.62+.41*sun)*(.92-.69*night);
    result=mix(result,leaves,clamp(cover*strength,0.,1.));
  }
  if(!plain)result=mix(result,farColor,min(.95,fog*.925));
  result=surfaceFinish(result,facing,reflectance,.6*shoals+.4*flakes,plain?0.:min(.95,fog*.925));
  float alpha=areaId==3.?opacity*(1.-transmission*(1.-surfaceSeal)*.56*(1.-fresnel)):opacity;
  if(areaId==3.&&contactFoam>0.&&contactCount>0){
    // A stationary contact can fizz without continually firing impact rings.
    float rim=0.,shade=0.;
    float aa=max(.002,length(fwidth(p))*.58);
    for(int i=0;i<8;i++){
      if(i>=contactCount)break;
      vec4 touch=liquidContacts[i];
      float d=length(p-touch.xy)-touch.z;
      float span=clamp(touch.z*.29,.015,.084);
      float eddy=1.-smoothstep(.0,span*1.9+aa,abs(d-.016));
      rim=max(rim,eddy*touch.w*span/(aa+span));
      shade=max(shade,(1.-smoothstep(.0,span*4.+aa,d))*touch.w);
    }
    float fizz=grain(p*4.28+.37*a+vec2(-.44,.18)*t);
    float gas=contactFoam*rim*(.19+.81*smoothstep(.42,.8,fizz));
    result*=1.-min(.47,.28*contactFoam*shade);
    result=mix(result,foamTint*irradiance,clamp(gas,0.,1.));
    alpha=mix(alpha,opacity,clamp(gas,0.,1.));
  }
  if(basinDepth==0.&&(shelf||hasDepthMap))alpha*=1.-shoreTransparency*clear*medium.clear*(1.-fresnel);
  alpha=mix(alpha,opacity,clamp(churnTrail*foamCover,0.,1.));
#ifdef UNDAVELL_ZONES
  result=zoneFinish(result,sun,reflectance,plain?0.:fog);
  alpha=mix(alpha,opacity,clamp(painted.bubbles*foamCover,0.,1.));
#endif
  color=vec4(result,alpha);
#endif
  // The zero contour of a bilinear map includes a one-cell fringe wherever
  // even a single corner is wet. Weight coverage by the actual water column
  // so those corners do not appear as hard, axis-aligned steps.
  if(wetFeather>0.)color.a*=smoothstep(0.,wetFeather,column);
}
`
// A separate program keeps the derivative-heavy glint filter out of
// auto, low and balanced, including drivers that flatten uniform branches.
export function waterShader(high,facets=false,zones=false,offshore=true,ramped=false,features=0){
  // Specialize the natural endpoint so the compiler can remove the
  // alternative artistic glint calculation when it cannot contribute.
  const flags=(features&4?'\n#define UNDAVELL_INK_ONLY':features&24?'\n#define UNDAVELL_GAME_ONLY':'')+
    (features&16?'\n#define UNDAVELL_MATTE':'')+(features&1?'\n#define UNDAVELL_CROSS_RIPPLES':'')+(features&2?'\n#define UNDAVELL_DECK':'')+
    (features&32?'\n#define UNDAVELL_DISPERSION':'')+
    (features&64?'\n#define UNDAVELL_UNPAINTED':'')+
    (high?'\n#define UNDAVELL_RESOLVE_GLINTS':'')+(facets?'\n#define UNDAVELL_FACET_LIGHT':'')+
    (zones?'\n#define UNDAVELL_ZONES':'')+(offshore?'\n#define UNDAVELL_OPEN_SEA':'')
  // Remove the palette code altogether for scenes using only shoal/deep.
  // Avoid a recompile when changing the strength or animating a ramp.
  const source=ramped===2?waterFragment.replace(rampGLSL,rampTableGLSL):ramped?waterFragment:waterFragment.replace(rampGLSL,
    'void waterPigment(float d,float h,vec3 n,vec3 v){}\nvec3 dyeWater(vec3 base){return base;}\n')
  return flags?source.replace('#version 300 es','#version 300 es'+flags):source
}
export const propFragment=view+`
in vec3 world,vary;
uniform vec3 objectColor,waterTint;
uniform float visibility;
out vec4 color;
void main(){
  vec3 n=normalize(cross(dFdx(world),dFdy(world)));
  vec3 eyeDir=normalize(eye-world);
  if(dot(n,eyeDir)<0.)n=-n;
  vec3 paint=vary*objectColor;
  float ndl=dot(n,normalize(vec3(.45,.77,-.45)));
  paint*=.61+.32*ndl+.29*abs(n.z);
  paint+=.24*pow(max(.0,dot(normalize(light+eyeDir),n)),15.);
  paint+=vec3(.13,.22,.28)*pow(1.-abs(dot(eyeDir,n)),3.);
  if(ink>0.){
    float shade=.58+.53*smoothstep(.15,.2,dot(light,n));
    float rim=1.-smoothstep(.06,.27,abs(dot(eyeDir,n)));
    vec3 cel=vary*objectColor*shade*(1.-.81*inkWeight*rim);
    cel+=vec3(.32,.42,.55)*smoothstep(.88,.92,dot(n,normalize(eyeDir+light)));
    paint=mix(paint,cel*(1.-.62*night),ink);
  }
  if(eye.y<0.&&flip>0.)paint=mix(waterTint,paint,exp(-distance(eye,world)/visibility));
  color=vec4(paint,1.);
}
`
// A ring of liquid fans out as a short-lived sheet. Each angular slice
// leaves the surface at its own speed and falls back under local gravity.
// All events use the same eight slots as the surface and droplet passes.
// Sample the same palette as the water. The thin rim picks up light,
// while the heavier sheet carries the middle and deep pigments.
const sprayPalette=`
flat in vec4 splashDye;
uniform vec3 deep,shoal,gameTint,foamTint,glintTint,irradiance,sunColor;
uniform float ink,gameStyle,gameCells,gamePixel,gameFacets,storm,night,bolt;
uniform float splashPigment,intensity,clouds,rain,opacity;
vec3 liquidColor(float tone,float highlight){
  float graphic=max(gameFacets,gamePixel);
  float cell=smoothstep(.0,.65,gameCells);
  vec3 inkBody=mix(deep,shoal,.1+.68*tone);
  vec3 middle=mix(deep,gameTint,.37+.53*tone);
  float aqua=(.15+.46*tone)*(1.-.72*cell)*(1.-.94*graphic);
  vec3 enamel=mix(middle,shoal,aqua);
  vec3 body=mix(mix(inkBody,enamel,gameStyle),splashDye.rgb,splashDye.a);
  float grey=max(max(storm,.71*rain),.73*smoothstep(.56,1.,clouds));
  body=mix(body,vec3(dot(body,vec3(.24,.64,.12))),.43*grey);
  vec3 pearl=foamTint*mix(vec3(1.),glintTint,.71);
  vec3 tint=mix(mix(pearl,body,splashPigment),pearl,clamp(highlight,0.,1.));
  vec3 sky=mix(vec3(1.),sunColor,.31)*irradiance;
  sky*=mix(vec3(1.),vec3(.28,.46,.71),night)*(.62+.38*min(1.36,intensity))*(1.-.46*grey);
  return tint*(sky+.36*bolt);
}
`
export const crownCount=8*80*5*6
export const crownVertex=view+`
uniform vec4 impacts[8];
uniform float gravity,splashCrown,splashCohesion;
uniform vec2 impactLevels[8];
uniform vec4 impactDyes[8];
flat out vec4 splashDye;
out vec3 sheet;
out vec3 site;
out float localHeight;
void main(){
  int vertex=gl_VertexID,cell=vertex/6;
  vec4 hit=impacts[cell/400];
  splashDye=impactDyes[cell/400];
  float age=t-hit.z;
  if(age<0.||age>=1.32||hit.w<.32){
    gl_Position=vec4(2.,2.,2.,1.);
    return;
  }
  int k=vertex%6;
  float u=float(cell%80)+((k==1||k==2||k==4)?1.:0.);
  float v=(float((cell/80)%5)+(k==2||k==4||k==5?1.:0.))*.2;
  // Keep flight time and gravity common. Use fewer angular panels for
  // facets and split wide sectors into level treads for pixel art.
  float blocks=gameStyle*gamePixel;
  float facets=gameStyle*gameFacets;
  float panel=mix(u,floor((u+2.)*.25)*4.,facets);
  float a=panel*(6.2831853/80.);
  float phaseA=mix(a,floor(u/4.)*(6.2831853/20.),blocks);
  float phi=dot(hit.xy,vec2(2.37,-1.38))+hit.z*2.21;
  float fingers=.52+.22*sin(phaseA*5.+phi)+.17*sin(phaseA*9.-phi)+.09*cos(phaseA*13.+phi);
  float spur=smoothstep(.28,.91,fingers);
  spur=mix(spur,smoothstep(.5,.81,fingers),splashCohesion);
  spur=mix(spur,smoothstep(.16,.88,fingers),gameStyle*gameCells*.73);
  float lift=smoothstep(.32,.88,hit.w);
  float launch=mix(1.72+2.17*spur,1.1+3.55*spur,splashCohesion)*sqrt(hit.w);
  float rise=max(0.,age*(launch-.5*gravity*age))*lift*splashCrown;
  float radial=(.14+age*(.65+.38*fingers)+v*v*(.056+.24*age))*sqrt(hit.w);
  vec2 dir=vec2(cos(a),sin(a));
  vec2 p=hit.xy+dir*radial;
  localHeight=mix(-.095,rise,v);
  site=vec3(p.x,impactLevels[cell/400].x+localHeight,p.y);
  sheet=vec3(v,fingers,smoothstep(.001,.076,rise)*(1.-smoothstep(1.04,1.31,age)));
  gl_Position=project(site);
}
`
export const crownFragment=`#version 300 es
precision highp float;
in vec3 sheet;
in vec3 site;
in float localHeight;
${sprayPalette}
uniform vec3 light,eye;
uniform float splashCohesion;
uniform float areaId,width,areaLength,centerX,centerZ;
out vec4 color;
void main(){
  vec2 d=abs(site.xz-vec2(centerX,centerZ))*2./vec2(width,areaLength);
  if(areaId==2.?dot(d,d)>1.:areaId>0.&&max(d.x,d.y)>1.)discard;
  float rim=smoothstep(.91,1.,sheet.x);
  vec3 face=normalize(cross(dFdx(site),dFdy(site)));
  vec3 v=normalize(eye-site);
  float grazing=1.-abs(dot(v,face));
  float spec=pow(abs(dot(face,normalize(light+v))),14.);
  vec3 body=mix(deep,shoal,.61+.36*sheet.y)*(1.-.29*splashCohesion);
  vec3 gleam=glintTint*(rim*.44+.27*grazing*grazing+spec*.57);
  float mask=sheet.z*smoothstep(-.07,.035,localHeight);
  float style=max(ink,gameStyle);
  float cell=gameStyle*gameCells;
  float blocks=gameStyle*gamePixel;
  float facets=gameStyle*gameFacets;
  float tilt=abs(dot(face,light));
  float tone=.13+.36*sheet.x+.19*sheet.y+.27*tilt;
  tone=mix(tone,.21+.26*floor(2.7*tone),max(ink,blocks));
  tone=mix(tone,.13+.31*floor(3.*tilt),facets);
  float border=mix(rim,step(.86,sheet.x),style);
  float arc=smoothstep(.76,.98,grazing);
  float ring=1.-smoothstep(.018,.055,abs(sheet.x-.59-.31*sheet.y));
  float shine=max(border*.78,arc*.35+.22*spec);
  shine=mix(shine,.82*border+.35*ring+.23*arc,cell);
  shine=mix(shine,.61*border+.24*step(.82,tilt),facets);
  shine=mix(shine,.79*border+.31*step(.87,sheet.y),blocks);
  vec3 paint=liquidColor(tone,shine);
  vec3 natural=(body+gleam)*(1.-.62*night);
  natural=mix(natural,liquidColor(tone,rim*.54+spec*.37),.48*splashPigment);
  color=vec4(mix(natural,paint,style),mask*(.8+.18*max(rim,style))*opacity);
}
`

export const sprayVertex=view+rainfall+`
uniform float gravity,bufferHeight,rainStreaks,rainSide,splashSize,splashCohesion,windResponse;
uniform vec4 waves[${waveCount}];
uniform vec2 phases[${waveCount}];
uniform float drift,crestShape;
float rainSurface(vec2 x){
  // Match the long waves at the displaced point. The depth buffer clips
  // the last short ripples. Only near-surface drops need this evaluation.
  float level=0.;
  for(int i=0;i<8;i++){
    vec4 w=waves[i];
    float a=sin(dot(w.xy,x)*w.z+phases[i].y-t*phases[i].x);
    float k=drift>0.?min(.14,crestShape*w.z*w.w):crestShape;
    level+=w.w*(a+k*(2.*a*a-1.));
  }
  return level;
}
uniform vec2 impactLevels[8];
uniform vec4 impactDyes[8];
flat out vec4 splashDye;
uniform vec4 impacts[8];
out float alpha;
out vec2 velocity;
flat out vec3 spray;
void main(){
  spray=vec3(0.);
  splashDye=vec4(0.);
  velocity=vec2(0.);
  float id=float(gl_VertexID);
  vec3 point;
  if(gl_VertexID<800){
    vec4 hit=impacts[gl_VertexID/100];
    splashDye=impactDyes[gl_VertexID/100];
    // The newest impact shifts older slots. Keep each flight continuous.
    float seed=float(gl_VertexID%100)+hit.z;
    float a=hash(vec2(seed,3.)),b=hash(vec2(seed,138.)),c=hash(vec2(seed,27.));
    float dt=t-hit.z;
    if(dt<0.||dt>1.32){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;alpha=0.;return;}
    float force=hit.w;
    // Cohesive liquids separate into a smaller number of heavier drops.
    if(float(gl_VertexID%100)>=100.-87.*splashCohesion){
      gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;alpha=0.;return;
    }
    vec2 dir=vec2(sin(a*6.283),cos(a*6.283));
    vec2 pos=hit.xy+dir*(dt*(.5+b*2.2)*force+.12*force);
    float h=dt*(1.75+3.1*c)*sqrt(force)-.5*gravity*dt*dt;
    vec2 level=impactLevels[gl_VertexID/100];
    point=vec3(pos.x,h+level.y,pos.y);
    alpha=.87*smoothstep(.0,.23,h+level.y-level.x);
    gl_PointSize=clamp(clamp((3.+c*24.)/max(.01,distance(eye,point)),1.,8.)*splashSize,.5,32.);
    if(splashCohesion>.0||gameStyle>.0||ink>.0){
      vec3 local=viewDir(point-eye);
      float pixelScale=.5*bufferHeight/(lens.y*max(.1,local.z));
      vec2 horizontal=dir*(.5+b*2.2)*force;
      vec3 v=viewDir(vec3(horizontal.x,(1.75+3.1*c)*sqrt(force)-gravity*dt,horizontal.y));
      vec2 path=(v.xy-local.xy*(v.z/max(.1,local.z)))*vec2(lens.x/lens.y,1.);
      float stretch=1.+splashCohesion*min(.95,length(path)*.185);
      velocity=normalize(path+vec2(.0001))*stretch;
      float diameter=(.019+.024*b)*splashSize*sqrt(force)*pixelScale;
      gl_PointSize=mix(gl_PointSize,clamp(diameter*stretch,1.,72.),splashCohesion);
      float illustrated=max(ink,gameStyle);
      gl_PointSize*=1.+illustrated*(.25+.43*gameCells+.47*gamePixel+.34*gameFacets);
      velocity=mix(velocity,vec2(1.,0.),gamePixel*gameStyle);
      spray=vec3(splashCohesion,1./gl_PointSize,-1.-c);
      alpha=smoothstep(.0,.08,h)*smoothstep(-.05,.05,h+level.y-level.x)*(1.-smoothstep(1.15,1.31,dt));
    }
  }else{
    float i=id-800.;
    vec2 local=vec2(mod(i,rainSide),floor(i/rainSide))-.5*rainSide;
    vec2 drift=rainDrift(windResponse);
    vec2 anchor=(eye.xz+drift*eye.y)/rainSpacing;
    vec2 tile=floor(anchor)+local;
    vec3 seed=shower(tile);
    float rate=rainRate(seed,gravity);
    float cycle=t*rate+seed.y;
    // Keep the bottom of the column below the surface for waterline,
    // deck and trailing shots. Higher drone views carry the column up.
    float roof=max(8.,eye.y+5.1);
    float layer=floor(fract(cycle)+roof/rainColumn);
    float y=(layer-fract(cycle))*rainColumn;
    vec2 hit=tile+landing(seed,floor(cycle)+layer);
    vec2 offset=hit*rainSpacing-drift*y;
    point=vec3(offset.x,y,offset.y);
    vec3 q=viewDir(point-eye);
    float edge=length(hit-anchor)/rainSide;
    float fade=(1.-smoothstep(.32,.485,edge))*smoothstep(.36,1.58,q.z);
    float remaining=roof-y;
    if(y<2.5&&fade>.0){
      float contact=rainSurface(offset);
      fade*=smoothstep(-.10,.06,y-contact);
    }
    fade*=smoothstep(0.,1.28,remaining)*(1.-smoothstep(rainColumn-1.28,rainColumn,remaining));
    alpha=dropAmount(seed.z,floor(cycle)+layer)*fade*rainStreaks*(.21+.19*seed.x)*(1.-filmGrade*(.18+.16*night));
    if(alpha<.004){
      gl_Position=vec4(2.,2.,2.,1.);
      gl_PointSize=1.;
      return;
    }
    // Project world velocity, including perspective foreshortening. A
    // tilt or an orbit changes the streak direction and its screen length.
    vec3 speed=viewDir(vec3(drift.x,-1.,drift.y)*rate*rainColumn);
    vec2 pixel=(speed.xy-q.xy*(speed.z/q.z))*vec2(lens.x/lens.y,1.)*(.5*bufferHeight/q.z);
    float span=length(pixel);
    float diameter=(1.09+1.15*seed.x)*sqrt(rainSize);
    gl_PointSize=clamp(span*(.014+.009*seed.z),max(1.6,diameter),24.);
    alpha*=min(1.37,.66+.49*seed.x+.23*rainSize);
    vec2 axis=span>.001?pixel/span:vec2(0.,-1.);
    velocity=axis*max(1.,gl_PointSize/diameter);
    float forwardLight=max(0.,dot(light,normalize(point-eye)));
    float radiance=forwardLight*forwardLight*intensity;
    vec3 sky=mix(vec3(.87,.95,1.),vec3(.61,.73,.82),storm);
    spray=mix(sky,vec3(.35,.49,.64),night)*(.76+.24*skylight);
    spray+=.25*sunTint()*radiance+bolt*vec3(.32,.39,.51);
  }
  gl_Position=project(point);
}
`
export const sprayFragment=`#version 300 es
precision highp float;
in float alpha;
in vec2 velocity;
flat in vec3 spray;
uniform sampler2D field;
uniform bool falling,offshore;
${sprayPalette}
out vec4 color;
void main(){
  vec2 p=gl_PointCoord-.5;
  float stretch=length(velocity);
  if(stretch>.5){
    vec2 axis=velocity/stretch;
    p.y=-p.y;
    vec2 mark=vec2(dot(p,axis),stretch*dot(p,vec2(-axis.y,axis.x)));
    float r2=dot(mark,mark);
    if(spray.z<0.){
      // A rounded edge and a small highlight face the viewer as the drop turns.
      float r=sqrt(r2),aa=min(.19,max(.012,spray.y)*stretch);
      float edge=smoothstep(.31,.47,r);
      float spec=1.-smoothstep(.025,.16,length(mark-vec2(.23,.26)));
      vec3 body=shoal*(.71+.34*mark.y)+glintTint*(.53*edge+.76*spec);
      vec3 tint=mix(glintTint,body,spray.x)*(1.-.62*night);
      float cover=mix(1.-smoothstep(.08,.5,r),1.-smoothstep(.44-aa,.44+aa,r),spray.x);
      float style=max(gameStyle,ink);
      if(style>.0){
        float seed=-1.-spray.z;
        float shape=mix(r,abs(mark.x)+.82*abs(mark.y),gameFacets*gameStyle);
        shape=mix(shape,max(abs(p.x),abs(p.y)),gamePixel*gameStyle);
        float contour=1.-smoothstep(.41-aa*.53,.46+aa*.46,shape);
        float sparkle=1.-smoothstep(.035,.13+aa*.34,length(mark-vec2(.17,.19)));
        float rim=smoothstep(.26,.4,shape);
        float bright=mix(.45*rim+.68*sparkle,.75*rim+.91*sparkle,gameCells);
        bright=mix(bright,.33*step(.0,mark.y)+.36*step(.72,seed),gameFacets);
        bright=mix(bright,.82*step(.61,seed),gamePixel);
        tint=mix(tint,liquidColor(.36+.51*seed,bright),style);
        cover=mix(cover,contour,style);
      }else tint=mix(tint,liquidColor(.77,.45*spec+.32*edge),.5*splashPigment);
      color=vec4(tint,alpha*cover*opacity);
      return;
    }
    if(falling){
      float coverage=1.-smoothstep(.009,.24,r2);
      float square=(1.-step(.38,abs(mark.y)))*(1.-step(.46,abs(mark.x)));
      float stroke=1.-smoothstep(.065,.118,r2);
      coverage=mix(coverage,stroke,ink);
      coverage=mix(coverage,mix(stroke,square,max(gamePixel,.42*gameFacets)),gameStyle);
      vec3 tint=mix(spray,liquidColor(.92,.77),.44*gameStyle+.24*ink);
      float trail=.76+.47*smoothstep(-.41,.23,mark.x);
      float head=1.-smoothstep(.07,.27,length(mark-vec2(.24,0.)));
      color=vec4(tint,alpha*max(coverage*trail,head*.87));
      return;
    }
    // Thin droplets stretch along their velocity. Larger puffs break into
    // water filaments carried by the particle rather than circular sprites.
    float cover=1.-smoothstep(.009,.216,r2);
    if(spray.z>.5){
      vec2 uv=spray.xy+mark*vec2(.148,.079);
      vec4 film=textureLod(field,uv,1.32);
      float holes=textureLod(field,uv*3.11+.02*film.rg,.74).a;
      float ragged=.68*film.a+.32*holes+.163*film.b+.078*film.r;
      cover*=smoothstep(.47,.84,ragged-.76*r2);
      if(spray.z>1.5)cover*=.44+.56*holes;
    }
    vec3 tint=mix(vec3(.89,.958,1.),vec3(.63,.762,.817),storm);
    tint=mix(tint,vec3(.236,.341,.429),night)+vec3(.39,.44,.53)*bolt;
    color=vec4(tint,clamp(alpha*cover,0.,.86));
    return;
  }
  vec3 drop=vec3(.87,.95,1.)*glintTint;
  drop=mix(drop,liquidColor(.69,.45),splashPigment);
  color=vec4(drop,opacity*alpha*(1.-smoothstep(.08,.5,length(p))));
}
`

// Small depth-tested billboards anchored to the trawler's light fittings.
// Their diameter follows focal length and clip distance, including mirror passes.
export const lampVertex=view+`
uniform mat3 basis;
uniform vec3 origin;
uniform float bloom,bufferHeight;
out vec3 lampTint;
out float power;
void main(){
  vec3 sockets[7]=vec3[7](vec3(0.,13.08,4.15),vec3(-2.34,7.66,-12.93),vec3(2.34,7.66,-12.93),
    vec3(3.37,8.76,6.53),vec3(-3.37,8.76,6.53),vec3(0.,10.32,.19),vec3(0.,8.66,8.12));
  int i=gl_VertexID;
  vec3 p=origin+basis*sockets[i];
  p+=normalize(eye-p)*.33;
  gl_Position=project(p);
  float radius=bufferHeight*1.24/max(.15,lens.y*gl_Position.w);
  float dark=max(max(night,storm),dusk()*.67);
  lampTint=i==3?vec3(1.,.084,.018):i==4?vec3(.09,1.,.55):vec3(1.,.87,.61);
  if(i==0||i==5)lampTint=vec3(.82,.93,1.);
  power=bloom*(.12+1.21*dark)*smoothstep(1.,8.,radius)*smoothstep(3.,7.,distance(eye,p));
  gl_PointSize=clamp(radius,3.,62.);
}
`
export const lampFragment=`#version 300 es
precision highp float;
in vec3 lampTint;
in float power;
out vec4 color;
void main(){
  vec2 p=gl_PointCoord-.5;
  float r=length(p);
  float halo=exp(-8.*r)*.49+exp(-610.*r*r)*2.2+.11*exp(-abs(p.y)*78.-abs(p.x)*6.);
  color=vec4(lampTint,power*halo*(1.-smoothstep(.34,.5,r)));
}
`

// A fixed lattice in world metres gives each breaking crest a few
// launches. Reconstruct the compressed surface at birth so droplets
// detach and fall on a ballistic arc without following the camera.
export function crestCount(settings,slope,quality){
  if(settings.scene!=='ocean'||settings.area==='tank'||settings.crestSpray<=0||
     settings.foam<=0||slope<=.13||settings.physics==='off'||settings.opacity<=0||settings.neutralPreview||
     settings.ripples+.35*settings.storm<=.045)return 0
  return quality==='low'?1024:quality==='high'||quality==='ultra'?3072:2048
}
export const crestVertex=waveSurface+`
uniform float crestSpray,rmsSlope,foam,bufferHeight,ripples,breakBias;
out float alpha;
out vec2 velocity;
flat out vec3 spray;
flat out vec4 splashDye;
void main(){
  splashDye=vec4(0.);
  gl_Position=vec4(2.,2.,2.,1.);
  gl_PointSize=1.;
  alpha=0.;
  velocity=vec2(1.,0.);
  spray=vec3(0.);
  int id=gl_VertexID;
  vec2 cell=floor(eye.xz/3.)+vec2(float(id%32),float((id/32)%32))-16.;
  float layer=float(id/1024);
  float tick=t*1.48+hash(cell+layer*13.31);
  float age=fract(tick),dt=age/1.48;
  vec2 key=cell+vec2(mod(floor(tick),127.),layer*4.17);
  float a=hash(key+.17),b=hash(key+4.65);
  vec2 site=(cell+vec2(a,b))*3.;
  vec2 edge=abs(site-vec2(centerX,centerZ))*2./vec2(width,areaLength);
  if((areaId==1.&&max(edge.x,edge.y)>1.)||(areaId==2.&&dot(edge,edge)>1.))return;
  vec2 rel=site-eye.xz;
  float range=length(rel);
  if(range>=42.||dot(rel,forward.xz)<-4.)return;
  float h=0.,squeeze=0.;
  vec2 drag=vec2(0.);
  for(int i=0;i<18;i++){
    vec4 w=waves[i];
    float th=dot(w.xy,site)*w.z+phases[i].y-(t-dt)*phases[i].x;
    float s=sin(th);
    h+=w.w*(s+min(.14,crestShape*w.z*w.w)*(2.*s*s-1.));
    squeeze+=w.w*s*w.z*drift;
    drag+=w.xy*w.w*cos(th)*drift;
  }
  if(fftLengths.x>0.){
    vec2 target=site+wind*dt*3.6;
    vec4 crest=fftAt(target,range);
    if(fftOrbit>0.){
      mat2 jac;
      drag+=orbitalAt(spectralPoint(target,jac),range).xy;
    }
    h+=crest.x;
    squeeze+=crest.w;
  }
  float drive=smoothstep(.098,.217,rmsSlope)*smoothstep(.045,.56,ripples+.35*storm);
  float onset=.642-.178*foam-.105*drive-.27*breakBias;
  float breaking=smoothstep(onset,onset+.23,2.16*squeeze+.19*h)*smoothstep(.031,.137,squeeze);
  if(breaking<=.0)return;
  vec2 gust=wind*(.7+1.93*storm)*(.62+a)+vec2(-wind.y,wind.x)*(b-.5);
  float up=(1.86+1.37*b)*sqrt(gravity/9.81);
  float rise=dt*(up-.5*gravity*dt);
  vec2 at=site+drag+gust*dt;
  gl_Position=project(vec3(at.x,h+rise,at.y));
  vec3 speed=vec3(gust.x,up-gravity*dt,gust.y);
  vec2 screen=vec2(dot(speed,rightAxis),dot(speed,upAxis));
  velocity=normalize(screen+vec2(.00001))*1.68;
  spray=vec3(a,b,2.);
  float span=(.42+.58*b+.59*dt)*bufferHeight/max(.1,2.*lens.y*gl_Position.w);
  gl_PointSize=clamp(span,1.,44.);
  alpha=crestSpray*opacity*foam*drive*breaking*(1.-smoothstep(26.,42.,range))*(1.-.72*night);
  alpha*=smoothstep(.0,.092,rise)*(1.-smoothstep(.26,.94,age))*smoothstep(.64,2.,span);
}
`

// Each bow shoulder emits a curling sheet, airborne drops and a slow veil.
// Reconstruct the launch point at birth to avoid towing the spray along
// with the moving ship. The seventh emitter on each side is the transom.
export const bowVertex=waveSurface+passage.waterlineGLSL+`
uniform float wash,sprayAmount,bufferHeight,detail;
out float alpha;
out vec2 velocity;
flat out vec3 spray;
flat out vec4 splashDye;
void main(){
  splashDye=vec4(0.);
  float id=float(gl_VertexID);
  float side=mod(id,2.)*2.-1.;
  float nozzle=mod(floor(id*.5),7.);
  float row=floor(id/14.);
  bool aft=nozzle>5.5;
  float kind=mod(row,8.);
  bool veil=kind>6.5;
  bool fine=kind>3.5&&!veil;
  float scale=wakeScale;
  float root=sqrt(scale);
  float cycle=t/(1.35*root)+fract(row*.618034+nozzle*.383+side*.164);
  float age=fract(cycle);
  float dt=age*1.35*root;
  float seed=mod(floor(cycle),512.);
  float a=hash(vec2(id,seed+11.)),b=hash(vec2(id,seed+45.)),c=hash(vec2(id,seed+67.));

  vec2 dir=wakeFrame.zw,beam=vec2(dir.y,-dir.x);
  float angle=turnRate*dt;
  vec2 past=dir*cos(angle)-beam*sin(angle);
  vec2 outwards=side*vec2(past.y,-past.x);
  vec2 center=wakeFrame.xy-.5*shipSpeed*dt*(dir+past);
  float z=aft?-14.22-.55*a:8.78+.86*nozzle+.96*(a-.5);
  float fore=z-1.;
  float x=aft?1.12+1.65*b:4.19-fore*fore*(.0157+.000175*fore)-smoothstep(12.9,14.32,z)+.21;
  if(!aft&&profileAmount>0.)x=mix(x,hullBreadth(z,1.05)+.16,profileAmount);
  vec2 offset=scale*(past*z+outwards*x);
  vec2 launch=center+offset;
  vec2 travel=past*shipSpeed+turnRate*vec2(offset.y,-offset.x);

  // Filter out the smallest ripples. A rising wave crossing a shoulder
  // has positive encounter velocity, a passing trough contributes little.
  float level=0.,encounter=0.;
  vec2 horizontal=vec2(0.),slope=vec2(0.);
  for(int i=0;i<15;i++){
    vec4 w=waves[i];
    float theta=dot(w.xy,launch)*w.z+phases[i].y-(t-dt)*phases[i].x;
    float s=sin(theta),cosine=w.w*cos(theta);
    float harmonic=min(.14,crestShape*w.z*w.w);
    level+=w.w*(s+harmonic*(2.*s*s-1.));
    horizontal+=w.xy*cosine*drift;
    float gradient=cosine*(1.+4.*harmonic*s);
    slope+=w.xy*w.z*gradient;
    encounter+=gradient*(w.z*dot(w.xy,travel)-phases[i].x);
  }
  if(fftLengths.x>0.){
    vec4 wave=fftAt(launch-horizontal+wind*dt*3.6,0.);
    level+=wave.x;
    encounter+=dot(wave.yz,travel-wind*3.6);
  }
  level-=dot(horizontal,slope);
  float thrust=smoothstep(.22,7.8,shipSpeed);
  float hit=smoothstep(.15,1.69,(encounter+.54*level)/root);
  float energy=thrust*(.74+.28*storm)+hit*(.83+.31*thrust);
  if(aft)energy=thrust*(.72+.38*hit);
  if(profileAmount>0.){
    // The newest spray is born at the actual edge. Older drops keep
    // their ballistic flight instead of being lifted by the next swell.
    vec3 edge=contactLevel(side,z);
    float fresh=profileAmount*(1.-smoothstep(0.,.29,age));
    float immersion=(edge.x-edge.y)/scale;
    float wet=smoothstep(-.62,.08,immersion);
    level=mix(level,edge.x,fresh);
    float strike=smoothstep(.16,1.74,edge.z/root+.41*immersion)*wet;
    float release=thrust*(aft?.72:.74+.28*storm)+strike*(aft?.38*thrust:.83+.31*thrust);
    energy=mix(energy,release*wet*(.79+.48*smoothstep(.0,.68,immersion)),fresh);
    hit=mix(hit,strike,fresh);
  }

  // Larger drops stay low. The lightest fragments travel fastest and
  // drift downwind. Flight times scale with the square root of hull size.
  float breakup=fine?.31+.62*b:veil?.42:.21*b;
  float loft=(1.82+1.34*breakup+1.69*hit+1.47*thrust)*(.78+.39*c);
  if(aft)loft*=.79;
  float upward=loft*root;
  float outward=(1.36+1.71*breakup+1.94*thrust+1.04*hit)*(.86+.24*a);
  vec2 jet=outwards*outward*root+past*shipSpeed*(aft?-.18:.14+.24*c);
  vec2 driftWind=wind*(.38+1.66*storm)*breakup;
  vec2 point=launch+dt*(jet+driftWind*dt);
  float fall=gravity*(veil?.71:1.);
  float leap=dt*(upward-.5*fall*dt);
  float pressure=aft?.03:.22*thrust;
  vec3 pos=vec3(point.x,level+leap+scale*pressure,point.y);
  gl_Position=project(pos);

  float pixel=bufferHeight/max(.1,2.*lens.y*gl_Position.w);
  vec2 direction=jet+2.*dt*driftWind;
  vec3 motion=vec3(direction.x,upward-fall*dt,direction.y);
  vec2 screen=vec2(dot(motion,rightAxis),dot(motion,upAxis));
  spray=vec3(a,c,veil?2.:fine?0.:1.);
  float diameter=scale*(veil?.58+.62*c:fine?.016+.035*(1.-b):.14+.26*b);
  float blur=min(diameter*(fine?2.6:1.41),length(screen)*.024);
  float radius=(diameter+blur)*pixel;
  gl_PointSize=clamp(radius,1.,veil?51.:fine?5.:29.);
  velocity=normalize(screen+vec2(.0001,0.))*((fine?1.3:1.05)+blur/diameter);
  float density=1.24/(.31+detail);
  alpha=wash*sprayAmount*density*energy*(veil?.29:fine?.72:.54);
  alpha*=smoothstep(.0,.075,leap/scale)*(1.-smoothstep(.48,.98,age));
  alpha*=smoothstep(.19,.94,radius)*(1.-.48*night);
  if(alpha<.002)gl_Position=vec4(2.,2.,2.,1.);
}
`
