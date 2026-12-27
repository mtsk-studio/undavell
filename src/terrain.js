// A local, deterministic floodplain in metres. Each environment is one indexed
// batch. The second vertex attribute carries either surface normal or leaf UVs.
import {place,hasScenery} from './scenery.js'
export function pool(x,z){
  z-=8
  return Math.hypot(x,z*.89)-17.8+1.42*Math.sin(.31*x+.14*z)+.67*Math.cos(.43*z-.19*x)+.26*Math.sin(.62*x-.49*z)
}
export function basinDepth(x,z,bedDepth){
  const q=Math.min(1,Math.max(0,(.8-pool(x,z))/10.8))
  return bedDepth*(.01+.99*q*q*(3-2*q))
}
export function spillRidge(x,z){
  return .49*Math.exp(-.68*(x+2.9)**2-1.62*(z-1.67)**2)+.36*Math.exp(-.45*(x-2.1)**2-.71*(z-4.5)**2)
}
const cached=new Map()
// Terrain stores the oasis grid before the vegetation. Locate the actual
// triangle, including on the more widely spaced outer rings of dunes.
export function duneFloor(x,z,small,grove='scan'){
  const {vertices:p,gridSize:n}=terrain('oasis',small,grove)
  const row=n+1
  const cell=(value,stride,axis)=>{
    let a=0,b=n
    while(b-a>1){
      const m=(a+b)>>1
      if(p[stride*m+axis]<value)a=m
      else b=m
    }
    return a
  }
  const i=cell(x,6,0),j=cell(z,6*row,2),k=(j*row+i)*6
  const u=(x-p[k])/(p[k+6]-p[k]),v=(z-p[k+2])/(p[k+6*row+2]-p[k+2])
  if(u<0||v<0||u>1||v>1)return -Infinity
  const a=p[k+1],b=p[k+7],c=p[k+6*row+1],d=p[k+6*row+7]
  return u>v?a*(1-u)+b*(u-v)+d*v:a*(1-v)+c*(v-u)+d*u
}
export function terrain(scene,small=false,grove=false){
  const scanned=(grove==='scan'||grove==='film')&&hasScenery
  const key=scene+(scanned?' '+grove:grove?' grove':'')+(small?' low':' full')
  if(cached.has(key))return cached.get(key)
  const desert=scene==='oasis',marsh=scene==='swamp',fall=scene==='falls'
  const {sin,cos,PI,pow,abs,max,min,hypot}=Math,tau=PI*2
  let state=9438
  function rand(){state=(Math.imul(1664525,state)+1013904223)>>>0;return state/4294967296}
  const signed=()=>rand()*2-1
  const v=[],ix=[],forest=[]
  function pt(x,y,z,a,b,c){
    v.push(x,y,z,a,b,c)
    return v.length/6-1
  }
  function quad(a,b,c,d){ix.push(a,b,c,a,c,d)}
  const smooth=x=>{x=max(0,min(x,1));return x*x*(3-2*x)}
  // An asymmetric wind profile, with a broad stoss and a short lee slope.
  function dune(x,z){
    if(scanned&&grove==='film'){
      // Bend the local wind around each deposit. A dune tapers out along
      // its crest, allowing the next slip face to come into view.
      const along=.954*x-.3*z
      const drift=.3*x+.954*z+6.2*sin(.052*along+.032*z)+3.1*cos(.09*x-.043*z)
      const row=Math.floor(drift/63)
      let h=0
      for(let j=row-1;j<=row+1;j++){
        const s=along*.035+j*3.7
        const crest=63*j+32+10.8*sin(s)+6.9*cos(1.53*s+2.3*j)+2.1*sin(2.65*s)
        const peak=5.8+3.1*cos(.83*s+3.8*j)+1.45*sin(1.92*s+j)
        const d=drift-crest
        // Compact support keeps the surface continuous at row changes.
        // The short sheltered slope is limited to about 32 degrees.
        const run=d<0?2.54*peak+2:4.6*peak+4
        const face=peak*pow(max(0,1-(hypot(d,.58)-.58)/run),1.56)
        const overlap=max(0,1.25-abs(h-face))
        h=max(h,face)+overlap*overlap*.2*smooth(min(h,face))
      }
      return h+.71*sin(.064*x+.052*z)+.52*cos(.072*z-.041*x)
    }
    if(scanned){
      // Curved, overlapping slip faces. A soft maximum keeps the windward
      // foot rounded where two lobes join, without intersecting ridgelines.
      const drift=.19*x+.982*z,along=.982*x-.19*z
      const row=Math.floor(drift/58)
      let height=.06
      for(let j=row-1;j<=row+1;j++){
        const a=.027*along+5.43*j
        const crest=j*58+44+9.1*sin(a)+4.3*sin(2.12*a+.71*j)+1.53*sin(3.45*a+.29*j)
        const top=6.25+2.4*cos(.72*a+3.9*j)+1.48*sin(2.03*a+1.97*j)
        const d=(drift-crest)/top
        const x0=d<0?-.55*d:.233*d
        const y=top*pow(max(0,1-x0*.64),1.48)
        height=.5*(height+y+hypot(height-y,.38))
        // Shorter overlapping horns cross the lee foot at an oblique angle.
        const spurs=3.13+1.84*sin(a*1.4+1.72*j)
        const b=(drift-crest+18+5.8*sin(a*1.7+2.6*j))/spurs
        const lobe=spurs*pow(max(0,1-abs(b)*(b<0?.31:.15)),1.39)
        height=.5*(height+lobe+hypot(height-lobe,.84))
      }
      return height+1.02*sin(x*.063+z*.038)+.47*cos(.098*z-.056*x)+.12*sin(.25*x+.22*z+2*cos(.11*z))
    }
    const a=.052*x+.095*z+.75*sin(.071*x-.027*z)+.57*sin(.053*z+.041*x)
    // Rounded windward flank and a narrow, curved crest along the slip face.
    const phase=a-.48*cos(a+.5)+.16*sin(.145*x-.031*z)
    const b=1.16-1.62*Math.sqrt(.507-.5*sin(phase))
    const other=.4*cos(.124*x-.042*z)+.7*sin(.051*x+.07*z)
    return 5.3+7.3*b+2.05*other+1.78*sin(x*.081-z*.136+.7*sin(x*.1))
  }
  function ground(x,z){
    const d=pool(x,z)
    if(scanned){
      if(grove==='film'){
        const apron=.23*sin(.22*x+.13*z+.84*sin(.33*z))+.095*cos(.46*z-.28*x)
        return -.13+.148*d+smooth((d-4)/23)*(dune(x,z)-.148*d+5.5*(1-Math.exp(-.013*d)))+
          smooth(d/4)*apron
      }
      const drift=.061*d+.082*sin(.91*x+.47*z)+.062*cos(x*.33-z*.68)
      return -.13+.148*d+smooth((d-4)/21)*(dune(x,z)-.148*d+4.7*(1-Math.exp(-.012*d)))+
        smooth(d/4)*(.39*sin(.31*x+.13*z)+.18*sin(.79*z-.23*x)+drift*.29)
    }
    return -.13+.142*d+smooth((d-2)/31)*(dune(x,z)-.14*d+13.7*(1-Math.exp(-.011*d)))+
      smooth(d/4)*(.15*cos(x*.88+z*.7)+.28*sin(x*.57+z*.39)+.44*cos(z*.37-x*.21))
  }
  let gridSize
  if(desert){
    // Denser near the wet edge. Smooth normals come from the same height function.
    const n=scanned?(small?160:274):small?86:132
    gridSize=n
    function step(i){const a=2*i/n-1;return a*(scanned?68+239*a**4:45+250*a**4)}
    for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
      const x=step(i),z=step(j)+8,h=ground(x,z)
      const dx=ground(x-.19,z)-ground(x+.19,z),dz=ground(x,z-.19)-ground(x,z+.19)
      const m=hypot(dx,.38,dz)
      const k=pt(x,h,z,dx/m-8,.38/m,dz/m)
      if(i&&j)quad(k-n-2,k-1,k,k-n-1)
    }
  }else{
    const startSeed=state
    for(const side of [-1,1]){
      const n=small?115:195,m=small?17:32
      for(let j=0;j<=n;j++){
        const q=2*j/n-1,z=28+q*(96+236*q**4)
        const mid=marsh?3.6*sin(z*.073):0
        const edge=marsh?8.6+1.3*cos(.39*z+side)+.73*sin(.8*z):13.4+1.4*cos(.31*z+side)
        for(let i=0;i<=m;i++){
          const d=240*pow(i/m,2.65),x=mid+side*(edge+d-2.2)
          const h=-.71+min(1,d/17)*(5.2+1.35*sin(z*.33+x*.28)+cos(.32*x-.046*z)+rand()*.58)
          const k=pt(x,h,z,.135,.141,.083)
          if(i&&j)quad(k-m-2,k-1,k,k-m-1)
        }
      }
    }
    // Use the same seed for tree placement across adaptive detail levels.
    if(small){
      state=startSeed
      for(let i=0;i<2*196*33;i++)rand()
    }
  }
  function stone(x,y,z,w,h,d,kind=.5,n=8){
    const turn=rand()*tau,lean=signed()*.33
    const profile=[.96,1.03,.91,.71,.21]
    const st=rand()*.5
    // Translate entire low boulders before meshing. Pushing each corner
    // independently can leave a spike spanning the tributary.
    if(scanned&&fall&&x<0&&y+h<4.4&&z>=10&&z<23.6){
      x=min(x,-10.56-1.1*w)
      h*=.86
    }
    for(let j=0;j<5;j++){
      const f=j*.25,id=v.length/6
      for(let i=0;i<n;i++){
        const a=i*tau/n+turn+f*.13
        const rad=profile[j]*(1+.163*sin(3*a+turn)+signed()*.092)
        const k=pt(x+w*(cos(a)*rad+lean*f),y+h*(f+.093*signed()+.093*sin(a*2)*rad),z+d*sin(a)*rad,
          .21+kind*.34,.16+st,.16+f*.57)
        if(j){const next=id+(i+1)%n;quad(k,k-n,next-n,next)}
      }
      if(j===4)for(let i=2;i<n;i++)ix.push(id,id+i-1,id+i)
    }
  }
  // A tapered curved stem. Rings are perpendicular to the centreline.
  function wood(path,radius,rings=8,steps=9){
    const tint=rand()
    for(let j=0;j<=steps;j++){
      const f=j/steps,[x,y,z]=path(f),b=path(f+.001)
      const dx=b[0]-x,dy=b[1]-y,dz=b[2]-z
      const l=hypot(dx,dy,dz)||1,m=hypot(dy,dx)||1
      const ux=dy/m,uy=-dx/m,vx=-uy*dz/l,vy=ux*dz/l,vz=-m/l
      const start=v.length/6
      for(let i=0;i<rings;i++){
        const a=tau*i/rings,r=radius(f)*(1+.11*sin(5*a+tint*3)+.043*sin(11*j+i))
        const u=r*cos(a),v=r*sin(a)
        const k=pt(x+u*ux+v*vx,y+u*uy+v*vy,z+v*vz,6+tint,f,cos(a))
        if(j){const next=start+(i+1)%rings;quad(k,k-rings,next-rings,next)}
      }
    }
  }
  // Model both sides of each bending frond, leaving fine leaflets to the shader.
  function crown(x,y,z,r,count,kind=2){
    const turn=rand()*tau
    for(let i=0;i<count;i++){
      const a=turn+i*2.39996+signed()*.21,c=cos(a),s=sin(a),f=i/count
      const grass=kind===4
      const length=r*(.66+.5*rand())
      const lift=grass?.68+rand()*.67:.09+f*1.08+signed()*.2
      const droop=grass?.23+.62*rand():.94-.49*f+rand()*.36
      const bend=signed()*.29,shade=rand()*.46+.29+f*.32
      if(small && (grass?i%3===0:i%3===2))continue
      const pieces=grass?(scanned?(small?3:grove==='film'?11:7):2):scanned&&r>2.7?(small?6:11):small?4:6
      for(let j=0;j<=pieces;j++){
        const u=j/pieces
        const along=length*(.91-.52*f*f)*u*(grass?.79:1.)
        const side=length*bend*u*u
        const width=length*(grass?(scanned?(grove==='film'&&desert?.023:.016):.043):.154)*(.03+pow(max(0,sin(PI*pow(u,.86))),.57))
        const yy=y+length*(lift*u+.34*sin(2.84*u)-droop*u*u)+(scanned?.028*length*sin(6*u+a)*u:0)
        const xx=x+c*along-s*side,zz=z+s*along+c*side
        const k=pt(xx+s*width,yy-width*(.31+.23*sin(a)),zz-c*width,kind+u,-1,shade)
        pt(xx,yy,zz,kind+u,0,shade)
        pt(xx-s*width,yy-width*(.31-.23*sin(a)),zz+c*width,kind+u,1,shade)
        if(j){quad(k-3,k-2,k+1,k);quad(k-2,k-1,k+2,k+1)}
      }
    }
  }
  function palm(x,y,z,h,tilt=signed()*.38){
    const lean=signed()*.23,r=.09+.021*h
    const stem=f=>[x+h*tilt*sin(f*1.65),y+h*f,z+h*lean*(f+.23*sin(3*f))]
    const start=v.length
    wood(stem,f=>r*(1.26-.55*f+.49*expBase(f)+.34*f**9),scanned?12:small?6:9,scanned?18:small?7:12)
    if(scanned)for(let k=start;k<v.length;k+=6)v[k+3]+=1
    crown(...stem(1),h*.335+1.33,21)
    if(scanned){
      const saved=state
      crown(...stem(.964),h*.17+.8,13)
      state=saved
    }
  }
  const expBase=f=>Math.exp(-f*15)
  // Branching broadleaf canopy. Each cutout carries a cluster of leaves.
  function canopy(x,y,z,r,n=8){
    for(let j=0;j<n;j++){
      const a=j*2.39996+rand(),d=r*(.33+rand()*.84)
      const cx=x+cos(a)*d*.31,cz=z+sin(a)*d*.31,cy=y+signed()*r*.13
      const sx=sin(a)*d*1.12,sz=cos(a)*d*1.12,tilt=signed()*d*.8
      const shade=.55+rand()*.6
      if(small&&j%2)continue
      const k=pt(cx-sx,cy-d*.68,cz-sz,8,-1,shade)
      pt(cx+sx,cy-d*.68,cz+sz,8,1,shade)
      pt(cx+sx+tilt,cy+d*.76,cz+sz+tilt,9,1,shade)
      pt(cx-sx+tilt,cy+d*.76,cz-sz+tilt,9,-1,shade)
      quad(k,k+1,k+2,k+3)
    }
  }
  // Small opposing sprays under the higher canopy frame the channel.
  // Use the stem coordinates as seeds so changing quality never moves a tree.
  function understory(x,y,z,h,stem){
    const saved=state
    for(let j=0;j<3;j++){
      const turn=x+z+j*2.4,dx=cos(turn),dz=sin(turn)
      const [bx,by,bz]=stem(.28+.09*j+.07*cos(x))
      const len=h*(.13+.04*sin(z+j))
      const reach=f=>[bx+dx*len*f,by+len*(.49*f-.33*f*f),bz+dz*len*f]
      wood(reach,f=>.14-.119*f,4,4)
      canopy(...reach(1),len*.61,small?4:6)
      const [tx,ty,tz]=reach(.83)
      for(let i=0;i<2;i++){
        const drop=Math.min(ty-.4,.92+1.1*rand())
        if(drop<.2)continue
        let previous
        for(let k=0;k<6;k++){
          const f=k/6,a=tx+.27*i+.14*sin(f*6.28),b=ty-f*drop
          const u=pt(a-.04,b,tz,10+f,-1,.72)
          pt(a+.055,b,tz,10+f,1,.79)
          if(k)quad(previous,previous+1,u+1,u)
          previous=u
          if(!small||k%2===0)canopy(a,b,tz,.21,2)
        }
      }
    }
    const [bx,by,bz]=stem(Math.max(.0,(.14-y)/h))
    for(let j=0;j<7;j++){
      const turn=j*2.4+x
      crown(bx+.79*cos(turn),by-.11,bz+.79*sin(turn),.63+.23*cos(z+j),7,4)
    }
    state=saved
  }
  function tree(x,y,z,h,near){
    const original=v.length,triangles=ix.length
    const lean=signed()*h*.26,side=signed()*h*.13
    const stem=f=>[x+lean*f+.47*sin(f*4),y+h*f,z+side*f]
    const r=.24+h*.024
    wood(stem,f=>r*(.92-.68*f+1.36*expBase(f)),near?10:6,near?11:6)
    if(near&&marsh&&grove)understory(x,y,z,h,stem)
    if(near)for(let i=0;i<7;i++){
      const a=tau*(i+rand()*.45)/7,dx=cos(a)*(1+rand()*1.98),dz=sin(a)*(1+rand()*1.98)
      const root=stem(.14+.12*rand())
      wood(f=>[root[0]+dx*sin(f*1.62),root[1]*(1-f)+f*(y-.66)+.34*sin(f*4),root[2]+dz*f],
        f=>r*(.51-.33*f),5,4)
    }
    for(let j=0;j<(near?4:3);j++){
      const a=j*2.4+x,z0=.42+.52*rand(),[ex,ey,ez]=stem(z0)
      const len=(.18+rand()*.24)*h
      const path=f=>[ex+len*cos(a)*f,ey+len*(.33*f+.49*f*f),ez+len*sin(a)*f]
      wood(path,f=>r*(.54-.46*f),5,4)
      canopy(...path(1),len*(.84+.45*rand()),near?6:4)
      if(near&&j%2===1){
        const [hx,hy,hz]=path(.73)
        for(let k=0;k<11;k++){
          const tx=hx+signed()*.94,tz=hz+signed()*.94,d=1.1+rand()*min(4,hy*.65)
          if(small&&k%2)continue
          const id=pt(tx-.09,hy+.4,tz,10,-1,.7)
          pt(tx+.09,hy+.4,tz,10,1,.7)
          pt(tx+.16,hy-d,tz,11,.37,.81)
          pt(tx+.10,hy-d,tz,11,-.37,.81)
          quad(id,id+1,id+2,id+3)
        }
      }
    }
    // Consume the same random sequence in each quality tier so the banks
    // don't move. Replace the entire tree, including its old root axis.
    if(scanned&&(marsh||fall)){
      v.length=original
      ix.length=triangles
      const range=hypot(x,z-2),s=h/19.3,a=x*3.1+z*.5
      const lod=range<(small?7:11)?'canal':range<(small?17:27)?'ridge':'hill'
      const base=y>3?y:marsh?-.22:-.59
      forest.push({lod,x,y:base,z,a,s,range})
      if(marsh&&range<34){
        for(let i=0;i<6;i++){
          const theta=a+i*2.4,k=s*(1.69+.64*sin(i+a))
          wood(f=>[x+k*cos(theta)*f,base+s*(1.37*(1-f)**2-.14*f+.29*sin(3*f)),z+k*sin(theta)*f],
            f=>s*(.32-.21*f),6,5)
        }
      }
    }
  }
  if(desert){
    // Several palm groves leave a broken sight line to the high dune crests.
    for(const [a,count] of [[.34,9],[1.1,6],[2.54,10],[3.19,5],[4.28,7],[5.71,6]]){
      for(let i=0;i<count;i++){
        const angle=a+signed()*.25,d=19.15+rand()*6.4
        let x=d*cos(angle),z=8+1.12*d*sin(angle)
        if(pool(x,z)<1){x+=1.5*cos(angle);z+=1.5*sin(angle)}
        const y=ground(x,z)
        palm(x,y-.36,z,(i===0?11:5.6)+rand()*5.7,-.28*cos(angle)+signed()*.19)
        if(i%2===0)crown(x+.65,y-.24,z,2.4,12)
        for(let j=0;j<6;j++){
          const sx=x+signed()*2.55,sz=z+signed()*2.55
          const sy=ground(sx,sz)
          if(sy>0)canopy(sx,sy+(scanned?-.15:.07),sz,.63+rand()*.72,3)
        }
      }
    }
    for(let i=0;i<(small?105:245);i++){
      const a=rand()*tau,d=18.4+rand()*3.65
      const x=d*cos(a),z=8+1.12*d*sin(a),y=ground(x,z)
      if(y>-.01&&sin(a*4.2)+rand()>.31)crown(x,y-.13,z,.34+rand()*.95,6,4)
    }
    if(scanned){
      // Root groups of fine reeds in the damp sand just behind the tide.
      for(let i=0;i<(small?85:166);i++){
        const a=tau*rand(),r=20.3+rand()*5
        const x=r*cos(a),z=8+r/ .89*sin(a),y=ground(x,z)
        if(y<.02||sin(a*4.1+.28)+.48*cos(a*11.1)<-.24)continue
        crown(x,y-.05,z,.64+1.52*rand(),11,4)
      }
      for(let i=0;i<(small?125:270);i++){
        const a=rand()*tau,rad=18.85+rand()*2.83
        const x=rad*cos(a),z=8+rad*sin(a)/.89,y=ground(x,z)
        if(y<-.09||y>.81||sin(5*a-.43)<-.39)continue
        crown(x,y-.083,z,.47+rand()*.68,10,4)
      }
    }
  }else{
    for(const sign of [-1,1]){
      for(let i=0;i<(marsh?35:19);i++){
        const z=rand()*107-19
        const x=sign*(14+rand()*40)
        tree(x,1,z,(fall?7:11)+rand()*(fall?10:15),false)
      }
      for(let i=0;i<(marsh?17:9);i++){
        const z=i*4.91+signed()*1.81-14,mid=marsh?3.6*sin(.073*z):0
        const edge=marsh?8.3+rand()*2.9:13.7+rand()*2.7
        const x=mid+sign*edge
        if(marsh||i%3===0)tree(x,-.73,z,8+rand()*8,i<11)
        else palm(x,-.13,z,7+rand()*7,-sign*rand()*.25)
        if(marsh&&i%2===0)tree(mid+sign*6.12,-1.13,z+1,10+rand()*5,true)
      }
      for(let i=0;i<123;i++){
        const z=rand()*(marsh?84:44)-11,mid=marsh?3.6*sin(z*.073):0
        const dx=marsh?8.3+1.22*cos(.39*z+sign):12.8+1.41*cos(.31*z+sign)
        const x=mid+sign*(dx+rand()*3)
        if(i%3===0)stone(x,-.78,z,.66+rand()*1.35,.85+rand()*(marsh?.61:2.22),1.44,.49)
        if(i%2===0)canopy(x+sign*1.36,.95,z,.92+rand()*1.7,6)
        crown(x,.015,z,.57+rand()*1.36,10,4)
        if(i%4===0)crown(x,.21,z,1.0+rand(),9)
        if(marsh){
          if(i%3===0)canopy(x-sign*1.41,.48,z,.77+rand()*.42,3)
          const px=mid+sign*(dx-rand()*3.3)
          for(let j=0;j<3;j++){
            const px2=px+signed()*.5,pz=z+signed()*.5,l=rand()*.23+.09
            const a=rand()*tau
            for(let k=0;k<=11;k++){
              const b=a+k*.53
              const id=pt(px2+cos(b)*l,.052+.016*sin(4*b),pz+sin(b)*l,12,.45,rand())
              if(k>0)ix.push(k===1?id-2:id-1,id,id-k)
              else pt(px2,.045,pz,12,.42,.5)
            }
          }
        }
      }
    }
  }
  if(fall){
    // Broken horizontal strata. Keep the full upstream channel clear.
    for(let j=-13;j<=13;j++){
      const x=j*2.75,slot=abs(x)<5.4,side=j===-3
      const depth=slot?30.7:side?28.3:28.1+rand()*2.5
      const h=slot||side?10.84:13.2+rand()*4.1
      stone(x,-2,depth+2,3.35,h+1.74,4.56,.39,10)
      for(let layer=0;layer<(slot||side?5:7);layer++){
        const y=layer*2.18-1.48
        const dz=slot?-.61:side?-.91:-1.64-rand()*1.48
        stone(x+signed()*.74,y,depth+dz,1.88+rand()*1.31,2.55+rand()*.74,2.6,.49,10)
        if(!slot&&!side){
          crown(x,y+1.87,depth+dz-1.94,1.22+rand()*.89,9,4)
          if(layer%2===1)canopy(x,y+1.5,depth+dz-2,1.36,5)
        }
      }
      if(!slot&&!side){
        if(j%2===0)tree(Math.sign(x)*max(10.85,abs(x)),10,depth+1,6+rand()*7,false)
        canopy(Math.sign(x)*max(10.64,abs(x)),h-1,depth-3,3.91)
      }
    }
    for(const sign of [-1,1])for(let j=0;j<15;j++){
      const z=34+3.55*j,x=sign*(10+rand()*4)
      stone(x,7,z,5.6,6+rand()*3,5.5,.41)
      if(j%2===1)tree(x,10,z,10+rand()*6,false)
    }
    for(let j=0;j<17;j++)stone(signed()*49,6,85+rand()*18,12,11+rand()*24,12,.42)
    for(const [x,z] of [[-8.1,21.3],[8.3,21.7],[-7,17.8],[9.5,14.5],[-10,11.2]]){
      for(let k=0;k<7;k++){
        const jx=x+signed()*1.7,jz=z+signed()*1.61,h=.41+rand()*1.72
        stone(jx,-.66,jz,.85+rand()*.76,h+.52,1.21,.74)
        if(k%2)crown(jx,h-.29,jz,1.24,8,4)
      }
    }
    for(const [x,z,y,r] of [[-6.35,24,8.8,1.52],[5.76,26.63,5.6,1.34],[-9.9,24,4,1.89],[-3.1,25.7,8,.85],[7.32,23.87,1,2.47],[10.9,17,1.7,3.7],[-10.8,10,1.26,2.48]]){
      stone(x,-1,z,r,y+1,r*.91,.52,11)
      crown(x,y-.2,z,1.13,8,4)
    }
  }
  if(fall){
    // A shelf behind the lip connects the narrower tributary to the river.
    for(const [x,z,h,w] of [[-7.92,26.16,10.7,2.3],[-6.83,24.21,11.9,1.73],[-10.89,25.33,11.45,1.16],
                           [-3.32,26.15,10.96,1.42],[2.24,28.2,10.2,1.08],[5.54,25.86,11.67,1.53]]){
      stone(x,-.45,z,w,h+.27,1.64,.62,11)
      stone(x+.26,h-1.43,z-.47,w*.79,1.33,1.13,.53,9)
      if(h>11.3)crown(x+.16,h-.38,z-.44,1.45,12,4)
    }
    // Break the shelf silhouette with ferns tucked between wet rocks.
    for(const [x,y,z] of [[-6.36,6.9,24.43],[-6.5,3.7,25.12],[6.98,6,25.8],[8.23,1.4,21.6],[-11.3,8,24.2]]){
      stone(x,y-1.6,z,1.56,1.42,1.62,.69)
      canopy(x,y-.46,z-.69,1.44,8)
      crown(x,y-.28,z-.84,1.56,8)
    }
    for(let i=0;i<28;i++){
      const x=signed()*12,z=39+rand()*6
      canopy(x,14+rand()*7,z,3.3,5)
    }
  }
  if(scanned&&marsh){
    for(const [x,z,a,k] of [[-4.85,7,1.04,.86],[8.5,14.4,-1.41,1.29],[-3.86,27,-.68,.89],[-7,-5,.46,1.22]]){
      place('snag',v,ix,x,-.06,z,a,k,k,k)
      place('stump',v,ix,x+Math.sign(x)*1.2,-.05,z-2.8,a+1.72,k,k*2.16,k)
    }
    // A second grove behind the main channel screens the distant horizon.
    for(const side of [-1,1])for(let i=0;i<51;i++){
      const z=i*1.68-17
      const x=side*(14+rand()*14)
      canopy(x,2.24,z,2.56+rand()*2.13,6)
      canopy(x,5.26,z,3.87+rand()*1.47,5)
    }
    for(let i=0;i<29;i++){
      const x=i-14,z=79+rand()*6
      stone(x,-1,z,3.4,2.54+rand(),3.1)
      canopy(x,3.8,z,4.13,7)
      if(i%4===0)tree(x,.3,z,12+rand()*7,false)
    }
  }
  if(scanned&&fall){
    // Scanned ledges sit on the dry side of the two spill corridors.
    for(const side of [-1,1]){
      for(let j=0;j<3;j++){
        const a=PI+side*(.18+j*.18),s=2.75+.52*j
        const x=side*(12.8+j*3.45)+s*cos(a)-(side<0&&j===0?1.87:0)
        place('ledge',v,ix,x,-.96+2.52*j,20.48+j*.38+s*sin(a),a,s,3.84,s*.87)
      }
      for(let j=0;j<6;j++){
        const a=side*1.32+j*2.09,s=.87+.42*sin(j+side)
        const x=side*((side<0?(j===3?14.33:12.4):10.4)+1.2*cos(j)),z=8.4+j*2.23
        const w=j%2===0?1.91:-2.16
        place(j%2===0?'stone4':'stone1',v,ix,x+s*(2.8*cos(a)+w*sin(a)),.05,z+s*(2.8*sin(a)-w*cos(a)),a,s,s*1.39,s)
      }
    }
  }
  if(fall){
    // Cut a connected bed through both upstream channels. Constrain the
    // bank geometry itself so the shadow and reflection see the same sill.
    const lip=(x,side)=> (side?23.6:26)+.48*sin(x*1.01)+.18*cos(2.73*x)-.33*cos(1.81*x)
      +.39*(Math.exp(-3.8*(x+1.54)**2)+.84*Math.exp(-2.74*(x-3.67)**2))-.83*smooth((x-2.9)/1.7)
    for(let i=0;i<v.length;i+=6){
      const x=v[i],y=v[i+1],z=v[i+2]
      if(z<10||z>81||x>10||x< -13||v[i+3]>=2)continue
      const side=x< -6.65
      const r=abs(x+(side?8.52:0))
      const back=lip(x,side)
      // Keep ledges behind even the narrowest low-flow trajectory.
      // The two shoots widen after leaving the lip.
      const lane=side?1.43:6.03
      const skirt=lane+.55+1.23*smooth((10-y)/9)
      if(z<back&&r<skirt&&y>-.4){
        const weight=smooth((skirt-r)/.6)
        if(z<back-3.4&&y<3.2){
          const sign=side?-1:x<0?-1:1
          v[i]+=sign*(skirt-r)*weight
        }else v[i+2]+=weight*(back+.62-z)
      }
      // Test both corridors. The tributary bends into the main channel,
      // crossing the divider. Its centre follows a cubic, not a straight cut.
      const reach=max(0,min(1,(z-23.6)/12))
      const tributary=abs(x+8.52-9*reach**3)
      const gap=min(abs(x)-6.03,tributary-1.52)
      const cover=smooth((1.69-gap)/1.38)
      if(z>back-3.4&&cover>0&&y>9.9){
        const ceiling=10.05+.18*cos(1.9*x+z*.54)+.13*sin(2.73*z-x)
        v[i+1]=min(y,y+(ceiling-y)*cover)
      }
    }
    // Continuous bed and back wall under the wet rock lip. The river
    // climbs over the two low ridges before it accelerates into the pool.
    for(const side of [false,true]){
      const across=side?42:132,along=side?28:90
      for(let j=-1;j<=along;j++)for(let i=0;i<=across;i++){
        const u=i/across-.5,q=max(0,j)/along
        const p=(side?-8.52:0)+u*(side?3.35:13.1)
        const x=p+(side?9*q**3:0),run=q*(side?12:53)
        const ridge=spillRidge(p,run)
        const z=lip(p,side)+run
        // Roll the bed up at the exposed edges. Leave a notch where the
        // branch joins so the divider never cuts across the incoming flow.
        const meet=abs(x+8.52-9*max(0,min(1,(z-23.6)/12))**3)
        const edge=smooth((abs(u)-.342)/.158)
        const open=side?smooth((abs(x)-6)/1.48):smooth((meet-1.43)/1.21)
        const rim=edge*open*(1.27+.22*cos(z*1.82)+.11*sin(x+z*4.6))*smooth(run/1.2)
        const id=pt(x,j<0?-1:10.43+ridge+rim,z+.18,.41,.42,.55)
        if(j>=0&&i)quad(id-across-2,id-across-1,id,id-1)
      }
    }
  }
  // Continue the canopy downriver behind the initial camera. Keep the
  // channel navigable and add to the culled tree groups only after all
  // foreground plants have been placed, preserving the original layout.
  if(scanned&&grove==='film'&&(marsh||fall)){
    for(const side of [-1,1])for(let i=0;i<24;i++){
      const z=-15.4-i*(i<10?3.6:4.7)+1.2*sin(i*4.1+side)
      const mid=marsh?3.6*sin(.073*z):0
      const bank=marsh?8.6+1.3*cos(.39*z+side)+.73*sin(.8*z):13.4+1.4*cos(.31*z+side)
      const x=mid+side*(bank+1.6+2.6*sin(i*3.4)**2)
      const range=hypot(x,z-2)
      forest.push({lod:'hill',x,z,y:-.56,a:side+i*2.39,s:.53+.42*sin(i*3.66+side)**2,range})
      if(i<15){
        canopy(x,.72,z,2.2+rand()*1.22,small?3:5)
        stone(x-side*1.7,-.74,z,1.8,.97+rand()*.73,1.65,.49,5)
      }
    }
  }
  // Group crowns in near-to-far order around the channel. Store whole
  // trees contiguously so a view can skip hidden ranges in one batch.
  const groups=[]
  for(const {lod,x,y,z,a,s} of forest.sort((a,b)=>a.range-b.range)){
    const first=ix.length
    place(lod,v,ix,x,y,z,a,s*(.73+.1*cos(a)),s,s*(.77+.16*sin(a)))
    groups.push({first,x,y:y+10*s,z,radius:16.5*s+.35})
  }
  const data={vertices:new Float32Array(v),indices:new Uint32Array(ix),groups,gridSize}
  cached.set(key,data)
  return data
}

