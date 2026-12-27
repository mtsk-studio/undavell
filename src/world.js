import {coveShore} from './bathymetry.js'
import {rippleFrames} from './fourier.js'
// Water data is synthesized here. Optional scenery is packaged separately.
function random(seed) {
  return ()=>{
    seed=(Math.imul(1664525,seed)+1013904223)>>>0
    return seed/4294967296
  }
}
const {floor,sin,cos,abs,pow,max,min,sqrt,PI} = Math
const clamp=x=>max(0,min(1,x))
const ease=x=>x*x*(3-2*x)
const mix=(a,b,t)=>a+(b-a)*t
const rand=random(36729)
const values=Float32Array.from({length:65536},rand)
function noise(x,y,size=256) {
  const mask=size-1
  const i=floor(x),j=floor(y)
  const a=i&mask,b=(i+1)&mask,c=(j&mask)*256,d=((j+1)&mask)*256
  const u=ease(x-i),v=ease(y-j)
  return mix(mix(values[c+a],values[c+b],u),mix(values[d+a],values[d+b],u),v)
}

// Pack a band-limited periodic wave slope field into RG. B contains a warped
// cellular light pattern, A contains a fractal field for foam, clouds and rock.
let cachedTexture
export function surfaceMap(size=512) {
  if(size===512&&cachedTexture)return cachedTexture
  const data=new Uint8Array(size*size*4)
  const rows=new Float32Array(size*size)
  const rng=random(258)
  for(let n=0;n<84;n++) {
    const f=4+pow(rng(),2)*66,a=(rng()-.5)*2.2
    const tx=2*PI*Math.round(f*sin(a))/size,ty=2*PI*Math.round(f*cos(a))/size
    const shift=2*PI*rng()
    const lookup=new Float32Array(size*2)
    for(let i=0;i<size;i++){
      lookup[2*i]=cos(i*tx+shift)/f
      lookup[2*i+1]=sin(i*tx+shift)/f
    }
    for(let y=0;y<size;y++){
      const c=cos(y*ty),s=sin(y*ty)
      for(let x=0;x<size;x++) rows[y*size+x]+=lookup[2*x]*c-lookup[2*x+1]*s
    }
  }
  for(let j=0;j<size;j++) for(let i=0;i<size;i++){
    const x=i/size,y=j/size,index=j*size+i
    const du=rows[j*size+(i+1)%size]-rows[j*size+(i+size-1)%size]
    const dv=rows[(index+size)%(size*size)]-rows[(index+size*size-size)%(size*size)]
    const u=x*16+noise(x*8,y*8,8)*1.5+du
    const v=y*16+noise(y*8,x*8,8)*1.5+dv
    let first=10,second=10
    for(let r=floor(v)-1;r<=floor(v)+1;r++)for(let c=floor(u)-1;c<=floor(u)+1;c++){
      const key=(r&15)*16+(c&15)
      const dx=c+values[key]-u,dy=r+values[key+257]-v
      const d=dx*dx+dy*dy
      if(d<first){second=first;first=d}
      else second=min(second,d)
    }
    let turbulence=0
    for(let k=4,h=.45;k<=256;k*=2,h*=.56) turbulence+=h*noise(x*k,y*k,k)
    data[4*index]=255*clamp(.5+du*1.02)
    data[4*index+1]=255*clamp(.5+dv*1.02)
    data[4*index+2]=255*pow(clamp(1-(sqrt(second)-sqrt(first))*4.5),2)
    data[4*index+3]=255*clamp(turbulence)
  }
  if(size===512)cachedTexture=data
  return data
}

