import {rampGLSL} from './ramp.js'
import {view,waveSurface,causticGLSL} from './optics.js'
import {mediumGLSL} from './passage.js'

// The edge samples match the surface grid, including the last point of each row.
// Faces share the displacement function with the top to keep the waterline sealed.
export function shell(cols,rows){
  const vertices=[],indices=[]
  function pair(a,b,normal,i){
    const k=vertices.length/6
    vertices.push(...a,...normal,...b,...normal)
    if(i)indices.push(k-2,k-1,k,k,k-1,k+1)
  }
  for(const sign of [-1,1]){
    for(let i=0;i<=cols;i++){
      const x=i/cols-.5
      pair([x,0,sign*.5],[x,1,sign*.5],[0,0,sign],i)
    }
    for(let i=0;i<=rows;i++){
      const z=i/rows-.5
      pair([sign*.5,0,z],[sign*.5,1,z],[sign,0,0],i)
    }
  }
  for(let i=0;i<2;i++)pair([i-.5,0,-.5],[i-.5,0,.5],[0,-1,0],i)
  return {vertices:new Float32Array(vertices),indices:new Uint32Array(indices)}
}

export const wallVertex=waveSurface+`
layout(location=0) in vec3 pos;
layout(location=1) in vec3 attr;
uniform float bedDepth;
out vec3 world,face;
out float surfaceY;
#ifdef TANK_REFRACTION
out vec3 wallClip;
#endif
void main(){
  vec2 uv=pos.xz*vec2(width,areaLength)+vec2(centerX,centerZ);
  vec3 p,tx,tz;
  float compression;
  displace(uv,p,tx,tz,compression);
  surfaceY=p.y;
  world=vec3(uv.x,mix(-bedDepth,p.y,pos.y),uv.y);
  face=attr;
  gl_Position=project(world);
#ifdef TANK_REFRACTION
  wallClip=gl_Position.xyw;
#endif
}
`

