// Real-world and Cinematic environments. Keep all downloaded data outside the simulation.
// XYZ use a 16-bit grid per primitive, UVs are signed, indices are delta coded.
import {sceneryData} from './scenery-data.js'
const meshes=new Map()
export const hasScenery=!!sceneryData.atlas
let sheet,bedSheet
// A dive is the only pass that needs the extra texture. Keep the sheet
// separate so surface-only clients never decode it or allocate GPU storage.
export function bedImage(){
  if(!sceneryData.bedAtlas||typeof Image==='undefined')return null
  if(!bedSheet){
    bedSheet=new Image()
    bedSheet.src='data:image/webp;base64,'+sceneryData.bedAtlas
  }
  return bedSheet
}
export function sheetImage(){
  if(!hasScenery||typeof Image==='undefined')return null
  if(!sheet){
    sheet=new Image()
    sheet.src='data:image/webp;base64,'+sceneryData.atlas
  }
  return sheet
}
export function sceneryMesh(name){
  if(meshes.has(name))return meshes.get(name)
  const parts=sceneryData[name]
  if(!Array.isArray(parts))return null
  const vertices=new Float32Array(parts.reduce((s,p)=>s+p[3]*6,0))
  const indices=new Uint32Array(parts.reduce((s,p)=>s+p[4],0))
  let offset=0,index=0
  for(const [kind,lo,hi,count,length,b64,normals] of parts){
    const bytes=atob(b64)
    const directions=normals&&atob(normals)
    const word=i=>bytes.charCodeAt(i)|(bytes.charCodeAt(i+1)<<8)
    const scale=hi.map((x,j)=>(x-lo[j])/65535)
    for(let i=0;i<count;i++){
      let k=(offset+i)*6,p=i*10
      for(let j=0;j<3;j++)vertices[k+j]=lo[j]+scale[j]*word(p+j*2)
      vertices[k+3]=kind
      // Scan vertices share the six-float layout with shoreline geometry.
      // Six bits per normal component fit exactly beside the material ID.
      if(directions){
        const x=directions.charCodeAt(i*3),y=directions.charCodeAt(i*3+1),z=directions.charCodeAt(i*3+2)
        vertices[k+3]+=(x+64*y+4096*z)/262144
      }
      vertices[k+4]=((word(p+6)<<16)>>16)/2048
      vertices[k+5]=((word(p+8)<<16)>>16)/2048
    }
    let prev=0,pos=count*10
    for(let i=0;i<length;i++){
      let code=0,b,shift=0
      do{
        b=bytes.charCodeAt(pos++)
        code|=(b&127)<<shift
        shift+=7
      }while(b&128)
      prev+=(code>>>1)^-(code&1)
      indices[index++]=prev+offset
    }
    offset+=count
  }
  const data={vertices,indices}
  meshes.set(name,data)
  return data
}
// Stamp into the existing shore draw. Keep shadows, the camera pass and
// its mirror on precisely the same geometry, including scaled cascades.
export function place(name,v,ix,x,y,z,a,w,h,d){
  const {vertices:p,indices:q}=sceneryMesh(name)
  const start=v.length/6,c=Math.cos(a),s=Math.sin(a)
  for(let i=0;i<p.length;i+=6){
    const u=p[i]*w,k=p[i+2]*d
    v.push(x+c*u-s*k,y+p[i+1]*h,z+s*u+c*k,p[i+3],p[i+4],p[i+5])
  }
  for(let i=0;i<q.length;i++)ix.push(start+q[i])
}
export function cruisingBoat(){
  if(meshes.has('moored'))return meshes.get('moored')
  const {vertices:p,indices}=sceneryMesh('sloop')
  const vertices=p.slice()
  // Scale to the existing 7.2 m mooring and put the painted boot stripe at sea level.
  for(let j=0;j<p.length;j+=6){
    vertices[j]=(.29-p[j+2])*.492
    vertices[j+1]=p[j+1]*.492
    vertices[j+2]=p[j]*.492
  }
  const data={vertices,indices}
  meshes.set('moored',data)
  return data
}
export const drySurface=`
uniform sampler2D landscapeMap;
uniform bool landscapeReady;
// Continuous derivatives across the repeat seam. Clamp the footprint inside
// each tile so a neighbouring material cannot bleed into distant silhouettes.
vec4 landTile(float tile,vec2 uv){
  vec2 px=max(abs(dFdx(uv)),abs(dFdy(uv)));
  float lod=clamp(log2(max(1.,384.*max(px.x,px.y))),0.,5.);
  float edge=exp2(ceil(lod))*(.66/384.);
  vec2 cell=vec2(mod(tile,4.),floor(tile*.25));
  return textureLod(landscapeMap,(cell+clamp(fract(uv),edge,1.-edge))*.25,lod);
}
vec3 landLight(vec3 pigment,vec3 n,float ao,float sun){
  float cover=weather();
  float sky=sqrt(max(.0,skylight));
  float angle=max(.0,dot(n,light));
  vec3 fill=mix(vec3(.72,.82,1.),vec3(.83,.89,.96),cover);
  fill=mix(fill,vec3(.44,.57,.84),night);
  vec3 key=mix(vec3(1.06,.995,.90),vec3(1.2,.65,.32),dusk())*sunColor;
  vec3 ambient=fill*(.24+.16*n.y+.16*cover)*sky+vec3(.09,.082,.061)*(1.-n.y);
  vec3 energy=ambient+key*(.95*sun*angle*intensity*(1.-.84*cover));
  return pigment*sqrt(max(vec3(.001),energy*ao))*(1.-.69*night);
}
`