// Quadrature components of a short-crested directional band. The two
// gradients are a quarter cycle apart. The shader transports the envelope
// at group velocity while the crests travel through it at phase speed.
// Integer wave vectors close the seams, including the wrap in the mip chain.
let shortBand,windVolume
export function windModes(){
  const rng=random(978643)
  return Array.from({length:144},()=>{
    const angle=(rng()+rng()-1)*1.06
    const frequency=11+12*rng()
    const x=Math.round(frequency*sin(angle)),z=Math.round(frequency*cos(angle))
    return {x,z,phase:2*PI*rng(),weight:.017/sqrt(x*x+z*z)}
  })
}
export function windMap(dispersive=false){
  if(dispersive)return windVolume??=rippleFrames(windModes())
  if(shortBand)return shortBand
  const size=128,band=new Float32Array(size*size*4),k=2*PI/size
  const row=new Float32Array(size*2)
  for(const {x,z,phase,weight} of windModes()){
    for(let j=0;j<size;j++){
      row[2*j]=weight*cos(phase+k*x*j)
      row[2*j+1]=weight*sin(phase+k*x*j)
    }
    for(let i=0;i<size;i++){
      const u=cos(k*z*i),v=sin(k*z*i)
      for(let j=0;j<size;j++){
        const ix=4*(i*size+j)
        const a=u*row[2*j]-v*row[2*j+1],b=u*row[2*j+1]+v*row[2*j]
        band[ix]+=x*a
        band[ix+1]+=z*a
        band[ix+2]+=x*b
        band[ix+3]+=z*b
      }
    }
  }
  shortBand=Uint8Array.from(band,x=>Math.round(255*clamp(.5+x)))
  return shortBand
}

function mesh() {
  const vertices=[],indices=[]
  function vertex(x,y,z,r=1,g=1,b=1){
    vertices.push(x,y,z,r,g,b)
    return vertices.length/6-1
  }
  function quad(a,b,c,d){indices.push(a,b,c,a,c,d)}
  function pack(){return {vertices:new Float32Array(vertices),indices:new Uint32Array(indices)}}
  return {vertex,quad,pack,vertices,indices}
}

