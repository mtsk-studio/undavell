// All surface data is synthesized here. No images, model files or network requests.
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
let shortBand
export function windMap(){
  if(shortBand)return shortBand
  const size=128,band=new Float32Array(size*size*4),rng=random(978643)
  const row=new Float32Array(size*2)
  for(let n=0;n<144;n++){
    const angle=(rng()+rng()-1)*1.06
    const frequency=11+12*rng()
    const x=Math.round(frequency*sin(angle)),z=Math.round(frequency*cos(angle))
    const phase=2*PI*rng(),k=2*PI/size
    const weight=.017/sqrt(x*x+z*z)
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
  return {vertex,quad,pack,indices}
}

export function coastline(detail=1){
  const {vertex,quad,pack}=mesh()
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
      const y=peak*(h+.105*Math.tanh(9*h))
      const id=vertex(x,max(-10,y),z,rock,peak,seed)
      if(i&&j) quad(id-n-2,id-n-1,id,id-1)
    }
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