export const wallFragment=view+rampGLSL+`
uniform float reflection;
`+mediumGLSL+`
in vec3 world,face;
in float surfaceY;
#ifdef TANK_REFRACTION
in vec3 wallClip;
uniform sampler2D tankImage;
uniform float tankRefraction;
#endif
uniform vec3 waterTint,shoal,deep,foamTint;
uniform bool tankLife;
uniform float bedDepth,width,areaLength,centerX,centerZ,transmission,bubbles,shafts,caustics,clarity;
uniform float foam,brushScale,brushFlow,paintBreaks,detail;
uniform float tankFade,bubbleSize,bubbleSpeed,marbling;
uniform float areaId,habitat,windResponse,rainImpact;
${causticGLSL}
out vec4 color;
float dust(vec2 point,float seed){
  vec2 cell=point*vec2(4.,2.8);
  float lane=hash(vec2(floor(cell.x),seed));
  float clock=t*bubbleSpeed;
  cell.y-=clock*(.29+lane*.8)/bubbleSize;
  vec2 id=floor(cell);
  float q=hash(id+seed);
  vec2 local=fract(cell)-.5;
  local.x+=.18*sin(q*310.+clock*.97)+.21*(lane-.5);
  local.y=local.y*1.4+.3*(q-.5);
  float r=.017+.049*pow(q,4.);
  float aa=clamp(fwidth(local.y)*.4,.008,.08);
  float d=length(local);
  float line=1.-smoothstep(.0,aa+.22*r,abs(d-r));
  float shine=1.-smoothstep(.0,aa+.65*r,length(local-vec2(-.36,.47)*r));
  return step(.37,q)*(.42*line+.8*shine)*(.47+q*.53);
}

// A few near bubbles, in wall-local metres. Give each rising column a
// different velocity and keep the outline inside its moving grid cell.
float pearls(vec2 p){
  float lane=hash(vec2(floor(p.x),26.));
  p.y-=t*(.17+.24*lane)+lane*7.;
  float q=hash(floor(p)+12.);
  vec2 v=fract(p)-.5;
  v.x+=.14*sin(24.*q+t*1.24)+.37*(lane-.5);
  v.y+=.37*(q-.5);
  float size=.036+.087*lane*lane;
  float aa=clamp(max(fwidth(p.x),fwidth(p.y))*.6,.002,.12);
  float edge=1.-smoothstep(.12*size,.23*size+aa,abs(length(v)-size));
  float glint=1.-smoothstep(.21*size,.37*size+aa,length(v-vec2(-.41,.46)*size));
  float fade=1.-smoothstep(.5*size,1.62*size,aa);
  return step(.64,q)*fade*max(glint,edge*clamp(.53+.37*v.y/size,.23,.88));
}
void main(){
  vec3 ray=normalize(world-eye);
  if(dot(face,ray)>=0.)discard;
  vec3 local=world-vec3(centerX,-bedDepth*.5,centerZ);
  vec3 halfSize=.5*vec3(width,bedDepth,areaLength);
  vec3 dir=refract(ray,face,ior==1.333?.751:1./ior);
  vec3 exit=(halfSize-sign(dir)*local)/max(vec3(.0001),abs(dir));
  float path=max(.0,min(exit.x,min(exit.y,exit.z)));
  vec3 through=local+dir*path;
  float below=max(.0,surfaceY-world.y);
  waterPigment(below,surfaceY,face,-ray);
  float h=clamp(below/max(.001,bedDepth+surfaceY),0.,1.);
  // The lower glass pane has two horizontal axes. Use its distance
  // to the rim for the bevel, so the whole base cannot light up as a seam.
  bool underside=face.y<-.5;
  float floorY=underside?max(.0,halfSize.z-abs(local.z)):max(.0,bedDepth+world.y);
  float side=abs(face.x);
  float u=mix(local.x,local.z,side);
  float span=mix(width,areaLength,side);
  vec2 uv=underside?local.xz:vec2(u,world.y);
  float slope=dot(light.xz,mix(vec2(1.,0.),vec2(0.,1.),side));
  float shade=.85+.15*dot(face,light)-.085*side;
  float attenuation=exp(-(.73*below+.21*path)/max(.5,clarity));
  vec3 body=mix(deep*.74,mix(waterTint,shoal,.49),attenuation);
  body=dyeWater(mix(body,deep,.66*pow(h,1.34)));
  vec2 beam=underside?uv:vec2(u+.42*slope*below,.17*below);
  float noise=grain(vec2(.072,.1)*beam+vec2(.015*t,.31));
  float rayA=grain(beam*vec2(.48,.04)-vec2(.026*t,0.));
  float rayB=grain(beam*vec2(.134,.087)+vec2(.019*t,.66));
  float rays=pow(max(0.,.64*rayA+.75*rayB+.54*noise-.42),3.);
  body+=vec3(.31,.59,.63)*rays*shafts*exp(-below*.39);
  vec2 lookup=through.xz*.129;
  vec2 shift=texture(field,uv*.04+t*.014).rg-.5;
  float net=texture(field,lookup+shift*.06+.013*t).b+texture(field,lookup.yx*1.3-shift*.04-.018*t).b;
  float bed=1.-smoothstep(.0,.035,max(.0,through.y+halfSize.y));
  float focus=(tankLife?.22:.84)*bed+.35*exp(-floorY*1.9);
  if(detailedWater){
    vec3 hit=world+path*dir;
    float footprint=max(length(dFdx(hit)),length(dFdy(hit)));
    float pattern=focusLight(hit,submergedSun(),footprint);
    float sun=smoothstep(-.025,.32,light.y)*intensity;
    float caustic=mix(.26*net*net*caustics,pattern,bed);
    body+=mix(waterTint,vec3(1.),.67)*caustic*focus*.71*sun;
    body+=.15*waterTint*bed*attenuation;
    float grazing=waterFresnel(clamp(dot(-ray,face),0.,1.),1.);
    body+=glintTint*reflection*min(.21,.46*grazing)*(.32+.43*shade+.25*noise);
  }else{
    body+=mix(waterTint,vec3(1.),.57)*net*net*caustics*focus*.58;
    body+=.19*waterTint*bed;
  }
  float edge=abs(span*.5-abs(u));
  float inner=min(halfSize.x-abs(through.x),halfSize.z-abs(through.z));
  if(!tankLife)body+=vec3(.24,.44,.45)*exp(-abs(inner)*18.)*bed;
  float ribbon=exp(-below*10.);
  float crest=exp(-below*64.);
  float ripple=texture(field,vec2(u*.26,below*1.6)+shift*.143-.044*t).b;
  body+=vec3(.44,.69,.67)*glintTint*limitGlint(ribbon*(.24+.87*ripple)+.82*crest);
  body*=shade*(1.-.36*storm)*(1.-.73*night)*irradiance;
  float seam=.82*exp(-edge*41.)+.59*exp(-floorY*39.);
  if(detailedWater){
    // Filter the two glass edges and a narrow meniscus in metres. The
    // silhouette stays continuous as the projected pane becomes smaller.
    float pixel=clamp(fwidth(u)+fwidth(uv.y),.003,.19);
    float lip=1.-smoothstep(.006,.024+pixel,below);
    float bevel=1.-smoothstep(.009,.032+pixel,min(edge,floorY));
    float inset=1.-smoothstep(.007,.017+pixel,abs(edge-.058));
    float fres=waterFresnel(clamp(dot(face,-ray),0.,1.),1.);
    float room=reflection*(.52+.48*shade)*(.92-.67*night);
    seam=mix(seam,.67*lip+.82*bevel+.25*inset,.68);
    body+=room*glintTint*(.13*lip+.19*bevel+.55*fres)*(.76+.19*noise);
    if(styleId==2.){
      float focus=smoothstep(.42,.92,.44*noise+.56*ripple);
      float caustic=exp(-below*3.2)*(.35+.65*focus);
      float contour=exp(-abs(edge-.092)*13.)*(.42+.58*attenuation);
      // A wide vertical softbox on the glass, with a moving line of
      // concentrated light immediately under the refracting waterline.
      vec3 reflected=reflect(ray,face);
      float panel=dot(reflected,normalize(vec3(.62,.23,-.75)));
      float strip=exp(-32.*abs(panel-.86))*(.35+.65*(1.-h));
      float line=exp(-abs(below-.078-.048*ripple)*24.);
      float focusBand=smoothstep(.54,.91,.72*ripple+.28*noise);
      vec3 sheen=vec3(.54,.86,1.)*(.49*caustic+.24*contour+.3*fres*noise+.16*strip);
      sheen+=glintTint*(.49*line+.32*lip)*(.43+.72*focusBand);
      body+=filmGrade*room*sheen*intensity;
      body+=filmGrade*shafts*attenuation*vec3(.055,.24,.29)*rays*(1.-h);
    }
    // The far corner and the base are visible along the bent ray.
    float farEdge=min(halfSize.x-abs(through.x),halfSize.z-abs(through.z));
    float line=1.-smoothstep(.006,.031+pixel,abs(max(farEdge,through.y+halfSize.y)));
    if(!tankLife)body+=room*waterTint*line*.42*attenuation;
  }
  body+=vec3(.40,.76,.74)*seam;
  if(styleId==2.)body+=glow*emission*(.24*attenuation+.32*ribbon+.12*net);
  if(gameFinish>0.)body+=gameFinish*vec3(.09,.21,.22)*(ribbon+net*net*.24)*attenuation*(1.-night);
  if(gameStyle>0.){
    vec3 bright=dyeWater(mix(deep,shoal,.19+.8*attenuation))+.42*net*caustics*focus;
    bright+=foamTint*(.65*bubbleEdge(ribbon)*foamCover+.31*seam);
    vec2 mark=waterMark(vec2(u,below-.11*t),t);
    float graphic=max(gamePixel,gameFacets);
    float tone=clamp(.93*h+.31*(.5-mark.x),.0,1.);
    tone=mix(tone,.2*floor(tone*5.+.48),graphic);
    vec3 paint=mix(shoal,gameTint,smoothstep(.0,.45,tone));
    paint=mix(paint,deep,smoothstep(.31,1.,tone));
    float glimmer=mark.y*(.15+.36*ribbon)*gameLines*caustics;
    paint+=foamTint*(glimmer+.61*step(.55,ribbon)*foamCover+.23*seam);
    bright=mix(bright,paint,.27+.68*max(.69*gameCells,graphic));
    body=gamePaint(mix(body,bright*shade*(1.-.68*night)*(1.-.41*storm)*irradiance,(.72+.23*graphic)*gameStyle));
  }
  float accents=0.;
  if(ink>0.){
    // Break up the colour planes with waves from the actual top edge.
    // Different optical paths across the short and long faces keep the
    // cutaway legible even when looking nearly square-on to a wall.
    float depth=clamp(h*.71+(1.-attenuation)*.35+(noise-.45)*.46+(rayB-.45)*.23
      +.055*surfaceY-.12*(rayA-.5),0.,1.);
    float level=depth*steps;
    float soft=clamp(fwidth(level)*.66,.034,.5);
    float band=(floor(level)+smoothstep(.5-soft,.5+soft,fract(level)))/steps;
    float plane=mix(depth,band,.76);
    vec3 paint=mix(shoal,waterTint,smoothstep(.0,.53,plane));
    paint=dyeWater(mix(paint,deep,smoothstep(.35,1.,plane)));
    paint*=clamp(.58+.48*shade-.14*side,.62,1.1);

    // Staggered, tapering light shafts and a broken bright caustic on
    // the refracted bed. Use the normal wall pass's existing samples.
    float beamField=.48*noise+.35*rayB+.17*rayA-.09*h;
    float aa=clamp(fwidth(beamField)*.63,.008,.14);
    float sunRay=smoothstep(.483-aa,.483+aa,beamField)+.63*smoothstep(.565-aa,.565+aa,beamField);
    float network=texture(field,lookup*.44+shift*.007+.008*t).b;
    float caustic=smoothstep(.19,.57,network+.18*net)*caustics*focus;
    paint+=mix(shoal,foamTint,.38)*(.28*sunRay*shafts*attenuation+.23*caustic);

    // Distances are metres. A small pixel footprint keeps the waterline
    // and rim readable in the picker without growing on close views.
    float pixel=clamp(fwidth(below)*.66,.003,.14);
    float sidePixel=clamp(fwidth(u)*.68,.003,.14);
    float rim=.009+.022*inkWeight;
    float vertical=1.-smoothstep(rim,rim+sidePixel*1.6,edge);
    float base=1.-smoothstep(rim,rim+pixel*1.6,floorY);
    float frame=max(vertical,base);
    float stroke=noise;
    if(detail>.5){
      vec2 pathUv=(world.xz-vec2(centerX,centerZ)-.52*t*wind*brushFlow)*(.13/brushScale);
      stroke=grain(pathUv/foamScale);
    }
    float froth=smoothstep(.21+.31*paintBreaks,.34+.31*paintBreaks,stroke);
    float tip=smoothstep(-.08,.24,surfaceY);
    float thickness=.04+.045*inkWeight+foam*froth*(.071+.18*tip);
    float fringe=1.-smoothstep(thickness,thickness+pixel,below);
    float outline=1.-smoothstep(.012,.021+pixel,abs(below-thickness-.034));
    float threads=1.-smoothstep(.012,.026+pixel,abs(below-.12-thickness-.11*stroke));
    float cap=fringe*(.18+.82*froth*(.33+.67*tip));
    float foamLine=min(1.,bubbleEdge(max(cap,threads*froth*foam))*foamCover);
    vec3 pale=mix(shoal,foamTint,.4+.6*froth);
    paint=mix(paint,deep*.54,inkWeight*(.56*outline*(.21+.79*froth)+.32*frame));
    paint=mix(paint,pale,foamLine);
    float bubblesNear=0.;
    if(bubbles>0.&&detail>.5)bubblesNear=pearls(uv)*bubbles*smoothstep(.07,.33,below);
    paint=mix(paint,foamTint*glintTint,clamp(limitGlint(bubblesNear*1.56),0.,1.));
    vec3 tint=mix(vec3(1.),vec3(1.,.78,.73),.57*dusk());
    tint=mix(tint,vec3(.36,.5,.8),night)*(1.-.24*storm)*irradiance;
    body=mix(body,paint*tint,ink);
    accents=ink*max(foamLine*.91,bubblesNear*.75);
  }
  // Use the ray distance to the exit face. Keep foreground air bubbles
  // and the illustrated rim brighter than the submerged pigment.
  Medium medium=columnMedium(path,(.24+.59*shade)*(.53+.47*attenuation));
  body=mix(filterBody(body,medium),body,clamp(max(accents,ribbon),0.,1.));
  if(marbling>0.){
    // Isolines of advecting dye, strongest just below the waterline.
    vec2 dye=uv*.32+shift*.36+vec2(.009,-.014)*t;
    float band=grain(dye+.18*grain(dye*.74-.013*t))*7.;
    float aa=max(.014,fwidth(band));
    float vein=1.-smoothstep(.0,.032+aa,abs(fract(band)-.5));
    float line=vein*.048/(.048+aa);
    body+=glintTint*marbling*(line*.27+.045*net*net)*exp(-below*2.45);
  }
  float specks=0.;
  if(bubbles>0.){
    vec2 gas=uv/bubbleSize;
    specks=(dust(gas,4.)+.59*dust(gas*1.63+shift*.095,19.))*bubbles*smoothstep(.0,.14,below);
    specks*=1.-ink*.68;
    body+=vec3(.78,.94,1.)*glintTint*limitGlint(specks);
  }
  float clear=transmission*exp(-.53*path/clarity)*(.8+.20*attenuation);
  // The wall tint attenuates the actual interior instead of hiding the fish
  // behind an independently shaded water slab.
  if(tankLife)clear=mix(clear,(1.-pow(1.-transmission,1.6))*(.87+.11*attenuation),.83);
  // Retain the graphic tint over the empty parts of a stocked tank.
  // A fully transparent wall is still possible at full transmission.
  if(tankLife)clear*=1.-gameStyle*max(gameFacets,gamePixel)*.8*(1.-transmission);
  clear*=medium.clear*exp(-tankFade*below);
  float alpha=opacity*min(1.,1.-clear+max(accents,(.36*ribbon+.24*seam)*(1.-.8*ink))+specks*.47);
  float facing=clamp(dot(face,-ray),0.,1.);
  color=vec4(surfaceFinish(body,facing,waterFresnel(facing,1.),noise,0.),alpha);
#ifdef TANK_REFRACTION
  // Trace a short segment inside the wall. The screen capture has no depth
  // buffer for the object, so bound this approximation for very deep tanks.
  vec2 pixel=.5+.5*wallClip.xy/max(wallClip.z,.0001);
  vec3 bent=viewDir(dir),straight=viewDir(ray);
  float travel=min(.42*path,2.5)/max(.5,distance(eye,world));
  vec2 bend=.5*travel*(bent.xy/max(.15,bent.z)-straight.xy/max(.15,straight.z));
  vec2 flow=texture(field,uv*.18+shift*.066+vec2(.012,-.033)*t).rg-.5;
  vec2 distortion=clamp(bend,vec2(-.023),vec2(.023))+.021*flow+.014*shift;
  float gain=tankRefraction*smoothstep(.0,.065,below)*opacity;
  vec2 offset=distortion*gain*clamp((ior-1.)*3.,0.,1.6);
  if(tankLife&&detailedWater){
    // A flat pane bends rays but only the surface has moving ripples.
    offset=(clamp(bend,vec2(-.018),vec2(.018))+
      (.012*flow+.008*shift)*exp(-below*3.))*gain*clamp((ior-1.)*3.,0.,1.6);
  }
  vec4 src=texture(tankImage,pixel),warped=texture(tankImage,pixel+offset);
  // Cover both the old and displaced silhouettes. Empty pixels keep their
  // original transparency for composition over HTML or another canvas.
  float coverage=max(src.a,warped.a)*gain;
  // The offset is already weighted by refraction strength. Compositing
  // the displaced fish a second time over its original position creates
  // a double silhouette. Replace the covered area once at the wet wall.
  if(detailedWater&&tankLife)
    coverage=max(src.a,warped.a)*opacity*smoothstep(0.,.065,below)*smoothstep(0.,.055,tankRefraction);
  vec3 tint=mix(vec3(1.),mix(waterTint,shoal,.32),.52+.37*(1.-attenuation));
  vec3 filtered=warped.rgb*tint*exp(-1.32*below/max(.5,clarity));
  if(detailedWater&&tankLife)
    filtered=warped.rgb*mix(vec3(1.),mix(vec3(1.),tint,.51)*exp(-.64*below/max(.5,clarity)),opacity);
  vec3 transmitted=mix(color.rgb,filtered,warped.a);
  float portion=coverage*(1.-alpha);
  // The first visible object intercepts the ray before the far wall. A
  // shorter optical path keeps its silhouette legible in dense liquids.
  float nearClear=opacity*transmission*medium.clear*exp(-.18*path/clarity-tankFade*below);
#ifdef CAPTURED_CANVAS
  if(detailedWater&&tankLife){
    // Use only the refracted background where the original silhouette
    // was displaced. Empty pixels must retain the pane's partial alpha.
    float throughGlass=max(1.-alpha,nearClear*(1.-max(accents,ribbon)));
    float shadeWeight=mix(alpha,1.-throughGlass,warped.a);
    color=vec4(color.rgb*shadeWeight+filtered*throughGlass,alpha+(1.-alpha)*warped.a);
    return;
  }
#endif
  float intercept=max(portion,coverage*warped.a*nearClear*(1.-max(accents,ribbon)));
  color.rgb=mix(color.rgb,transmitted,min(1.,intercept/max(.00001,alpha+portion)));
  color.a+=portion;
#endif
}
`
