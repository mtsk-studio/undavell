import {view} from './optics.js'
import {drySurface} from './scenery.js'
import {landingGLSL} from './zones.js'

// Keep shader IDs stable independently of the scene picker order.
const habitats=Object.freeze({ocean:0,cove:1,falls:3,swamp:4,oasis:5,tank:6})
export const habitatId=name=>Object.hasOwn(habitats,name)?habitats[name]:-1
import {terrain,fronds} from './terrain.js'
export const leafMap=fronds
export const shoreMesh=terrain
export function groveStyle(s,scanned){
  if(!scanned)return s.scene==='swamp'&&s.gameStyle>0
  return s.style==='fantasy'&&s.filmGrade>0&&(s.scene==='swamp'||s.scene==='falls'||s.scene==='oasis')?'film':'scan'
}

// Geometry and its shadow caster share the same cutouts and deformation.
const branches=view+`
layout(location=0) in vec3 pos;
layout(location=1) in vec3 attr;
uniform float habitat,fallsHeight;
out vec3 world,tint;
void main(){
  world=pos;
  tint=attr;
  if(habitat==3.)world.y*=mix(1.,fallsHeight/11.,smoothstep(17.,23.,pos.z));
  if(attr.x>=2.&&attr.x<6.||attr.x>=8.&&attr.x<12.){
    float anchor=fract(attr.x*.5)*2.;
    float phase=pos.x*.48+pos.z*.28;
    float gust=sin(t*1.1+phase)+storm*.53*sin(2.78*t+phase*1.7);
    world.xz+=wind*(.047+.26*storm)*anchor*anchor*gust;
  }
  if(attr.x>=12.&&attr.x<13.)world.y+=.023*sin(pos.x*1.73+t*1.1+pos.z);
  if(attr.x>=14.&&attr.x<=15.){
    float gust=.061*sin(dot(pos.xz,vec2(.28,.17))+t*1.53)+.035*sin(t*2.36+pos.y);
    world.xz+=wind*gust*(.55+1.4*storm)*smoothstep(.3,11.,pos.y);
  }
  gl_Position=project(world);
}
`
export const bankVertex=branches
export const shadowVertex=branches.replace('gl_Position=project(world);','gl_Position=vec4(solarSpace(world),1.);')
const foliage=drySurface+`
in vec3 world,tint;
uniform float vegetation,habitat,fallsHeight;
uniform sampler2D canopyMap;
vec3 leafColor;
uniform bool leafAA;
float leafCoverage=1.;
// Keep the scalar cutout in the packed shadow map and mirror. With
// multisampling, resolve the leaf edge into covered samples instead.
void leafEdge(float margin,float width){
  if(!leafAA){
    if(margin<0.)discard;
    return;
  }
  float radius=max(.0001,.55*width);
  leafCoverage=min(leafCoverage,smoothstep(-radius,radius,margin));
  if(leafCoverage<.01)discard;
}
void trimLeaf(){
  float kind=tint.x;
  if(kind<2.||kind>16.5)return;
  if(vegetation<.001)discard;
  if(kind>13.5){
    if(kind<15.5){
      vec4 crown=landTile(kind<14.5?8.:9.,tint.yz);
      leafEdge(crown.a-.32-.21*(1.-vegetation),min(.68,fwidth(crown.a)));
      leafColor=crown.rgb/max(.84,crown.a);
    }
    return;
  }
  // Keep leaves that grow from side ledges out of the plunge curtain.
  if(habitat==3.&&world.z>12.&&world.z<39.&&
    (abs(world.x)<6.23||abs(world.x+8.52)<(landscapeReady?2.18:1.44))&&world.y<fallsHeight+1.75)discard;
  if(kind<6.&&tint.z>.53+1.12*vegetation)discard;
  if(kind>=8.&&kind<10.&&tint.z>.52+1.12*vegetation)discard;
  if(kind>=6.&&kind<8.||kind>=12.)return;
  float u=fract(kind*.5)*2.,v=abs(tint.y);
  if(kind<4.){
    if(landscapeReady&&habitat==5.){
      // Separated leaflets fan away from a rib. Sweep increases toward the tip.
      float branch=u*49.-v*(5.7-3.3*u)+.31*sin(u*34.+tint.z*28.+v);
      float torn=hash(vec2(floor(branch),round(tint.z*71.)));
      float far=smoothstep(.4,1.6,fwidth(branch));
      float gap=mix(.47-.27*v*v-.11*torn,.5,far)-abs(fract(branch)-.5);
      float reach=.64+.39*mix(torn,.5,leafAA?far:0.)-v;
      float span=min(.44,fwidth(branch))*(1.-far);
      float tipWidth=min(.31,fwidth(v)+.15*far);
      if(v>.027)leafEdge(gap,span);
      leafEdge(reach,tipWidth);
      return;
    }
    float along=u*39.-v*(3.5-u*2.3)+.17*sin(u*82.+v*3.);
    float id=floor(along);
    float tips=hash(vec2(id,round(tint.z*52.)));
    float space=abs(fract(along)-.5);
    float alias=smoothstep(.36,1.4,fwidth(along));
    float gap=mix(.51-.24*v*v+.1*(tips-.5),.46,alias)-space;
    float span=min(.44,fwidth(along));
    float tipWidth=min(.31,fwidth(v)+.14*alias);
    if(v>.05)leafEdge(gap,span);
    leafEdge(.72+.38*mix(tips,.5,leafAA?alias:0.)-v,tipWidth);
  }else if(kind>=8.){
    float clusters=grain(world.xz*.42+world.y*.14)+.54*grain(world.xy*1.9+world.z*.12);
    if(kind<10.){
      vec2 st=vec2(tint.y*.5+.5,u);
      vec4 sampleLeaf=landscapeReady?landTile(9.,st):texture(canopyMap,st,-.48);
      leafEdge(sampleLeaf.a-.34-.17*(1.-vegetation),min(.68,fwidth(sampleLeaf.a)));
      leafColor=sampleLeaf.rgb/max(landscapeReady?.84:.02,sampleLeaf.a);
    }else leafEdge(clusters-.39-.19*v-.24*u,min(.39,fwidth(clusters)));
  }
}
`
export const shadowFragment=view+foliage+`
out vec4 color;
void main(){
  if(world.y<-.02)discard;
  trimLeaf();
  float z=gl_FragCoord.z*255.;
  color=vec4(floor(z)/255.,fract(z),0.,1.);
}
`
export const bankFragment=view+foliage+`
uniform float mist;
out vec4 color;
// Paint a light and a shadow shape on each material. Use different
// pigments in shade, so the forest keeps its blues even at low light.
vec3 bankPaint(vec3 shade,vec3 mid,vec3 lit,float value){
  float edge=.026+.15/steps;
  vec3 paint=mix(shade,mid,smoothstep(.34-edge,.34+edge,value));
  return mix(paint,lit,smoothstep(.72-edge,.72+edge,value));
}
void main(){
  if(world.y<-.45)discard;
  trimLeaf();
  vec3 n=normalize(cross(dFdx(world),dFdy(world)));
  vec3 looking=normalize(eye-world);
  if(dot(n,looking)<0.)n=-n;
  bool dune=tint.x< -5.;
  if(dune)n=normalize(tint+vec3(8.,0.,0.));
  bool palmFilm=detailedWater&&styleId==2.&&habitat==5.;
  float offset=palmFilm&&dune?clamp(51./max(.1,shadeSize),.026,.092):.104;
  float sun=sunlightAt(world+n*offset,dune?.00062:.00118);
  if(palmFilm&&shadeSize>0.&&(dune||(tint.x>=6.&&tint.x<8.))){
    vec3 at=world+n*offset;
    float radius=dune?max(65./shadeSize,.063+.078*dusk()+.054*smoothstep(17.,60.,length(world-eye))):.056;
    float shade=palmShade(at,n,dune?.00062:.00118,radius);
    sun=mix(sun,shade,filmGrade*(dune?.76:.54));
  }
  if(dune&&gameStyle>0.&&gameCells>0.&&shadeSize>0.&&world.y<2.4){
    vec3 at=world+n*.104;
    float d=clamp(87./shadeSize,.081,.17);
    vec3 dx=vec3(d,.0,.0),dz=vec3(.0,.0,d);
    float penumbra=sunlightAt(at+dx,.00062)+sunlightAt(at-dx,.00062)
                   +sunlightAt(at+dz,.00062)+sunlightAt(at-dz,.00062);
    float spread=(1.-smoothstep(.12,2.4,world.y))*gameStyle*smoothstep(.0,.65,gameCells);
    sun=mix(sun,.25*penumbra,.72*spread);
  }
  float high=max(0.,dot(n,light));
  float occlusion=.66+.34*smoothstep(-.11,2.35,world.y);
  float vapor=weather();
  float daylight=1.-night*.63;
  float direct=sun*(1.-.77*vapor)*intensity;
  vec3 warm=mix(vec3(1.1,.96,.8),vec3(1.07,.66,.38),dusk())*sunColor;
  vec3 cold=mix(vec3(.73,.82,.91),vec3(.49,.66,1.),night);
  float distanceToEye=distance(eye,world);
  float wash=ink;
  float game=gameFinish;
  float face=clamp(dot(n,looking),0.,1.);
  float rimLight=(1.-smoothstep(.06,.32,face))*inkWeight;
  float key=clamp(direct*high,0.,1.);
  vec3 pageLight=mix(vec3(.89,.95,1.),warm,.49*sun*(1.-vapor));
  pageLight=mix(pageLight,vec3(.48,.73,1.15),night);
  pageLight*=.79+.21*clamp(intensity,0.,1.)-.22*vapor;
  vec3 base;
  if(landscapeReady){
    float dry=1.-smoothstep(.025,.47,world.y+.16*(grain(world.xz*1.81)-.5));
    float ao=occlusion;
    vec3 pigment;
    if(dune){
      vec2 p=world.xz;
      vec2 uv=mat2(.88,.47,-.47,.88)*p*.107+.037*sin(p.yx*.68);
      vec3 dust=landTile(0.,uv).rgb;
      vec2 rg=landTile(1.,uv).rg*2.-1.;
      vec2 q=mat2(.982,-.19,.19,.982)*p;
      float drift=grain(q*.072)+.33*grain(q*.24);
      float streak=q.y*31.+.92*sin(q.x*1.81+.28*q.y)+12.*drift;
      float comb=(sin(streak)+.34*sin(2.*streak+.68))*(1.-smoothstep(.44,3.,fwidth(streak)));
      float grit=.41*grain(p*3.71)+.59*grain(p*.085);
      float lee=smoothstep(-.3,.38,dot(n.xz,vec2(.19,.982)));
      float skin=(grain(p*4.7)-.5)*(1.-smoothstep(.016,.07,length(fwidth(p))));
      // Salt grains are only resolvable within a few metres. Keep the
      // grain pattern attached to the sand, even on a moving camera.
      vec2 footprint=fwidth(p);
      float width=max(footprint.x,footprint.y);
      float quartz=0.;
      if(width<.017){
        // Sample two warped patches of the unfiltered noise field.
        // Move along different directions to avoid a visible cell grid.
        vec2 grainUV=mat2(.6,.8,-.8,.6)*p+.002*rg;
        float fine=textureLod(field,grainUV*118.1,0.).a-.5;
        float coarse=textureLod(field,p*21.13+.41*rg,0.).a-.5;
        quartz=fine*(1.-smoothstep(.0006,.0032,width))+.55*coarse*(1.-smoothstep(.003,.017,width));
      }
      float aeolian=smoothstep(.29,.86,drift)*lee;
      vec2 salt=landTile(1.,q*.47+drift*.04).rg*2.-1.;
      vec2 relief=rg*.21+salt*vec2(.26,.29)+vec2(.0,.087*comb*aeolian);
      if(styleId==2.){
        // A sheltered shore has smooth damp sand. Only exposed dry
        // patches carry wind ripples, lost as the footprint grows.
        float exposure=smoothstep(.33,.76,drift+.25*grit-.19*lee)*(1.-dry);
        float patchGain=exposure*(1.-smoothstep(.028,.15,width));
        vec2 grainSlope=vec2(skin,quartz)*.064;
        relief=mix(relief,(.041+.079*patchGain)*rg+(.02+.081*patchGain)*salt+grainSlope,filmGrade);
      }
      n=normalize(n+vec3(relief.x,0.,relief.y));
      float sunny=smoothstep(-.23,.68,dot(n,light));
      float driftShade=clamp(.62+1.73*dot(n.xz,light.xz),.04,.98);
      float facing=.54*sunny+.46*driftShade;
      pigment=mix(vec3(.55,.358,.24),vec3(1.12,.897,.627),facing);
      pigment*=.44+.59*dust.r+.19*grit+.048*comb*aeolian+.16*skin+.44*quartz;
      pigment=mix(pigment,vec3(.42,.28,.17)*(.62+.69*grit),dry*.83);
      if(styleId==2.){
        // Keep mineral colour independent of the sun. The shadow map
        // and slope lighting below provide the moving light and shade.
        float deposit=landTile(0.,q*.034+.039*drift).r;
        float mineral=smoothstep(.26,.89,.62*drift+.38*grit);
        vec3 sand=mix(vec3(.832,.637,.438),vec3(.954,.795,.589),mineral);
        // One short band of wind-scoured detail between the dune and
        // grain scales. Fade at distance before it aliases on the skyline.
        float fleck=textureLod(field,q*.31+.046*rg,clamp(log2(max(.001,width*96.)),.0,5.)).a-.5;
        sand*=.776+.16*dust.r+.104*deposit+.056*grit+.16*skin+.4*quartz;
        sand+=sand*(.13*fleck+.024*comb*aeolian)*(1.-smoothstep(.019,.09,width));
        sand=mix(sand,vec3(.37,.248,.158)*(.81+.52*grit),dry*.92);
        pigment=mix(pigment,sand,filmGrade);
      }
      base=landLight(pigment,n,.78+.22*sunny,sun);
      base+=vec3(.063,.038,.021)*(1.-night)*(.37+.63*sunny)*(1.-dry);
      float sparkle=pow(max(.0,skin*2.),26.)+.68*smoothstep(.32,.51,quartz);
      base+=vec3(.22,.19,.145)*sun*sunny*sparkle*(1.-night)*(1.-dry)*(1.-smoothstep(1.,12.,distanceToEye));
      base+=dry*vec3(.061,.082,.094)*sun;
    }else if(tint.x<2.||tint.x>16.5){
      vec2 faceUV=vec2(world.x+.71*world.z,world.y+.28*world.z)*.28;
      vec2 uv=mix(faceUV,world.xz*.27,smoothstep(.47,.86,abs(n.y)));
      float moss=smoothstep(.5,.89,grain(world.xz*.23+world.y*.16)+.24*n.y)*vegetation;
      vec3 mineral=landTile(6.,uv).rgb*vec3(.85,.98,1.07);
      vec3 lichen=landTile(5.,uv*1.37).rgb*vec3(.65,.89,.51);
      vec2 relief=landTile(7.,uv).xy*2.-1.;
      if(tint.x>16.5)mineral=landTile(tint.x<17.5?10.:11.,tint.yz).rgb*1.13;
      relief=mix(relief,landTile(15.,uv*1.37).xy*2.-1.,moss);
      n=normalize(n+.52*vec3(relief.x,relief.y,relief.x*.59));
      float splash=habitat==3.?1.-smoothstep(1.,12.,abs(world.x)+.38*abs(world.z-21.)):0.;
      pigment=mix(mineral,lichen,.71*moss)*(.89-.27*dry-.19*splash);
      base=landLight(pigment,n,ao*(.72+.28*grain(world.xy*.81)),sun);
      base+=vec3(.11,.14,.14)*(.62*dry+.44*splash)*sun*intensity*
        pow(max(0.,dot(reflect(-light,n),looking)),12.)*(1.-night);
    }else if((tint.x>=6.&&tint.x<8.)||tint.x>15.5){
      bool date=tint.x>=7.&&tint.x<8.;
      float f=abs(n.x)>.65?world.z:world.x;
      vec2 uv=vec2(f+world.y*.081,world.y)*vec2(.58,-.41);
      if(date)uv=vec2(f,-world.y+.044*sin(7.*f))*.68;
      vec3 wood=landTile(date?2.:3.,uv).rgb;
      vec2 r=landTile(date?14.:4.,uv).xy*2.-1.;
      n=normalize(n+.59*vec3(r.x*abs(n.z),r.y,r.x*abs(n.x)));
      vec3 bark=wood*mix(vec3(.52,.51,.48),vec3(.95,.95,.92),smoothstep(.07,.75,world.y));
      float growth=smoothstep(.61,.89,grain(uv*.61)+.18*grain(uv*4.2)+.16*n.y+.22*dry);
      if(habitat==4.){
        vec2 trunk=vec2(f+.19*world.y,world.y*.54);
        float colony=grain(trunk*.97)+.44*grain(trunk*5.6)+.21*grain(trunk*21.);
        float edge=1.-smoothstep(.12,1.89,world.y-.42*colony);
        growth=max(growth,smoothstep(.91,1.16,colony+.31*edge));
        bark*=.76+.28*colony+.16*grain(trunk*vec2(13.,1.82));
      }
      pigment=mix(bark,vec3(.19,.25,.075)*(.44+wood.g),date?.0:growth);
      base=landLight(pigment,n,ao,sun);
      base*=.74+.24*smoothstep(.04,.81,wood.g);
    }else{
      float m=grain(world.xz*.68+world.y*.17);
      bool card=tint.x>13.5||tint.x>=8.&&tint.x<10.;
      float ht=smoothstep(.07,1.6,world.y);
      pigment=card?leafColor:mix(vec3(.112,.211,.087),vec3(.52,.594,.213),m);
      if(card){
        float crown=grain(world.xz*.19+world.y*.11);
        float fringe=smoothstep(.32,.95,crown*.8+.24*m+.016*world.y);
        pigment*=mix(vec3(.69,.81,.81),vec3(1.24,1.32,1.05),fringe);
        ao*=.72+.28*fringe;
      }
      if(!card)pigment*=.43+.72*tint.z;
      if(habitat==5.&&tint.x<4.){
        float age=smoothstep(.71,1.,tint.x-2.);
        pigment=mix(pigment,vec3(.49,.369,.142),.58*age*(1.-m));
        pigment*=.71+.44*grain(vec2(world.x+world.z,world.y)*3.34);
      }
      float back=max(0.,-dot(light,looking));
      float through=direct*(.11+.43*back)*(.63+.82*m);
      if(habitat==5.&&tint.x<4.)through+=.18*direct*(.49+m);
      n=normalize(n+vec3(.0,card?.78:.25,.0));
      base=landLight(pigment,n,ao*(.61+.31*m+.15*ht),sun);
      base+=through*pigment*vec3(.92,1.,.41)*(1.-night);
      base*=.74+.28*ht;
    }
  }else if(dune){
    vec2 p=world.xz;
    float grainy=grain(p*1.9)*.46+grain(p*.17)*.54;
    float phase=dot(p,vec2(9.5,21.))+4.*sin(p.y*1.78+p.x*.64)+grain(p*.19)*6.;
    float ridge=sin(phase)+.28*sin(phase*2.+.6);
    float fade=1.-smoothstep(15.,66.,distanceToEye);
    float wet=1.-smoothstep(.01,.5,world.y+.11*grainy);
    float facing=clamp(.55+.91*dot(n,normalize(vec3(.69,.05,.47))),.045,1.);
    vec3 ochre=mix(vec3(.614,.29,.177),vec3(1.06,.884,.661),facing);
    ochre*=.94+.18*(grainy-.38)+.052*fade*ridge;
    float slope=dot(n,light);
    float rim=smoothstep(.36,.92,1.-n.y+.53*facing);
    base=ochre*(cold*vec3(.72,.65,.65)+direct*warm*(.18+.28*facing+.28*high));
    base+=warm*(.045+.14*rim)*pow(1.-max(0.,dot(n,looking)),3.)*sun;
    base*=.86+.12*smoothstep(-.2,.36,slope);
    base*=.98+.028*sin(p.x*3.4+p.y*6.2+grain(p*.24)*5.)*fade;
    base+=vec3(.19,.089,.031)*dusk()*(.53+.39*facing);
    base*=1.-.46*wet;
    base+=wet*.16*sun*vec3(.75,.86,.93);
    base+=fade*sun*vec3(.26,.21,.13)*smoothstep(.976,1.,hash(floor(p*86.)));
    if(wash>0.){
      float tone=.49*facing+.44*key+.14*n.y+.055*(grainy-.5);
      vec3 sand=bankPaint(vec3(.67,.35,.36),vec3(.99,.63,.34),vec3(1.06,.87,.55),tone);
      // A broken line at the slip face and short wind combs near the bank.
      float crest=smoothstep(.52,.72,rim)*smoothstep(.39,.69,facing);
      float comb=smoothstep(.77,.93,ridge)*smoothstep(.38,.63,grainy);
      comb*=fade*(1.-smoothstep(.54,2.2,fwidth(phase)));
      sand+=vec3(.12,.17,.16)*sun*(crest+.55*comb);
      float tide=world.y+.09*grainy;
      sand=mix(sand,vec3(.77,.49,.37),1.-smoothstep(.14,.19,tide));
      sand+=vec3(.06,.14,.16)*(1.-smoothstep(.015,.04,abs(tide-.095)));
      base=mix(base,pageLight*sand,wash);
    }
    if(game>0.)base+=game*vec3(.085,.054,.023)*rim*direct*(1.-wet);
  }else if(tint.x<2.){
    vec2 uv=vec2(world.x+.58*world.z,world.y*1.81+world.z*.28);
    float fine=grain(uv*.67);
    float strata=grain(uv*.12)+.44*fine+.2*grain(uv*2.2);
    float crack=exp(-33.*abs(fract(world.y*.76+strata*.62)-.54));
    float moss=smoothstep(.61,.91,.37*n.y+.8*strata+.15*grain(world.xz*.2))*vegetation;
    vec3 basalt=vec3(.294,.269,.228)*(.47+.64*tint.y+.46*strata);
    base=mix(basalt,vec3(.16,.25,.072)*(.34+1.25*fine),moss);
    float pores=grain(uv*2.74)+.68*grain(uv*5.36);
    base*=.51+.76*strata-.31*crack+.46*(pores-.82);
    base*=cold*.69+warm*direct*(.14+.91*high);
    base*=occlusion*(.8+.34*tint.z);
    if(habitat==3.)base+=vec3(.09,.135,.143)*high*sun*pow(max(0.,dot(reflect(-light,n),looking)),8.);
    if(wash>0.){
      float tone=.44*key+.21*n.y+.31*strata+.16*tint.z-.12;
      vec3 stone=bankPaint(vec3(.10,.16,.26),vec3(.25,.38,.45),vec3(.55,.66,.67),tone);
      if(habitat==3.){
        // Split slate into broad planes, then add narrow mineral seams.
        // The stone's tint varies per boulder, its bedding is continuous.
        float sky=clamp(n.y,0.,1.);
        float slope=.23+.19*sky+.10*n.x+.14*tint.z+.39*key;
        float pigment=.18*(tint.y-.39)+.31*(strata-.82);
        float level=clamp(slope+pigment,0.,1.);
        stone=bankPaint(vec3(.155,.165,.23),vec3(.345,.37,.42),vec3(.72,.69,.62),level);
        stone+=vec3(.13,.10,.08)*(level-.42)+.078*(pores-.82);
        float layer=world.y*1.13+dot(world.xz,vec2(.16,-.24))+.24*strata+.33*tint.y;
        float vein=fract(layer)-.5;
        float local=(1.-smoothstep(17.,47.,distanceToEye))*(1.-smoothstep(.08,.34,fwidth(layer)));
        float fissure=(1.-smoothstep(.01,.05,abs(vein)))*local*smoothstep(.32,.54,fine);
        float bevel=(1.-smoothstep(.014,.05,abs(vein-.064)))*local*sky;
        stone*=1.-inkWeight*.53*fissure-.34*rimLight;
        stone+=vec3(.17,.16,.135)*bevel*(.34+.66*key);
        // Spray darkens the base. Moss roots only in scattered pockets on
        // shelves above the splash line, leaving bare rock at the water.
        float above=world.y+.21*(fine-.5)+.075*(pores-.82);
        float wet=1.-smoothstep(.11,.49,above);
        float tuft=smoothstep(.41,.84,sky)*smoothstep(.48,1.12,above);
        tuft*=vegetation*smoothstep(.86,1.,strata+.13*(fine-.5));
        vec3 lichen=bankPaint(vec3(.13,.22,.22),vec3(.28,.39,.235),vec3(.55,.63,.32),level+.06);
        stone=mix(stone,lichen,tuft);
        stone*=1.-.33*wet;
        stone+=vec3(.064,.118,.153)*wet*(.36+.64*sky);
        float glint=pow(max(0.,dot(reflect(-light,n),looking)),14.);
        stone+=vec3(.28,.34,.36)*glint*(.34+.66*wet)*key;
      }else{
        vec3 turf=bankPaint(vec3(.06,.24,.26),vec3(.19,.51,.30),vec3(.66,.81,.34),tone+.1);
        stone=mix(stone,turf,smoothstep(.48,.62,moss));
        float seam=smoothstep(.13,.51,crack)*(1.-smoothstep(8.,32.,distanceToEye));
        stone*=1.-.34*inkWeight*seam-.26*rimLight;
        stone+=vec3(.16,.2,.18)*sun*smoothstep(.6,.81,high)*smoothstep(.61,.66,tint.z);
      }
      base=mix(base,pageLight*occlusion*stone,wash);
    }
    if(game>0.)base+=game*vec3(.034,.082,.048)*moss*occlusion*(.38+key);
  }else if(tint.x>=6.&&tint.x<8.){
    float groove=grain(vec2(world.x+world.z*.32,world.y*.23)*2.4);
    float bark=grain(world.xz*.44+world.y*.046);
    float ring=habitat==5.?fract(world.y*4.45+.42*groove):fract(world.x*11.6+world.z*13.3+.77*groove);
    if(habitat==4.&&detailedWater){
      // Break the ruler-straight grooves at the buttress of a cypress.
      vec2 barkUV=vec2(world.x+.81*world.z,.21*world.y);
      float cut=grain(barkUV*2.12+.31*groove);
      float crack=grain(barkUV*vec2(8.4,2.67)+vec2(.75*cut,.19*bark));
      ring=mix(.46,crack,smoothstep(.14,.37,cut));
      groove=mix(groove,cut,.63);
    }
    vec3 wood=mix(vec3(.123,.089,.055),vec3(.49,.325,.194),.49*bark+.51*groove);
    wood*=.72+.63*groove+.24*smoothstep(.13,.42,ring);
    base=wood*(cold*.83+warm*direct*(.12+.98*high))*occlusion;
    if(habitat==4.){
      float patches=grain(world.xz*.29+world.y*.13)+.26*grain(world.xy*2.);
      float moss=smoothstep(.44,.91,patches-.17*abs(n.y)+.31*exp(-abs(world.y)*.51));
      base=mix(base,vec3(.16,.241,.094)*(.23+groove)*(.61+.57*sun+.21*high),moss*.89);
      base*=.71+.43*smoothstep(.09,.57,ring);
      base+=vec3(.048,.084,.065)*high*sun;
      if(detailedWater)base*=.61+.39*smoothstep(.04,.42,world.y+.13*(groove-.5));
    }
    if(wash>0.){
      float tone=.57*key+.32*groove+.24*bark;
      vec3 trunk=bankPaint(vec3(.13,.12,.23),vec3(.41,.23,.19),vec3(.75,.48,.26),tone);
      float line=(1.-smoothstep(.03,.19,ring))*(1.-smoothstep(6.,24.,distanceToEye));
      trunk*=1.-.57*rimLight-.41*inkWeight*line;
      if(habitat==4.)trunk=mix(trunk,vec3(.09,.24,.22),.68*smoothstep(.55,.68,bark+.26*groove));
      base=mix(base,pageLight*occlusion*trunk,wash);
    }
  }else{
    float leaf=grain(world.xz*.57+world.y*.26);
    float g=grain(world.xy*2.81+world.z*.3);
    float skin=.58+.25*leaf+.33*g;
    if(tint.x<4.)skin*=.76+.32*fract(tint.x*39.-abs(tint.y)*(3.5-(tint.x-2.)*2.3))+.18*step(abs(tint.y),.06);
    float back=max(0.,-dot(light,looking));
    vec3 olive=mix(vec3(.062,.151,.072),vec3(.49,.61,.152),smoothstep(.13,.95,leaf));
    if(tint.x>=8.&&tint.x<10.){
      olive=leafColor;
      skin=.71+.58*grain(world.xy*.292+world.z*.27);
    }
    if(habitat==5.)olive*=vec3(1.2,1.03,.91);
    base=olive*(.67+.51*tint.z)*skin;
    base*=cold*.59+direct*warm*(.29+.68*high+.81*back*(.37+.69*leaf));
    base*=.64+.36*occlusion;
    if(tint.x>=12.)base*=vec3(.81,1.45,1.39);
    if(wash>0.){
      float blade=tint.x>=8.&&tint.x<10.?olive.g:leaf;
      float tone=.38*key+.23*sun+.42*blade+.24*tint.z+.15*back*sun-.21;
      vec3 green=bankPaint(vec3(.025,.16,.22),vec3(.075,.43,.32),vec3(.54,.8,.24),tone);
      if(habitat==3.){
        // Layer cooler foreground shade under sunlit olive and fern tips.
        float tuft=clamp(tone+.14*(skin-.91)+.11*(leaf-.5),0.,1.);
        green=bankPaint(vec3(.045,.16,.21),vec3(.13,.37,.285),vec3(.55,.72,.32),tuft);
        green*=.89+.21*blade+.12*(g-.5);
        green+=vec3(.065,.102,.088)*sun*rimLight;
      }
      if(habitat==4.&&styleId==3.){
        float sunPatch=smoothstep(.51,.58,tone+.22*(leaf-.5));
        green=mix(vec3(.035,.19,.22),vec3(.11,.52,.33),smoothstep(.19,.26,tone));
        green=mix(green,vec3(.69,.86,.28),sunPatch*.89);
        green+=vec3(.34,.33,.07)*sun*rimLight;
      }
      if(tint.x<6.){
        float vein=1.-smoothstep(.018,.075,abs(tint.y));
        green+=vec3(.24,.21,.046)*vein*sun*(.5+inkWeight);
        green*=1.-.46*inkWeight*smoothstep(.71,.96,abs(tint.y));
      }
      if(tint.x>=12.)green*=vec3(.65,1.1,1.43);
      green+=vec3(.23,.21,.054)*smoothstep(.86,.94,tone)*sun;
      base=mix(base,green*pageLight*(.68+.32*occlusion),wash);
    }
    if(game>0.)base+=game*vec3(.069,.13,.034)*occlusion*smoothstep(.29,.79,leaf)*(.32+.91*key+.32*back);
  }
  if(game>0.){
    float value=dot(base,vec3(.22,.67,.11));
    base=max(vec3(0.),mix(vec3(value),base,1.+.17*game));
    base*=1.+game*(-.06+.16*smoothstep(.24,.62,key));
    base+=game*vec3(.024,.06,.077)*(1.-high)*occlusion;
  }
  if(gameStyle>0.){
    // Broad material blocks keep the shore separate from the water.
    bool stone=!dune&&tint.x<2.;
    vec3 art;
    if(dune){
      art=mix(vec3(.91,.49,.24),vec3(1.,.88,.57),smoothstep(.02,.69,key+.19*n.y));
    }else if(stone){
      art=mix(vec3(.27,.25,.38),vec3(.76,.71,.68),clamp(.18+.36*n.y+.48*key,0.,1.));
      float grass=smoothstep(.68,.96,n.y)*smoothstep(.38,1.35,world.y)*vegetation;
      art=mix(art,vec3(.46,.71,.18)*(.65+.49*key),grass);
    }else if(tint.x>=6.&&tint.x<8.){
      art=mix(vec3(.22,.14,.18),vec3(.62,.37,.19),.27+.6*key);
    }else{
      art=mix(vec3(.04,.28,.24),vec3(.65,.85,.21),clamp(.17+.25*n.y+.7*key,0.,1.));
    }
    if(habitat==4.&&!stone){
      // Break up the large shaded crowns with clusters of lit leaf tips.
      // Tall wet roots have an ochre cambium and a mossy tide mark.
      vec2 pos=world.xz+vec2(.36,.61)*world.y;
      if(tint.x>=6.&&tint.x<8.){
        float groove=grain(world.xz*1.38+world.y*.052)+.22*grain(pos*1.6);
        float bark=grain(world.xz*4.16+world.y*.16);
        float side=.21+.23*abs(tint.z)+.23*groove+.48*key+.28*(bark-.5);
        art=bankPaint(vec3(.20,.119,.145),vec3(.44,.239,.129),vec3(.76,.48,.24),side);
        art*=.68+.24*smoothstep(.32,.47,bark)+.21*key;
        float moss=(1.-smoothstep(.0,.46,world.y-.33*groove-.37*bark))*smoothstep(.27,.61,groove);
        art=mix(art,vec3(.45,.67,.196)*(.55+.6*key),moss*.78);
      }else{
        float leaf=.55*grain(pos*.62)+.45*grain(pos*2.17);
        float dapple=clamp(.58*key+.35*leaf+.21*n.y+.11*occlusion,.0,1.);
        art=bankPaint(vec3(.024,.216,.224),vec3(.166,.533,.238),vec3(.72,.86,.16),dapple);
        art+=vec3(.23,.19,.045)*smoothstep(.55,.69,leaf+.11*key)*smoothstep(.15,.63,key);
      }
    }
    art*=pageLight*(.74+.26*occlusion);
    base=mix(base,art,(stone?.88:dune?.57:habitat==4.?.81:.65)*gameStyle);
    if(dune&&gameCells>0.){
      // Warm dry sand beside the lagoon, with cool reflected fill on
      // shaded faces. Keep the farther dune ridges and their wind combs.
      float beach=(1.-smoothstep(.12,2.4,world.y))*gameStyle*smoothstep(.0,.65,gameCells);
      float band=sin(world.y*26.+grain(world.xz*.21)*3.9);
      vec3 shore=mix(vec3(.91,.58,.42),vec3(1.08,.93,.74),.38+.62*high);
      shore+=vec3(.0,.049,.057)*band;
      shore=mix(shore,vec3(.69,.57,.65),.58*(1.-sun));
      shore*=1.-.13*(1.-smoothstep(.02,.16,world.y));
      base=mix(base,shore*pageLight,.88*beach);
    }
  }
  // Wet material absorbs diffuse sky color and picks up a shallow,
  // angle-dependent shine. Leave the shadow side wet in a downpour.
  float wetCover=rainCover();
  if(wetCover>.0){
    float gather=wetCover*(.36+.64*smoothstep(-.2,.9,n.y));
    float sheen=pow(max(.0,1.-face),3.)*smoothstep(-.3,.52,n.y);
    base*=1.-gather*(dune?.28:.18);
    base+=mix(vec3(.059,.084,.106),vec3(.116,.153,.181),sun)*sheen*wetCover;
  }
  base*=daylight*irradiance;
  float hazeRate=habitat==4.?.018:habitat==5.?.0038:.0064;
  float fog=1.-exp(-max(0.,distanceToEye-5.)*hazeRate*(.58+1.07*haze+.64*vapor));
  float back=pow(max(0.,dot(-looking,light)),5.);
  vec3 air=horizon(back);
  if(habitat==4.){
    float low=exp(-max(0.,world.y)*.35);
    if(landscapeReady)fog*=.64;
    fog+=(landscapeReady?.105:.24)*low*smoothstep(9.,59.,distanceToEye);
    air*=vec3(.87,.985,.86);
    if(landscapeReady)fog+=.11*low*smoothstep(4.,21.,distanceToEye)*(1.-night);
    if(styleId==3.){
      float plane=smoothstep(.1,.16,fog)+smoothstep(.29,.36,fog)+smoothstep(.53,.61,fog);
      fog=mix(fog,.17*plane+.23*fog,ink*.48);
      air=mix(air,vec3(.41,.82,.71)*daylight,ink*.41);
    }
  }
  if(habitat==5.)air=mix(air,vec3(.98,.73,.53),.48*(1.-night)*(1.-wetCover));
  if(landscapeReady){
    fog*=habitat==5.?.75:.72;
    if(habitat==5.){
      float dust=1.-exp(-max(.0,distanceToEye-29.)*(.0081+.012*haze));
      fog=mix(fog,1.,dust*.91);
      air=mix(air,vec3(.89,.786,.625),.71*(1.-night)*(1.-wetCover));
    }
    base=base/(1.+.44*max(vec3(0.),base-.83));
  }
  if(styleId==2.){
    base+=glow*.061*emission*sun*(1.-high);
    float fungus=smoothstep(.64,.88,grain(world.xz*.28+world.y*.25)+.18*grain(world.xy*1.2));
    base+=glow*emission*fungus*exp(-.18*abs(world.y))*(.04+.3*night);
    air=mix(air,vec3(.31,.34,.77),.32*(1.-filmGrade));
  }
  if(habitat==3.){
    float bounce=exp(-.014*world.x*world.x-.11*abs(world.z-22.)-.15*max(0.,world.y));
    vec3 reflected=mix(vec3(.044,.094,.082),glow*.27,float(styleId==2.)*(1.-filmGrade));
    base+=bounce*mix(reflected,vec3(.039,.083,.122)*daylight,wash);
    base+=mix(vec3(.014,.031,.015),vec3(.02,.021,.026),wash)*(1.-night);
  }
  if(habitat==4.||habitat==3.){
    float distanceFog=1.-exp(-distanceToEye*.086);
    vec3 projected=solarSpace(world);
    float wisps=grain(projected.xy*vec2(2.8,.38)+wind*t*.003);
    float lightRay=smoothstep(.43,.72,wisps+.12*grain(projected.xy*vec2(8.1,.82)+wind*t*.004));
    float shaft=mist*lightRay*(.15+.19*back)*distanceFog*(1.-vapor)*smoothstep(0.,.37,light.y);
    fog+=shaft*(styleId==2.?1.-night*filmGrade:1.);
    if(night>.02)air+=vec3(.05,.113,.16)*night;
  }
  if(wash+game>0.){
    // Separate overlapping banks with cool air and retain warm dune haze.
    vec3 pigment=habitat==5.?vec3(1.,.85,.75):vec3(.52,.87,.99);
    air=mix(air,pigment*(.54+.46*sun)*(1.-.4*vapor),(.35*wash+.21*game)*(1.-night)*(1.-wetCover));
    fog*=1.+.19*wash-.12*game;
  }
  if(detailedWater&&styleId==2.){
    if(palmFilm){
      // Albedo stays sandy in shadow. The visibility map should dim the
      // direct key only, never switch between two material palettes.
      float low=dusk();
      float axis=clamp(.14+.86*dot(n,light),0.,1.);
      float key=axis*sun*(1.-.77*vapor);
      vec3 bounce=mix(vec3(1.035,.997,.947),vec3(1.06,.965,.879),low);
      vec3 grade=mix(bounce,vec3(1.055,1.014,.998),key);
      float fill=dune?.12:.075;
      vec3 warm=base*grade*(1.-low*(.055+.12*key));
      warm+=vec3(.88,.68,.47)*fill*(1.-key)*low*max(0.,n.y)*sqrt(skylight);
      base=mix(bankLight(base,sun),warm,filmGrade*(1.-night));
    }else base=bankLight(base,sun);
    // Moonlit canopy, dune faces and wet stone share the same key in
    // the main and mirror passes. Preserve silhouettes under cloud.
    float facingLight=clamp(.22+.78*dot(n,light),0.,1.)*sun;
    float edgeLight=pow(1.-face,3.)*back;
    float openSky=smoothstep(-.56,.92,n.y);
    float lunar=night*nightLift*filmGrade*sqrt(skylight)*(1.-.56*vapor);
    // A high open dune catches the sky, while the sheltered forest
    // floor stays dark between splashes of moonlight on the canopy.
    float moon=.58*facingLight+.13*openSky+.28*edgeLight;
    if(habitat==4.||habitat==3.){
      float gap=grain(world.xz*.14+world.y*.09-wind*t*.0014*cloudSpeed);
      moon*=.49+1.31*smoothstep(.37,.76,gap);
    }
    base+=vec3(.134,.193,.228)*moon*lunar*(.42+.58*occlusion);
    base*=1.+lunar*(dune?(.94-.58*facingLight):.74);
    if(dune){
      // Let low light rake the dune faces without lifting the wet rim.
      float rake=clamp(dot(n.xz,light.xz)*2.7,-.6,.6);
      base+=base*filmGrade*(.155-.044*dusk())*rake*(1.-vapor);
    }
    if(habitat==4.||habitat==3.){
      float canopy=smoothstep(.0,3.1,world.y);
      float wetRim=(1.-canopy)*openSky*pow(1.-face,2.);
      base*=mix(vec3(1.),vec3(.89,.96,1.08),filmGrade*(1.-facingLight)*(1.-night));
      base+=filmGrade*vec3(.047,.081,.103)*wetRim*(.31+.69*sun);
      base+=sunTint()*filmGrade*(1.-night)*(1.-vapor)*canopy*edgeLight*.044;
      float ground=exp(-max(0.,world.y)*.23);
      air+=vec3(.041,.069,.087)*lunar*ground;
      float layers=smoothstep(7.,35.,distanceToEye)*ground*mist;
      fog+=filmGrade*layers*(.045+.076*back)*(.37+.63*vapor);
    }
    // Shafts use the existing shadow map. Their reflected direction follows
    // the same light-space projection as the canopy shadows on the pool.
    if(shadeSize>0.&&habitat!=5.&&mist>0.&&night<1.){
      vec3 path=world-eye;
      float beam=sunlightAt(eye+path*.47,.0008)+sunlightAt(eye+path*.78,.0008);
      float scattering=mist*(1.-night)*(1.-weather())*smoothstep(2.,31.,distanceToEye);
      base+=sunTint()*scattering*filmGrade*(.014+.057*back)*beam;
    }
  }
  base=mix(gamePaint(base),air,clamp(fog,0.,.95));
  base+=sunTint()*back*daylight*.095*(1.-vapor)+bolt*vec3(.19,.25,.32)*(.51+.49*high);
  color=vec4(base,leafCoverage);
}
`
// Four joined reaches. v on the falling sheets measures elapsed flight time,
// so transported detail accelerates as gravity stretches the sheet.
export function cataract(){
  const vertices=[],indices=[]
  // Additional narrow ribbons peel off the two sheets at different velocities.
  for(let part=0;part<27;part++){
    // Concentrate upstream rings over the two ledges near the lip.
    // Leave matching vertex counts across each river / curtain seam.
    const across=part>=23?(part%2?134:32):part>=4?4:part<2?110:36
    const along=part>=23?13:part>=4?27:part===0?32:part===3?18:40
    for(let j=0;j<=along;j++)for(let i=0;i<=across;i++){
      const k=vertices.length/6
      const v=j/along
      vertices.push(i/across,part===0?v*v:v,part,1,1,1)
      if(i&&j)indices.push(k-across-2,k-across-1,k,k,k-1,k-across-2)
    }
  }
  return {vertices:new Float32Array(vertices),indices:new Uint32Array(indices)}
}
export const fallsVertex=view+`
${landingGLSL}
layout(location=0) in vec3 pos;
uniform float fallsHeight,flow,gravity;
out vec3 uvw,world;
out float lipX;
void main(){
  bool lace=pos.z>=4.;
  bool branch=lace?pos.z>18.:pos.z>1.5;
  bool river=pos.z<.5||pos.z==3.;
  float u=pos.x-.5,v=pos.y;
  float strength=flow*(1.+storm*.42);
  float w=mix(.54,.995,smoothstep(.02,1.53,strength));
  float seed=hash(vec2(pos.z,82.));
  float spread=hash(vec2(pos.z,9.));
  if(pos.z>=23.){
    // Two staggered fans of ejecta for each plunge. For an arc lasting
    // T seconds, initial vertical speed gT/2 returns it to pool level.
    bool side=mod(pos.z,2.)<.5;
    bool outer=pos.z>=25.;
    float run=min(9.,2.47*strength*sqrt(2.*fallsHeight/gravity));
    float x=(side?-8.52:0.)+u*(side?2.41:12.42)*w;
    float z=side?23.6-run:landing(x,run).x;
    float power=clamp(strength*sqrt(2.*gravity*fallsHeight)/14.7,.0,1.68);
    float surge=(side?.58:1.)*(outer?.67:1.)*power;
    float seconds=sqrt(8.*.47*surge/gravity);
    float age=v*seconds;
    float event=t-age+seed*2.5;
    float burst=grain(vec2(x*.37,event*.79))+.35*grain(vec2(1.26*x,event*1.48));
    float speed=sqrt(max(0.,surge))*(outer?4.2:2.83);
    float crest=max(.05,1.53*burst-.18);
    world=vec3(x+age*(.82*sin(3.7*x+event*4.54)+wind.x*storm),
      -.17+(.5*gravity*age*(seconds-age)+.23)*crest,
      z-.34-age*speed*(.71+.46*burst));
    uvw=vec3(v,event,4.+burst);
    lipX=x;
    gl_Position=project(world);
    return;
  }
  if(lace){
    float center=branch?(pos.z-20.5)*.31:(pos.z-11.)*.055;
    u=center+(seed-.5)*(branch?.09:.052)+u*(.025+spread*.052)*(branch?3.:1.);
  }
  // Only the throat narrows at low flow. Above it the water follows
  // the cut bank, with a little variation on each side of the reach.
  float upstream=river?v*(branch?12.:53.):0.;
  float shore=smoothstep(0.,branch?5.:8.,upstream);
  float width=mix(w,.95+.048*sin(1.68*upstream+u*3.),shore);
  float x=(branch?-8.52:0.)+u*(branch?2.43:11.85)*width;
  lipX=x;
  float lip=(branch?23.6:26.)+.48*sin(x*1.01)+.18*cos(2.73*x);
  float h=fallsHeight*(1.-.016*cos(x*1.54))+.044*sin(4.*x+t*1.87);
  float channel=exp(-3.8*(x+1.54)*(x+1.54))+.84*exp(-2.74*(x-3.67)*(x-3.67));
  lip-=.33*cos(1.81*x)-channel*.39+.83*smoothstep(2.9,4.6,x);
  float flight=sqrt(2.*(h+.64)/gravity);
  float speed=min(9./flight,2.6*strength);
  float stream=speed*(.96+.084*cos(x*1.76)+.052*sin(x*4.7));
  stream*=1.025-.24*channel;
  if(lace)stream*=1.06+.28*seed;
  // Cap spatial compression in the slow shallows. Slow the time
  // coordinate with the same factor so features still advect at stream speed.
  float travel=river?-upstream/max(.18,stream):v*flight;
  float path=(travel-t)*(river?min(1.,stream/1.28):1.);
  float curl=sin(6.38*x+path*4.1)+.45*sin(13.1*x+path*9.5);
  world=vec3(x,h,lip);
  if(river){
    float run=upstream;
    world.z+=run;
    vec2 d=vec2(x+2.9,run-1.67),e=vec2(x-2.1,run-4.5);
    float ridge=.49*exp(-dot(d*d,vec2(.68,1.62)))+.36*exp(-dot(e*e,vec2(.45,.71)));
    world.y+=ridge*(fallsHeight/11.)*smoothstep(0.,.53,run);
    if(branch){
      world.x+=9.*v*v*v;
      // Tuck the feeder under the main sheet at their confluence.
      world.y-=.63*smoothstep(0.,1.3,world.x+5.93*w);
    }
    world.y+=.049*curl*smoothstep(0.,.18,v);
    // Sink outer vertices into the bed, leaving the centre at full height.
    float margins=smoothstep(.387,.5,abs(u))*smoothstep(0.,.86,run);
    world.y-=margins*fallsHeight*.097;
  }else{
    float fan=branch?.9:1.83;
    world.x+=v*v*(u*fan+.36*wind.x*storm)+.075*v*curl;
    if(lace)world.x+=v*((spread-.5)*.89+.19*sin(7.*path+seed*51.));
    world.y-=.5*gravity*travel*travel;
    // Short ledges split the high sheet, with a small fan below each lip.
    float split=smoothstep(.21,.7,v);
    world.x+=split*(.33*sin(1.95*x)+.14*sin(x*4.4+path*3.3));
    if(detailedWater){
      // A slower, thinner tongue separates at each notch. Carry the
      // irregular rim forward from the lip without detaching the river.
      float retreat=channel*(.78+.16*sin(4.2*path+2.6*x));
      stream*=1.-.32*retreat;
      if(styleId==2.){
        // Stretch the faster tongues in front of the broken sheet.
        // Leave the shared lip and the simulated impact line in place.
        float freefall=4.*v*(1.-v);
        float jet=.62*sin(2.37*x+.18*path)+.38*sin(5.7*x+.43*path);
        float surge=grain(vec2(.38*x,path*.67))-.5;
        world.z-=filmGrade*freefall*(.31*jet+.49*surge);
        world.x+=filmGrade*freefall*(.094*jet+.18*surge);
      }
      world.x+=split*(.17*sin(2.9*x+1.5*path)+.52*u*v*curl);
    }
    world.z-=travel*stream+.04*curl*v+.09*v*sin(x*2.6+2.*path);
  }
  uvw=vec3(pos.x,travel,river?-1.:v+(lace?2.:0.));
  gl_Position=project(world);
}
`
export const fallsFragment=view+`
in vec3 uvw,world;
in float lipX;
uniform vec3 shoal,deep,foamTint;
uniform float flow,fallsHeight,gravity,foam;
out vec4 color;
void main(){
  if(world.y<-.26)discard;
  if(uvw.z>=4.){
    if(!detailedWater||foam<.001)discard;
    float f=uvw.x;
    vec2 q=vec2(lipX,uvw.y*2.6);
    float r=grain(q*.86);
    float bubbles=grain(q*2.26+.11*r);
    float flecks=grain(q*4.9-.14*bubbles);
    float body=.52*r+.31*bubbles+.17*flecks+.27*(uvw.z-4.);
    if(body<.25+.4*f+.13*smoothstep(.29,.57,f)+.26*(1.-min(1.,foam*2.)))discard;
    float sun=sunlightAt(world,.001);
    float air=smoothstep(.26,.93,body+.17*world.y);
    vec3 water=mix(shoal*.63,foamTint,.52+.47*air);
    water*=(.53+.22*sun*intensity+.21*bubbles+.14*flecks-.19*storm);
    color=vec4(water*mix(vec3(1.),vec3(.21,.34,.49),night)*irradiance,opacity);
    return;
  }
  bool river=uvw.z<0.;
  bool lace=uvw.z>=2.;
  float flight=max(0.,uvw.z-(lace?2.:0.));
  float along=(uvw.y-t)*(river?min(1.,max(.18,flow*(1.+storm*.42)*2.6)/1.28):1.);
  // Transport the painted strands with their point on the lip. They fan
  // out with the sheet instead of sliding across it as the mesh deforms.
  float x=mix(world.x,lipX,detailedWater?.86:.84*ink);
  // Each channel has its own mean thickness. Keep its central sheet connected.
  float broad=grain(vec2(.146*x,along*.435));
  float ripple=grain(vec2(.39*x+.087*broad,along*.67));
  float strand=grain(vec2(1.43*x+.16*ripple,along*1.17));
  float mist=grain(vec2(2.65*x+.34*ripple,along*3.67));
  float wisp=grain(vec2(x*1.76+.37*ripple,along*5.18+.42*strand));
  float puff=grain(vec2(x*.44+.21*strand,along*3.15-.5*broad));
  float chute=.46+.26*sin(x*3.3+.8)+.18*sin(8.34*x+flight*.6)+.1*sin(19.42*x);
  float edge=2.*abs(uvw.x-.5);
  float fanned=pow(edge,7.);
  if(lace){
    if(edge>.12+.78*puff+.48*(wisp-.3)||puff+.44*mist<.62+.35*flight)discard;
  }else if(!river&&edge>.91+.17*(mist-.4)+.13*(strand-.4)+.17*(puff-.45))discard;
  float channel=exp(-4.27*(x+1.54)*(x+1.54))+.74*exp(-3.25*(x-3.67)*(x-3.67));
  float top=1.-smoothstep(0.,.54,flight);
  float thick=clamp(.28+.42*flow+.25*broad-fanned*.45-chute*.33,.0,1.);
  float curl=1.-smoothstep(0.,.084,abs(.81*strand+.37*ripple-.63));
  float aeration=clamp(.18+flight*.61+.17*flow+.34*chute+.16*curl+
    (broad-.51)*.79+(ripple-.48)*.92+(strand-.49)*1.05+(mist-.5)*.68,0.,1.);
  if(river)aeration=aeration*(.12+.32*exp(uvw.y*1.18))+.27*smoothstep(.72,.94,edge)*strand;
  else aeration*=.78+.22*smoothstep(0.,.26,flight);
  float white=smoothstep(.025,1.08,aeration);
  if(!river){
    float churn=smoothstep(.59,.97,flight);
    float filaments=grain(vec2(x*3.54+.3*strand,along*1.93));
    white=mix(white,.38+.55*mist+.36*(filaments-.5),churn*.71);
    float cloud=smoothstep(.31,.78,.58*puff+.68*wisp+.28*(filaments-.48));
    white=clamp(white+.26*(filaments-.49)+(.16+.65*flight)*(cloud-.43),.0,1.);
    white=mix(white,.81+.19*wisp,.41*smoothstep(.37,.9,flight));
    if(lace)white=.57+.39*cloud;
  }
  if(!river&&!lace){
    float split=channel*(1.-smoothstep(.18,.79,flight))*clamp(1.33-.42*flow,.25,1.);
    white*=1.-.82*split;
    thick*=1.-.68*split;
  }
  float scatter=.45+.35*thick+.12*curl;
  vec3 core=mix(deep,shoal,.26+.53*thick)*.64+vec3(.064,.16,.19);
  if(gameFinish>0.)core=mix(core,shoal*.73+vec3(.013,.14,.22),.61*gameFinish);
  float sun=sunlightAt(world,.0011);
  if(detailedWater&&!river){
    // Droplets and mist soften the bank's shadow over the falling curtain.
    // Sample on both sides of the turbulent sheet, then attenuate contrast.
    vec3 offset=vec3(.48+.17*flight,.32,.24)*(.77+.48*puff);
    float surrounding=sunlightAt(world+offset,.0011)+sunlightAt(world-offset,.0011);
    sun=.25+.31*sun+.22*surrounding;
  }
  float back=pow(max(0.,dot(normalize(world-eye),light)),3.);
  vec3 veil=mix(vec3(.72,.85,.89),vec3(1.,1.,.99),.39+sun*.53);
  vec3 water=mix(core,veil,white);
  water*=.76+.21*mist+.17*ripple+.13*(puff-.37);
  water+=vec3(.078,.062,.051)*smoothstep(.62,.88,wisp+.27*mist)*white;
  water*=.79+.24*sun*intensity-.29*storm;
  water*=mix(vec3(.99,1.,1.),vec3(.21,.34,.57),night);
  water*=.93+.13*strand;
  water+=sunTint()*intensity*(1.-storm)*(.19*back+.22*top*curl*sun)*scatter;
  if(detailedWater&&!river){
    // White water is a scattering volume. Accelerating filaments stretch
    // in flight, leaving darker ribbons of unbroken water near the lip.
    vec2 fallUV=vec2(lipX*2.76+.74*(broad-.5)+.43*strand,along*1.67);
    float fibre=grain(fallUV);
    float veilNoise=grain(fallUV*vec2(2.48,1.53)+.31*ripple);
    float thickness=.45*fibre+.32*veilNoise+.23*ripple;
    float folds=.59*chute+.41*broad;
    float air=smoothstep(.22,.84,.47*white+.37*thickness+.16*folds+.13*flight);
    float sheet=(1.-.46*channel)*(.73+.25*thickness);
    vec3 shade=mix(mix(deep,shoal,.41),foamTint,.36+.22*sheet);
    vec3 pearl=mix(shade,foamTint,air);
    float fill=(.48+.14*sun*intensity+.36*thickness+.14*folds+.1*back-.27*storm);
    fill*=mix(.56,1.,smoothstep(.0,.63,light.y));
    pearl*=fill*mix(vec3(1.),vec3(.22,.34,.54),night);
    // Narrow openings follow the two rock lips. Finer fibres cut into
    // the outer curtain while the heavier streams stay connected.
    float cords=grain(vec2(lipX*4.1+.29*ripple+.65*flight,along*1.41));
    float spray=grain(vec2(lipX*8.3+.56*fibre,along*8.4));
    float tear=.33*cords+.22*fibre+.15*spray+.30*broad;
    float fringes=smoothstep(.06,.48,flight)*smoothstep(.49,.96,edge);
    float cuts=channel*(.29+.14*strand)+.32*smoothstep(.63,1.,edge)+.077*flight+.12*fringes;
    float notch=lipX+1.54+.13*sin(2.8*along+flight*.74);
    cuts+=.167*exp(-2.41*notch*notch)*smoothstep(.02,.22,flight)*(1.-.72*smoothstep(.49,.92,flight));
    cuts+=.16*(1.-smoothstep(.22,.43,fibre))*smoothstep(.1,.84,flight);
    float openings=cuts*(.67+.34*smoothstep(.13,.74,flight))*clamp(1.68-.61*flow,.45,1.2);
    // Separate jets follow persistent breaks in the lip. Faster parcels
    // stretch vertically, then break apart at the bottom of the drop.
    float split=0.,plume=0.,fibres=0.;
    if(styleId==2.){
      float body=lipX+.17*(strand-.5)+.23*flight*(broad-.5);
      float groove=body+.33*sin(1.54*body)+.12*(ripple-.5);
      float splitA=exp(-2.24*(body+1.56)*(body+1.56));
      float splitB=exp(-2.95*(body-3.65)*(body-3.65));
      float seam=exp(-7.4*(body-.36)*(body-.36));
      float stepDown=smoothstep(.06,.42,flight)*(1.-.66*smoothstep(.73,.99,flight));
      split=filmGrade*clamp((.86*splitA+.81*splitB+.58*seam)*(.63+.62*stepDown)
            +.31*smoothstep(.56,.9,edge)+.09*(.5-cords),0.,1.);
      plume=grain(vec2(groove*1.09+.16*mist,along*4.36+.22*strand));
      fibres=grain(vec2(body*14.65+.51*veilNoise,along*3.12+.21*mist));
      float cut=split*(.53+.14*flight)*clamp(1.37-.43*flow,.46,1.1);
      openings=max(openings,cut+.15*split*(.51-plume));
    }
    if(!lace&&tear+.22*(spray-.49)<openings)discard;
    float rib=.43*chute+.34*strand+.23*thickness;
    float ribbon=smoothstep(.19,.62,tear-.32*channel+.06*flight+.36*(rib-.5)-.13*fringes);
    vec3 dark=mix(core,foamTint,.21+.18*sun)*(.36+.41*ripple+.18*intensity);
    pearl=mix(dark*mix(vec3(1.),vec3(.22,.34,.54),night),pearl,.26+.74*ribbon);
    pearl*=.84+.26*cords+.21*(spray-.5)+.31*(rib-.49);
    // Use parcel travel time so breakup accelerates down the curtain.
    float billow=grain(vec2(lipX*.68+.14*mist,along*2.24+.13*fibre));
    float drop=grain(vec2(lipX*2.9+.17*billow,along*7.4));
    float torn=smoothstep(.33,.89,flight+.23*billow);
    pearl*=1.+(.47*(billow-.48)+.39*(drop-.49))*torn;
    pearl*=.91+.14*grain(vec2(lipX*.7,along*4.2));
    pearl*=1.-.21*channel*(1.-.81*flight);
    pearl+=foamTint*(.11+.11*spray)*smoothstep(.78,1.,flight)*(1.-night);
    // The river and cascade share the same colour at the lip.
    if(styleId==2.){
      float lace=clamp(.42*ribbon+.32*spray+.26*cords,0.,1.);
      float filament=.57*fibres+.25*spray+.18*drop;
      float flowLight=smoothstep(.25,.78,.38*plume+.35*filament+.27*billow);
      float web=mix(1.,.33+.37*flowLight,split);
      float density=.76+.39*flowLight+.34*(filament-.48)+.25*(folds-.55);
      float foot=smoothstep(.66,.99,flight);
      vec3 pearlLight=mix(vec3(.85,.96,1.),foamTint,sun);
      vec3 sunlit=pearl*web*density;
      sunlit+=pearlLight*(.17*flowLight*filament+.093*foot*billow)*intensity*
              (1.-.75*storm)*(.51+.49*sun)*(1.-night);
      pearl=mix(pearl,sunlit,filmGrade*smoothstep(.04,.22,flight));
      float moon=nightLift*night*sqrt(skylight)*(1.-.48*weather());
      pearl=mix(pearl,pearl*vec3(1.18,1.11,.91)+vec3(.25,.29,.28)*moon*lace,night*filmGrade);
    }
    water=mix(water,pearl,.92*smoothstep(.0,.17,flight));
  }
  if(gameFinish>0.||ink>0.){
    // Coordinates follow time in free fall. A streak grows longer as
    // it approaches the pool, preserving continuity over the spill lip.
    float jet=.53*strand+.27*chute+.20*ripple;
    float plume=.47*puff+.24*mist+.29*wisp;
    float crash=smoothstep(.63,.98,flight+.33*(plume-.5));
    float band=.67*jet+.24*white+.09*broad+.26*crash;
    float line=1.-smoothstep(.008,.028,abs(jet-.54));
    float glimmer=line*smoothstep(.41,.56,puff+.16*(ripple-.5));
    float feather=.023+.066/steps;
    vec3 foam=mix(vec3(.91,1.,1.),sunTint(),.22*sun);
    vec3 lightLevel=mix(vec3(1.),vec3(.22,.42,.74),night)*(.83+.22*sun*intensity-.25*storm);
    if(ink>0.){
      // Long, coherent folds sit underneath the shorter moving foam.
      // A darker strand survives each notch until the channel aerates.
      float fold=sin(1.79*x+.93*broad+1.34*ripple+.37*flight);
      float slot=channel*(1.-smoothstep(.32,.86,flight));
      float path=.66*jet+.23*white+.11*broad+.086*fold-.13*slot;
      float w=feather+min(.08,.35*fwidth(path));
      float facing=clamp(.45+.23*fold+.18*sun+.12*ripple-.19*slot,0.,1.);
      vec3 body=mix(deep,shoal,.24+.41*thick+.18*facing);
      vec3 pearl=foamTint*mix(vec3(.87,.94,1.),vec3(1.),facing);
      vec3 sheet=mix(body,mix(shoal,pearl,.23),smoothstep(.39-w,.39+w,path));
      sheet=mix(sheet,mix(shoal,pearl,.67),smoothstep(.515-w,.515+w,path));
      float froth=smoothstep(.64-w,.64+w,path);
      float lip=1.-smoothstep(.012,.085,abs(uvw.y+.018*(strand-.5)));
      if(river)froth*=.25+.75*smoothstep(-.43,.0,uvw.y);
      if(lace)froth=max(froth,.72);
      froth=max(froth,lip*smoothstep(.25,.56,jet));
      float streak=1.-smoothstep(.012,.046,abs(path-.448));
      float streaks=streak*smoothstep(.36,.59,ripple+.16*(plume-.5));
      sheet=mix(sheet,pearl,max(froth,max(.82*glimmer,streaks)));
      float crease=(1.-smoothstep(.017,.045,abs(path-.34)))*smoothstep(.36,.66,broad);
      sheet*=1.-.31*inkWeight*crease*(1.-crash);
      // A soft moving scallop of mist and a second, sharper impact rim
      // replace the bright, featureless lower rectangle on the main fall.
      float arc=fract(.77*x+.38*broad+.19*ripple)-.5;
      float rim=flight-.87-.28*arc*arc+.16*(plume-.5)+.12*(puff-.5);
      float outer=smoothstep(-.065,.014,rim);
      float inner=smoothstep(.012,.064,rim+.042*(mist-.5));
      vec3 spume=mix(pearl,mix(shoal,pearl,.72+.21*plume),inner);
      sheet=mix(sheet,spume,outer);
      sheet*=.86+.14*facing+.06*(strand-.5);
      vec3 skyFill=mix(vec3(1.),vec3(.86,.93,1.),weather());
      vec3 lit=sheet*lightLevel*skyFill;
      lit+=sunTint()*intensity*sun*(1.-storm)*(.085*back+.12*lip*glimmer);
      water=mix(water,lit,ink);
    }else{
      water=mix(water,core*lightLevel,gameFinish*.23*(1.-white));
      water=mix(water,foam*lightLevel,gameFinish*(.35*crash+.37*glimmer));
      water+=gameFinish*sunTint()*sun*intensity*.066*top*curl*(1.-storm);
      if(gameStyle>0.){
        vec2 mark=waterMark(vec2(lipX*.91,along*2.7),t);
        float geometry=max(gamePixel,gameFacets);
        float tone=mix(.47*jet+.53*mark.x,mark.x,geometry);
        vec3 chuteColor=mix(deep,gameTint,.4+.54*tone);
        chuteColor=mix(chuteColor,shoal,smoothstep(.31,.91,tone)*.83);
        float head=mix(smoothstep(.47,.77,band),step(.73,tone),geometry);
        float bubbles=clamp(.50*head+.61*crash+.32*float(lace)+.58*gameLines*mark.y,.0,1.);
        vec3 painted=mix(chuteColor,foam,clamp(gameFoam*bubbles,.0,1.));
        painted*=lightLevel*(.83+.14*sun+.12*top);
        water=gamePaint(mix(water,painted,gameStyle*(.41+.49*max(.74*gameCells,geometry))));
      }
    }
  }
  if(styleId==2.){
    float silk=pow(clamp(.63*strand+.48*ripple+.17*curl,0.,1.),3.);
    vec3 iridescent=mix(vec3(.38,.18,.97),glow,smoothstep(.2,.72,broad+.26*flight));
    water=mix(water,iridescent,.27*emission);
    water+=emission*glow*(.31*silk+.17*white+.04*mist);
    water+=vec3(.26,.18,.54)*emission*(1.-flight)*smoothstep(.32,.78,broad);
    water+=vec3(1.,.82,.56)*emission*smoothstep(.75,.87,mist)*curl;
  }
  color=vec4(water*irradiance+bolt*vec3(.23,.34,.42),opacity);
}
`
export const mistVertex=view+`
${landingGLSL}
uniform float mist,flow,gravity,fallsHeight;
out vec3 vapor;
void main(){
  float id=float(gl_VertexID);
  float a=hash(vec2(id,31.)),b=hash(vec2(id,52.)),c=hash(vec2(id,72.));
  bool cloud=mod(id,5.)<1.;
  bool veil=mod(id,4.)<1.;
  bool side=mod(id,7.)<1.;
  float strength=flow*(1.+storm*.42);
  float flight=sqrt(2.*fallsHeight/gravity);
  float run=min(9.,2.47*strength*flight);
  float scale=side?.57:1.;
  float impact=clamp(sqrt(fallsHeight*gravity*.011*strength),.29,2.1);
  float peak=(.24+1.56*b*b)*scale*impact;
  float airtime=sqrt(8.*peak/gravity);
  float duration=veil?.86*flight:cloud?1./(.29+.22*b):airtime;
  float age=fract(t/duration+a*127.);
  vec3 p=vec3((side?-8.52:0.)+(a-.5)*(side?2.63:11.76)*(.56+.55*min(1.,strength)),.0,(side?23.6:26.)-run);
  if(!side&&!veil)p.z=landing(p.x,run).x;
  bool roller=detailedWater&&cloud&&!veil&&mod(id,3.)>0.;
  if(veil){
    float f=.14+.86*age;
    p.x+=.45*sin(21.*a+age*4.);
    p.y=fallsHeight*(1.-f*f);
    p.z+=run*(.93-(1.+.37*c)*f)-.52-.8*b;
  }else if(roller){
    // Impact ejecta roll up and out along the surface before collapsing.
    float radius=(.16+.64*c)*impact*scale;
    p.x*=side?1.:.74;
    p.y=.06+radius*4.*age*(1.-age);
    p.z-=.64+age*(1.18+1.38*b)*scale*impact;
    p.x+=(c-.5)*2.48*age;
  }else if(cloud){
    p.y=age*(1.4+3.3*b)*scale*impact;
    p.x+=(c-.5)*age*5.;
    p.z-=(1.8*c+age*2.9)*scale;
  }else{
    float elapsed=age*airtime;
    p.y=.04+.5*gravity*elapsed*(airtime-elapsed);
    p.x+=cos(52.*a)*elapsed*2.7;
    p.z-=elapsed*(1.3+c*3.1)*scale+.2;
  }
  p.xz+=age*wind*(.7+storm);
  gl_Position=project(p);
  gl_PointSize=clamp((cloud?1040.+1350.*b:16.+53.*b)/max(1.,distance(p,eye)),1.,cloud?154.:5.6);
  if(veil)gl_PointSize=clamp((cloud?421.+586.*b:23.+64.*b)/max(1.,distance(p,eye)),1.,cloud?74.:4.);
  float density=(veil?(cloud?.19:.96):(cloud?.13:.96))*smoothstep(0.,.15,age)*(1.-smoothstep(.38,.98,age));
  if(roller){
    gl_PointSize=clamp((686.+725.*age)*scale*impact/max(1.,distance(p,eye)),2.,92.);
    density=.31*smoothstep(.0,.15,age)*(1.-smoothstep(.24,.96,age));
  }
  vapor=vec3(density*mist*(.61+.49*impact),a,roller?2.:cloud?1.:0.);
}
`
export const mistFragment=view+`
in vec3 vapor;
out vec4 color;
void main(){
  vec2 uv=gl_PointCoord-.5;
  float fade=1.-smoothstep(.04,.49,length(uv));
  if(vapor.z>.5)fade*=.32+1.37*grain(uv*.46+vapor.y*2.+t*.064);
  if(vapor.z>1.5){
    float bubble=grain(uv*5.9+vapor.y*457.+vec2(.31*t,-.87*t));
    float foam=grain(uv*17.3+vapor.y*113.+bubble+.76*t);
    fade*=smoothstep(.27,.94,bubble*.61+foam*.54)*1.23;
  }
  vec3 tint=mix(vec3(.91,.98,1.),vec3(.19,.31,.48),night);
  if(detailedWater){
    tint*=mix(.53,1.,smoothstep(.0,.61,light.y))*(1.-.32*storm);
    fade*=vapor.z>.5?.68:.39*(1.-smoothstep(.18,.47,length(uv*vec2(1.3,.76))));
    if(styleId==2.){
      float spray=vapor.z>1.5?.36:vapor.z>.5?.69:.23;
      fade*=1.+filmGrade*spray;
    }
  }
  if(ink>0.){
    // Soft-edged scallops for vapor, short tapered marks for droplets.
    float shape;
    if(vapor.z>.5){
      float scallop=min(length(uv+vec2(.13,.04))-.21,length(uv-vec2(.12,-.02))-.19);
      scallop=min(scallop,length(uv-vec2(.0,.12))-.19);
      float puff=1.-smoothstep(-.032,.041,scallop);
      float edge=1.-smoothstep(.005,.035,abs(scallop+.012));
      shape=.48*puff+.23*edge+.14*fade;
    }else{
      uv.x+=.56*uv.y*(vapor.y-.5);
      shape=1.-smoothstep(.22,.47,length(uv*vec2(1.44+.65*uv.y,1.)));
    }
    fade=mix(fade,shape,ink);
    tint=mix(tint,vec3(.75,.98,1.),ink*.68*(1.-night));
  }
  fade*=mix(1.,vapor.z>.5?.79:1.23,gameFinish);
  if(styleId==2.)tint+=.48*glow*emission;
  color=vec4(tint*irradiance,min(1.,vapor.x*fade));
}
`
// A single point batch draws suspended pollen and short-lived firefly glints.
// They live in the environment. The water-only modes retain no visible insects.
export const moteVertex=view+`
out vec4 tint;
uniform float motes,habitat;
void main(){
  float id=float(gl_VertexID);
  float a=hash(vec2(id,31.)),b=hash(vec2(id,89.)),c=hash(vec2(id,1.3));
  float phase=id*76.+t*(.42+b*.64);
  bool magic=styleId==2.;
  float width=habitat==5.?35.:24.;
  float edge=habitat==4.?1.9:0.;
  vec3 p=vec3((a-.5)*width,.56+pow(b,1.8)*6.1,-5.+c*39.);
  p.x+=sin(phase*.61)*.86+sign(p.x)*edge;
  p.z+=.64*sin(phase*.32);
  p.y+=.34*sin(phase);
  float r=distance(eye,p);
  float pulse=pow(.5+.5*cos(phase*2.7),3.);
  float lit=max(magic?.84:0.,night);
  float fade=smoothstep(1.7,5.,r)*(1.-smoothstep(18.,39.,r));
  tint=vec4(magic?mix(glow,vec3(.96,.85,1.),b):mix(vec3(1.,.79,.37),vec3(.9,1.,.52),night),
    fade*pulse*motes*mix(.42,1.56,lit)*(1.-storm));
  gl_Position=project(p);
  gl_PointSize=clamp((41.+lit*187.)/max(1.,r),2.,34.);
}
`
export const moteFragment=`#version 300 es
precision highp float;
in vec4 tint;
out vec4 color;
void main(){
  float r=length(gl_PointCoord-.5);
  float energy=exp(-14.*r)*.51+1.-smoothstep(.014,.11,r);
  color=vec4(tint.rgb,min(.99,tint.a*energy));
}
`