import {place,hasScenery} from './scenery.js'
export function coastline(detail=1,scanned=false){
  const {vertex,quad,pack,vertices,indices}=mesh()
  const copse=[],seedling=random(4821)
  // Overlapping ridges. Each group has its own resistant rock and erosion scale.
  function island(cx,cz,rx,rz,peak,seed,n) {
    n=Math.max(28,Math.round(n*detail))
    for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
      const u=2*i/n-1,v=2*j/n-1
      const x=cx+rx*u,z=cz+rz*v
      const s=seed+u,t=seed*5+v
      const edge=1-u*u-v*v
      let h=edge*.79
      let rock=0
      for(let k=2,a=.39;k<250;k*=2,a*=.57){
        const grain=noise(s*k,t*k*.87)
        h+=a*(grain-.54)
        rock+=abs(grain-.55)*a
      }
      h+=.17*sin(5*u+seed)*cos(4*v-.9)-.11
      h=min(h,edge*2.4-.025+rock*.43)
      if(scanned&&hasScenery&&h>-.045){
        // Limestone headlands have a steep toe and broken, forested saddles.
        const karst=noise(3.4*s,3.4*t)
        const shoulder=.18+.61*karst+.16*sin(u*9.1+v*2.4+seed)
        const foot=ease((h+.045)*2.45)
        h+=foot*shoulder*(.52+.35*noise(14*s,14*t))
        h+=foot*.051*(noise(37*s,37*t)-.5)
      }
      const y=peak*(h+.105*Math.tanh(9*h))
      const id=vertex(x,max(-10,y),z,rock,peak,seed)
      if(i&&j) quad(id-n-2,id-n-1,id,id-1)
      if(scanned&&hasScenery&&y>4&&y>peak*.27&&seedling()<.23&&noise(x*.06,z*.06)>.29)
        copse.push([x,y,z,Math.min(3.3,.59+rx/n*1.23)*(.76+.54*seedling())])
    }
  }
  // A headland with an eroded central spine and a low intertidal apron.
  // The chart is shared by all finishes, even when the asset atlas is off.
  const divisions=Math.max(56,Math.round(132*detail))
  const flora=random(7342)
  for(let j=0;j<=divisions;j++)for(let i=0;i<=divisions;i++){
    const x=-43+56*(i/divisions-.5),z=35+68*(j/divisions-.5)
    const d=coveShore(x,z),u=x+43,v=z-35
    const strand=3.75+1.26*sin(.19*z-.24*x)+.54*cos(.34*z)
    const inland=ease(clamp((-d-strand)/8.9))
    const grit=noise(x*.47,z*.47)-.5
    const spine=u+.38*v+2.42*sin(.27*v)+1.6*sin(.18*u)
    const ridge=Math.exp(-.014*spine*spine)
    const crown=10+4.6*cos(.39*v)+7*noise(.16*x,.16*z)+5*noise(x*.31,z*.3)
    const cliff=(.23+.77*ridge)*crown*(.93+.31*grit)
    const sand=-.161*d+.098*grit+.092*sin(.67*x+.34*z)
    const spur=ease(clamp((d+3.4)/2.6))*ease(clamp((3.3-d)/3.6))*
      Math.max(0,noise(.2*x,.19*z)-.57)*(.7+grit)*5.8
    const y=sand+inland*cliff+spur
    const id=vertex(x,y,z,.45,-1,clamp((-d-strand-.1)*.28+grit*.32+5*spur))
    if(i&&j)quad(id-divisions-2,id-divisions-1,id,id-1)
    if(scanned&&hasScenery&&y>.65&&d< -strand-.7&&flora()<.078*132*132/(divisions*divisions))
      copse.push([x,y,z,.59+.82*flora()])
  }
  island(-359,266,224,128,105,3,186)
  island(-153,150,90,65,41,7,176)
  island(-84,99,30,29,14,9,96)
  island(345,316,205,142,77,4,165)
  island(177,181,77,64,41,9,127)
  island(-323,680,290,160,54,8,145)
  island(368,840,209,158,53,13,135)
  island(-410,-210,182,180,128,12,129)
  island(230,-400,306,130,100,15,160)
  if(scanned&&hasScenery){
    // Distinct trunks, twig clusters and grass rooted at island vertices.
    // Thin in metres on the more distant ridges. All share one draw call.
    const occupied=new Set()
    for(const [x,y,z,r] of copse){
      const dist=Math.hypot(x,z)
      if(dist>480)continue
      const a=seedling()*PI*2,k=dist<150?6:dist<270?13:35
      if(dist<380&&noise(x*.032,z*.034)>.25){
        // Shrubs fill in between the larger trees, including steep ledges
        // where a full-height crown would overhang the cliff face.
        const height=(.74+1.3*seedling())*r
        for(let j=0;j<3;j++){
          const dx=height*cos(a+j*2.1),dz=height*sin(a+j*2.1)
          const id=vertex(x-dx,y-.33*height,z-dz,22,.002,.002)
          vertex(x+dx,y-.33*height,z+dz,22,.998,.002)
          vertex(x+dx*.84,y+height,z+dz*.84,22,.998,.998)
          vertex(x-dx*.84,y+height,z-dz*.84,22,.002,.998)
          quad(id,id+1,id+2,id+3)
        }
      }
      const cell=floor(x/k)+1000*floor(z/k)
      if(occupied.has(cell)||noise(x*.032,z*.034)<.43)continue
      occupied.add(cell)
      const s=(.1+seedling()*.15)*Math.min(1.31,.78+.0015*dist)
      const start=vertices.length
      place(dist<142&&seedling()<.15?'ridge':'hill',vertices,indices,x,y-3*s,z,a,s,s*1.08,s)
      for(let j=start+3;j<vertices.length;j+=6)vertices[j]=vertices[j]===16?20:vertices[j]+7
      if(dist>225)continue
      for(let i=0;i<19;i++){
        const phi=a+i*2.4,dx=cos(phi),dz=sin(phi),l=.51+seedling()*1.42
        const u=x+r*dx*.47,v=z+r*dz*.47
        const first=vertex(u+.11*dz,y-.64,v-.11*dx,23,0,0)
        vertex(u-.11*dz,y-.64,v+.11*dx,23,1,0)
        vertex(u+dx*l*.61,y+l*.67,v+dz*l*.61,23,.5,1)
        indices.push(first,first+1,first+2)
      }
    }
    for(const [x,z,a,s,h] of [[-105,111,-1.82,.78,1.67],[-125,162,-1.75,.84,1.94],
      [157,138,2.36,1.07,1.62],[131,181,1.35,1.04,1.87],[-236,195,-2.76,1.84,2.87]]){
      const start=vertices.length
      place('bluff',vertices,indices,x,-2.6,z,a,s,h,s*1.66)
      // Tuck the open edges of the scan into the shore and below the tide.
      for(let j=start;j<vertices.length;j+=6){
        const u=(vertices[j]-x)*Math.cos(a)+(vertices[j+2]-z)*Math.sin(a)
        vertices[j+1]-=h*13*Math.pow(Math.min(1,Math.abs(u)/(43*s)),6)
      }
    }
  }
  return pack()
}