// A procedural leaf spray stored as premultiplied RGB + coverage. Generating
// it once keeps the branch silhouettes consistent in color and shadow passes.
let leafPixels
export function fronds(){
  if(leafPixels)return leafPixels
  const data=new Uint8Array(512*512*4)
  let seed=85671
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const {abs,cos,sin,ceil,floor,max,min}=Math
  function blade(x,y,a,w,l,tone,stem=false){
    const c=cos(a),s=sin(a),dx=abs(c)*l+abs(s)*w,dy=abs(s)*l+abs(c)*w
    for(let j=max(0,floor(y-dy));j<=min(511,ceil(y+dy));j++){
      for(let i=max(0,floor(x-dx));i<=min(511,ceil(x+dx));i++){
        const u=((i-x)*c+(j-y)*s)/l,v=((j-y)*c-(i-x)*s)/w
        if(abs(u)>1||abs(v)>(stem?1:1-u*u))continue
        const k=(i+512*j)*4
        const sun=stem?tone:tone*(.72+.13*u+.16*v+.14*(v>0)+.21*(abs(v)<.09))
        data[k]=min(255,sun*(stem?89:114))
        data[k+1]=min(255,sun*(stem?66:169))
        data[k+2]=min(255,sun*(stem?39:65))
        data[k+3]=255
      }
    }
  }
  function shoot(x,y,a,length,level){
    const dx=cos(a)*length,dy=sin(a)*length
    blade(x+dx*.5,y+dy*.5,a,.79+level*.73,length*.51,.61+random()*.35,true)
    if(level===0){
      for(let j=0;j<14;j++){
        const f=.26+random()*.84,b=a+(j%2?1:-1)*(.16+random()*1.34)
        const l=7+random()*9
        blade(x+dx*f+l*cos(b)*.71,y+dy*f+l*sin(b)*.71,b,.32*l,l,.37+random()*.81+y*.00044)
      }
      return
    }
    for(let i=0;i<4;i++){
      const p=.47+.17*i
      shoot(x+dx*p,y+dy*p,a+(i%2?-1:1)*(.17+.97*random()),length*(.52+.31*random()),level-1)
    }
  }
  for(let i=0;i<8;i++)shoot(256,8,Math.PI*(.166+.094*i),139+random()*63,3)
  // Fray the edges of each crown. Raw sprays can extend beyond the atlas.
  for(let y=0;y<512;y++)for(let x=0;x<512;x++){
    const k=(x+y*512)*4
    if(!data[k+3])continue
    const r=Math.hypot(x-256,(y-254)*.95)
    const bunch=sin(x*.093+sin(y*.1))+cos(y*.082+sin(x*.09))
    if(r>215+bunch*14+random()*19&&abs(x-256)>5)data.fill(0,k,k+4)
  }
  leafPixels=data
  return data
}
