// Optional illustration in display space. The existing reflection and hull
// passes supply occlusion, wake history and the local sky at this viewpoint.
export const gameWater=`
// Measure the gaps between three nearby wavelets. The first gap traces
// a caustic. A small second gap thickens just the joints where rays meet.
vec3 cellLight(vec2 p,float clock,float mist){
  vec2 spin=vec2(cos(.51*clock),sin(.51*clock));
  vec2 grid=floor(p),local=fract(p)-.5;
  float a=4.,b=4.,c=4.,cluster=0.;
  for(int row=-1;row<=1;row++)for(int i=-1;i<=1;i++){
    vec2 delta=vec2(i,row);
    vec2 seed=gameSeed(grid+delta)-.5;
    vec2 drift=mat2(spin.x,spin.y,-spin.y,spin.x)*seed;
    vec2 to=delta+.63*seed+.19*drift-local;
    float d=dot(to,to);
    float lobe=max(.0,1.-1.56*d);
    cluster+=lobe*lobe*lobe;
    float next=max(a,d);
    a=min(a,d);
    c=min(c,max(b,next));
    b=min(b,next);
  }
  float corner=1.-smoothstep(.0,.31,c-b);
  float rounded=smoothstep(.68,1.,gameCells);
  float gap=b-a-.072*corner*corner;
  float scallop=cluster-.13-.15*mist;
  gap=mix(gap,scallop,rounded);
  float width=.009+.008*mist+rounded*.034;
  float aa=clamp(.61*fwidth(gap),.003,.24);
  float ribbon=(1.-smoothstep(width-aa,width+aa,gap))*min(1.,width/aa);
  float soft=1.-smoothstep(.0,.067+width,gap);
  float focus=1.-smoothstep(.06,.37,a);
  return vec3(ribbon,soft,focus);
}

// Shared heights at the corners keep the two slopes on either side of
// a fold related. Only the lighting normal is faceted, not the wave mesh.
float vertexSwell(vec2 lattice,float clock){
  vec2 p=vec2(lattice.x+.5*lattice.y,.866025*lattice.y);
  vec2 seed=gameSeed(lattice);
  return .29*sin(dot(p,vec2(.95,1.52))-.93*clock)
        +.21*cos(dot(p,vec2(-1.67,1.06))+1.19*clock)
        +.13*sin(dot(p,vec2(2.12,-.38))+.74*clock)
        +.18*sin(6.28*seed.x+clock*(.61+.54*seed.y));
}
float triangleLight(vec2 p,float clock){
  mat2 axis=mat2(.944,.33,-.33,.944);
  p=axis*p;
  p+=.049*sin(p.yx*1.29+clock*vec2(.32,-.26));
  vec2 lattice=vec2(p.x-.57735*p.y,1.1547*p.y);
  float top=step(1.,dot(fract(lattice),vec2(1.)));
  vec2 base=floor(lattice)+top;
  float signX=1.-2.*top;
  float h=vertexSwell(base,clock);
  vec2 slope=vec2(vertexSwell(base+vec2(signX,0.),clock),
                  vertexSwell(base+vec2(0.,signX),clock))-h;
  slope.y=(slope.y-.5*slope.x)*1.1547;
  vec2 source=plain?vec2(.6,.8):normalize(light.xz+vec2(.0001));
  return -signX*(dot(slope,axis*source)+.13*sign(source.y));
}

// Four-point flares face the viewer, but their centers ride the water.
// Their brightness falls with incidence, cloud cover and projected size.
float gameStar(vec2 p,float clock,vec3 v,float face,float lod){
  vec2 cell=p*.54+vec2(.42,.67);
  vec2 seed=gameSeed(floor(cell));
  vec2 d=fract(cell)-.5-.62*(seed-.5);
  vec2 side=rightAxis.xz;
  vec2 coord=vec2(dot(d,side),dot(d,vec2(-side.y,side.x)));
  coord.y*=max(.37,v.y);
  vec2 s=abs(coord);
  float phase=.5+.5*sin(clock*(1.69+.64*seed.y)+31.7*seed.x);
  float pulse=smoothstep(.62,.99,phase+.052*(face-.5));
  float radius=(.026+.063*pulse)*sqrt(glintSize);
  float ray=s.x+s.y+158.*s.x*s.y;
  float halo=1.-smoothstep(0.,radius*1.22,length(s));
  float core=1.-smoothstep(.65*radius,radius,ray);
  coord.y+=coord.x*(seed.x-.5)*.46;
  float dash=1.-smoothstep(.56*radius,radius,length(vec2(.7,5.8)*coord));
  return pulse*lod*(mix(core,dash,step(.41,seed.y))+halo*halo*.43);
}

vec3 gameSurface(vec3 shaded,vec2 uv,vec3 v,vec3 normal,float distanceM,
  float clarityMix,float depthM,float bank,float white,float mirrorAmount,float shine,float sun,Medium medium){
  // In metres on the moving parcel. Slowly shearing the isolines keeps
  // their junctions opening and closing, even at very low wave heights.
  vec2 tilt=vec2(tangentX.y,tangentZ.y);
  float clock=t*rippleSpeed*sqrt(1./gameScale);
  vec2 q=(uv+.27*tilt)/gameScale-.081*clock*wind;
  vec2 pixel=fwidth(q);
  float footprint=length(pixel);
  float detailFade=1.-smoothstep(.07,.55,footprint);
  float curves=0., fleck=0., roll=0.;
  if(gameLines>0.||foam>0.){
    vec2 bend=.46*sin(q.yx*vec2(1.12,.87)+vec2(.44,-.35)*clock)
             +.23*cos(mat2(.86,1.51,-1.33,.95)*q+vec2(-.37,.25)*clock);
    vec2 f=q+bend;
    vec3 wave=sin(vec3(dot(f,vec2(2.03,.39)),dot(f,vec2(-.18,2.6)),dot(f,vec2(1.62,-1.92)))+clock*vec3(.27,-.29,.15));
    float flow=dot(wave,vec3(.48,.39,.28));
    float aa=clamp(.62*fwidth(flow),.004,.31);
    float w=.018+.014*gameLines;
    float ribbon=(1.-smoothstep(max(.0,w-aa),w+aa,abs(flow-.085)))*min(1.,w/aa);
    float wisp=smoothstep(-.54,.48,wave.z-.34*wave.x);
    curves=ribbon*(.24+.76*wisp)*detailFade;
    float cap=wave.y+.22*wave.z+.85*normal.z+.35*tilt.x;
    float tick=brushEdge(cap,1.09)-brushEdge(cap,1.18);
    fleck=tick*smoothstep(.16,.78,wave.x)*detailFade;
    roll=flow*detailFade;
  }
  float shallow=pow(max(.0001,clamp(clarityMix,0.,1.)),gameDepth);
  float grazing=pow(1.-clamp(v.y,0.,1.),3.);
  float bankFade=clamp(bank,0.,1.);
  vec3 lagoon=mix(deep,gameTint,.61+.23*shallow);
  lagoon=mix(lagoon,shoal,.62*shallow);
  vec3 turquoise=dyeWater(mix(lagoon,gameTint,.46*grazing));
  // The refracted bed remains visible through the warm inner fringe.
  float floorLight=1.-smoothstep(.06,1.36,depthM);
  if(!externalLight&&areaId!=3.)turquoise=mix(turquoise,vec3(.97,.86,.57),floorLight*.62*shallow);
  float plane=dot(tilt,vec2(.42,-.81))+.38*pos.y+.09*roll;
  float face=smoothstep(-.18,.25,plane);
  float sunFace=smoothstep(.11,.25,plane);
  vec3 tint=mix(vec3(.77,.9,1.),vec3(1.06,1.08,1.),face);
  float daylight=plain?1.:clamp(.55+.5*intensity,.44,1.32);
  float grey=plain?0.:max(max(storm,.71*rain),.73*smoothstep(.56,1.,clouds));
  vec3 lightMix=mix(vec3(1.),vec3(1.,.73,.62),dusk());
  lightMix=mix(lightMix,vec3(.28,.44,.68),night);
  float coastal=smoothstep(.0,.65,gameCells);
  float fill=mix(.67,.87,coastal);
  lightMix*=daylight*mix(fill,1.,sun)*(1.-.36*grey)*irradiance;
  if(!plain)lightMix*=mix(vec3(1.),sunColor,.26*sun);
  lightMix+=bolt*vec3(.13,.21,.29);
  vec3 body=(turquoise*tint+.053*sunFace*shoal)*lightMix;
  float reflectance=clamp(mirrorAmount,0.,1.);
  float reflected=plain?0.:.09+.25*reflectance+.17*shallow+.18*float(externalLight);
  float motif=max(coastal,max(gameFacets,gamePixel));
  float cartoon=smoothstep(.68,1.,gameCells);
  float stars=0.,crest=0.,lines=curves*.65;
  float grainShade=0.;
  if(motif>0.){
    // Use local water thickness in metres, with a little refracted color
    // from the main pass. Only flat, bottomless oceans use distance scatter.
    float visibility=exp(-max(.0,depthM)*gameDepth*1.36/clarity);
    float depthTone=.82*visibility+.18*shallow;
    if(offshore&&!shelf&&!hasDepthMap){
      float scatter=exp(-.031*distanceM)*(1.-grazing);
      depthTone+=min(.58,.57*scatter/gameDepth)*(1.-depthTone);
    }
    float ripple=clamp(.5*roll+.49*plane+.24*normal.z,-.62,.62);
    depthTone=clamp(depthTone+.104*ripple,.0,1.);
    // Three editable pigment stops. Retain the submerged terrain and the
    // contact shadow supplied by the environment or by the host project.
    float reach=smoothstep(.01,.55,depthTone);
    float nearBed=smoothstep(.42,.91,depthTone);
    vec3 blue=dyeWater(mix(mix(deep,gameTint,reach),shoal,nearBed));
    float sand=0.;
    if(!externalLight&&areaId!=3.){
      sand=(1.-smoothstep(.05,2.3,depthM*gameDepth))*visibility;
      if(shelf||hasDepthMap)sand*=shoreTransparency;
      blue=mix(blue,vec3(1.,.94,.58),sand*.64);
    }
    blue*=mix(vec3(.79,.89,.98),vec3(1.05,1.11,1.02),face);
    blue+=gameTint*(.092*ripple+.052*sunFace);
    vec2 waterPos=uv/gameScale;
    if(gameCells>0.){
      vec2 bend=.21*sin(q.yx*2.13+vec2(.51,-.41)*clock)
               +.112*cos(mat2(1.53,-1.83,1.71,1.33)*q+clock*.38)
               +.33*sin(mat2(.61,.72,-.79,.28)*q+clock*vec2(-.17,.23));
      vec2 flow=q+.34*tilt+bend;
      vec4 wash=texture(field,flow*.053+wind*clock*.014);
      float mist=wash.a;
      vec3 net=cellLight(mat2(.51,.31,-.31,.51)*flow,clock,mist);
      float veins=(.21+.79*smoothstep(.22,.78,mist+.21*ripple))*(.34+.66*depthTone);
      float ribbon=net.x*(.64+.21*nearBed)+net.y*.13;
      float glimmer=detailFade*mix(veins*ribbon,(.15+.15*mist)*net.x,cartoon);
      lines=mix(lines,glimmer,coastal);
      // Light gathers on one side of the contour, with dark centers to
      // suggest water volume. Rounded foam uses broader, opaque plates.
      blue*=1.+detailFade*coastal*(.043*net.y-.065*net.z+.14*(mist-.48));
      blue+=detailFade*coastal*vec3(.0,.065,.093)*(.45+net.y-.45*net.z);
      blue+=coastal*detailFade*caustics*gameLines*(.014+.048*nearBed)*net.y;
      float plate=brushEdge(roll-.52*net.z+.17*face,.07);
      blue+=cartoon*(.14*plate-.056)*gameTint;
      // Under-surface light bends with a different parallax to the mobile
      // contours. Leave this sand pass out of host and tank materials.
      if(!externalLight&&areaId!=3.){
        vec3 ray=refract(-v,normal,ior==1.333?.75:1./ior);
        vec2 bed=pos.xz+ray.xz*(depthM/max(.35,-ray.y));
        vec4 sediment=texture(field,bed*.147+.081*normal.xz+.017*wind*clock);
        float comb=sin(dot(bed,vec2(11.,7.))+5.82*sediment.a);
        float lightPool=caustics*(.19*sediment.b+.12*wash.b);
        float relief=.24*(sediment.a-.5)+.034*comb;
        float path=max(sand,.63*nearBed)*coastal*detailFade*(1.-cartoon);
        blue+=path*(vec3(.95,.87,.48)*(lightPool+relief)-vec3(.03,.03,.085));
      }
      grainShade=net.y*coastal*detailFade;
    }
    if(gameFacets>0.){
      float tri=triangleLight(waterPos*1.31+.09*tilt,clock);
      float visible=gameFacets*(1.-smoothstep(.12,.94,footprint));
      blue*=1.+visible*tri*.65;
      blue+=visible*.19*max(tri,0.);
      crest+=visible*(.19+.55*gameLines)*smoothstep(.43,.61,tri);
      lines*=1.-gameFacets;
    }
    if(gamePixel>0.){
      // Snap material coordinates rather than the final framebuffer, so
      // dry geometry and UI stay sharp. Only this pattern runs at 10 Hz.
      float tick=floor(clock*10.)*.1;
      vec2 block=floor(waterPos*10.);
      vec2 grid=block*.1+.07;
      float stroke=.52*sin(grid.y*3.7+1.23*sin(grid.x*1.27)+tick)
                  +.31*sin(grid.x*.98-grid.y*4.9+.53*tick)
                  +.22*cos(grid.y*9.21+.91*cos(grid.x*1.83-tick));
      float visible=gamePixel*(1.-smoothstep(.054,.32,footprint));
      float level=floor(clamp(4.*depthTone+.83*stroke,.0,3.));
      vec3 tile=dyeWater(mix(mix(deep,gameTint,min(1.,.53*level)),shoal,max(.0,level-2.)));
      tile+=gameLines*(.094*step(.19,stroke)+.21*step(.58,stroke));
      tile=mix(tile,vec3(.97,.89,.56),sand*.55);
      blue=mix(blue,tile,visible);
      lines=mix(lines,step(.77,stroke)*.73,gamePixel*detailFade);
      vec2 cell=vec2(23.,17.);
      vec2 seed=gameSeed(floor(block/cell));
      vec2 star=abs(mod(block,cell)-floor(seed*(cell-6.))-3.);
      float blink=sin(tick*3.8+seed.x*12.);
      stars=visible*step(min(star.x,star.y),.01)*step(max(star.x,star.y),blink*2.65);
      bankFade=mix(bankFade,step(.31,bankFade+.15*stroke)*step(.05,bankFade),visible);
    }
    body=mix(body,blue*lightMix,motif);
    reflected=mix(reflected,plain?0.:(.06+.31*reflectance+.11*sand+.24*float(externalLight))*(1.-.59*gamePixel),motif);
  }
  if(offshore){
    float value=dot(body,vec3(.2126,.7152,.0722));
    body=mix(vec3(value),body,mix(1.,waterChroma,.72));
    body=max(vec3(.0),((body-.32)*mix(1.,waterContrast,.64)+.32)*sqrt(exposure));
  }
  // Matte low-poly and pixel water reflect through their own angular
  // patches and square flares. Keep wake, contact and atmospheric shading.
#ifdef UNDAVELL_MATTE
  const float mirrorWeight=0.;
#else
  float mirrorWeight=1.-max(gamePixel,gameFacets);
#endif
  reflected*=mirrorWeight;
  fleck*=mirrorWeight;
#ifdef UNDAVELL_MATTE
  vec3 result=filterBody(body,medium);
#else
  vec3 result=mix(filterBody(body,medium),clamp(shaded,.0,1.),reflected);
#endif
  result=mix(result,vec3(dot(result,vec3(.24,.64,.12))),.45*grey);
  vec3 pearl=foamTint*mix(lightMix,vec3(1.),.11);
  result=mix(result,pearl,clamp(lines*gameLines,.0,1.));
  float sparkle=(1.-.94*motif)*fleck*glitter*shimmer*(.41+.53*face)*sun;
  float bright=mirrorWeight*clamp(shine*.59,0.,1.);
  float lightTick=plain?0.:(1.-.86*grey)*(.64*sparkle+.19*bright+.41*brushEdge(bright,.46)+crest);
  if(!plain&&gameSparkle>0.){
    if(mirrorWeight>0.)stars+=mirrorWeight*gameStar(q-.27*tilt/gameScale,clock,v,face,detailFade);
    float direct=1.-smoothstep(.21,.8,max(rain,grey));
    float shineMask=gameSparkle*(.47+.53*sun)*direct*(1.-.84*night)*glitter*shimmer*intensity;
    lightTick+=shineMask*(1.44*stars+.42*fleck*grainShade);
  }
  // Retain thin, broken filaments outside the solid edge. Wet crests,
  // impacts and propeller wash are evaluated on the same frame as the hull.
  float lace=bankFade+.14*roll+motif*bankFade*(.36*grainShade+.24*roll);
  float foamRim=brushEdge(lace,.56)+.64*(brushEdge(lace,.14)-brushEdge(lace,.22))*smoothstep(.0,.1,bankFade);
  float line=foamRim*smoothstep(.0,.18,foam);
  if(coastal>0.){
    // Broken inner threads follow the same retreating shoreline.
    vec4 fluff=texture(field,(q*.41+.036*clock*wind)/foamScale+.18*normal.xz);
    float churn=fluff.a+.32*fluff.b+.14*roll;
    float froth=lace+(churn-.59)*.48;
    float solid=brushEdge(froth,.61-.24*cartoon)*(.6+.4*brushEdge(churn,.48));
    float inner=(brushEdge(froth,.32)-brushEdge(froth,.41))*brushEdge(churn,.5);
    float bits=brushEdge(churn,.66)*smoothstep(.74,.97,fluff.b);
    float edge=(solid+inner+bits)*smoothstep(.01,.2,bankFade);
    line=mix(line,edge*smoothstep(.0,.16,foam),coastal);
  }
  float spray=smoothstep(.09,.46,white+.095*roll)*.67+.21*min(1.,white);
  float accent=max(gameFoam*line,min(1.-.16*coastal,gameFoam*spray));
  accent=bubbleEdge(accent)*foamCover;
  lightTick=limitGlint(lightTick);
  vec3 highlight=mix(pearl,pearl*glintTint,smoothstep(.0,.16,lightTick-accent));
  result=mix(result,highlight,clamp(max(lightTick,accent),0.,1.));
  if(offshore)result*=mix(vec3(1.),mix(vec3(.02),vec3(1.),nightLift),night);
  float hazeMix=plain?0.:smoothstep(38.,300.,distanceM)*(.43+.38*haze);
  // Game replaces the underlying shaded surface with a paint palette.
  // Carry the relative mist column into that palette's own aerial fade.
  if(offshore&&!externalLight&&mist>0.&&frontShape.w!=1.){
    float column=mistColumn(pos.y,.061*frontShape.w)/max(.001,mistColumn(pos.y,.061));
    hazeMix*=mix(1.,min(column,3.),min(1.,mist));
  }
  result=mix(result,horizon(.16),min(1.,hazeMix));
#ifdef UNDAVELL_MATTE
  return result;
#else
  return mix(shaded,result,gameStyle);
#endif
}
`