export function sailboat(){
  const {vertex,quad,pack}=mesh()
  const cream=[1,.978,.90], wood=[.64,.29,.11], blue=[.028,.102,.16], iron=[.19,.23,.26]
  function beam(a,b,r,color){
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2]
    const inv=r/Math.hypot(dx,dy,dz)
    for(let side=0;side<2;side++){
      const i=side?r:-dy*inv,j=side?0:dx*inv,k=side?0:r
      const id=vertex(a[0]+i,a[1]+j,a[2]+k,...color)
      vertex(b[0]+i,b[1]+j,b[2]+k,...color)
      vertex(b[0]-i,b[1]-j,b[2]-k,...color)
      vertex(a[0]-i,a[1]-j,a[2]-k,...color)
      quad(id,id+1,id+2,id+3)
    }
  }
  let last
  for(const [y,f,col] of [[-.55,.42,iron],[.13,.92,blue],[.27,.96,blue],[.32,.97,cream],[.45,1,cream],[.52,1,blue],[.70,1,cream],[.77,1,wood],[.78,0,wood]]){
    for(let i=0;i<=40;i++){
      const a=i*PI/20,u=cos(a)
      const id=vertex(f*3.6*u,y+f*.22*u*u,sin(a)*f*(.99+.34*u),...col)
      if(last && i) quad(id-42,id-41,id,id-1)
    }
    last=true
  }
  function sail(x,y,tip,base,bulge,tint){
    for(let j=0;j<=32;j++)for(let i=0;i<=12;i++){
      const s=i/12,t=j/32
      const w=(1-t)*s
      const shade=(.97-.16*sin(s*PI)+.05*s)*(j%4===0?.97:1)
      const id=vertex(x+base*w,y+(tip-y)*t+abs(base)*.072*w,
        -bulge*(sin(PI*s)+s*.7)*(1-t),...tint.map(c=>c*shade))
      if(i&&j)quad(id-14,id-13,id,id-1)
    }
  }
  beam([-.45,.73,0],[-.45,9.6,0],.048,iron)
  beam([-.45,1.78,0],[3,2.03,-.48],.048,wood)
  beam([-3.53,.9,0],[-.45,9.4,0],.016,iron)
  beam([3.25,.92,0],[-.45,9.4,0],.012,iron)
  beam([-.4,1.1,0],[1.3,1.1,0],.24,cream)
  beam([-.28,1.16,-.63],[1.1,1.16,-.63],.081,blue)
  sail(-.36,1.87,9.35,3.3,.75,cream)
  sail(-.58,1.36,8.85,-2.7,.39,[1,.89,.73])
  const id=vertex(-.45,9.59,0,1,.14,.03)
  vertex(-.45,9.15,0,1,.14,.03)
  vertex(.63,9.32,0,1,.14,.03)
  quad(id,id+1,id+2,id+2)
  return pack()
}
