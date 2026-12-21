// All coordinates are directions in the world, including the reflection
// camera. Work in radiance so the same exposure controls apply to both.
export const sketchSky=`
float paintStep(float x,float softness){
  float w=max(softness,.6*fwidth(x));
  return smoothstep(-w,w,x);
}
float paintOval(vec2 p,vec2 centre,vec2 radius){
  vec2 q=(p-centre)/radius;
  return dot(q,q)-1.;
}

// Wrap an integer number of clusters around the horizon. The narrow
// bases and taller lobes share a silhouette, but the light catches
// individual scallops. Each candidate fits inside two adjacent cells.
vec2 paintBank(float bearing,float altitude,float layer,float lean,vec2 brush){
  float count=floor(mix(23.,10.,layer)/sqrt(cloudScale)+.5);
  float travel=cloudSpeed*t*(.00037+.00032*layer);
  float x=(bearing+travel*(wind.x+.16*wind.y))*count+.31*(1.-layer);
  float width=.55+.73*clouds+.11*storm;
  float height=mix(.081,.192,layer)*(.33+.67*cloudTower)*sqrt(cloudScale);
  if(cloudKind==1.)height*=.23;
  float baseline=mix(.025,.054,layer)+.03*storm;
  float u=floor(x+.5);
  vec2 shape=vec2(9.);
  for(int i=-1;i<=0;i++){
    float id=u+float(i);
    float key=mod(id,count)+37.*layer;
    vec3 r=fract((key+1.)*vec3(.618034,.754878,.436726)+vec3(.19,.12,.35));
    r=fract(r*(r.yzx+3.13));
    float base=baseline+(.021+.115*layer)*r.y;
    float vertical=height*(.29+1.19*r.z*r.z)*(.8+.7*clouds);
    float span=min(1.39,width*(.72+.53*r.x));
    vec2 p=vec2((x-id-.5+.126*(r.x-.5))/span,(altitude-base)/vertical);
    if(p.y<-.23||p.y>1.33)continue;
    float flipX=mix(-1.,1.,step(.35,r.y));
    // A wind-sheared crown leaning out over a broken, flat shelf.
    // Adjacent towers have independent shoulders, spurs and trailing tufts.
    p.x=(p.x-.123*p.y*wind.x)*flipX;
    p+=brush*vec2(.053,.109);
    float peak=.083+.184*r.y;
    float neck=.191+.239*r.x;
    float bed=paintOval(p,vec2(-.063,.012),vec2(.469,.097));
    float head=paintOval(p,vec2(peak,.371),vec2(.121+.034*r.x,.403+.097*r.z));
    float wing=paintOval(p,vec2(-.194,.155),vec2(.142,.153+.168*r.x));
    float toe=paintOval(p,vec2(-.334,.058),vec2(.103,.087+.092*r.y));
    float cap=paintOval(p,vec2(peak-.142,neck),vec2(.132,.194+.099*r.z));
    float cuff=paintOval(p,vec2(peak+.134,.15),vec2(.099,.186+.128*r.y));
    float ridge=paintOval(p,vec2(-.037,.213),vec2(.159,.196));
    float rim=min(min(bed,min(wing,head)),min(min(toe,ridge),min(cap,cuff)));
    if(layer>.5||detail>.7){
      // Carve the large arc into offset overlapping tufts. The last
      // sliver is detached, leaving a narrow gap under the trailing edge.
      float ear=paintOval(p,vec2(peak+.115,.41+.166*r.z),vec2(.082,.089+.093*r.y));
      float lip=paintOval(p,vec2(peak-.078,.637),vec2(.089,.135+.122*r.x));
      float spur=paintOval(p,vec2(-.103,.234+.124*r.z),vec2(.073,.092+.086*r.y));
      float wisp=paintOval(p,vec2(-.503,.16+.081*r.y),vec2(.064,.044));
      rim=min(rim,min(min(ear,lip),min(spur,wisp)));
    }
    rim=max(rim,(-.019-p.y-.034*p.x)*10.);
    // A second, lower scalloped contour makes a curved shadow plane
    // across the body. Its overhang points away from the light.
    float toward=lean*flipX;
    vec2 q=p+vec2(.105*toward,.116+.078*r.y);
    float cut=min(paintOval(q,vec2(peak,.336),vec2(.112,.329+.074*r.x)),
                  paintOval(q,vec2(-.196,.204),vec2(.149,.102+.12*r.x)));
    cut=min(cut,paintOval(q,vec2(peak-.147,neck-.04),vec2(.118,.187)));
    cut=min(cut,paintOval(q,vec2(peak+.089,.289),vec2(.081,.143)));
    float shadow=max(-cut,.637-3.65*p.y-.62*p.x*toward);
    float notch=paintOval(q,vec2(peak-.071,.45+.104*r.z),vec2(.086,.083));
    shadow=min(shadow,notch);
    // A taller neighbour can cast a shadow only inside its silhouette.
    float spill=smoothstep(-.05,.07,rim);
    shape=min(shape,vec2(rim,mix(-shadow,1.,spill)));
  }
  return shape;
}

vec3 drawnSky(vec3 ray){
  vec3 source=underFront();
  float d=length(ray-source),y=max(0.,ray.y),g=dusk();
  float opening=cloudOpening(d);
  float wet=rainCover();
  float overcast=max(storm*.79,.72*wet)+.21*smoothstep(.45,.88,clouds);
  // Offshore the ink slider also mixes the illustrated weather layer.
  // Preserve the lighter wash at the Toon setting and the full Anime deck
  // at maximum ink, including when the host only imports numeric controls.
  float weatherInk=offshore?smoothstep(.65,1.,ink):float(styleId==3.);
  if(weatherInk>0.){
    // Distinguish a still overcast from a windy blue sky and a rain front.
    float deck=smoothstep(.56,.84,clouds);
    overcast=mix(overcast,clamp(overcast+.44*deck*(1.-wet)-.31*storm*(1.-wet),.0,1.),weatherInk);
  }
  float soft=1.-cloudInk;
  vec3 key=sunColor*intensity*mix(vec3(1.,.96,.87),vec3(1.,.48,.19),g);
  key=mix(key,vec3(.28,.59,1.)*sunColor*intensity,night);
  key*=1.-.59*wet;
  vec3 low=mix(vec3(.34,.87,1.23),vec3(1.35,.36,.109),g);
  vec3 middle=mix(vec3(.076,.463,1.21),vec3(.67,.141,.214),g);
  vec3 high=skyTop*skyTop*vec3(.58,1.19,1.67);
  low=overcastTone(mix(low,vec3(.105,.17,.295),overcast),2.1);
  middle=overcastTone(mix(middle,vec3(.047,.068,.142),overcast),.91);
  high=overcastTone(mix(high,vec3(.017,.025,.063),overcast),.44);
  low=mix(low,vec3(.022,.086,.19),night);
  middle=mix(middle,vec3(.013,.023,.114),night);
  high=mix(high,vec3(.002,.004,.025)+skyTop*.009,night);

  // A wash underneath thin, antialiased horizontal pigment bands.
  float stepsY=(1.-exp(-3.82*y))*skyBands;
  float bands=(floor(stepsY)+paintStep(fract(stepsY)-.5,.09))/skyBands;
  float h=mix(stepsY/skyBands,bands,.47);
  vec3 sky=mix(low,middle,smoothstep(0.,.54,h));
  sky=mix(sky,high,smoothstep(.37,1.,h));
  float radius=sunSize*(.034+.009*night);
  float disc=paintStep(radius-d,.0005);
  float haloD=d/max(.019,radius);
  float ring=paintStep(1.62-haloD,.022)*.12+paintStep(2.36-haloD,.023)*.043;
  sky+=key*halo*(1.-.8*storm)*(ring+(.4+.56*g)*exp(-d*3.9)+bloom*exp(-d*9.));
  if(night>0.){
    // Sparse four-point stars, continuous on the dome even at its pole.
    vec2 fieldPos=ray.xz/(1.03+y)*91.;
    vec2 a=abs(fract(fieldPos)-.5);
    float seed=hash(floor(fieldPos));
    float size=.075+.132*smoothstep(.996,1.,seed);
    float crossD=max(a.x,a.y)+3.6*min(a.x,a.y);
    float star=paintStep(size-crossD,.007)*smoothstep(.94,.995,seed);
    sky+=vec3(.57,.86,1.)*star*stars*night*smoothstep(.018,.15,y)*(1.-wet);
  }
  vec2 along=normalize(source.xz+vec2(.00001,0.));
  vec2 side=vec2(along.y,-along.x);
  vec2 lunar=vec2(dot(ray.xz,side),dot(ray-source,vec3(-source.y*along.x,length(source.xz),-source.y*along.y)))/radius;
  float spots=min(length(lunar-vec2(.49,-.25))-.21,length(lunar-vec2(.18,-.43))-.105);
  spots=min(spots,length(lunar-vec2(-.61,.24))-.165);
  vec3 circle=mix(vec3(6.,5.4,3.3),vec3(2.,2.72,3.8)*(1.-.6*paintStep(-spots,.014)),night);
  sky+=disc*circle*sunColor*intensity*(1.-storm)*(1.-smoothstep(.12,.73,wet));

  if(clouds>0.&&cloudDepth>0.){
    vec2 drift=wind*t*cloudSpeed*(.0015+.0029*storm);
    vec2 slope=ray.xz/max(.12,.18+y);
    vec2 uv=slope*.152/cloudScale-drift;
    float wisp=grain(uv*vec2(.83,5.7)+.064*grain(uv*1.82+.44));
    float veil=paintStep(wisp-.752+.233*clouds,.033+.086*soft);
    float amount=smoothstep(0.,.21,clouds)*smoothstep(0.,.35,cloudDepth);
    amount*=mix(1.,.72+.28*smoothstep(.2,.46,clouds),weatherInk);
    vec3 lightPaint=mix(vec3(1.7,2.14,2.31),vec3(1.82,.534,.239),g);
    lightPaint=mix(lightPaint,vec3(.132,.207,.353),overcast);
    lightPaint=mix(lightPaint,vec3(.048,.102,.252),night);
    vec3 shadow=mix(vec3(.245,.529,.95),vec3(.257,.089,.223),g);
    shadow=overcastTone(mix(shadow,vec3(.031,.045,.107),overcast),.68);
    shadow=mix(shadow,vec3(.009,.016,.068),night);
    lightPaint*=.42+.58*sunColor*intensity;
    if(weatherInk>0.){
      float scud=paintStep(grain(uv*vec2(1.16,6.21)+.16*wisp)-.72,.03+.13*soft);
      float windBrush=smoothstep(.18,.56,storm)*(1.-wet);
      sky=mix(sky,lightPaint,.59*windBrush*scud*amount*smoothstep(.12,.39,y)*weatherInk);
      float deck=smoothstep(.54,.86,clouds)*(1.-.53*wet);
      sky=mix(sky,mix(shadow,lightPaint,.47+.27*veil),deck*amount*.68*weatherInk);
    }
    sky=mix(sky,lightPaint,veil*amount*(.12+.24*clouds)*smoothstep(.1,.28,y));
    // A lower, wind-sheared deck fills the large openings between
    // the painted towers in rain, while retaining a sharp shadow plane.
    if(wet>0.){
      float plume=grain(uv*vec2(1.27,1.71)+wisp*.18);
      float mass=plume+.24*wisp+.13*grain(uv*4.6+plume*.16);
      float lower=paintStep(mass-.82+.31*wet,.042+.12*soft);
      float shelf=paintStep(mass-.93+.33*wet,.031+.17*soft);
      vec3 under=mix(lightPaint,shadow,.42+.48*shelf);
      sky=mix(sky,under,wet*amount*smoothstep(.02,.15,y)*(.52+.42*lower));
    }
    if(y<.92){
      float bearing=atan(ray.x,ray.z)*.15915494;
      vec2 brush=vec2(grain(uv*1.94),grain(uv*4.14+.37))-.5;
      float lean=dot(ray.xz,side)*-1.;
      for(int i=0;i<2;i++){
        float layer=float(i);
        vec2 form=paintBank(bearing,y,layer,lean,brush);
        float opacity=paintStep(-form.x,.014+.22*soft);
        float shade=paintStep(-form.y,.025+.32*soft);
        float silver=paintStep(form.x+.157,.032+.15*soft);
        float under=paintStep(-form.y-.46,.034+.26*soft);
        vec3 body=mix(lightPaint,shadow,(.68*shade+.32*under)*(.67+.33*cloudInk));
        body+=key*silver*(.16+.87*opening+.21*g)*(1.-.62*storm);
        body+=key*opening*(.056+.218*g+.12*storm);
        body=mix(body,low,.28-.23*layer);
        float gap=1.-(.86-.54*storm)*(1.-wet)*exp(-d*d*62.);
        opacity*=amount*gap*smoothstep(.002,.024,y)*(1.-smoothstep(.72,.89,y));
        opacity*=min(1.,cloudDepth*(.83+.27*layer));
        sky=mix(sky,body,opacity);
      }
    }
  }
  if(bolt>.001){
    float dx=dot(ray.xz,side);
    float kink=abs(fract(y*14.+.11)-.5);
    float path=dx-dischargeOffset()-.146*y+.077*kink-.026*abs(fract(48.*y)-.5);
    float trace=min(abs(path),abs(path+.72*max(.0,.176-y))+.001);
    float flash=paintStep(.0017-trace,.00025)+.29*exp(-trace*119.);
    flash*=smoothstep(.001,.03,y)*(1.-smoothstep(.214,.316,y))*max(0.,dot(ray,source));
    sky+=vec3(.58,.76,1.14)*bolt*(5.3*flash+.042+.48*opening);
  }
  return mix(sky,mistLight(max(0.,dot(ray,source))),min(.85,.78*haze+.42*storm*mist)*exp(-21.*y*frontShape.w));
}
`
