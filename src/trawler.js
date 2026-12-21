// Kestrel 28. X across, Y up, +Z forward, dimensions in metres.
// The naval lines, deck fittings and wheelhouse are generated once per library.
export const halfBeam=[3.98,4.12,4.19,4.19,4.19,4.19,4.19,4.18,4.09,3.91,3.59,3.12,2.5,1.64]
export function buildVessel(){
  const v=[],f=[],paint=new Map()
  const ink='13252e',navy='12405a',iron='374954',rim='a6b3ac',oak='926344',deck='677678'
  const ivory='eee9d8',cream='c6c8b9',red='bb4224',gold='efa642',flame='fc5a22',rubber='151f24'
  const glass='G233c4b',glow='Lffe3a0',white='Ldef1ff',cyan='L37bcb5'
  function point(p,c){
    if(!paint.has(c)){
      const i=parseInt(c.slice(-6),16)
      paint.set(c,[(i>>16)/255+(c[0]==='L'?2:0),(i>>8&255)/255+(c[0]==='G'?2:0),(i&255)/255])
    }
    const n=v.length/6
    v.push(...p,...paint.get(c))
    return n
  }
  function quad(a,b,c,d,color){
    const i=point(a,color)
    point(b,color);point(c,color);point(d,color)
    f.push(i,i+1,i+2,i,i+2,i+3)
  }
  const plus=(a,b,s=1)=>a.map((x,i)=>x+s*b[i])
  const sub=(a,b)=>plus(a,b,-1)
  const unit=a=>a.map(x=>x/(Math.hypot(...a)||1))
  const cross=([x,y,z],[i,j,k])=>[y*k-z*j,z*i-x*k,x*j-y*i]
  function box(x,y,z,w,h,d,color){
    const i=v.length/6
    for(let n=0;n<8;n++)point([x+(n&1?.5:-.5)*w,y+(n&2?.5:-.5)*h,z+(n&4?.5:-.5)*d],color)
    for(const [a,b,c,d] of [[0,2,3,1],[4,5,7,6],[0,4,6,2],[1,3,7,5],[2,6,7,3],[0,1,5,4]])
      f.push(i+a,i+b,i+c,i+a,i+c,i+d)
  }
  // Tapered spars and pipes share their two vertex rings.
  function rod(a,b,r,col,n=7,tip=r){
    const axis=unit(sub(b,a)),u=unit(cross(axis,Math.abs(axis[1])<.9?[0,1,0]:[1,0,0])),w=cross(axis,u)
    const base=v.length/6
    for(let j=0;j<n;j++){
      const t=2*Math.PI*j/n,m=plus(u.map(x=>x*Math.cos(t)),w,Math.sin(t))
      point(plus(a,m,r),col);point(plus(b,m,tip),col)
    }
    for(let j=0;j<n;j++){
      const k=base+2*j,l=base+2*((j+1)%n)
      f.push(k,l,l+1,k,l+1,k+1)
      if(j>0&&j<n-1)f.push(base,l,k,base+1,k+1,l+1)
    }
  }
  const post=(x,y,z,h,r,c,n=7,tip=r)=>rod([x,y,z],[x,y+h,z],r,c,n,tip)
  const rail=(a,b,c=rim,r=.032)=>rod(a,b,r,c,5)
  const ring=(x,y,z,r,t,c,axis=0,n=20)=>{
    let p
    for(let j=0;j<=n;j++){
      const a=j*Math.PI*2/n,b=r*Math.cos(a),d=r*Math.sin(a)
      const q=axis===0?[x+b,y+d,z]:axis===1?[x,y+d,z+b]:[x+b,y,z+d]
      if(p)rod(p,q,t,typeof c==='string'?c:c(j),5)
      p=q
    }
  }
  const sides=[-1,1]
  const lines=[[-14.25,3.59],...halfBeam.map((w,i)=>[i*2-13,w]),[13.7,.97],[14.25,.04]]
  function section(z,w,s){
    const bow=Math.max(z,0)/14.25,stern=Math.max(0,-z-9)/5.25
    const rise=.64*bow**2+.16*stern**2
    const flare=Math.min(1,w)*(.11+.51*bow*bow)
    const breadth=w+flare
    // The stem rakes forward above the waterline. Keep the underwater
    // section locations fixed for both spray and displacement.
    const p=(x,y)=>[s*x,y,z+(Math.max(0,y-1.05)*.255)*bow**4]
    return [p(0,-1.64+.68*stern+.86*bow),p(w*.62,-1.36+.56*stern),p(.91*w,-.5),
      p(w,1.05),p(w+.14*flare,1.38),p(w+.21*flare,1.49),p(breadth,3.17+rise),p(breadth+.08,3.24+rise),
      p(breadth+.08,3.4+rise),p(breadth,3.43+rise),p(breadth,3.93+rise),p(breadth-.16,3.93+rise),
      p(breadth-.16,3.46+rise),p(0,3.46+rise)]
  }
  const colors=['5e2923','75362b','913b2b','8e3929','d9bb78',navy,iron,rubber,iron,navy,ivory,cream,deck]
  function join(a,b){for(let j=0;j<colors.length;j++)quad(a[j],b[j],b[j+1],a[j+1],colors[j])}
  for(const s of sides){
    let prev
    for(const [z,w] of lines){
      const cur=section(z,w,s)
      if(prev){
        join(prev,cur)
        if(z>7||z<=-5){
          const last=prev[11],base=cur[11]
          for(const h of [.31,.65])rail(plus(last,[0,h,0]),plus(base,[0,h,0]))
          if(z===9||z===-5)rail(last,plus(last,[0,.65,0]))
          rail(base,plus(base,[0,.65,0]))
        }
      }
      prev=cur
    }
  }
  for(const i of [0,lines.length-1]){
    const [z,w]=lines[i]
    join(section(z,w,-1),section(z,w,1))
  }
  // Transom roller, side fenders, bollards and the anchor windlass.
  rod([-2.68,3.9,-14.26],[2.68,3.9,-14.26],.21,iron,14)
  for(const s of sides){
    for(const z of [-11,-5,1,5]){
      const x=s*(z===5?4.21:4.36)
      rod([x,1.95,z],[x,3.32,z],.205,rubber,9)
      rail([x,3.25,z],[x-s*.11,4.14,z],cream,.028)
    }
    for(const [x,z] of [[3.44,-11.1],[3.6,-4],[2.09,11.8]]){
      post(x*s,3.46+(z>0?.48:0),z,.73,.129,iron,10)
      post(x*s,4.19+(z>0?.48:0),z,.08,.182,ink,10)
    }
  }
  box(0,4.02,11.7,1.26,.47,.82,navy)
  rod([-.79,4.42,11.7],[.79,4.42,11.7],.32,iron,12)
  rail([0,4.43,11.7],[0,4.54,14.22],iron,.068)
  // Wheelhouse with flared glazing, open interior and a walk-around deck.
  box(0,4.52,3.94,5.81,2.09,7.06,cream)
  box(0,5.54,4.02,7.08,.22,8.61,ivory)
  box(0,5.88,4.12,6.18,.56,6.72,ivory)
  box(0,6.29,4.12,6.27,.45,6.87,cream)
  box(0,6.52,4.12,6.36,.08,6.95,iron)
  box(0,8.42,4.12,6.98,.24,8.2,ivory)
  box(0,8.58,4.12,7.03,.13,8.25,red)
  for(const s of sides){
    const z=s>0?7.55:.69,top=z+.33*s
    for(const x of [-3.14,-1.91,-.93,.93,1.91,3.14])rail([x,6.49,z],[x,8.34,top],ivory,.06)
    quad([-3.12,6.54,z],[3.12,6.54,z],[3.12,8.32,top],[-3.12,8.32,top],glass)
    const x=s*3.14
    quad([x,6.54,.69],[x,6.54,7.55],[x,8.32,7.88],[x,8.32,.36],glass)
    for(let i=1;i<=4;i++)post(x,6.52,.69+1.38*i,1.82,.055,ivory)
    for(let i=0;i<4;i++){
      box(2.92*s,4.75,1.7+1.43*i,.09,.64,.95,iron)
      box(2.99*s,4.75,1.7+1.43*i,.035,.51,.82,glass)
    }
    for(const h of [6,6.35]){
      rail([3.46*s,h,-.17],[3.46*s,h,8.27])
      for(const z of [-.17,8.27])rail([0,h,z],[3.46*s,h,z])
    }
    for(let i=0;i<6;i++)rail([3.46*s,5.6,-.17+1.68*i],[3.46*s,6.35,-.17+1.68*i])
    post(s*3.37,8.61,6.53,.28,.14,s>0?'Lff3018':'L1eff93')
    // Aft access and service hatches.
    box(s*1.61,4.54,.38,1.16,1.91,.11,iron)
    box(s*1.61,4.55,.31,1.03,1.76,.12,ivory)
    box(s*1.61,4.93,.24,.67,.54,.03,glass)
    box(s*1.94,4.43,.19,.17,.042,.084,ink)
  }
  // Tapered radar mast and navigation lamps.
  post(0,8.63,4.15,4.5,.16,ivory,10,.066)
  post(0,13.03,4.15,.21,.12,white)
  box(0,11.83,4.15,2.83,.107,.162,iron)
  for(const s of sides){
    rail([s*1.32,8.63,4.15],[0,11.8,4.15],ivory,.065)
    rail([s*1.29,11.81,4.15],[s*1.29,13.88,4.15],ink,.02)
    rail([s*1.39,11.8,4.15],[s*1.49,8.6,1.03],ink,.013)
    post(s*2.09,8.62,3.12,2.9,.113,red,7,.047)
    post(s*2.09,11.48,3.12,.86,.018,ink)
  }
  post(0,8.61,.28,1.66,.077,iron)
  post(0,10.21,.19,.21,.132,white)
  post(0,8.6,8.12,.14,.116,glow)
  post(0,8.6,5.81,.38,.19,iron)
  post(0,8.97,5.81,.55,.58,ivory,16,.52)
  // Aft gallows and working deck.
  for(const s of sides){
    rod([s*3.38,3.64,-11.7],[s*2.8,7.92,-12.93],.178,red,8)
    rod([s*3.4,3.55,-8.2],[s*2.8,7.72,-12.93],.138,red,7)
    box(s*2.34,7.66,-12.93,.47,.31,.31,glow)
    rail([s*2.8,7.8,-12.92],[s*1.32,9.61,.27],ink,.023)
    post(s*1.32,8.61,.27,1.1,.058,iron)
    box(s*3.26,4.11,-2.11,.81,1.29,2.62,red)
  }
  box(0,8.03,-12.93,5.97,.42,.37,red)
  box(0,8.26,-12.93,6.11,.08,.47,gold)
  rod([-2.58,4.77,-5.97],[2.58,4.77,-5.97],1.16,'4e615e',20)
  for(const s of sides)box(s*2.74,4.12,-5.97,.41,1.64,1.66,red)
  // Helm, raised compass and recessed console panels.
  box(0,6.34,7.02,4.82,.56,.89,ink)
  box(0,6.65,7.04,4.86,.083,.94,oak)
  for(const s of sides){
    box(s*.77,6.817,6.98,.74,.39,.16,ink)
    box(s*.77,6.824,6.892,.67,.318,.022,'123443')
  }
  rod([0,6.57,6.26],[0,6.57,6.78],.07,rim)
  ring(0,6.57,6.31,.333,.037,rubber,0,24)
  for(let i=0;i<6;i++){
    const a=Math.PI*i/3
    rail([0,6.57,6.31],[.32*Math.sin(a),6.57+.32*Math.cos(a),6.31],rim,.017)
  }
  post(0,6.7,7.19,.19,.14,iron,14,.105)
  /* Detailed fittings */
  // Recessed transom fittings, aft towing bridle and painted vessel name.
  for(const s of sides){
    const x=s*2.89
    box(x,2.76,-14.33,.95,.37,.092,iron)
    box(x,2.76,-14.402,.72,.18,.044,ink)
    for(let j=0;j<3;j++)box(x,2.7+j*.059,-14.432,.59,.018,.015,rim)
    for(let j=0;j<4;j++)box(s*3.24,3.23+j*.22,-14.336,.57,.05,.17,rim)
    rail([s*2.77,7.74,-12.93],[s*3.59,3.96,-14.21],rubber,.034)
    rail([s*3.06,3.81,-14.17],[s*2.27,4.77,-6.04],iron,.034)
    for(let j=0;j<4;j++){
      box(s*(1.51+.271*j),8.026,-13.122,.122,.34,.039,ivory)
    }
    // Recessed hawse, stockless anchor and chain just below each bow rail.
    const face=(u,y,d)=>[s*(2.95-.52*u+.92*d),y,11.03+u+.45*d]
    rod(face(0,2.96,-.45),face(0,2.96,.074),.286,iron,14)
    rod(face(0,2.96,.075),face(0,2.96,.099),.21,rubber,14)
    const crown=face(-.26,2.06,.1)
    rod(crown,face(0,2.96,.19),.078,iron,8,.056)
    for(const edge of sides){
      const end=face(-.26+edge*.46,2.35,.18)
      rod(crown,end,.104,iron,8,.063)
      rod(end,face(-.26+edge*.37,2.63,.19),.121,ink,5,.026)
    }
    // Corrosion guards, sill returns and a ladder complete the side rails.
    for(const z of [1,2.43,3.86,5.29]){
      box(2.97*s,5.112,z,.26,.083,1.02,ivory)
      box(2.97*s,4.418,z,.19,.054,.99,iron)
    }
    for(const z of [.65,1.93,3.28,4.65,6.15,7.55])
      rail([s*3.13,8.281,z],[s*3.13,8.24,z+.23],iron,.042)
    for(let j=0;j<6;j++){
      const z=1.24+j*1.28
      rod([s*3.45,5.52,z],[s*3.03,5.12,z],.051,cream,5)
    }
    // Access ladder, freeing ports and alternating deck cleats.
    for(let j=0;j<6;j++){
      box(s*4.305,3.632,-9.7+1.75*j,.05,.184,.63,ink)
      box(s*4.304,3.91,-9.7+1.75*j,.065,.077,.91,iron)
    }
    for(let j=0;j<3;j++)box(s*3.81,3.64,-13.4+j*.34,.22,.34,.22,iron)
  }
  const stencil=[
    [[0,0,0,1],[0,.48,.64,1],[0,.48,.68,0]],
    [[0,0,0,1],[0,1,.65,1],[0,.51,.51,.51],[0,0,.65,0]],
    [[.65,1,0,1],[0,1,0,.52],[0,.52,.65,.52],[.65,.52,.65,0],[.65,0,0,0]],
    [[0,1,.68,1],[.34,1,.34,0]],
    [[0,0,0,1],[0,1,.64,1],[.64,1,.64,.5],[.64,.5,0,.5],[.25,.5,.7,0]]
  ]
  stencil.push(stencil[1],[[0,1,0,0],[0,0,.64,0]])
  stencil.forEach((glyph,i)=>{
    const p=(x,y)=>[(i-3)*.39+.34*(x-.33),2.59+.39*y,-14.277]
    for(const [x,y,u,h] of glyph)rail(p(x,y),p(u,h),ivory,.026)
  })
  for(const x of [-2.06,2.06]){
    box(x,2.11,-14.273,.164,.99,.113,rubber)
    box(x,2.59,-14.334,.184,.077,.046,rim)
  }
  // Raised chart contours, annunciators, brass knobs and an echo trace.
  for(const s of sides){
    const cx=s*.77
    for(let i=0;i<8;i++){
      box(cx-.28+i*.078,6.807,6.878,.002,.26,.004,'2d6071')
      post(cx-.29+.08*i,6.68,6.643,.046,.017,i===4?flame:iron)
    }
    for(let i=0;i<5;i++)box(cx,6.71+.05*i,6.878,.61,.003,.004,'2d6071')
    for(let i=0;i<3;i++)box(cx-.208+.1*i,6.954,6.869,.077,.018,.004,i===1?glow:cyan)
    if(s>0){
      ring(cx,6.8,6.863,.104,.003,cyan,0,18)
      rail([cx,6.8,6.858],[cx+.075,6.883,6.858],cyan,.005)
      for(let j=0;j<5;j++)box(cx+.137*Math.cos(j*8),6.823+.08*Math.sin(j*7.4),6.855,.015,.008,.007,glow)
    }else{
      let p=[cx-.29,6.762,6.86]
      for(let j=1;j<22;j++){
        const q=[cx-.29+j*.027,6.765+.028*Math.sin(j*.67)+.09*Math.exp(-.18*(j-9)**2),6.86]
        rail(p,q,cyan,.005)
        p=q
      }
    }
    for(let i=0;i<4;i++){
      const x=s*(1.32+i*.26)
      rod([x,6.42,6.58],[x,6.42,6.538],.115,iron,14)
      rod([x,6.42,6.534],[x,6.42,6.525],.093,ivory,14)
      rail([x,6.42,6.52],[x+.067*Math.sin(i*8),6.42+.067*Math.cos(i*8),6.52],ink,.008)
    }
    // Hoist cable, sheaves, fishing net and rolled canvas.
    const x=s*1.8
    rail([x,7.99,-12.93],[x,7.34,-12.93],iron,.056)
    rod([x-.11,7.21,-12.93],[x+.11,7.21,-12.93],.23,iron,10)
    rail([x,7.34,-12.93],[x,5.75,-6.46],rubber,.026)
    rail([x,7.16,-13.13],[x,4.05,-14.13],rubber,.023)
    rail([x,3.82,-5.26],[x,3.84,-12.81],oak,.052)
    for(let j=0;j<3;j++){
      const xx=s*(.22+1.07*j)
      rod([xx-.074,4.77,-5.97],[xx+.074,4.77,-5.97],1.31,iron,20)
      rod([xx-.094,4.77,-5.97],[xx+.094,4.77,-5.97],1.23,red,20)
    }
    for(let j=0;j<10;j++){
      const xx=s*(.35+.2*j)
      rod([xx,4.77,-5.97],[xx+.096*s,4.77,-5.97],1.173+.02*Math.sin(j),j%3?'81724c':'67603e',16)
    }
    for(let j=0;j<4;j++)post(s*3.26,4.75,-3.11+j*.55,.154,.18,iron,9)
    ring(s*2.57,4.58,.11,.39,.084,j=>j%5<=1?ivory:flame)
    ring(s*3.47,5.94,.97,.368,.083,j=>j%5<=1?ivory:flame,1)
    for(let j=0;j<3;j++){
      const z=-8.21-j*.7
      box(s*3.03,3.91,z,.78,.84,.62,j===2?navy:gold)
      box(s*3.03,4.33,z,.83,.081,.67,iron)
    }
    // Each tyre hangs from a pair of short lashings passing over the
    // rubbing strake. Keep the bight outside the tyre, clear of the paint.
    for(let j=0;j<3;j++){
      const z=3.63-j*5.91
      ring(s*4.36,2.51,z,.495,.15,rubber,1,16)
      for(const hand of [-1,1]){
        const bight=[s*4.5,2.85,z+.23*hand],top=[s*4.43,3.43,z+.37*hand]
        rail([s*4.25,2.8,bight[2]],bight,oak,.033)
        rail(bight,top,oak,.033)
        rail(top,[s*4.31,3.95,z+.41*hand],oak,.033)
        rail([s*4.31,3.95,z+.41*hand],[s*4.08,3.92,z+.41*hand],oak,.033)
      }
    }
    // Window seals, handholds and rain gutter. The raised bridge has a
    // clear sightline from the helm between the existing stanchions.
    for(const h of [6.58,8.25])box(s*3.15,h,4.12,.038,.066,h>7?7.52:6.86,ink)
    box(s*3.49,8.35,4.12,.08,.115,8.12,iron)
    for(let j=0;j<4;j++){
      const z=1.7+1.43*j
      box(s*3,5.13,z,.28,.058,1.06,rim)
      box(s*3,4.4,z,.14,.047,1.02,ink)
    }
    for(const z of [.88,6.97]){
      rail([s*3.05,4.19,z],[s*3.05,5.17,z],rim,.028)
      for(const h of [4.19,5.17])rail([s*2.88,h,z],[s*3.05,h,z],rim,.024)
    }
    rail([s*3.12,5.66,8.34],[s*2.98,4.06,9.18],rim,.039)
    // A diagonal bootstripe under the bow rail.
    for(let i=8;i<lines.length-1;i++){
      const [z,w]=lines[i],[z1,w1]=lines[i+1]
      const hull=(z,w,h)=>[s*(w+(.15+.51*(z/14.25)**2)*Math.min(w,1)*((h-1.05)/(2.12+.64*(z/14.25)**2))+.035),h,z]
      const h=2.3+z*.024,k=2.3+z1*.024
      quad(hull(z,w,h),hull(z1,w1,k),hull(z1,w1,k+.056),hull(z,w,h+.056),ivory)
    }
  }
  for(let j=0;j<6;j++)box(0,4.2+.29*j,-.03,.454,.049,.07,rim)
  for(const x of [-.228,.228])rail([x,3.52,-.03],[x,6.38,-.03],rim,.032)
  for(const x of [-2.72,2.72])box(x,3.98,-14.29,.17,.47,.49,iron)
  /* End fittings */
  return {vertices:Float32Array.from(v),indices:Uint32Array.from(f)}
}
